import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/api-utils";

// Cartons for a product, oldest first (FIFO order). By default only
// available (non-empty) lots are returned — what the stock-out UI needs to
// offer explicit selection or preview a piece-quantity FIFO allocation.
// Pass ?all=true to include EMPTY lots too, for the product detail view.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await params;
    const includeEmpty = new URL(req.url).searchParams.get("all") === "true";

    const [product, lots, summary] = await Promise.all([
      prisma.product.findUnique({
        where: { id },
        select: { id: true, name: true, sku: true, unit: true, trackingMode: true },
      }),
      prisma.stockLot.findMany({
        where: { productId: id, ...(includeEmpty ? {} : { remainingQuantity: { gt: 0 } }) },
        orderBy: { createdAt: "asc" },
        select: { id: true, lotNumber: true, originalQuantity: true, remainingQuantity: true, status: true, createdAt: true },
      }),
      prisma.stockLot.groupBy({
        by: ["status"],
        where: { productId: id },
        _count: { _all: true },
      }),
    ]);

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const counts = { FULL: 0, PARTIALLY_USED: 0, EMPTY: 0 };
    for (const row of summary) counts[row.status] = row._count._all;

    return NextResponse.json({
      product,
      lots,
      totalAvailablePieces: lots.reduce((sum, l) => sum + l.remainingQuantity, 0),
      counts,
    });
  } catch (err) {
    return apiError(err);
  }
}
