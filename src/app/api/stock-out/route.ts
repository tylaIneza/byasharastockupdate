import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { stockOutSchema } from "@/lib/validations";
import { submitStockOut } from "@/lib/stock-service";
import { apiError } from "@/lib/api-utils";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));
    const status = searchParams.get("status") || undefined;
    const mine = searchParams.get("mine") === "true";

    const where: Prisma.StockTransactionWhereInput = { type: "STOCK_OUT" };
    if (status) where.status = status as Prisma.EnumTransactionStatusFilter["equals"];
    if (mine) where.performedById = user.id;

    const [items, total] = await Promise.all([
      prisma.stockTransaction.findMany({
        where,
        include: {
          items: { include: { product: true } },
          performedBy: true,
          supervisor: true,
          approvedBy: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.stockTransaction.count({ where }),
    ]);

    return NextResponse.json({ items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canRequestStockOut");
    const body = stockOutSchema.parse(await req.json());

    const result = await submitStockOut({
      performedById: user.id,
      performedByName: user.name,
      performedByRole: user.role,
      reason: body.reason,
      supervisorId: body.supervisorId,
      notes: body.notes,
      items: body.items,
    });

    return NextResponse.json({ transaction: result.transaction, lines: result.lines }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
