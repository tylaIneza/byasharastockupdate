import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { retryNotification } from "@/lib/notifications";
import { apiError } from "@/lib/api-utils";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageSettings");
    const { id } = await params;
    const record = await retryNotification(id);
    return NextResponse.json({ record });
  } catch (err) {
    return apiError(err);
  }
}
