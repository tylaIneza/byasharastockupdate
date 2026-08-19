import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { approvalDecisionSchema } from "@/lib/validations";
import { decideAdjustment } from "@/lib/stock-service";
import { apiError } from "@/lib/api-utils";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireUser();
    const body = approvalDecisionSchema.parse(await req.json());

    const result = await decideAdjustment({
      adjustmentId: id,
      decidedById: user.id,
      decidedByName: user.name,
      decidedByRole: user.role,
      decision: body.decision,
      rejectionReason: body.rejectionReason,
    });

    return NextResponse.json({ adjustment: result.adjustment, line: result.line });
  } catch (err) {
    return apiError(err);
  }
}
