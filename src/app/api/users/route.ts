import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission, hasPermission } from "@/lib/permissions";
import { userCreateSchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { ConflictError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role") || undefined;

    // Any authenticated user can see a lightweight active-user list (needed
    // to pick a supervisor on stock-out/adjustment forms). Full detail incl.
    // login/permission info is still gated below for non-admins.
    const users = await prisma.user.findMany({
      where: { isActive: true, ...(role ? { role: role as never } : {}) },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        receiveStockNotifications: true,
        otpEnabled: true,
        createdAt: true,
      },
      orderBy: { name: "asc" },
    });

    const canManageUsers = await hasPermission(user.role, "canManageUsers");

    if (!canManageUsers) {
      return NextResponse.json({
        users: users.map((u) => ({ id: u.id, name: u.name, role: u.role })),
      });
    }

    return NextResponse.json({ users });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageUsers");
    const body = userCreateSchema.parse(await req.json());

    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) throw new ConflictError(`A user with email "${body.email}" already exists.`);

    const hashed = await bcrypt.hash(body.password, 12);
    const created = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email.toLowerCase(),
        password: hashed,
        role: body.role,
        receiveStockNotifications: body.receiveStockNotifications,
        otpEnabled: body.otpEnabled,
      },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "CREATE_USER",
      entityType: "User",
      entityId: created.id,
      newValue: { name: created.name, email: created.email, role: created.role },
      ipAddress,
      userAgent,
    });

    return NextResponse.json(
      { user: { id: created.id, name: created.name, email: created.email, role: created.role } },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}
