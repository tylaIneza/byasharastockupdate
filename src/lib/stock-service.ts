import "server-only";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { nextReferenceNumber } from "@/lib/reference";
import { writeAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/permissions";
import { computeStockStatus, stockAlertStatusFor } from "@/lib/stock-status";
import { ValidationError, InsufficientStockError, NotFoundError, ConflictError } from "@/lib/errors";
import { dispatchNotification, getCompanyName, getNotificationRecipients } from "@/lib/notifications";
import {
  createCartonLots,
  allocateCartonsExplicit,
  allocateCartonsFifo,
  recordAllocations,
  type CartonEntryInput,
  type LotAllocationLine,
} from "@/lib/carton-service";
import type { MovementLine } from "@/lib/emails/MovementReportEmail";
import type { AdjustmentType, Prisma, Role } from "@prisma/client";

type Tx = Prisma.TransactionClient;

interface LockedProduct {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minStockLevel: number;
  status: string;
  trackingMode: "PIECE" | "CARTON";
}

async function lockProduct(tx: Tx, productId: string): Promise<LockedProduct> {
  const rows = await tx.$queryRaw<LockedProduct[]>`
    SELECT id, name, sku, unit, quantity, minStockLevel, status, trackingMode
    FROM products WHERE id = ${productId} FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new NotFoundError(`Product not found: ${productId}`);
  if (row.status !== "ACTIVE") {
    throw new ValidationError(`Product "${row.name}" is discontinued and cannot be moved.`);
  }
  return row;
}

function cartonBreakdownFrom(lines: LotAllocationLine[]) {
  return lines.map((l) => ({
    lotNumber: l.lotNumber,
    quantity: l.quantityTaken,
    isFullCarton: l.quantityTaken === l.originalQuantity,
  }));
}

async function lockTransaction(tx: Tx, transactionId: string) {
  const rows = await tx.$queryRaw<{ id: string; status: string; type: string }[]>`
    SELECT id, status, type FROM stock_transactions WHERE id = ${transactionId} FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new NotFoundError("Transaction not found");
  return row;
}

async function lockAdjustment(tx: Tx, adjustmentId: string) {
  const rows = await tx.$queryRaw<{ id: string; status: string }[]>`
    SELECT id, status FROM stock_adjustments WHERE id = ${adjustmentId} FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new NotFoundError("Adjustment not found");
  return row;
}

function dateLabel(d: Date) {
  return format(d, "d MMMM yyyy");
}
function timeLabel(d: Date) {
  return format(d, "HH:mm");
}
function appUrl(path: string) {
  const base = process.env.NEXTAUTH_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}

async function applyAlertStatus(tx: Tx, productId: string, newQuantity: number, minStockLevel: number) {
  const status = computeStockStatus(newQuantity, minStockLevel);
  const alertStatus = stockAlertStatusFor(status);
  await tx.product.update({ where: { id: productId }, data: { lastAlertStatus: alertStatus } });
  return alertStatus;
}

// ---------------------------------------------------------------------------
// STOCK-IN
// ---------------------------------------------------------------------------

export interface ReceiveStockInput {
  performedById: string;
  performedByName: string;
  supplierId?: string | null;
  invoiceNumber?: string | null;
  notes?: string | null;
  items: {
    productId: string;
    quantity?: number; // required unless cartonEntry is given
    notes?: string | null;
    cartonEntry?: CartonEntryInput; // required for CARTON-tracked products
  }[];
}

export async function receiveStock(input: ReceiveStockInput) {
  const sortedItems = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId));
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const referenceNumber = await nextReferenceNumber(tx, "SI");

    const lines: (MovementLine & { productId: string })[] = [];

    const transaction = await tx.stockTransaction.create({
      data: {
        referenceNumber,
        type: "STOCK_IN",
        status: "COMPLETED",
        supplierId: input.supplierId || null,
        invoiceNumber: input.invoiceNumber || null,
        notes: input.notes || null,
        performedById: input.performedById,
      },
    });

    for (const item of sortedItems) {
      const product = await lockProduct(tx, item.productId);

      let changeQuantity: number;
      let unit: "PIECE" | "CARTON" | undefined;
      let cartonBreakdown: { lotNumber: string; quantity: number; isFullCarton: boolean }[] | undefined;

      if (product.trackingMode === "CARTON") {
        if (!item.cartonEntry) {
          throw new ValidationError(`"${product.name}" is carton-tracked — specify the cartons received.`);
        }
        const created = await createCartonLots(tx, {
          productId: product.id,
          stockInTransactionId: transaction.id,
          createdById: input.performedById,
          entry: item.cartonEntry,
        });
        changeQuantity = created.totalPieces;
        unit = "CARTON";
        // Every stock-in lot is freshly created at full quantity.
        cartonBreakdown = created.lines.map((l) => ({ ...l, isFullCarton: true }));
      } else {
        if (!item.quantity || item.quantity <= 0) {
          throw new ValidationError(`Enter a quantity for "${product.name}".`);
        }
        changeQuantity = item.quantity;
      }

      const newQuantity = product.quantity + changeQuantity;

      await tx.product.update({ where: { id: product.id }, data: { quantity: newQuantity } });
      await applyAlertStatus(tx, product.id, newQuantity, product.minStockLevel);

      await tx.stockTransactionItem.create({
        data: {
          transactionId: transaction.id,
          productId: product.id,
          previousQuantity: product.quantity,
          changeQuantity,
          newQuantity,
          notes: item.notes || null,
          unit,
        },
      });

      lines.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        previousQuantity: product.quantity,
        changeQuantity,
        newQuantity,
        unit: product.unit,
        minStockLevel: product.minStockLevel,
        cartonBreakdown,
      });

      await writeAuditLog(tx, {
        userId: input.performedById,
        userName: input.performedByName,
        action: "STOCK_IN",
        entityType: "Product",
        entityId: product.id,
        previousValue: { quantity: product.quantity },
        newValue: { quantity: newQuantity, cartonBreakdown },
      });
    }

    await writeAuditLog(tx, {
      userId: input.performedById,
      userName: input.performedByName,
      action: "CREATE_STOCK_IN",
      entityType: "StockTransaction",
      entityId: transaction.id,
      newValue: { referenceNumber, itemCount: lines.length },
    });

    return { transaction, lines };
  });

  const companyName = await getCompanyName();
  await dispatchNotification({
    type: "STOCK_IN",
    subject: `Stock Received — ${result.transaction.referenceNumber}`,
    templateKey: "MOVEMENT_REPORT",
    payload: {
      companyName,
      reportTitle: "STOCK-IN NOTIFICATION",
      transactionRef: result.transaction.referenceNumber,
      transactionTypeLabel: "Stock Received",
      dateLabel: dateLabel(now),
      timeLabel: timeLabel(now),
      performedByName: input.performedByName,
      status: "Completed",
      lines: result.lines,
    },
    stockTransactionId: result.transaction.id,
  });

  return result;
}

// ---------------------------------------------------------------------------
// STOCK-OUT
// ---------------------------------------------------------------------------

export interface CartonOutInput {
  unit: "PIECE" | "CARTON";
  lotIds?: string[]; // required when unit === "CARTON"
  pieceQuantity?: number; // required when unit === "PIECE"
}

export interface SubmitStockOutInput {
  performedById: string;
  performedByName: string;
  performedByRole: Role;
  reason: string;
  supervisorId: string;
  notes?: string | null;
  items: {
    productId: string;
    quantity?: number; // required unless cartonOut is given
    notes?: string | null;
    cartonOut?: CartonOutInput; // required for CARTON-tracked products
  }[];
}

export async function submitStockOut(input: SubmitStockOutInput) {
  const canDirect = await hasPermission(input.performedByRole, "canStockOutDirectly");
  const sortedItems = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId));
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const supervisor = await tx.user.findUnique({ where: { id: input.supervisorId } });
    if (!supervisor || !supervisor.isActive) throw new ValidationError("Supervisor not found or inactive.");

    const referenceNumber = await nextReferenceNumber(tx, "SO");

    const transaction = await tx.stockTransaction.create({
      data: {
        referenceNumber,
        type: "STOCK_OUT",
        status: canDirect ? "COMPLETED" : "PENDING",
        reason: input.reason,
        supervisorId: supervisor.id,
        supervisorName: supervisor.name,
        notes: input.notes || null,
        performedById: input.performedById,
      },
    });

    const lines: (MovementLine & { productId: string })[] = [];

    for (const item of sortedItems) {
      const product = await lockProduct(tx, item.productId);

      let unit: "PIECE" | "CARTON" | undefined;
      let selectedLotIds: string[] | undefined;
      let changeQuantity: number;
      let cartonBreakdown: { lotNumber: string; quantity: number; isFullCarton: boolean }[] | undefined;

      if (product.trackingMode === "CARTON") {
        if (!item.cartonOut) {
          throw new ValidationError(`"${product.name}" is carton-tracked — choose cartons or a piece quantity.`);
        }
        unit = item.cartonOut.unit;

        if (unit === "CARTON") {
          selectedLotIds = item.cartonOut.lotIds || [];
          if (selectedLotIds.length === 0) throw new ValidationError("Select at least one carton.");

          if (canDirect) {
            const alloc = await allocateCartonsExplicit(tx, product.id, product.name, selectedLotIds);
            changeQuantity = alloc.totalPieces;
            cartonBreakdown = cartonBreakdownFrom(alloc.lines);
            await recordAllocations(tx, transaction.id, alloc.lines);
          } else {
            // Pending: just a preview of what will be taken. The actual
            // allocation happens at approval time against current balances.
            const previewLots = await tx.stockLot.findMany({ where: { id: { in: selectedLotIds } } });
            changeQuantity = previewLots.reduce((sum, l) => sum + l.remainingQuantity, 0);
          }
        } else {
          if (!item.cartonOut.pieceQuantity || item.cartonOut.pieceQuantity <= 0) {
            throw new ValidationError(`Enter a quantity for "${product.name}".`);
          }
          changeQuantity = item.cartonOut.pieceQuantity;

          if (canDirect) {
            const alloc = await allocateCartonsFifo(tx, product.id, product.name, changeQuantity);
            cartonBreakdown = cartonBreakdownFrom(alloc.lines);
            await recordAllocations(tx, transaction.id, alloc.lines);
          }
          // Pending: nothing allocated yet — FIFO is re-run fresh at approval.
        }
      } else {
        if (!item.quantity || item.quantity <= 0) {
          throw new ValidationError(`Enter a quantity for "${product.name}".`);
        }
        if (canDirect && product.quantity < item.quantity) {
          throw new InsufficientStockError(product.name, product.quantity, item.quantity);
        }
        changeQuantity = item.quantity;
      }

      const newQuantity = canDirect ? product.quantity - changeQuantity : product.quantity;

      if (canDirect) {
        await tx.product.update({ where: { id: product.id }, data: { quantity: newQuantity } });
        await applyAlertStatus(tx, product.id, newQuantity, product.minStockLevel);
      }

      await tx.stockTransactionItem.create({
        data: {
          transactionId: transaction.id,
          productId: product.id,
          previousQuantity: product.quantity,
          changeQuantity,
          newQuantity,
          notes: item.notes || null,
          unit,
          selectedLotIds: selectedLotIds ?? undefined,
        },
      });

      lines.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        previousQuantity: product.quantity,
        changeQuantity,
        newQuantity,
        unit: product.unit,
        minStockLevel: product.minStockLevel,
        cartonBreakdown,
      });
    }

    await writeAuditLog(tx, {
      userId: input.performedById,
      userName: input.performedByName,
      action: canDirect ? "CREATE_STOCK_OUT_COMPLETED" : "CREATE_STOCK_OUT_PENDING",
      entityType: "StockTransaction",
      entityId: transaction.id,
      newValue: { referenceNumber, itemCount: lines.length, status: transaction.status },
    });

    return { transaction, lines, supervisorName: supervisor.name };
  });

  const companyName = await getCompanyName();
  const itemSummary = result.lines
    .map((l) => `${l.productName} (${l.changeQuantity} ${l.unit})`)
    .join(", ");

  if (canDirect) {
    await dispatchNotification({
      type: "STOCK_OUT",
      subject: `Stock-Out Notification — ${result.transaction.referenceNumber}`,
      templateKey: "MOVEMENT_REPORT",
      payload: {
        companyName,
        reportTitle: "STOCK-OUT NOTIFICATION",
        transactionRef: result.transaction.referenceNumber,
        transactionTypeLabel: "Stock Issued",
        dateLabel: dateLabel(now),
        timeLabel: timeLabel(now),
        performedByName: input.performedByName,
        supervisorName: result.supervisorName,
        reason: input.reason,
        notes: input.notes,
        status: "Completed",
        lines: result.lines,
      },
      stockTransactionId: result.transaction.id,
    });
  } else {
    await dispatchNotification({
      type: "APPROVAL_REQUEST",
      subject: `Approval Needed — ${result.transaction.referenceNumber}`,
      templateKey: "APPROVAL_REQUEST",
      payload: {
        companyName,
        transactionRef: result.transaction.referenceNumber,
        requestedByName: input.performedByName,
        supervisorName: result.supervisorName,
        reason: input.reason,
        itemSummary,
        dateLabel: dateLabel(now),
        timeLabel: timeLabel(now),
        approvalUrl: appUrl("/approvals"),
      },
      stockTransactionId: result.transaction.id,
    });
  }

  return result;
}

export interface DecideStockOutInput {
  transactionId: string;
  decidedById: string;
  decidedByName: string;
  decidedByRole: Role;
  decision: "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
}

export async function decideStockOut(input: DecideStockOutInput) {
  await hasPermissionOrThrow(input.decidedByRole, "canApproveStockOut");
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    await lockTransaction(tx, input.transactionId);

    const transaction = await tx.stockTransaction.findUniqueOrThrow({
      where: { id: input.transactionId },
      include: { items: true, performedBy: true },
    });

    if (transaction.type !== "STOCK_OUT") throw new ValidationError("Not a stock-out transaction.");
    if (transaction.status !== "PENDING") {
      throw new ConflictError(
        `This transaction has already been ${transaction.status.toLowerCase()}; it cannot be processed again.`
      );
    }

    if (input.decision === "REJECTED") {
      const updated = await tx.stockTransaction.update({
        where: { id: transaction.id },
        data: {
          status: "REJECTED",
          approvedById: input.decidedById,
          approvedAt: now,
          rejectionReason: input.rejectionReason || null,
        },
      });
      await writeAuditLog(tx, {
        userId: input.decidedById,
        userName: input.decidedByName,
        action: "REJECT_STOCK_OUT",
        entityType: "StockTransaction",
        entityId: transaction.id,
        newValue: { rejectionReason: input.rejectionReason },
      });
      return { transaction: updated, lines: [] as MovementLine[], performedByName: transaction.performedBy.name, performedByEmail: transaction.performedBy.email };
    }

    const sortedItems = [...transaction.items].sort((a, b) => a.productId.localeCompare(b.productId));
    const lines: MovementLine[] = [];

    for (const item of sortedItems) {
      const product = await lockProduct(tx, item.productId);

      let changeQuantity: number;
      let cartonBreakdown: { lotNumber: string; quantity: number; isFullCarton: boolean }[] | undefined;

      if (item.unit === "CARTON") {
        const lotIds = Array.isArray(item.selectedLotIds) ? (item.selectedLotIds as string[]) : [];
        const alloc = await allocateCartonsExplicit(tx, product.id, product.name, lotIds);
        changeQuantity = alloc.totalPieces;
        cartonBreakdown = cartonBreakdownFrom(alloc.lines);
        await recordAllocations(tx, transaction.id, alloc.lines);
      } else if (item.unit === "PIECE") {
        // Re-run FIFO fresh against current balances — a piece-mode request
        // never pins specific cartons, so there's nothing stale to replay.
        const alloc = await allocateCartonsFifo(tx, product.id, product.name, item.changeQuantity);
        changeQuantity = alloc.totalPieces;
        cartonBreakdown = cartonBreakdownFrom(alloc.lines);
        await recordAllocations(tx, transaction.id, alloc.lines);
      } else {
        if (product.quantity < item.changeQuantity) {
          throw new InsufficientStockError(product.name, product.quantity, item.changeQuantity);
        }
        changeQuantity = item.changeQuantity;
      }

      const newQuantity = product.quantity - changeQuantity;
      await tx.product.update({ where: { id: product.id }, data: { quantity: newQuantity } });
      await applyAlertStatus(tx, product.id, newQuantity, product.minStockLevel);

      await tx.stockTransactionItem.update({
        where: { id: item.id },
        data: { previousQuantity: product.quantity, changeQuantity, newQuantity },
      });

      lines.push({
        productName: product.name,
        sku: product.sku,
        previousQuantity: product.quantity,
        changeQuantity,
        newQuantity,
        unit: product.unit,
        minStockLevel: product.minStockLevel,
        cartonBreakdown,
      });
    }

    const updated = await tx.stockTransaction.update({
      where: { id: transaction.id },
      data: { status: "COMPLETED", approvedById: input.decidedById, approvedAt: now },
    });

    await writeAuditLog(tx, {
      userId: input.decidedById,
      userName: input.decidedByName,
      action: "APPROVE_STOCK_OUT",
      entityType: "StockTransaction",
      entityId: transaction.id,
      newValue: { lines },
    });

    return { transaction: updated, lines, performedByName: transaction.performedBy.name, performedByEmail: transaction.performedBy.email };
  });

  const companyName = await getCompanyName();
  const itemSummary = result.lines.length
    ? result.lines.map((l) => `${l.productName} (${l.changeQuantity} ${l.unit})`).join(", ")
    : "—";

  const defaultRecipients = await getNotificationRecipients();
  const decisionRecipients = dedupeEmails([...defaultRecipients, { email: result.performedByEmail }]);

  await dispatchNotification({
    type: input.decision === "APPROVED" ? "APPROVAL" : "REJECTION",
    subject: `Stock-Out ${input.decision === "APPROVED" ? "Approved" : "Rejected"} — ${result.transaction.referenceNumber}`,
    templateKey: "APPROVAL_DECISION",
    payload: {
      companyName,
      transactionRef: result.transaction.referenceNumber,
      decision: input.decision,
      decidedByName: input.decidedByName,
      requestedByName: result.performedByName,
      rejectionReason: input.rejectionReason,
      itemSummary,
      dateLabel: dateLabel(now),
      timeLabel: timeLabel(now),
    },
    stockTransactionId: result.transaction.id,
    // Notify the requester directly, plus the default Admin/Manager recipients.
    recipients: decisionRecipients,
  });

  if (input.decision === "APPROVED" && result.lines.length) {
    await dispatchNotification({
      type: "STOCK_OUT",
      subject: `Stock-Out Notification — ${result.transaction.referenceNumber}`,
      templateKey: "MOVEMENT_REPORT",
      payload: {
        companyName,
        reportTitle: "STOCK-OUT NOTIFICATION",
        transactionRef: result.transaction.referenceNumber,
        transactionTypeLabel: "Stock Issued",
        dateLabel: dateLabel(now),
        timeLabel: timeLabel(now),
        performedByName: result.performedByName,
        supervisorName: result.transaction.supervisorName,
        reason: result.transaction.reason,
        notes: result.transaction.notes,
        status: "Approved",
        approvedByName: input.decidedByName,
        lines: result.lines,
      },
      stockTransactionId: result.transaction.id,
    });
  }

  return result;
}

function dedupeEmails(list: { email: string }[]) {
  const seen = new Set<string>();
  return list.filter((r) => {
    if (seen.has(r.email)) return false;
    seen.add(r.email);
    return true;
  });
}

async function hasPermissionOrThrow(role: Role, key: Parameters<typeof hasPermission>[1]) {
  const allowed = await hasPermission(role, key);
  if (!allowed) throw new ValidationError("You do not have permission to perform this action.");
}

// ---------------------------------------------------------------------------
// ADJUSTMENTS
// ---------------------------------------------------------------------------

export interface CreateAdjustmentInput {
  performedById: string;
  performedByName: string;
  performedByRole: Role;
  productId: string;
  adjustmentType: AdjustmentType;
  direction: "INCREASE" | "DECREASE";
  quantity: number;
  reason: string;
  supervisorId?: string | null;
  notes?: string | null;
}

export async function createAdjustment(input: CreateAdjustmentInput) {
  const canDirect = await hasPermission(input.performedByRole, "canApproveAdjustments");
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const referenceNumber = await nextReferenceNumber(tx, "ADJ");
    const product = await lockProduct(tx, input.productId);

    const signedQty = input.direction === "INCREASE" ? input.quantity : -input.quantity;

    if (input.direction === "DECREASE" && canDirect && product.quantity < input.quantity) {
      throw new InsufficientStockError(product.name, product.quantity, input.quantity);
    }

    const newQuantity = canDirect ? product.quantity + signedQty : product.quantity;

    let supervisorName: string | null = null;
    if (input.supervisorId) {
      const supervisor = await tx.user.findUnique({ where: { id: input.supervisorId } });
      if (!supervisor) throw new ValidationError("Supervisor not found.");
      supervisorName = supervisor.name;
    }

    const adjustment = await tx.stockAdjustment.create({
      data: {
        referenceNumber,
        productId: product.id,
        adjustmentType: input.adjustmentType,
        previousQuantity: product.quantity,
        adjustmentQty: signedQty,
        newQuantity,
        reason: input.reason,
        status: canDirect ? "COMPLETED" : "PENDING",
        performedById: input.performedById,
        supervisorId: input.supervisorId || null,
        notes: input.notes || null,
      },
    });

    if (canDirect) {
      await tx.product.update({ where: { id: product.id }, data: { quantity: newQuantity } });
      await applyAlertStatus(tx, product.id, newQuantity, product.minStockLevel);
    }

    await writeAuditLog(tx, {
      userId: input.performedById,
      userName: input.performedByName,
      action: canDirect ? "CREATE_ADJUSTMENT_COMPLETED" : "CREATE_ADJUSTMENT_PENDING",
      entityType: "StockAdjustment",
      entityId: adjustment.id,
      previousValue: { quantity: product.quantity },
      newValue: { quantity: newQuantity, adjustmentType: input.adjustmentType },
    });

    return {
      adjustment,
      supervisorName,
      line: {
        productName: product.name,
        sku: product.sku,
        previousQuantity: product.quantity,
        changeQuantity: input.quantity,
        newQuantity,
        unit: product.unit,
        minStockLevel: product.minStockLevel,
      } satisfies MovementLine,
    };
  });

  const companyName = await getCompanyName();
  await dispatchNotification({
    type: "ADJUSTMENT",
    subject: `Stock Adjustment — ${result.adjustment.referenceNumber}`,
    templateKey: "MOVEMENT_REPORT",
    payload: {
      companyName,
      reportTitle: "STOCK ADJUSTMENT NOTIFICATION",
      transactionRef: result.adjustment.referenceNumber,
      transactionTypeLabel: `Adjustment (${input.adjustmentType})`,
      dateLabel: dateLabel(now),
      timeLabel: timeLabel(now),
      performedByName: input.performedByName,
      supervisorName: result.supervisorName,
      reason: input.reason,
      notes: input.notes,
      status: canDirect ? "Completed" : "Pending Approval",
      lines: [result.line],
    },
    stockAdjustmentId: result.adjustment.id,
  });

  return result;
}

export interface DecideAdjustmentInput {
  adjustmentId: string;
  decidedById: string;
  decidedByName: string;
  decidedByRole: Role;
  decision: "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
}

export async function decideAdjustment(input: DecideAdjustmentInput) {
  await hasPermissionOrThrow(input.decidedByRole, "canApproveAdjustments");
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    await lockAdjustment(tx, input.adjustmentId);
    const adjustment = await tx.stockAdjustment.findUniqueOrThrow({
      where: { id: input.adjustmentId },
      include: { product: true, performedBy: true },
    });

    if (adjustment.status !== "PENDING") {
      throw new ConflictError(
        `This adjustment has already been ${adjustment.status.toLowerCase()}; it cannot be processed again.`
      );
    }

    if (input.decision === "REJECTED") {
      const updated = await tx.stockAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status: "REJECTED",
          approvedById: input.decidedById,
          approvedAt: now,
          rejectionReason: input.rejectionReason || null,
        },
      });
      await writeAuditLog(tx, {
        userId: input.decidedById,
        userName: input.decidedByName,
        action: "REJECT_ADJUSTMENT",
        entityType: "StockAdjustment",
        entityId: adjustment.id,
      });
      return { adjustment: updated, line: null as MovementLine | null };
    }

    const product = await lockProduct(tx, adjustment.productId);
    if (adjustment.adjustmentQty < 0 && product.quantity < Math.abs(adjustment.adjustmentQty)) {
      throw new InsufficientStockError(product.name, product.quantity, Math.abs(adjustment.adjustmentQty));
    }
    const newQuantity = product.quantity + adjustment.adjustmentQty;

    await tx.product.update({ where: { id: product.id }, data: { quantity: newQuantity } });
    await applyAlertStatus(tx, product.id, newQuantity, product.minStockLevel);

    const updated = await tx.stockAdjustment.update({
      where: { id: adjustment.id },
      data: {
        status: "COMPLETED",
        approvedById: input.decidedById,
        approvedAt: now,
        previousQuantity: product.quantity,
        newQuantity,
      },
    });

    await writeAuditLog(tx, {
      userId: input.decidedById,
      userName: input.decidedByName,
      action: "APPROVE_ADJUSTMENT",
      entityType: "StockAdjustment",
      entityId: adjustment.id,
      newValue: { quantity: newQuantity },
    });

    return {
      adjustment: updated,
      line: {
        productName: product.name,
        sku: product.sku,
        previousQuantity: product.quantity,
        changeQuantity: Math.abs(adjustment.adjustmentQty),
        newQuantity,
        unit: product.unit,
        minStockLevel: product.minStockLevel,
      } satisfies MovementLine,
    };
  });

  const companyName = await getCompanyName();
  await dispatchNotification({
    type: input.decision === "APPROVED" ? "APPROVAL" : "REJECTION",
    subject: `Adjustment ${input.decision === "APPROVED" ? "Approved" : "Rejected"} — ${result.adjustment.referenceNumber}`,
    templateKey: "APPROVAL_DECISION",
    payload: {
      companyName,
      transactionRef: result.adjustment.referenceNumber,
      decision: input.decision,
      decidedByName: input.decidedByName,
      requestedByName: input.decidedByName,
      rejectionReason: input.rejectionReason,
      itemSummary: result.line ? `${result.line.productName} (${result.line.changeQuantity} ${result.line.unit})` : "—",
      dateLabel: dateLabel(now),
      timeLabel: timeLabel(now),
    },
    stockAdjustmentId: result.adjustment.id,
  });

  return result;
}
