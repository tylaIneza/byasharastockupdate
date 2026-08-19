import "server-only";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { getCompanyName } from "@/lib/notifications";
import OtpEmail from "@/lib/emails/OtpEmail";

const OTP_TTL_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 30;
const MAX_ATTEMPTS = 5;

function generateCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export type SendOtpResult =
  | { status: "sent" }
  | { status: "cooldown"; retryAfterSeconds: number }
  | { status: "failed"; error: string };

/**
 * Generates and emails a new OTP, unless one was already sent very
 * recently (cooldown) — prevents a user (or an attacker) from hammering the
 * resend button.
 */
export async function sendLoginOtp(userId: string, email: string): Promise<SendOtpResult> {
  const recent = await prisma.otpCode.findFirst({
    where: { userId, purpose: "LOGIN", consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (recent) {
    const ageSeconds = (Date.now() - recent.createdAt.getTime()) / 1000;
    if (ageSeconds < RESEND_COOLDOWN_SECONDS) {
      return { status: "cooldown", retryAfterSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - ageSeconds) };
    }
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
  const companyName = await getCompanyName();

  const result = await sendEmail({
    to: email,
    subject: `${code} is your ${companyName} verification code`,
    react: OtpEmail({ companyName, code, expiresInMinutes: OTP_TTL_MINUTES }),
  });

  if (!result.success) {
    return { status: "failed", error: result.error || "Failed to send verification email." };
  }

  await prisma.otpCode.create({
    data: { userId, purpose: "LOGIN", code, expiresAt },
  });

  return { status: "sent" };
}

export type VerifyOtpResult = "valid" | "invalid" | "expired" | "locked" | "not_found";

export async function verifyLoginOtp(userId: string, submittedCode: string): Promise<VerifyOtpResult> {
  const record = await prisma.otpCode.findFirst({
    where: { userId, purpose: "LOGIN", consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!record) return "not_found";
  if (record.attempts >= MAX_ATTEMPTS) return "locked";
  if (record.expiresAt.getTime() < Date.now()) return "expired";

  if (record.code !== submittedCode.trim()) {
    await prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    return "invalid";
  }

  await prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });
  return "valid";
}
