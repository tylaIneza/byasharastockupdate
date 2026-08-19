import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { userUpdateSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    await requirePermission(user.role, "canManageUsers");
    const body = userUpdateSchema.parse(await req.json());

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("User not found.");

    if (existing.role === "ADMIN" && body.role && body.role !== "ADMIN") {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
      if (adminCount <= 1) {
        throw new ValidationError("Cannot remove the last active admin's admin role.");
      }
    }
    if (existing.role === "ADMIN" && body.isActive === false) {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
      if (adminCount <= 1) {
        throw new ValidationError("Cannot deactivate the last active admin.");
      }
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.role !== undefined) data.role = body.role;
    if (body.isActive !== undefined) data.isActive = body.isActive;
    if (body.receiveStockNotifications !== undefined) data.receiveStockNotifications = body.receiveStockNotifications;
    if (body.password) data.password = await bcrypt.hash(body.password, 12);

    if (body.otpEnabled !== undefined) data.otpEnabled = body.otpEnabled;

    const updated = await prisma.user.update({ where: { id }, data });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_USER",
      entityType: "User",
      entityId: id,
      previousValue: { role: existing.role, isActive: existing.isActive },
      newValue: { role: updated.role, isActive: updated.isActive },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        isActive: updated.isActive,
        receiveStockNotifications: updated.receiveStockNotifications,
        otpEnabled: updated.otpEnabled,
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
