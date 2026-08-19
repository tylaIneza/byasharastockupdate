import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { stockInSchema } from "@/lib/validations";
import { receiveStock } from "@/lib/stock-service";
import { apiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const [items, total] = await Promise.all([
      prisma.stockTransaction.findMany({
        where: { type: "STOCK_IN" },
        include: { items: { include: { product: true } }, performedBy: true, supplier: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.stockTransaction.count({ where: { type: "STOCK_IN" } }),
    ]);

    return NextResponse.json({ items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canReceiveStock");
    const body = stockInSchema.parse(await req.json());

    const result = await receiveStock({
      performedById: user.id,
      performedByName: user.name,
      supplierId: body.supplierId,
      invoiceNumber: body.invoiceNumber,
      notes: body.notes,
      items: body.items,
    });

    return NextResponse.json({ transaction: result.transaction, lines: result.lines }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
