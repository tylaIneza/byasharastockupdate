import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { supplierSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageSuppliers");
    const body = supplierSchema.parse(await req.json());

    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Supplier not found.");

    const supplier = await prisma.supplier.update({
      where: { id },
      data: { ...body, email: body.email || null },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_SUPPLIER",
      entityType: "Supplier",
      entityId: id,
      previousValue: existing,
      newValue: supplier,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ supplier });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageSuppliers");

    const existing = await prisma.supplier.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) throw new NotFoundError("Supplier not found.");
    if (existing._count.products > 0) {
      throw new ValidationError(
        `Cannot delete "${existing.name}": ${existing._count.products} product(s) reference this supplier.`
      );
    }

    await prisma.supplier.delete({ where: { id } });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "DELETE_SUPPLIER",
      entityType: "Supplier",
      entityId: id,
      previousValue: existing,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return apiError(err);
  }
}
