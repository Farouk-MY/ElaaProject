"use client";

import { Eye, EyeOff, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorSummary, type FormErrorItem } from "@/components/ui/error-summary";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api";
import { UI_COPY } from "@/lib/copy";
import type { UserRole } from "@/lib/types";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoleParam = searchParams.get("role")?.toUpperCase();
  const { register } = useAuth();

  const [role, setRole] = useState<UserRole>(
    initialRoleParam === "PARTNER" ? "PARTNER" : "CUSTOMER",
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Partner business profile fields
  const [businessName, setBusinessName] = useState("");
  const [businessCity, setBusinessCity] = useState("Tunis");
  const [businessAddress, setBusinessAddress] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [businessImageUrl, setBusinessImageUrl] = useState("");

  const [errors, setErrors] = useState<FormErrorItem[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: FormErrorItem[] = [];

    const addErr = (fieldId: string, message: string) => {
      nextFieldErrors[fieldId] = message;
      nextSummary.push({ fieldId, message });
    };

    if (firstName.trim().length < 2) addErr("reg-first-name", "First name must be at least 2 characters.");
    if (lastName.trim().length < 2) addErr("reg-last-name", "Last name must be at least 2 characters.");
    if (!email.trim() || !email.includes("@")) {
      addErr("reg-email", "Enter a valid email address.");
    }
    if (password.length < 8) {
      addErr("reg-password", "Password must be at least 8 characters long.");
    }
    if (password !== confirmPassword) {
      addErr("reg-confirm-password", "Passwords do not match.");
    }

    if (role === "PARTNER") {
      if (businessName.trim().length < 2) {
        addErr("biz-name", "Business name must be at least 2 characters.");
      }
      if (businessCity.trim().length < 2) {
        addErr("biz-city", "City is required.");
      }
      if (businessAddress.trim().length < 5) {
        addErr("biz-address", "Street address must be at least 5 characters.");
      }
      if (businessPhone.trim().length < 6) {
        addErr("biz-phone", "Business phone number must be at least 6 characters.");
      }
      if (businessDescription.trim().length < 10) {
        addErr("biz-description", "Business description must be at least 10 characters.");
      }
      if (businessImageUrl.trim() && !/^https?:\/\/.+/i.test(businessImageUrl.trim())) {
        addErr("biz-image", "Business image URL must start with http:// or https://");
      }
    }

    setFieldErrors(nextFieldErrors);
    setErrors(nextSummary);
    if (nextSummary.length > 0) return;

    setSubmitting(true);
    try {
      const created = await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        role,
        ...(role === "PARTNER"
          ? {
              business: {
                name: businessName.trim(),
                city: businessCity.trim(),
                address: businessAddress.trim(),
                phone: businessPhone.trim(),
                description: businessDescription.trim(),
                imageUrl: businessImageUrl.trim() || undefined,
              },
            }
          : {}),
      });

      router.push(created.role === "PARTNER" ? "/partner" : "/dashboard");
      router.refresh();
    } catch (err) {
      const details =
        err instanceof ApiError && err.details.length > 0
          ? err.details
          : [err instanceof Error ? err.message : "Registration failed."];
      setErrors(details.map((message) => ({ message })));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-[#DCD9CC] bg-white p-6 sm:p-10 shadow-sm space-y-6">
        <div>
          <h1 className="font-display text-3xl text-[#173F35]">{UI_COPY.auth.registerTitle}</h1>
          <p className="mt-1.5 text-sm text-[#4E5C53]">{UI_COPY.auth.registerSubtitle}</p>
        </div>

        {/* Role Selector */}
        <div
          role="group"
          aria-label="Choose account type"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            aria-pressed={role === "CUSTOMER"}
            onClick={() => {
              setRole("CUSTOMER");
              setErrors([]);
              setFieldErrors({});
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35] ${
              role === "CUSTOMER"
                ? "border-[#173F35] bg-[#E7F2DF]/60"
                : "border-[#DCD9CC] bg-[#F8F6EF] hover:border-[#173F35]/50"
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                role === "CUSTOMER" ? "bg-[#173F35] text-white" : "bg-white text-[#173F35]"
              }`}
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-sm text-[#202923]">Customer Account</p>
              <p className="mt-0.5 text-xs text-[#4E5C53]">{UI_COPY.auth.customerRoleLabel}</p>
            </div>
          </button>

          <button
            type="button"
            aria-pressed={role === "PARTNER"}
            onClick={() => {
              setRole("PARTNER");
              setErrors([]);
              setFieldErrors({});
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35] ${
              role === "PARTNER"
                ? "border-[#173F35] bg-[#E7F2DF]/60"
                : "border-[#DCD9CC] bg-[#F8F6EF] hover:border-[#173F35]/50"
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                role === "PARTNER" ? "bg-[#173F35] text-white" : "bg-white text-[#173F35]"
              }`}
            >
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-sm text-[#202923]">Partner Business</p>
              <p className="mt-0.5 text-xs text-[#4E5C53]">{UI_COPY.auth.partnerRoleLabel}</p>
            </div>
          </button>
        </div>

        <ErrorSummary title="Please fix the highlighted fields" errors={errors} />

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Personal Information */}
          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-[#173F35]">
              Account Details
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-first-name" className="block text-sm font-semibold text-[#202923]">
                  First name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="reg-first-name"
                  type="text"
                  autoComplete="given-name"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["reg-first-name"])}
                  aria-describedby={fieldErrors["reg-first-name"] ? "reg-first-name-err" : undefined}
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["reg-first-name"] ? (
                  <p id="reg-first-name-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["reg-first-name"]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-last-name" className="block text-sm font-semibold text-[#202923]">
                  Last name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="reg-last-name"
                  type="text"
                  autoComplete="family-name"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["reg-last-name"])}
                  aria-describedby={fieldErrors["reg-last-name"] ? "reg-last-name-err" : undefined}
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["reg-last-name"] ? (
                  <p id="reg-last-name-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["reg-last-name"]}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-sm font-semibold text-[#202923]">
                  Email address <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["reg-email"])}
                  aria-describedby={fieldErrors["reg-email"] ? "reg-email-err" : undefined}
                  placeholder="name@example.tn"
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["reg-email"] ? (
                  <p id="reg-email-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["reg-email"]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#202923]">
                  Phone <span className="text-xs font-normal text-[#4E5C53]">(optional)</span>
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+216 22 000 000"
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-sm font-semibold text-[#202923]">
                  Password <span className="text-[#B91C1C]">*</span>
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={Boolean(fieldErrors["reg-password"])}
                    aria-describedby={fieldErrors["reg-password"] ? "reg-password-err" : undefined}
                    placeholder="Minimum 8 characters"
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-4 pr-11 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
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
                {fieldErrors["reg-password"] ? (
                  <p id="reg-password-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["reg-password"]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-sm font-semibold text-[#202923]"
                >
                  Confirm password <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["reg-confirm-password"])}
                  aria-describedby={
                    fieldErrors["reg-confirm-password"] ? "reg-confirm-password-err" : undefined
                  }
                  placeholder="Repeat password"
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["reg-confirm-password"] ? (
                  <p id="reg-confirm-password-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["reg-confirm-password"]}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          {/* Partner Business Profile Section */}
          {role === "PARTNER" ? (
            <fieldset className="space-y-4 border-t border-[#EFECE1] pt-6">
              <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C84B20]">
                Business Profile Information
              </legend>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="biz-name" className="block text-sm font-semibold text-[#202923]">
                    Business name <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="biz-name"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors["biz-name"])}
                    aria-describedby={fieldErrors["biz-name"] ? "biz-name-err" : undefined}
                    placeholder="e.g. Boulangerie El Hana"
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                  {fieldErrors["biz-name"] ? (
                    <p id="biz-name-err" className="text-xs font-medium text-[#B91C1C]">
                      {fieldErrors["biz-name"]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="biz-city" className="block text-sm font-semibold text-[#202923]">
                    City <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="biz-city"
                    type="text"
                    required
                    value={businessCity}
                    onChange={(e) => setBusinessCity(e.target.value)}
                    aria-invalid={Boolean(fieldErrors["biz-city"])}
                    aria-describedby={fieldErrors["biz-city"] ? "biz-city-err" : undefined}
                    placeholder="Tunis, Sousse, Sfax..."
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                  {fieldErrors["biz-city"] ? (
                    <p id="biz-city-err" className="text-xs font-medium text-[#B91C1C]">
                      {fieldErrors["biz-city"]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="biz-address" className="block text-sm font-semibold text-[#202923]">
                    Pickup street address <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="biz-address"
                    type="text"
                    required
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    aria-invalid={Boolean(fieldErrors["biz-address"])}
                    aria-describedby={fieldErrors["biz-address"] ? "biz-address-err" : undefined}
                    placeholder="14 Avenue Habib Bourguiba, La Marsa"
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                  {fieldErrors["biz-address"] ? (
                    <p id="biz-address-err" className="text-xs font-medium text-[#B91C1C]">
                      {fieldErrors["biz-address"]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="biz-phone" className="block text-sm font-semibold text-[#202923]">
                    Business phone <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="biz-phone"
                    type="tel"
                    required
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    aria-invalid={Boolean(fieldErrors["biz-phone"])}
                    aria-describedby={fieldErrors["biz-phone"] ? "biz-phone-err" : undefined}
                    placeholder="+216 71 000 000"
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                  {fieldErrors["biz-phone"] ? (
                    <p id="biz-phone-err" className="text-xs font-medium text-[#B91C1C]">
                      {fieldErrors["biz-phone"]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="biz-description"
                  className="block text-sm font-semibold text-[#202923]"
                >
                  Short business description <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  id="biz-description"
                  rows={3}
                  required
                  value={businessDescription}
                  onChange={(e) => setBusinessDescription(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["biz-description"])}
                  aria-describedby={
                    fieldErrors["biz-description"] ? "biz-description-err" : undefined
                  }
                  placeholder="Tell customers about your bakery, café, restaurant, or market and what fresh items you typically offer."
                  className="w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] p-3.5 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["biz-description"] ? (
                  <p id="biz-description-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["biz-description"]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="biz-image" className="block text-sm font-semibold text-[#202923]">
                  Storefront photo URL{" "}
                  <span className="text-xs font-normal text-[#4E5C53]">(optional)</span>
                </label>
                <input
                  id="biz-image"
                  type="url"
                  value={businessImageUrl}
                  onChange={(e) => setBusinessImageUrl(e.target.value)}
                  aria-invalid={Boolean(fieldErrors["biz-image"])}
                  aria-describedby={fieldErrors["biz-image"] ? "biz-image-err" : undefined}
                  placeholder="https://images.unsplash.com/..."
                  className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                />
                {fieldErrors["biz-image"] ? (
                  <p id="biz-image-err" className="text-xs font-medium text-[#B91C1C]">
                    {fieldErrors["biz-image"]}
                  </p>
                ) : null}
              </div>
            </fieldset>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting
              ? "Creating account..."
              : role === "PARTNER"
                ? "Create Partner Business Account"
                : "Create Customer Account"}
          </Button>
        </form>

        <p className="text-center text-sm text-[#4E5C53]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#173F35] underline underline-offset-4 hover:text-[#102D25]"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-10">
          <div className="h-[580px] rounded-3xl bg-white border border-[#DCD9CC] animate-pulse" />
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
