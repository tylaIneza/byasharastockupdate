import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { emailReportSchema } from "@/lib/validations";
import { sendEmail } from "@/lib/email";
import { getCompanyName } from "@/lib/notifications";
import { writeAuditLog, requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";
import ReportDeliveryEmail from "@/lib/emails/ReportDeliveryEmail";
import { format } from "date-fns";

const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8MB

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = emailReportSchema.parse(await req.json());

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = Buffer.from(body.pdfBase64, "base64");
    } catch {
      throw new ValidationError("Invalid PDF data.");
    }
    if (pdfBuffer.length === 0) throw new ValidationError("PDF attachment is empty.");
    if (pdfBuffer.length > MAX_ATTACHMENT_BYTES) {
      throw new ValidationError("Report is too large to email (max 8MB). Try narrowing the date range or download it instead.");
    }
    // %PDF- magic bytes
    if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new ValidationError("Attachment does not look like a valid PDF.");
    }

    const companyName = await getCompanyName();
    const now = new Date();

    const result = await sendEmail({
      to: body.to,
      subject: `${body.reportTitle} — ${companyName}`,
      react: ReportDeliveryEmail({
        companyName,
        reportTitle: body.reportTitle,
        requestedByName: user.name,
        dateLabel: format(now, "d MMMM yyyy"),
        timeLabel: format(now, "HH:mm"),
      }),
      attachments: [{ filename: body.filename, content: pdfBuffer }],
    });

    const { ipAddress, userAgent } = requestMeta(req);
    await writeAuditLog(prisma, {
      userId: user.id,
      userName: user.name,
      action: result.success ? "EMAIL_REPORT" : "EMAIL_REPORT_FAILED",
      entityType: "Report",
      newValue: { reportTitle: body.reportTitle, recipient: body.to, error: result.error },
      ipAddress,
      userAgent,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error || "Failed to send email." }, { status: 502 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return apiError(err);
  }
}
