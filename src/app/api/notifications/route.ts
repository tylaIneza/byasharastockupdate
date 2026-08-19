import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { apiError } from "@/lib/api-utils";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSettings");

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || undefined;
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 30)));

    const where: Prisma.NotificationRecordWhereInput = {};
    if (status) where.status = status as Prisma.EnumNotificationStatusFilter["equals"];

    const [items, total] = await Promise.all([
      prisma.notificationRecord.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          type: true,
          recipientEmail: true,
          subject: true,
          status: true,
          error: true,
          attempts: true,
          sentAt: true,
          createdAt: true,
        },
      }),
      prisma.notificationRecord.count({ where }),
    ]);

    return NextResponse.json({ items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 } });
  } catch (err) {
    return apiError(err);
  }
}
