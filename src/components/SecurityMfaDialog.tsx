"use client"

import * as React from "react"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type MfaStatus = {
  mfaEnabled: boolean
  mfaRequired: boolean
  recoveryCodesRemaining: number
}

type SetupPayload = {
  qrDataUrl: string
  manualSecret: string
  setupToken: string
}

export function SecurityMfaDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [loading, setLoading] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [status, setStatus] = React.useState<MfaStatus | null>(null)

  const [setupData, setSetupData] = React.useState<SetupPayload | null>(null)
  const [setupCode, setSetupCode] = React.useState("")
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[] | null>(null)
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)

  const [subView, setSubView] = React.useState<"overview" | "regenerate" | "disable">("overview")
  const [actionCode, setActionCode] = React.useState("")
  const [disablePassword, setDisablePassword] = React.useState("")

  const loadStatus = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/user/mfa")
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to load 2FA status")
      setStatus(data)
    } catch (err: any) {
      setError(err.message || "Failed to load 2FA status")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (open) {
      setSetupData(null)
      setSetupCode("")
      setRecoveryCodes(null)
      setSubView("overview")
      setActionCode("")
      setDisablePassword("")
      setNotice(null)
      setError(null)
      loadStatus()
    }
  }, [open, loadStatus])

  async function handleCopy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      setError("Failed to copy to clipboard.")
    }
  }

  async function handleStartSetup() {
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch("/api/user/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_setup" }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to initialize setup")
      setSetupData(data)
      setSetupCode("")
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmSetup(e: React.FormEvent) {
    e.preventDefault()
    if (!setupData) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/user/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_setup",
          setupToken: setupData.setupToken,
          code: setupCode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Verification failed")
      setRecoveryCodes(data.recoveryCodes || [])
      setSetupData(null)
      setSetupCode("")
      setNotice("Two-factor authentication has been enabled.")
      await loadStatus()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRegenerate(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/user/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "regenerate_recovery",
          code: actionCode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to regenerate codes")
      setRecoveryCodes(data.recoveryCodes || [])
      setSubView("overview")
      setActionCode("")
      setNotice("New recovery codes generated. Your previous codes are no longer valid.")
      await loadStatus()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/user/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disable",
          password: disablePassword,
          code: actionCode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to disable 2FA")
      setSubView("overview")
      setActionCode("")
      setDisablePassword("")
      setRecoveryCodes(null)
      setNotice("Two-factor authentication has been disabled.")
      await loadStatus()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <ShieldCheck className="size-5 text-[#3279E5]" />
            Security &amp; Two-Factor Authentication
          </DialogTitle>
          <DialogDescription>
            Protect your VELTO account with time-based codes from Google Authenticator, Microsoft Authenticator, or any TOTP app.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {loading && !status ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground gap-2 text-xs">
            <Loader2 className="size-4 animate-spin" />
            Loading security status...
          </div>
        ) : recoveryCodes ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              Save these 8 one-time recovery codes in a safe place. They will not be shown again and let you sign in if you lose your authenticator device.
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 font-mono text-xs">
              {recoveryCodes.map((c) => (
                <div
                  key={c}
                  className="rounded border bg-background px-2.5 py-1.5 text-center font-semibold tracking-wider"
                >
                  {c}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCopy(recoveryCodes.join("\n"), "recovery")}
                className="gap-1.5"
              >
                {copiedKey === "recovery" ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    Copy All Codes
                  </>
                )}
              </Button>
              <Button type="button" onClick={() => setRecoveryCodes(null)}>
                Done
              </Button>
            </div>
          </div>
        ) : setupData ? (
          <form onSubmit={handleConfirmSetup} className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                1. Scan this QR code with your Authenticator app
              </p>
              <div className="flex justify-center rounded-xl border bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={setupData.qrDataUrl}
                  alt="Authenticator QR Code"
                  width={180}
                  height={180}
                  className="size-44"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                Or enter this setup key manually:
              </p>
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                <code className="flex-1 break-all font-mono text-xs font-semibold">
                  {setupData.manualSecret}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => handleCopy(setupData.manualSecret, "secret")}
                  title="Copy secret key"
                >
                  {copiedKey === "secret" ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mfa-setup-code" className="text-xs font-medium">
                2. Enter the 6-digit code from your app
              </Label>
              <Input
                id="mfa-setup-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                className="h-10 text-center font-mono text-base tracking-[0.25em]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSetupData(null)
                  setError(null)
                }}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || setupCode.length !== 6}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  "Verify & Enable 2FA"
                )}
              </Button>
            </div>
          </form>
        ) : status?.mfaEnabled ? (
          subView === "regenerate" ? (
            <form onSubmit={handleRegenerate} className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Enter your current 6-digit authenticator code to generate 8 fresh recovery codes. Previous unused codes will be invalidated.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="regen-code" className="text-xs font-medium">
                  Authenticator Code
                </Label>
                <Input
                  id="regen-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={actionCode}
                  onChange={(e) => setActionCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  className="h-10 text-center font-mono text-base tracking-[0.25em]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSubView("overview")
                    setActionCode("")
                    setError(null)
                  }}
                >
                  Back
                </Button>
                <Button type="submit" disabled={submitting || actionCode.length !== 6}>
                  {submitting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                  Generate New Codes
                </Button>
              </div>
            </form>
          ) : subView === "disable" ? (
            <form onSubmit={handleDisable} className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Confirm your password and an authenticator (or recovery) code to disable two-factor authentication.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="disable-password" className="text-xs font-medium">
                  Current Password
                </Label>
                <Input
                  id="disable-password"
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  required
                  className="h-10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disable-code" className="text-xs font-medium">
                  6-Digit Code or Recovery Code
                </Label>
                <Input
                  id="disable-code"
                  type="text"
                  placeholder="000000 or XXXX-XXXX"
                  value={actionCode}
                  onChange={(e) => setActionCode(e.target.value)}
                  required
                  className="h-10 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSubView("overview")
                    setActionCode("")
                    setDisablePassword("")
                    setError(null)
                  }}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={submitting || !disablePassword || !actionCode.trim()}
                >
                  {submitting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                  Disable 2FA
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="size-4.5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Authenticator App Active
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {status.recoveryCodesRemaining} recovery code(s) remaining
                    </p>
                  </div>
                </div>
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                  Enabled
                </Badge>
              </div>

              {status.mfaRequired && (
                <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  <span>
                    2FA is required for your account by your Purchasing administrator and cannot be disabled.
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start gap-2"
                  onClick={() => {
                    setError(null)
                    setNotice(null)
                    setSubView("regenerate")
                  }}
                >
                  <RefreshCw className="size-4" />
                  Regenerate Recovery Codes
                </Button>

                {!status.mfaRequired && (
                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full justify-start gap-2"
                    onClick={() => {
                      setError(null)
                      setNotice(null)
                      setSubView("disable")
                    }}
                  >
                    <ShieldOff className="size-4" />
                    Disable Two-Factor Authentication
                  </Button>
                )}
              </div>
            </div>
          )
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <KeyRound className="size-4.5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    Two-Factor Authentication Off
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Add an extra security layer to your account
                  </p>
                </div>
              </div>
              <Badge variant="outline">Inactive</Badge>
            </div>

            <Button
              type="button"
              onClick={handleStartSetup}
              disabled={submitting}
              className="w-full h-10 bg-[#3279E5] text-white hover:bg-[#2766C9]"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Preparing QR Code...
                </>
              ) : (
                "Enable Two-Factor Authentication"
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
