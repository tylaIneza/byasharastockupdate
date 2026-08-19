import "server-only";
import { Prisma } from "@prisma/client";
import type { StockLotStatus } from "@prisma/client";
import { nextReferenceNumber } from "@/lib/reference";
import { ValidationError, InsufficientStockError, NotFoundError, ConflictError } from "@/lib/errors";

type Tx = Prisma.TransactionClient;

function lotStatusFor(remaining: number, original: number): StockLotStatus {
  if (remaining <= 0) return "EMPTY";
  if (remaining < original) return "PARTIALLY_USED";
  return "FULL";
}

// ---------------------------------------------------------------------------
// Stock-in: create one StockLot per physical carton. Each carton's piece
// count is its own value — there is deliberately no fixed carton-to-piece
// conversion anywhere in this file.
// ---------------------------------------------------------------------------

export type CartonEntryInput =
  | { mode: "SAME"; cartonCount: number; piecesPerCarton: number }
  | { mode: "DIFFERENT"; cartonQuantities: number[] };

export interface CreateCartonLotsResult {
  totalPieces: number;
  lotIds: string[];
  lines: { lotNumber: string; quantity: number }[];
}

export async function createCartonLots(
  tx: Tx,
  input: {
    productId: string;
    stockInTransactionId: string;
    createdById: string;
    entry: CartonEntryInput;
  }
): Promise<CreateCartonLotsResult> {
  const quantities: number[] =
    input.entry.mode === "SAME"
      ? Array(input.entry.cartonCount).fill(input.entry.piecesPerCarton)
      : input.entry.cartonQuantities;

  if (quantities.length === 0) {
    throw new ValidationError("Enter at least one carton.");
  }
  if (quantities.some((q) => !Number.isInteger(q) || q <= 0)) {
    throw new ValidationError("Every carton must have a quantity greater than zero.");
  }

  const lotIds: string[] = [];
  const lines: { lotNumber: string; quantity: number }[] = [];
  let totalPieces = 0;

  for (const quantity of quantities) {
    const lotNumber = await nextReferenceNumber(tx, "CTN");
    const lot = await tx.stockLot.create({
      data: {
        lotNumber,
        productId: input.productId,
        originalQuantity: quantity,
        remainingQuantity: quantity,
        status: "FULL",
        stockInTransactionId: input.stockInTransactionId,
        createdById: input.createdById,
      },
    });
    lotIds.push(lot.id);
    lines.push({ lotNumber, quantity });
    totalPieces += quantity;
  }

  return { totalPieces, lotIds, lines };
}

// ---------------------------------------------------------------------------
// Stock-out: two allocation strategies.
// ---------------------------------------------------------------------------

export interface LotAllocationLine {
  lotId: string;
  lotNumber: string;
  quantityTaken: number;
  remainingAfter: number;
  originalQuantity: number;
}

export interface AllocateResult {
  totalPieces: number;
  lines: LotAllocationLine[];
}

/** Carton-unit stock-out: the user explicitly picked whole cartons. Each
 * selected carton's full remaining quantity is removed (it becomes EMPTY). */
export async function allocateCartonsExplicit(
  tx: Tx,
  productId: string,
  productName: string,
  lotIds: string[]
): Promise<AllocateResult> {
  const uniqueIds = [...new Set(lotIds)];
  if (uniqueIds.length !== lotIds.length) {
    throw new ValidationError("The same carton was selected more than once.");
  }
  if (uniqueIds.length === 0) {
    throw new ValidationError("Select at least one carton.");
  }

  // Lock every candidate lot row so concurrent stock-outs against the same
  // cartons serialize correctly (mirrors lockProduct's FOR UPDATE pattern).
  const lots = await tx.$queryRaw<
    { id: string; lotNumber: string; productId: string; remainingQuantity: number; originalQuantity: number }[]
  >`
    SELECT id, lotNumber, productId, remainingQuantity, originalQuantity
    FROM stock_lots WHERE id IN (${Prisma.join(uniqueIds)}) FOR UPDATE
  `;

  if (lots.length !== uniqueIds.length) {
    throw new NotFoundError("One or more selected cartons no longer exist.");
  }

  const lines: LotAllocationLine[] = [];
  let totalPieces = 0;

  for (const lotId of uniqueIds) {
    const lot = lots.find((l) => l.id === lotId)!;
    if (lot.productId !== productId) {
      throw new ValidationError(`Carton ${lot.lotNumber} does not belong to "${productName}".`);
    }
    if (lot.remainingQuantity <= 0) {
      throw new ConflictError(`Carton ${lot.lotNumber} is already empty. Please refresh and try again.`);
    }

    const quantityTaken = lot.remainingQuantity;
    await tx.stockLot.update({
      where: { id: lot.id },
      data: { remainingQuantity: 0, status: "EMPTY" },
    });

    lines.push({ lotId: lot.id, lotNumber: lot.lotNumber, quantityTaken, remainingAfter: 0, originalQuantity: lot.originalQuantity });
    totalPieces += quantityTaken;
  }

  return { totalPieces, lines };
}

/** Piece-unit stock-out: draws from the oldest available cartons first
 * (FIFO by stock-in date) until the requested piece count is satisfied. */
export async function allocateCartonsFifo(
  tx: Tx,
  productId: string,
  productName: string,
  requestedPieces: number
): Promise<AllocateResult> {
  if (requestedPieces <= 0) {
    throw new ValidationError("Quantity must be greater than zero.");
  }

  // Lock all candidate lots up front (in a stable order) so two concurrent
  // FIFO stock-outs for the same product can't both read the same
  // "available" snapshot and over-allocate the same cartons.
  const lots = await tx.$queryRaw<
    { id: string; lotNumber: string; remainingQuantity: number; originalQuantity: number }[]
  >`
    SELECT id, lotNumber, remainingQuantity, originalQuantity
    FROM stock_lots
    WHERE productId = ${productId} AND remainingQuantity > 0
    ORDER BY createdAt ASC
    FOR UPDATE
  `;

  const totalAvailable = lots.reduce((sum, l) => sum + l.remainingQuantity, 0);
  if (totalAvailable < requestedPieces) {
    throw new InsufficientStockError(productName, totalAvailable, requestedPieces);
  }

  const lines: LotAllocationLine[] = [];
  let remainingToAllocate = requestedPieces;

  for (const lot of lots) {
    if (remainingToAllocate <= 0) break;
    const quantityTaken = Math.min(lot.remainingQuantity, remainingToAllocate);
    const remainingAfter = lot.remainingQuantity - quantityTaken;

    await tx.stockLot.update({
      where: { id: lot.id },
      data: { remainingQuantity: remainingAfter, status: lotStatusFor(remainingAfter, lot.originalQuantity) },
    });

    lines.push({ lotId: lot.id, lotNumber: lot.lotNumber, quantityTaken, remainingAfter, originalQuantity: lot.originalQuantity });
    remainingToAllocate -= quantityTaken;
  }

  return { totalPieces: requestedPieces, lines };
}

/** Persists StockLotAllocation rows for an allocation result — call after
 * either allocate function, inside the same transaction. */
export async function recordAllocations(tx: Tx, transactionId: string, lines: LotAllocationLine[]) {
  if (lines.length === 0) return;
  await tx.stockLotAllocation.createMany({
    data: lines.map((l) => ({ stockLotId: l.lotId, transactionId, quantityTaken: l.quantityTaken })),
  });
}

// ---------------------------------------------------------------------------
// Read helpers (product detail / stock-out UI)
// ---------------------------------------------------------------------------

export interface LotSummary {
  totalRemainingPieces: number;
  fullCount: number;
  partialCount: number;
  emptyCount: number;
}

export async function getLotSummary(tx: Tx, productId: string): Promise<LotSummary> {
  const rows = await tx.stockLot.findMany({
    where: { productId },
    select: { status: true, remainingQuantity: true },
  });
  return rows.reduce<LotSummary>(
    (acc, r) => {
      if (r.status === "FULL") acc.fullCount++;
      else if (r.status === "PARTIALLY_USED") acc.partialCount++;
      else acc.emptyCount++;
      acc.totalRemainingPieces += r.remainingQuantity;
      return acc;
    },
    { totalRemainingPieces: 0, fullCount: 0, partialCount: 0, emptyCount: 0 }
  );
}
