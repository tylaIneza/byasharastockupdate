import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { productSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: { category: true, supplier: true },
    });
    if (!product) throw new NotFoundError("Product not found.");
    return NextResponse.json({ product });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageProducts");
    const body = productSchema.parse(await req.json());

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Product not found.");

    if (body.sku !== existing.sku) {
      const skuTaken = await prisma.product.findUnique({ where: { sku: body.sku } });
      if (skuTaken) throw new ConflictError(`SKU "${body.sku}" is already in use.`);
    }

    if (existing.trackingMode === "CARTON" && body.trackingMode === "PIECE") {
      const lotCount = await prisma.stockLot.count({ where: { productId: id } });
      if (lotCount > 0) {
        throw new ValidationError(
          "This product has carton history — it can't be switched back to piece-only tracking."
        );
      }
    }

    const product = await prisma.product.update({
      where: { id },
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
      },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_PRODUCT",
      entityType: "Product",
      entityId: id,
      previousValue: existing,
      newValue: product,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ product });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageProducts");

    const existing = await prisma.product.findUnique({
      where: { id },
      include: {
        _count: {
          select: { transactionItems: true, adjustments: true },
        },
      },
    });
    if (!existing) throw new NotFoundError("Product not found.");

    const hasHistory = existing._count.transactionItems > 0 || existing._count.adjustments > 0;

    if (hasHistory) {
      // Never hard-delete a product with movement history — that would
      // destroy the audit trail. Soft-delete by discontinuing it instead.
      const product = await prisma.product.update({
        where: { id },
        data: { status: "DISCONTINUED" },
      });

      const { ipAddress, userAgent } = requestMeta(req);
      await writeAuditLog(prisma, {
        userId: user.id,
        userName: user.name,
        action: "DISCONTINUE_PRODUCT",
        entityType: "Product",
        entityId: id,
        previousValue: { status: existing.status },
        newValue: { status: "DISCONTINUED" },
        ipAddress,
        userAgent,
      });

      return NextResponse.json({
        product,
        softDeleted: true,
        message: "This product has stock movement history, so it was marked Discontinued instead of deleted.",
      });
    }

    await prisma.product.delete({ where: { id } });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "DELETE_PRODUCT",
      entityType: "Product",
      entityId: id,
      previousValue: existing,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true, softDeleted: false });
  } catch (err) {
    return apiError(err);
  }
}
