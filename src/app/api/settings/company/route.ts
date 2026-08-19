import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { apiError } from "@/lib/api-utils";

const schema = z.object({ companyName: z.string().trim().min(1).max(255) });

export async function GET() {
  try {
    await requireUser();
    const setting = await prisma.systemSetting.findUnique({ where: { key: "company_name" } });
    return NextResponse.json({ companyName: setting?.value || process.env.COMPANY_NAME || "Your Company" });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSettings");
    const body = schema.parse(await req.json());

    const setting = await prisma.systemSetting.upsert({
      where: { key: "company_name" },
      create: { key: "company_name", value: body.companyName },
      update: { value: body.companyName },
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "UPDATE_COMPANY_NAME",
      entityType: "SystemSetting",
      entityId: "company_name",
      newValue: { companyName: body.companyName },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ companyName: setting.value });
  } catch (err) {
    return apiError(err);
  }
}
