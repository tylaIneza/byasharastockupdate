import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

// On-demand carton breakdown for a single history row, fetched only when
// the user expands it — avoids joining lot/allocation data for every row
// on every page load.
export async function GET(req: Request) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const transactionId = searchParams.get("transactionId");
    const productId = searchParams.get("productId");
    const type = searchParams.get("type");

    if (!transactionId || !productId || (type !== "STOCK_IN" && type !== "STOCK_OUT")) {
      throw new ValidationError("transactionId, productId and type (STOCK_IN|STOCK_OUT) are required.");
    }

    const product = await prisma.product.findUnique({ where: { id: productId }, select: { unit: true } });

    if (type === "STOCK_IN") {
      const lots = await prisma.stockLot.findMany({
        where: { stockInTransactionId: transactionId, productId },
        select: { lotNumber: true, originalQuantity: true },
        orderBy: { createdAt: "asc" },
      });
      return NextResponse.json({
        unit: product?.unit ?? "pcs",
        // Every stock-in lot is freshly created at full quantity.
        lines: lots.map((l) => ({ lotNumber: l.lotNumber, quantity: l.originalQuantity, isFullCarton: true })),
      });
    }

    const allocations = await prisma.stockLotAllocation.findMany({
      where: { transactionId, stockLot: { productId } },
      select: { quantityTaken: true, stockLot: { select: { lotNumber: true, originalQuantity: true } } },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      unit: product?.unit ?? "pcs",
      lines: allocations.map((a) => ({
        lotNumber: a.stockLot.lotNumber,
        quantity: a.quantityTaken,
        isFullCarton: a.quantityTaken === a.stockLot.originalQuantity,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
