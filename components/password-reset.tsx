"use client"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "framer-motion"
import { Eye, EyeOff, KeyRound, LockKeyhole, Mail, MailCheck, TriangleAlert } from "lucide-react"
import { Input } from "@/components/ui/input"
import PortalFrame, {
  PortalCardHeading,
  PortalSubmit,
  portalFieldIconClass as fieldIconClass,
  portalInputClass as inputClass,
  portalLabelClass as labelClass,
} from "@/components/portal-frame"

// "Forgot my password" for team leaders, in two pages:
//   ForgotPassword  they type their email, and we email them a link
//   NewPassword     the page that link opens, where they choose the new password

const frame = {
  title: "Team Leader Portal",
  blurb: "See the agents on your team who registered for the Asian Real Estate Summit and confirm them.",
  footnote: "For registered team leaders",
  back: { href: "/tl/login", label: "Back to sign in" },
}

const goldLink =
  "inline-flex h-12 w-full items-center justify-center rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-5 text-base font-bold text-[#2a1408] shadow-[0_12px_30px_-10px_rgba(184,134,43,0.8)] transition-all duration-300 hover:brightness-105"
const quietButton = "text-sm font-semibold text-[#6b4a12] underline underline-offset-2 hover:text-[#2a1458]"

function ErrorNote({ message }: { message: string | null }) {
  return (
    <AnimatePresence>
      {message ? (
        <motion.p
          key="error"
          role="alert"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]"
        >
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {message}
        </motion.p>
      ) : null}
    </AnimatePresence>
  )
}

/** `lasts` says how long the emailed link works, in words: "1 hour". */
export function ForgotPassword({ lasts }: { lasts: string }) {
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // The email the link was asked for; null while the form is showing.
  const [sentTo, setSentTo] = useState<string | null>(null)

  const fail = (message: string) => {
    setErrorMessage(message)
    setAttempt((n) => n + 1)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setErrorMessage(null)
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.success) fail(result?.message || "We could not send the email. Please try again.")
      else setSentTo(email.trim())
    } catch {
      fail("We could not send the email. Please check your connection and try again.")
    }
    setBusy(false)
  }

  if (sentTo) {
    return (
      <PortalFrame {...frame}>
        <PortalCardHeading
          icon={<MailCheck size={24} />}
          title="Check your email"
          hint={
            <>
              If <strong className="break-all text-[#2a1458]">{sentTo}</strong> has a team leader account, we have sent it a link to choose a new password.
            </>
          }
        />
        <ul className="space-y-2 rounded-xl border border-dashed border-[#c9972f] bg-[#fdf3d7] px-5 py-4 text-sm leading-relaxed text-[#5c4a2a]">
          <li>The email can take a few minutes to arrive.</li>
          <li>Look in your Spam and Promotions folders too.</li>
          <li>The link works once, and for {lasts}.</li>
        </ul>
        <p className="mt-5 text-sm leading-relaxed text-[#5c4a2a]">
          Nothing after 5 minutes? Check that this is the email you registered with, then try again. Still nothing? Ask the ARES admin.
        </p>
        <p className="mt-5 text-center">
          <button
            type="button"
            onClick={() => {
              setSentTo(null)
              setErrorMessage(null)
            }}
            className={quietButton}
          >
            Try a different email
          </button>
        </p>
      </PortalFrame>
    )
  }

  return (
    <PortalFrame {...frame} shake={attempt}>
      <PortalCardHeading
        icon={<KeyRound size={24} />}
        title="Forgot your password?"
        hint="Enter the email you registered with. We will email you a link to choose a new password."
      />
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="forgot-email" className={labelClass}>
            Email
          </label>
          <div className="relative">
            <Mail size={18} className={fieldIconClass} />
            <Input
              id="forgot-email"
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
        <ErrorNote message={errorMessage} />
        <PortalSubmit busy={busy} busyLabel="Sending…">
          Email me the link
        </PortalSubmit>
      </form>
    </PortalFrame>
  )
}

export function NewPassword({ token, email }: { token: string | null; email: string | null }) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // True when the link turned out to be used or too old after the page opened.
  const [expired, setExpired] = useState(false)

  const fail = (message: string) => {
    setErrorMessage(message)
    setAttempt((n) => n + 1)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < 8) return fail("Your password must be at least 8 characters.")
    if (password.length > 72) return fail("Your password must be 72 characters or fewer.")
    if (password !== confirm) return fail("The two passwords do not match.")
    setBusy(true)
    setErrorMessage(null)
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      })
      const result = await response.json().catch(() => null)
      if (response.ok && result?.success) {
        // A full page load, so the dashboard opens with the new sign-in. The button keeps loading until then.
        window.location.assign(result.home || "/tl")
        return
      }
      if (result?.expired) setExpired(true)
      else fail(result?.message || "We could not save your new password. Please try again.")
    } catch {
      fail("We could not save your new password. Please check your connection and try again.")
    }
    setBusy(false)
  }

  if (!token || expired) {
    return (
      <PortalFrame {...frame}>
        <PortalCardHeading
          icon={<TriangleAlert size={24} />}
          title="This link can't be used"
          hint="It was already used, or it is more than an hour old. A link works only once."
        />
        <p className="mb-6 text-center text-sm leading-relaxed text-[#5c4a2a]">
          Asked for a link more than once? Only the newest email works. Or get a new link now:
        </p>
        <Link href="/tl/forgot-password" className={goldLink}>
          Email me a new link
        </Link>
      </PortalFrame>
    )
  }

  const differ = confirm.length > 0 && password !== confirm
  const toggle = (
    <button
      type="button"
      onClick={() => setShow((v) => !v)}
      aria-label={show ? "Hide passwords" : "Show passwords"}
      aria-pressed={show}
      className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#7a6a4a] transition-colors hover:bg-[#fdf3d7] hover:text-[#6b4a12]"
    >
      {show ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  )

  return (
    <PortalFrame {...frame} shake={attempt}>
      <PortalCardHeading
        icon={<KeyRound size={24} />}
        title="Choose a new password"
        hint={
          email ? (
            <>
              For <strong className="break-all text-[#2a1458]">{email}</strong>
            </>
          ) : (
            "For your team leader account"
          )
        }
      />
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Not shown: it tells a password manager which account the new password belongs to. */}
        {email ? <input type="email" name="email" autoComplete="username" value={email} readOnly hidden /> : null}
        <div>
          <label htmlFor="new-password" className={labelClass}>
            New password
          </label>
          <div className="relative">
            <LockKeyhole size={18} className={fieldIconClass} />
            <Input
              id="new-password"
              type={show ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={72}
              aria-describedby="new-password-help"
              className={`${inputClass} pr-12`}
            />
            {toggle}
          </div>
          <p id="new-password-help" className="pt-2 text-xs text-[#7a6a4a]">
            At least 8 characters.
          </p>
        </div>
        <div>
          <label htmlFor="new-password-again" className={labelClass}>
            Type it again
          </label>
          <div className="relative">
            <LockKeyhole size={18} className={fieldIconClass} />
            <Input
              id="new-password-again"
              type={show ? "text" : "password"}
              name="confirm"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              maxLength={72}
              aria-invalid={differ ? true : undefined}
              aria-describedby={differ ? "new-password-differ" : undefined}
              className={`${inputClass} pr-4`}
            />
          </div>
          {differ ? (
            <p id="new-password-differ" className="flex items-center gap-1.5 pt-2 text-xs font-medium text-[#9a1c15]">
              <TriangleAlert size={14} /> The two passwords do not match yet.
            </p>
          ) : null}
        </div>
        <ErrorNote message={errorMessage} />
        <PortalSubmit busy={busy} busyLabel="Saving…">
          Save and sign in
        </PortalSubmit>
      </form>
    </PortalFrame>
  )
}
