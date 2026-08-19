"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Boxes, Mail, Lock, ArrowRight, ArrowLeft, KeyRound } from "lucide-react";

const RESEND_COOLDOWN_SECONDS = 30;
const OTP_LENGTH = 6;

const OTP_ERROR_MESSAGES: Record<string, string> = {
  otp_invalid: "That code isn't right. Please try again.",
  otp_expired: "That code has expired. Send a new one.",
  otp_locked: "Too many incorrect attempts. Send a new code to try again.",
  otp_send_failed: "Couldn't send your verification email right now. Please try again shortly.",
};

function OtpDigitInputs({
  digits,
  onChange,
  disabled,
}: {
  digits: string[];
  onChange: (digits: string[]) => void;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  function setDigit(index: number, raw: string) {
    const value = raw.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = value;
    onChange(next);
    if (value && index < OTP_LENGTH - 1) refs.current[index + 1]?.focus();
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
      const next = [...digits];
      next[index - 1] = "";
      onChange(next);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] || "");
    onChange(next);
    refs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  }

  return (
    <div className="grid grid-cols-6 gap-2">
      {digits.map((d, i) => (
        <div key={i} className="neu-raised bg-[#e9edf4] rounded-xl aspect-square">
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            disabled={disabled}
            autoFocus={i === 0}
            value={d}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            className="w-full h-full bg-transparent text-center text-xl font-semibold text-slate-700 focus:outline-none rounded-xl"
          />
        </div>
      ))}
    </div>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const otp = otpDigits.join("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);

    if (!res?.error) {
      router.push(callbackUrl);
      router.refresh();
      return;
    }

    if (res.code === "otp_required") {
      setStep("otp");
      setCooldown(RESEND_COOLDOWN_SECONDS);
      return;
    }
    if (res.code === "otp_send_failed") {
      setError(OTP_ERROR_MESSAGES.otp_send_failed);
      return;
    }
    setError("Invalid email or password.");
  }

  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn("credentials", { email, password, otp, redirect: false });
    setLoading(false);

    if (!res?.error) {
      router.push(callbackUrl);
      router.refresh();
      return;
    }

    setError(res.code && OTP_ERROR_MESSAGES[res.code] ? OTP_ERROR_MESSAGES[res.code] : "Something went wrong. Please try again.");
    setOtpDigits(Array(OTP_LENGTH).fill(""));
  }

  async function handleResend() {
    if (cooldown > 0) return;
    setError(null);
    setLoading(true);
    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);
    if (res?.code === "otp_required") {
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
    } else if (res?.code === "otp_send_failed") {
      setError(OTP_ERROR_MESSAGES.otp_send_failed);
    }
  }

  function backToCredentials() {
    setStep("credentials");
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    setError(null);
  }

  return (
    <div className="login-neu min-h-screen flex items-center justify-center px-4 py-10">
      <div className="relative aspect-square w-[94vw] max-w-[560px]">
        <div className="neu-raised absolute inset-0 rounded-full bg-[#e9edf4]" />
        <div className="relative h-full w-full flex items-center justify-center">
          <div className="w-full max-w-[360px] flex flex-col items-center px-4">
            {step === "otp" ? (
              <button
                onClick={backToCredentials}
                className="self-start flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 mb-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : null}

            <div className="neu-raised bg-[#e9edf4] h-12 w-12 rounded-2xl flex items-center justify-center mb-4">
              {step === "otp" ? (
                <KeyRound className="h-5 w-5 text-indigo-600" strokeWidth={2.25} />
              ) : (
                <Boxes className="h-5 w-5 text-indigo-600" strokeWidth={2.25} />
              )}
            </div>

            {step === "credentials" ? (
              <>
                <h1 className="text-3xl font-extrabold text-slate-700 tracking-tight">Login</h1>
                <p className="text-sm text-slate-400 mt-1 mb-7">Sign in to your account</p>

                <form onSubmit={handleCredentialsSubmit} className="w-full space-y-4">
                  <div className="neu-inset bg-[#e9edf4] rounded-full flex items-center gap-3 px-5 py-3.5">
                    <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                    <input
                      type="email"
                      required
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>

                  <div className="neu-inset bg-[#e9edf4] rounded-full flex items-center gap-3 px-5 py-3.5">
                    <Lock className="h-4 w-4 text-slate-400 shrink-0" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>

                  {error ? (
                    <p className="neu-inset bg-rose-50 rounded-2xl px-4 py-2.5 text-sm text-rose-600 text-center">{error}</p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={loading}
                    className="neu-raised w-full rounded-full px-5 py-3.5 text-sm font-semibold text-white bg-indigo-600 flex items-center justify-center gap-1.5 disabled:opacity-60 hover:bg-indigo-700 transition-colors"
                  >
                    {loading ? (
                      "Signing in..."
                    ) : (
                      <>
                        Sign In <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="text-xs text-slate-400 text-center mt-6">
                  Access is provisioned by your administrator.
                </p>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-extrabold text-slate-700 tracking-tight text-center">Verify Your OTP</h1>
                <p className="text-sm text-slate-400 mt-1 text-center">We&apos;ve sent a 6-digit verification code to</p>
                <p className="text-sm font-semibold text-slate-700 mb-7 text-center break-all">{email}</p>

                <form onSubmit={handleOtpSubmit} className="w-full space-y-4">
                  <OtpDigitInputs digits={otpDigits} onChange={setOtpDigits} disabled={loading} />

                  {error ? (
                    <p className="neu-inset bg-rose-50 rounded-2xl px-4 py-2.5 text-sm text-rose-600 text-center">{error}</p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={loading || otp.length < OTP_LENGTH}
                    className="neu-raised w-full rounded-full px-5 py-3.5 text-sm font-semibold text-white bg-indigo-600 flex items-center justify-center gap-1.5 disabled:opacity-60 hover:bg-indigo-700 transition-colors"
                  >
                    {loading ? "Verifying..." : "Verify OTP"}
                  </button>
                </form>

                <button
                  onClick={handleResend}
                  disabled={cooldown > 0 || loading}
                  className="text-sm text-indigo-600 hover:text-indigo-700 disabled:text-slate-300 font-semibold mt-5"
                >
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
