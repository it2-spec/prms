"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Info,
  KeyRound,
  Loader2,
  Package,
  ShieldCheck,
  ShoppingCart,
  Users,
} from "lucide-react"

import "./login.css"
import {
  cancelMfaChallengeAction,
  completeForcedMfaSetupAction,
  loginAction,
  verifyMfaLoginAction,
} from "./actions"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/ui/theme-toggle"

const FEATURES = [
  { icon: FileText, label: "Purchase Request" },
  { icon: ShoppingCart, label: "Purchase Order" },
  { icon: Package, label: "Receiving" },
  { icon: Users, label: "Supplier Management" },
] as const

type LoginStep = "credentials" | "mfa_verify" | "mfa_setup" | "mfa_recovery"

export default function LoginForm({ msg }: { msg?: string }) {
  const [step, setStep] = useState<LoginStep>("credentials")
  const [mfaUsername, setMfaUsername] = useState("")
  const [qrDataUrl, setQrDataUrl] = useState("")
  const [manualSecret, setManualSecret] = useState("")
  const [mfaCode, setMfaCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [pendingRedirectUrl, setPendingRedirectUrl] = useState("/")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleCopy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      setError("Failed to copy to clipboard.")
    }
  }

  async function handleBackToCredentials() {
    setError(null)
    setMfaCode("")
    setUseRecovery(false)
    setQrDataUrl("")
    setManualSecret("")
    setStep("credentials")
    await cancelMfaChallengeAction()
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (loading) return

    setError(null)
    setLoading(true)

    const formData = new FormData(e.currentTarget)
    const result = await loginAction(formData)

    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else if (result.mfaStep === "verify") {
      setMfaUsername(result.username || "")
      setMfaCode("")
      setUseRecovery(false)
      setStep("mfa_verify")
      setLoading(false)
    } else if (result.mfaStep === "setup") {
      setMfaUsername(result.username || "")
      setQrDataUrl(result.qrDataUrl || "")
      setManualSecret(result.manualSecret || "")
      setMfaCode("")
      setStep("mfa_setup")
      setLoading(false)
    } else if (result.success && result.redirectUrl) {
      window.location.href = result.redirectUrl
    } else {
      setLoading(false)
    }
  }

  async function handleVerifyMfa(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (loading) return

    setError(null)
    setLoading(true)

    const formData = new FormData()
    formData.set("code", mfaCode)
    formData.set("useRecovery", useRecovery ? "true" : "false")

    const result = await verifyMfaLoginAction(formData)

    if (result.error) {
      setError(result.error)
      setLoading(false)
      if (result.expired) {
        setStep("credentials")
      }
    } else if (result.success && result.redirectUrl) {
      window.location.href = result.redirectUrl
    } else {
      setLoading(false)
    }
  }

  async function handleCompleteForcedSetup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (loading) return

    setError(null)
    setLoading(true)

    const formData = new FormData()
    formData.set("code", mfaCode)

    const result = await completeForcedMfaSetupAction(formData)

    if (result.error) {
      setError(result.error)
      setLoading(false)
      if (result.expired) {
        setStep("credentials")
      }
    } else if (result.success && result.recoveryCodes && result.redirectUrl) {
      setRecoveryCodes(result.recoveryCodes)
      setPendingRedirectUrl(result.redirectUrl)
      setStep("mfa_recovery")
      setLoading(false)
    } else {
      setLoading(false)
    }
  }

  const cardHeading =
    step === "mfa_verify"
      ? "Two-Factor Verification"
      : step === "mfa_setup"
      ? "Set Up Authenticator"
      : step === "mfa_recovery"
      ? "Save Your Recovery Codes"
      : "Sign in to VELTO"

  const cardDescription =
    step === "mfa_verify"
      ? useRecovery
        ? `Enter one of the 8-character recovery codes for @${mfaUsername}.`
        : `Enter the 6-digit code from your authenticator app for @${mfaUsername}.`
      : step === "mfa_setup"
      ? "Your administrator requires two-factor authentication for this account."
      : step === "mfa_recovery"
      ? "Store these one-time codes safely before continuing to your dashboard."
      : "Use your company account to access the system."

  return (
    <div className="velto-login">
      {/* Decorative full-screen background assets */}
      <div className="velto-login-bg-layer" aria-hidden="true">
        <div className="velto-login-bg-light" />
        <div className="velto-login-bg-dark" />
        <div className="velto-login-overlay" />
      </div>

      {/* Header */}
      <header className="velto-login-header">
        <div className="velto-login-header-inner">
          <Link href="/login" className="hero-in velto-login-header-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/velto-sidebar-logo-light.png"
              alt="VELTO"
              width={36}
              height={36}
              className="velto-login-logo-light size-9 rounded-lg"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/velto-sidebar-logo-dark.png"
              alt="VELTO"
              width={36}
              height={36}
              className="velto-login-logo-dark size-9 rounded-lg"
            />
            <span className="velto-login-header-brand-text velto-login-heading-font">
              VELTO
            </span>
          </Link>

          <div className="hero-in velto-login-header-right">
            <span className="velto-login-header-desc">
              Procurement &amp; Receiving Management System
            </span>
            <ThemeToggle compact className="velto-login-theme-toggle" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="velto-login-main">
        <div className="velto-login-container">
          {/* Left Column — Brand Introduction */}
          <section className="velto-login-intro">
            <div className="hero-in velto-login-pill">
              <span className="velto-login-pill-dot" />
              VELTO Procurement &amp; Logistics
            </div>

            <h1 className="hero-in velto-login-h1 velto-login-heading-font">
              Manage procurement &amp; logistics{" "}
              <span className="velto-login-h1-accent">seamlessly.</span>
            </h1>

            <p className="hero-in velto-login-lead">
              One unified platform to manage Purchase Requests, Purchase Orders,
              goods receiving, and supplier workflows efficiently and
              transparently.
            </p>

            <div className="hero-in velto-login-features">
              {FEATURES.map(({ icon: Icon, label }) => (
                <div key={label} className="velto-login-feature-item">
                  <div className="velto-login-feature-icon">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <span className="velto-login-feature-label">{label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Right Column — Mobile Logo + shadcn/ui Login Card */}
          <div className="velto-login-form-col">
            <div className="velto-login-card-wrap">
              {/* Mobile Brandmark above Card */}
              <div className="hero-in velto-login-mobile-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/velto-sidebar-logo-light.png"
                  alt="VELTO"
                  width={40}
                  height={40}
                  className="velto-login-logo-light size-10 rounded-xl"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/velto-sidebar-logo-dark.png"
                  alt="VELTO"
                  width={40}
                  height={40}
                  className="velto-login-logo-dark size-10 rounded-xl"
                />
                <span className="velto-login-mobile-brand-text velto-login-heading-font">
                  VELTO
                </span>
              </div>

              {/* Login Card */}
              <Card className="hero-in velto-login-card ring-0">
                <CardHeader className="velto-login-card-header">
                  <CardTitle className="velto-login-heading-font flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
                    {step !== "credentials" && (
                      <ShieldCheck
                        className="size-5 shrink-0 text-[#3279E5]"
                        aria-hidden="true"
                      />
                    )}
                    {cardHeading}
                  </CardTitle>
                  <CardDescription className="text-sm text-muted-foreground">
                    {cardDescription}
                  </CardDescription>
                </CardHeader>

                <CardContent className="velto-login-card-content">
                  {/* Status Alerts */}
                  <AnimatePresence>
                    {error && (
                      <motion.div
                        key={error}
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className="velto-login-alert velto-login-alert-error"
                      >
                        <AlertCircle
                          className="mt-0.5 size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{error}</span>
                      </motion.div>
                    )}

                    {step === "credentials" && !error && msg === "logout" && (
                      <motion.div
                        key="logout"
                        role="status"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className="velto-login-alert velto-login-alert-success"
                      >
                        <CheckCircle2
                          className="mt-0.5 size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>You have signed out safely.</span>
                      </motion.div>
                    )}

                    {step === "credentials" &&
                      !error &&
                      msg === "session_expired" && (
                        <motion.div
                          key="session_expired"
                          role="status"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="velto-login-alert velto-login-alert-warning"
                        >
                          <Info
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Your session has expired. Please sign in again.
                          </span>
                        </motion.div>
                      )}
                  </AnimatePresence>

                  {/* Step 1: Credentials */}
                  {step === "credentials" && (
                    <form
                      className="velto-login-form"
                      onSubmit={handleSubmit}
                      onChange={() => {
                        if (error) setError(null)
                      }}
                    >
                      <div className="velto-login-field">
                        <Label htmlFor="username" className="velto-login-label">
                          Username
                        </Label>

                        <Input
                          id="username"
                          name="username"
                          type="text"
                          placeholder="Enter your username"
                          autoComplete="username"
                          autoFocus
                          required
                          disabled={loading}
                          aria-invalid={Boolean(error)}
                          className="velto-login-input bg-background"
                        />
                      </div>

                      <div className="velto-login-field">
                        <Label htmlFor="password" className="velto-login-label">
                          Password
                        </Label>

                        <div className="velto-login-input-wrap">
                          <Input
                            id="password"
                            name="password"
                            type={showPassword ? "text" : "password"}
                            placeholder="Enter your password"
                            autoComplete="current-password"
                            required
                            disabled={loading}
                            aria-invalid={Boolean(error)}
                            className="velto-login-input velto-login-input-password bg-background"
                          />

                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="velto-login-eye-btn"
                            aria-label={
                              showPassword ? "Hide password" : "Show password"
                            }
                            aria-pressed={showPassword}
                            disabled={loading}
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              <motion.span
                                key={showPassword ? "hide" : "show"}
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                transition={{ duration: 0.12 }}
                                className="flex"
                              >
                                {showPassword ? (
                                  <EyeOff
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Eye className="size-4" aria-hidden="true" />
                                )}
                              </motion.span>
                            </AnimatePresence>
                          </button>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        disabled={loading}
                        className="velto-login-submit"
                      >
                        {loading ? (
                          <>
                            <Loader2
                              className="mr-2 size-4 animate-spin"
                              aria-hidden="true"
                            />
                            Signing in...
                          </>
                        ) : (
                          "Sign in"
                        )}
                      </Button>
                    </form>
                  )}

                  {/* Step 2A: Verify 6-digit TOTP or Recovery Code */}
                  {step === "mfa_verify" && (
                    <form className="velto-login-form" onSubmit={handleVerifyMfa}>
                      <div className="velto-login-field">
                        <Label htmlFor="mfa-code" className="velto-login-label">
                          {useRecovery ? "Recovery Code" : "Authentication Code"}
                        </Label>

                        <Input
                          id="mfa-code"
                          name="code"
                          type="text"
                          inputMode={useRecovery ? "text" : "numeric"}
                          autoComplete="one-time-code"
                          placeholder={useRecovery ? "XXXX-XXXX" : "000000"}
                          maxLength={useRecovery ? 12 : 6}
                          value={mfaCode}
                          onChange={(e) => {
                            if (error) setError(null)
                            setMfaCode(
                              useRecovery
                                ? e.target.value.toUpperCase()
                                : e.target.value.replace(/\D/g, "").slice(0, 6)
                            )
                          }}
                          autoFocus
                          required
                          disabled={loading}
                          className="velto-login-input bg-background text-center font-mono tracking-[0.2em]"
                        />
                      </div>

                      <Button
                        type="submit"
                        disabled={
                          loading ||
                          (useRecovery
                            ? mfaCode.trim().length < 8
                            : mfaCode.length !== 6)
                        }
                        className="velto-login-submit"
                      >
                        {loading ? (
                          <>
                            <Loader2
                              className="mr-2 size-4 animate-spin"
                              aria-hidden="true"
                            />
                            Verifying...
                          </>
                        ) : (
                          "Verify & Sign in"
                        )}
                      </Button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={handleBackToCredentials}
                          disabled={loading}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <ArrowLeft className="size-3.5" />
                          Back to Sign in
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setUseRecovery((v) => !v)
                            setMfaCode("")
                            setError(null)
                          }}
                          disabled={loading}
                          className="inline-flex items-center gap-1 font-medium text-[#3279E5] hover:underline cursor-pointer"
                        >
                          <KeyRound className="size-3.5" />
                          {useRecovery
                            ? "Use authenticator app"
                            : "Use a recovery code"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Step 2B: Forced First-Time Authenticator Setup */}
                  {step === "mfa_setup" && (
                    <form
                      className="velto-login-form"
                      onSubmit={handleCompleteForcedSetup}
                    >
                      <div className="velto-login-qr-box">
                        {qrDataUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={qrDataUrl}
                            alt="Authenticator QR Code"
                            width={168}
                            height={168}
                            className="size-42"
                          />
                        )}
                      </div>

                      <div className="velto-login-field">
                        <span className="text-xs text-muted-foreground">
                          Scan the QR code in Google/Microsoft Authenticator, or copy key:
                        </span>
                        <div className="velto-login-secret-box">
                          <code className="flex-1 break-all font-mono text-xs font-semibold text-foreground">
                            {manualSecret}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(manualSecret, "secret")}
                            className="text-muted-foreground hover:text-foreground cursor-pointer p-1"
                            title="Copy setup key"
                          >
                            {copiedKey === "secret" ? (
                              <Check className="size-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="velto-login-field">
                        <Label
                          htmlFor="mfa-setup-input"
                          className="velto-login-label"
                        >
                          6-Digit Verification Code
                        </Label>
                        <Input
                          id="mfa-setup-input"
                          name="code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="000000"
                          maxLength={6}
                          value={mfaCode}
                          onChange={(e) => {
                            if (error) setError(null)
                            setMfaCode(
                              e.target.value.replace(/\D/g, "").slice(0, 6)
                            )
                          }}
                          autoFocus
                          required
                          disabled={loading}
                          className="velto-login-input bg-background text-center font-mono tracking-[0.2em]"
                        />
                      </div>

                      <Button
                        type="submit"
                        disabled={loading || mfaCode.length !== 6}
                        className="velto-login-submit"
                      >
                        {loading ? (
                          <>
                            <Loader2
                              className="mr-2 size-4 animate-spin"
                              aria-hidden="true"
                            />
                            Enabling 2FA...
                          </>
                        ) : (
                          "Verify & Enable 2FA"
                        )}
                      </Button>

                      <div className="text-center text-xs">
                        <button
                          type="button"
                          onClick={handleBackToCredentials}
                          disabled={loading}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <ArrowLeft className="size-3.5" />
                          Cancel &amp; Back to Sign in
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Step 3: Show 8 Recovery Codes after forced setup */}
                  {step === "mfa_recovery" && (
                    <div className="velto-login-form">
                      <div className="velto-login-recovery-grid">
                        {recoveryCodes.map((code) => (
                          <div key={code} className="velto-login-recovery-item">
                            {code}
                          </div>
                        ))}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          handleCopy(recoveryCodes.join("\n"), "recovery")
                        }
                        className="w-full h-10 gap-2"
                      >
                        {copiedKey === "recovery" ? (
                          <>
                            <Check className="size-4 text-emerald-600" />
                            Copied All Codes
                          </>
                        ) : (
                          <>
                            <Copy className="size-4" />
                            Copy All Codes
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        onClick={() => {
                          window.location.href = pendingRedirectUrl
                        }}
                        className="velto-login-submit"
                      >
                        Continue to Dashboard
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="velto-login-footer">
        <div className="velto-login-footer-inner">
          <p>
            &copy; {new Date().getFullYear()} VELTO. Procurement &amp; Receiving
            Management System.
          </p>
          <p className="velto-login-footer-right">
            Integrated Procurement &amp; Logistics System.
          </p>
        </div>
      </footer>
    </div>
  )
}
