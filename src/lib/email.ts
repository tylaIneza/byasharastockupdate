import "server-only";
import { Resend } from "resend";
import type { ReactElement } from "react";

let resendClient: Resend | null = null;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  if (!resendClient) resendClient = new Resend(apiKey);
  return resendClient;
}

export interface SendEmailAttachment {
  filename: string;
  content: Buffer;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  react: ReactElement;
  attachments?: SendEmailAttachment[];
}

export interface SendEmailResult {
  success: boolean;
  error?: string;
}

/**
 * Sends a single email via Resend. Never throws — callers persist the
 * outcome to NotificationRecord and decide on retry, so an email failure
 * never rolls back an already-committed inventory transaction.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const client = getResendClient();
  if (!client) {
    return {
      success: false,
      error:
        "RESEND_API_KEY is not configured. Set it in your environment to enable email delivery.",
    };
  }

  const from = process.env.EMAIL_FROM || "Byashara Stock <onboarding@resend.dev>";

  try {
    const { error } = await client.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      react: input.react,
      attachments: input.attachments,
    });
    if (error) {
      return { success: false, error: error.message ?? String(error) };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
