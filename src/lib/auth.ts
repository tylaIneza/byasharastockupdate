import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sendLoginOtp, verifyLoginOtp } from "@/lib/otp";
import { authConfig } from "@/lib/auth.config";

// Thrown from authorize() when the password was correct but the account
// requires an email OTP that hasn't been provided yet. The client reads
// `code` off the signIn() result and switches to the OTP-entry screen.
class OtpRequiredSignin extends CredentialsSignin {
  code = "otp_required";
}
class OtpInvalidSignin extends CredentialsSignin {
  code = "otp_invalid";
}
class OtpExpiredSignin extends CredentialsSignin {
  code = "otp_expired";
}
class OtpLockedSignin extends CredentialsSignin {
  code = "otp_locked";
}
class OtpSendFailedSignin extends CredentialsSignin {
  code = "otp_send_failed";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        otp: { label: "OTP", type: "text" },
      },
      authorize: async (credentials) => {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;
        const otp = credentials?.otp as string | undefined;
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase().trim() },
        });
        if (!user || !user.isActive) return null;

        const valid = await bcrypt.compare(password, user.password);
        if (!valid) return null;

        if (user.otpEnabled) {
          if (!otp) {
            // Password verified — now trigger the email challenge and stop
            // here. The session is only created once the OTP step (a second
            // authorize() call, this time with `otp` set) succeeds.
            const result = await sendLoginOtp(user.id, user.email);
            if (result.status === "failed") throw new OtpSendFailedSignin();
            // "cooldown" means a still-valid code was already sent recently —
            // that's fine, the user just needs to check their email again.
            throw new OtpRequiredSignin();
          }

          const verdict = await verifyLoginOtp(user.id, otp);
          if (verdict === "expired") throw new OtpExpiredSignin();
          if (verdict === "locked") throw new OtpLockedSignin();
          if (verdict !== "valid") throw new OtpInvalidSignin();
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
});
