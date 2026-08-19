import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireUser();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalProducts,
      totalStockAgg,
      outOfStockCount,
      lowStockRows,
      stockInToday,
      stockOutToday,
      pendingStockOut,
      pendingAdjustments,
      recentTransactions,
      recentAdjustments,
      lowStockProducts,
      topStockProducts,
    ] = await Promise.all([
      prisma.product.count({ where: { status: "ACTIVE" } }),
      prisma.product.aggregate({ _sum: { quantity: true }, where: { status: "ACTIVE" } }),
      prisma.product.count({ where: { status: "ACTIVE", quantity: { lte: 0 } } }),
      prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*) as count FROM products
        WHERE status = 'ACTIVE' AND quantity > 0 AND quantity <= minStockLevel
      `,
      prisma.stockTransaction.count({
        where: { type: "STOCK_IN", createdAt: { gte: startOfToday } },
      }),
      prisma.stockTransaction.count({
        where: { type: "STOCK_OUT", status: "COMPLETED", createdAt: { gte: startOfToday } },
      }),
      prisma.stockTransaction.count({ where: { type: "STOCK_OUT", status: "PENDING" } }),
      prisma.stockAdjustment.count({ where: { status: "PENDING" } }),
      prisma.stockTransaction.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { items: { include: { product: true } }, performedBy: true },
      }),
      prisma.stockAdjustment.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { product: true, performedBy: true },
      }),
      prisma.$queryRaw<
        { id: string; name: string; sku: string; quantity: number; minStockLevel: number; unit: string; imageUrl: string | null }[]
      >`
        SELECT id, name, sku, quantity, minStockLevel, unit, imageUrl FROM products
        WHERE status = 'ACTIVE' AND quantity > 0 AND quantity <= minStockLevel
        ORDER BY quantity ASC
        LIMIT 10
      `,
      prisma.product.findMany({
        where: { status: "ACTIVE" },
        select: { id: true, name: true, sku: true, quantity: true, minStockLevel: true, unit: true, imageUrl: true },
        orderBy: { quantity: "desc" },
        take: 10,
      }),
    ]);

    return NextResponse.json({
      totalProducts,
      totalStockQuantity: totalStockAgg._sum.quantity || 0,
      outOfStockCount,
      lowStockCount: Number(lowStockRows[0]?.count ?? 0),
      stockInToday,
      stockOutToday,
      pendingStockOut,
      pendingAdjustments,
      recentTransactions,
      recentAdjustments,
      lowStockProducts,
      topStockProducts,
    });
  } catch (err) {
    return apiError(err);
  }
}
