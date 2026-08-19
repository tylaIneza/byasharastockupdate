import "server-only";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { renderEmailTemplate, type EmailTemplateKey, type TemplatePayloadMap } from "@/lib/emails/registry";
import type { NotificationType, Prisma } from "@prisma/client";

export async function getCompanyName(): Promise<string> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: "company_name" } });
  return setting?.value || process.env.COMPANY_NAME || "Your Company";
}

/** Admin + Manager users who opted in to receive stock notifications. */
export async function getNotificationRecipients() {
  return prisma.user.findMany({
    where: {
      isActive: true,
      receiveStockNotifications: true,
      role: { in: ["ADMIN", "MANAGER"] },
    },
    select: { id: true, name: true, email: true },
  });
}

export interface DispatchNotificationInput<K extends EmailTemplateKey> {
  type: NotificationType;
  subject: string;
  templateKey: K;
  payload: TemplatePayloadMap[K];
  stockTransactionId?: string;
  stockAdjustmentId?: string;
  productId?: string;
  recipients?: { email: string }[]; // override; defaults to Admin/Manager recipients
}

/**
 * Creates a NotificationRecord per recipient and attempts delivery.
 * Delivery failure is recorded, never thrown — the inventory transaction
 * this is called after has already committed and must not be affected.
 * The template key + payload are persisted so a failed send can be retried
 * later without needing the original call site's React tree.
 */
export async function dispatchNotification<K extends EmailTemplateKey>(
  input: DispatchNotificationInput<K>
) {
  const recipients = input.recipients ?? (await getNotificationRecipients());
  const react = renderEmailTemplate(input.templateKey, input.payload);

  const results = await Promise.all(
    recipients.map(async (recipient) => {
      const record = await prisma.notificationRecord.create({
        data: {
          type: input.type,
          recipientEmail: recipient.email,
          subject: input.subject,
          templateKey: input.templateKey,
          payload: input.payload as unknown as Prisma.InputJsonValue,
          status: "PENDING",
          stockTransactionId: input.stockTransactionId,
          stockAdjustmentId: input.stockAdjustmentId,
          productId: input.productId,
        },
      });

      const result = await sendEmail({
        to: recipient.email,
        subject: input.subject,
        react,
      });

      return prisma.notificationRecord.update({
        where: { id: record.id },
        data: {
          status: result.success ? "SENT" : "FAILED",
          error: result.error ?? null,
          attempts: { increment: 1 },
          sentAt: result.success ? new Date() : null,
        },
      });
    })
  );

  return results;
}

/** Re-sends a previously failed (or pending) notification using its stored template + payload. */
export async function retryNotification(id: string) {
  const record = await prisma.notificationRecord.findUniqueOrThrow({ where: { id } });

  const react = renderEmailTemplate(
    record.templateKey as EmailTemplateKey,
    record.payload as unknown as TemplatePayloadMap[EmailTemplateKey]
  );

  const result = await sendEmail({
    to: record.recipientEmail,
    subject: record.subject,
    react,
  });

  return prisma.notificationRecord.update({
    where: { id },
    data: {
      status: result.success ? "SENT" : "FAILED",
      error: result.error ?? null,
      attempts: { increment: 1 },
      sentAt: result.success ? new Date() : null,
    },
  });
}
