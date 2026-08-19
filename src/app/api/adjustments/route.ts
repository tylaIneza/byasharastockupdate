import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { adjustmentSchema } from "@/lib/validations";
import { createAdjustment } from "@/lib/stock-service";
import { apiError } from "@/lib/api-utils";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));
    const status = searchParams.get("status") || undefined;

    const where: Prisma.StockAdjustmentWhereInput = {};
    if (status) where.status = status as Prisma.EnumTransactionStatusFilter["equals"];

    const [items, total] = await Promise.all([
      prisma.stockAdjustment.findMany({
        where,
        include: { product: true, performedBy: true, supervisor: true, approvedBy: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.stockAdjustment.count({ where }),
    ]);

    return NextResponse.json({ items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canCreateAdjustments");
    const body = adjustmentSchema.parse(await req.json());

    const result = await createAdjustment({
      performedById: user.id,
      performedByName: user.name,
      performedByRole: user.role,
      productId: body.productId,
      adjustmentType: body.adjustmentType,
      direction: body.direction,
      quantity: body.quantity,
      reason: body.reason,
      supervisorId: body.supervisorId,
      notes: body.notes,
    });

    return NextResponse.json({ adjustment: result.adjustment, line: result.line }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
