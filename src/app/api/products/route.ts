import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { productSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { ConflictError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

const SORTABLE_COLUMNS: Record<string, string> = {
  name: "name",
  sku: "sku",
  quantity: "quantity",
  minStockLevel: "minStockLevel",
  createdAt: "createdAt",
  updatedAt: "updatedAt",
};

export async function GET(req: Request) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);

    const q = searchParams.get("q")?.trim();
    const categoryId = searchParams.get("categoryId") || undefined;
    const supplierId = searchParams.get("supplierId") || undefined;
    const status = searchParams.get("status") || undefined; // ACTIVE | DISCONTINUED
    const stockStatus = searchParams.get("stockStatus") || undefined; // IN_STOCK | LOW_STOCK | OUT_OF_STOCK
    const sortByRaw = searchParams.get("sortBy") || "name";
    const sortBy = SORTABLE_COLUMNS[sortByRaw] || "name";
    const sortDir = searchParams.get("sortDir") === "desc" ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const conditions: Prisma.Sql[] = [];
    if (q) {
      const like = `%${q}%`;
      conditions.push(
        Prisma.sql`(name LIKE ${like} OR sku LIKE ${like} OR description LIKE ${like})`
      );
    }
    if (categoryId) conditions.push(Prisma.sql`categoryId = ${categoryId}`);
    if (supplierId) conditions.push(Prisma.sql`supplierId = ${supplierId}`);
    if (status) conditions.push(Prisma.sql`status = ${status}`);
    if (stockStatus === "OUT_OF_STOCK") conditions.push(Prisma.sql`quantity <= 0`);
    if (stockStatus === "LOW_STOCK") conditions.push(Prisma.sql`quantity > 0 AND quantity <= minStockLevel`);
    if (stockStatus === "IN_STOCK") conditions.push(Prisma.sql`quantity > minStockLevel`);

    const whereClause = conditions.length
      ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
      : Prisma.empty;

    const orderColumn = Prisma.raw(`\`${sortBy}\``);

    const idRows = await prisma.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM products ${whereClause} ORDER BY ${orderColumn} ${sortDir} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`
    );
    const countRows = await prisma.$queryRaw<{ total: bigint }[]>(
      Prisma.sql`SELECT COUNT(*) as total FROM products ${whereClause}`
    );
    const total = Number(countRows[0]?.total ?? 0);
    const ids = idRows.map((r) => r.id);

    const unordered = ids.length
      ? await prisma.product.findMany({
          where: { id: { in: ids } },
          include: { category: true, supplier: true },
        })
      : [];
    const byId = new Map(unordered.map((p) => [p.id, p]));
    const items = ids.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));

    return NextResponse.json({
      items,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageProducts");
    const body = productSchema.parse(await req.json());

    const existingSku = await prisma.product.findUnique({ where: { sku: body.sku } });
    if (existingSku) throw new ConflictError(`SKU "${body.sku}" is already in use.`);

    const product = await prisma.product.create({
      data: {
        name: body.name,
        sku: body.sku,
        categoryId: body.categoryId || null,
        description: body.description || null,
        supplierId: body.supplierId || null,
        unit: body.unit,
        imageUrl: body.imageUrl || null,
        minStockLevel: body.minStockLevel,
        maxStockLevel: body.maxStockLevel ?? null,
        status: body.status,
        trackingMode: body.trackingMode,
        createdById: user.id,
        quantity: 0,
      },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "CREATE_PRODUCT",
      entityType: "Product",
      entityId: product.id,
      newValue: product,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
