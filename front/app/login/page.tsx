"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, Leaf, Store } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorSummary, type FormErrorItem } from "@/components/ui/error-summary";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api";
import { sanitizeRedirectPath } from "@/lib/auth-redirect";
import { UI_COPY } from "@/lib/copy";

const DEMO_PARTNERS = [
  {
    name: "Altın Fırın",
    city: "Istanbul",
    email: "bakery@demo.lastcall.com.tr",
    accent: "text-[#F28B62]",
  },
  {
    name: "Karaköy Ev Yemekleri",
    city: "Istanbul",
    email: "kitchen@demo.lastcall.com.tr",
    accent: "text-[#8FBF70]",
  },
  {
    name: "Alsancak Baklava & Tatlı Evi",
    city: "Izmir",
    email: "patisserie@demo.lastcall.com.tr",
    accent: "text-[#F28B62]",
  },
  {
    name: "Anadolu Organik Pazar",
    city: "Ankara",
    email: "market@demo.lastcall.com.tr",
    accent: "text-[#8FBF70]",
  },
] as const;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrorItem[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("DemoPass123!");
    setErrors([]);
    setFieldErrors({});
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: FormErrorItem[] = [];

    if (!email.trim() || !email.includes("@")) {
      nextFieldErrors["login-email"] = "Enter a valid email address.";
      nextSummary.push({ fieldId: "login-email", message: "Enter a valid email address." });
    }
    if (!password) {
      nextFieldErrors["login-password"] = "Enter your password.";
      nextSummary.push({ fieldId: "login-password", message: "Enter your password." });
    }

    setFieldErrors(nextFieldErrors);
    setErrors(nextSummary);
    if (nextSummary.length > 0) return;

    setSubmitting(true);
    try {
      const signedIn = await login(email.trim(), password);
      const defaultTarget = signedIn.role === "PARTNER" ? "/partner" : "/dashboard";
      const safeTarget = sanitizeRedirectPath(nextPath, defaultTarget);
      router.push(safeTarget);
      router.refresh();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to sign in right now. Please check your credentials.";
      setErrors([{ message }]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#DCD9CC] bg-white shadow-sm lg:grid-cols-12">
        {/* Editorial Left Panel */}
        <div className="lg:col-span-5 bg-[#173F35] p-8 text-[#F8F6EF] flex flex-col justify-between">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#8FBF70] text-[#173F35]">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-6 font-display text-3xl text-white leading-tight">
              {UI_COPY.auth.loginTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#E7F2DF]/85">
              {UI_COPY.auth.loginSubtitle}
            </p>
          </div>

          <div className="mt-8 rounded-2xl bg-white/10 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8FBF70]">
              Demo Partner Kitchens (Turkey)
            </p>
            <p className="text-xs text-[#E7F2DF]/85">
              Quick-fill any seeded Turkish partner account (when demo seeding is enabled) or
              register your own customer / partner account:
            </p>
            <div className="grid grid-cols-1 gap-2">
              {DEMO_PARTNERS.map((partner) => (
                <button
                  key={partner.email}
                  type="button"
                  onClick={() => fillDemo(partner.email)}
                  className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-left text-xs font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8FBF70]"
                >
                  <Store className={`h-4 w-4 shrink-0 ${partner.accent}`} aria-hidden="true" />
                  <span className="min-w-0 truncate">
                    {partner.name} ({partner.city}) —{" "}
                    <span className="font-normal text-[#E7F2DF]/85">{partner.email}</span>
                  </span>
                </button>
              ))}
              <Link
                href="/register"
                className="mt-1 inline-flex items-center justify-between rounded-xl border border-[#8FBF70]/50 bg-[#8FBF70]/15 px-3 py-2 text-xs font-semibold text-[#E7F2DF] hover:bg-[#8FBF70]/25 transition-colors"
              >
                <span>Create your own Customer or Partner account</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Form Right Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
            <KeyRound className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
            <span>Secure HttpOnly Cookie Session</span>
          </div>

          <div className="mt-5">
            <ErrorSummary title="Sign-in failed" errors={errors} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-semibold text-[#202923]">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors["login-email"])}
                aria-describedby={fieldErrors["login-email"] ? "login-email-error" : undefined}
                placeholder="you@example.com.tr"
                className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
              />
              {fieldErrors["login-email"] ? (
                <p id="login-email-error" className="text-xs font-medium text-[#B91C1C]">
                  {fieldErrors["login-email"]}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-sm font-semibold text-[#202923]">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["login-password"])}
                  aria-describedby={
                    fieldErrors["login-password"] ? "login-password-error" : undefined
                  }
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-4 pr-12 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#4E5C53] hover:bg-[#EFECE1] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors["login-password"] ? (
                <p id="login-password-error" className="text-xs font-medium text-[#B91C1C]">
                  {fieldErrors["login-password"]}
                </p>
              ) : null}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[#4E5C53]">
            New to LastCall?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#173F35] underline underline-offset-4 hover:text-[#102D25]"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12">
          <div className="h-[460px] rounded-3xl bg-white border border-[#DCD9CC] animate-pulse" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
