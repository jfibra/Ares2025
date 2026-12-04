"use client"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { Eye, EyeOff, LockKeyhole, Mail, TriangleAlert } from "lucide-react"
import { Input } from "@/components/ui/input"
import PortalFrame, {
  PortalCardHeading,
  PortalSubmit,
  portalFieldIconClass as fieldIconClass,
  portalInputClass as inputClass,
  portalLabelClass as labelClass,
} from "@/components/portal-frame"

const copy = {
  admin: {
    title: "Admin Portal",
    blurb: "Review registrations, manage team leaders and keep track of every agent for the Asian Real Estate Summit in Bangkok.",
    footnote: "Authorised team members only",
    hint: "Use your admin email and password.",
  },
  tl: {
    title: "Team Leader Portal",
    blurb: "See the agents on your team who registered for the Asian Real Estate Summit and confirm them.",
    footnote: "For registered team leaders",
    hint: "Use the email and password you registered with.",
  },
}

export default function PortalLogin({ variant }: { variant: "admin" | "tl" }) {
  const text = copy[variant]
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  // Bumped on every failed attempt so the card shakes again even for the same message.
  const [attempt, setAttempt] = useState(0)

  const fail = (message: string) => {
    setErrorMessage(message)
    setAttempt((n) => n + 1)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.success) {
        fail(result?.message || "Could not sign in. Please try again.")
        setSubmitting(false)
        return
      }
      // Keep the button in its loading state until the dashboard takes over.
      router.replace(result.role === "tl" ? "/tl" : result.role === "team" ? "/team" : "/admin")
      router.refresh()
    } catch {
      fail("Could not sign in. Please check your connection and try again.")
      setSubmitting(false)
    }
  }

  const trackCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState("CapsLock"))

  return (
    <PortalFrame
      title={text.title}
      blurb={text.blurb}
      footnote={text.footnote}
      shake={attempt}
      below={variant === "tl" ? "Not registered yet? Ask the admin for the team leader registration link." : null}
    >
      <PortalCardHeading icon={<LockKeyhole size={24} />} title="Sign in" hint={text.hint} />

      <form onSubmit={handleSubmit} className="space-y-5" noValidate={false}>
        <div>
          <label htmlFor="admin-email" className={labelClass}>
            Email
          </label>
          <div className="relative">
            <Mail size={18} className={fieldIconClass} />
            <Input
              id="admin-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              aria-invalid={errorMessage ? true : undefined}
              className={`${inputClass} pr-4`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="admin-password" className={labelClass}>
            Password
          </label>
          <div className="relative">
            <LockKeyhole size={18} className={fieldIconClass} />
            <Input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={trackCapsLock}
              onKeyUp={trackCapsLock}
              onBlur={() => setCapsLock(false)}
              required
              aria-invalid={errorMessage ? true : undefined}
              aria-describedby={capsLock ? "admin-caps-lock" : undefined}
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#7a6a4a] transition-colors hover:bg-[#fdf3d7] hover:text-[#6b4a12]"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <AnimatePresence>
            {capsLock ? (
              <motion.p
                id="admin-caps-lock"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-1.5 overflow-hidden pt-2 text-xs font-medium text-[#8a5a00]"
              >
                <TriangleAlert size={14} /> Caps Lock is on
              </motion.p>
            ) : null}
          </AnimatePresence>
          {variant === "tl" ? (
            <p className="pt-2 text-right">
              <Link href="/tl/forgot-password" className="text-sm font-semibold text-[#6b4a12] underline underline-offset-2 hover:text-[#2a1458]">
                Forgot your password?
              </Link>
            </p>
          ) : null}
        </div>

        <AnimatePresence>
          {errorMessage ? (
            <motion.p
              key="error"
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]"
            >
              <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {errorMessage}
            </motion.p>
          ) : null}
        </AnimatePresence>

        <PortalSubmit busy={submitting} busyLabel="Signing in…">
          Sign in
        </PortalSubmit>
      </form>
    </PortalFrame>
  )
}
