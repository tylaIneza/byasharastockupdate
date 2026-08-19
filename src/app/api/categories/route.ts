import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { categorySchema } from "@/lib/validations";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { ConflictError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireUser();
    const categories = await prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
    return NextResponse.json({ categories });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageCategories");
    const body = categorySchema.parse(await req.json());

    const existing = await prisma.category.findUnique({ where: { name: body.name } });
    if (existing) throw new ConflictError(`A category named "${body.name}" already exists.`);

    const category = await prisma.category.create({ data: body });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: "CREATE_CATEGORY",
      entityType: "Category",
      entityId: category.id,
      newValue: category,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
