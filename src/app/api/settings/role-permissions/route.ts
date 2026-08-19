import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission, invalidatePermissionCache } from "@/lib/permissions";
import { rolePermissionUpdateSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSettings");
    const permissions = await prisma.rolePermission.findMany({ orderBy: { role: "asc" } });
    return NextResponse.json({ permissions });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSettings");
    const body = rolePermissionUpdateSchema.parse(await req.json());

    if (body.role === "ADMIN") {
      // Admin permissions are hard-coded to full access to prevent the
      // system from ever locking every admin out of their own settings.
      return NextResponse.json(
        { error: "Admin permissions cannot be modified." },
        { status: 400 }
      );
    }

    const { role, ...perms } = body;
    const existing = await prisma.rolePermission.findUnique({ where: { role } });

    const updated = await prisma.rolePermission.upsert({
      where: { role },
      create: { role, ...perms },
      update: perms,
    });

    invalidatePermissionCache();

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_ROLE_PERMISSIONS",
      entityType: "RolePermission",
      entityId: updated.id,
      previousValue: existing,
      newValue: updated,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ permission: updated });
  } catch (err) {
    return apiError(err);
  }
}
