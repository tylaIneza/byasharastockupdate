import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { getPermissions } from "@/lib/permissions";
import { apiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const user = await requireUser();
    const permissions = await getPermissions(user.role);
    return NextResponse.json({ user, permissions });
  } catch (err) {
    return apiError(err);
  }
}
