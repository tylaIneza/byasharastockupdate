import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { categorySchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageCategories");
    const body = categorySchema.parse(await req.json());

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Category not found.");

    const nameTaken = await prisma.category.findFirst({ where: { name: body.name, NOT: { id } } });
    if (nameTaken) throw new ConflictError(`A category named "${body.name}" already exists.`);

    const category = await prisma.category.update({ where: { id }, data: body });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_CATEGORY",
      entityType: "Category",
      entityId: id,
      previousValue: existing,
      newValue: category,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ category });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageCategories");

    const existing = await prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) throw new NotFoundError("Category not found.");
    if (existing._count.products > 0) {
      throw new ValidationError(
        `Cannot delete "${existing.name}": ${existing._count.products} product(s) are assigned to it.`
      );
    }

    await prisma.category.delete({ where: { id } });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "DELETE_CATEGORY",
      entityType: "Category",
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
