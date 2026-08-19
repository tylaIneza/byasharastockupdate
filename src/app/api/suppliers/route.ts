import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { supplierSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireUser();
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
    return NextResponse.json({ suppliers });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSuppliers");
    const body = supplierSchema.parse(await req.json());

    const supplier = await prisma.supplier.create({
      data: { ...body, email: body.email || null },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "CREATE_SUPPLIER",
      entityType: "Supplier",
      entityId: supplier.id,
      newValue: supplier,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
