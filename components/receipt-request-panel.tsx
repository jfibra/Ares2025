"use client"

import { useEffect, useState } from "react"
import { Loader2, Mail, Receipt, Send } from "lucide-react"

// Admin, in Settings: email everyone whose payment was confirmed with no receipt on file
// (agents, guests and team leaders) and ask them to upload one. Each person is asked once.

type Status = { owing: number; emailed: number; remaining: number; unreachable: number; allowedNow: number; resumeAt: string | null }

const buttonBase =
  "inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
const manilaTime = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(iso))

const toStatus = (result: Record<string, unknown>): Status => ({
  owing: Number(result.owing) || 0,
  emailed: Number(result.emailed) || 0,
  remaining: Number(result.remaining) || 0,
  unreachable: Number(result.unreachable) || 0,
  allowedNow: Number(result.allowedNow) || 0,
  resumeAt: typeof result.resumeAt === "string" ? result.resumeAt : null,
})

export default function ReceiptRequestPanel({ call }: { call: (url: string, init?: RequestInit) => Promise<any> }) {
  const [status, setStatus] = useState<Status | null>(null)
  const [sending, setSending] = useState<"test" | "send" | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [sentNow, setSentNow] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    call("/api/admin/receipt-requests", { cache: "no-store" })
      .then((result) => (cancelled || !result ? null : setStatus(toStatus(result))))
      .catch((loadError) => (cancelled ? null : setError(loadError instanceof Error ? loadError.message : "Could not load who still has to upload a receipt.")))
    return () => {
      cancelled = true
    }
    // Loaded once, when the section is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const post = (action: "test" | "send") =>
    call("/api/admin/receipt-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })

  const sendTest = async () => {
    if (sending) return
    setSending("test")
    setError(null)
    setDone(null)
    try {
      const result = await post("test")
      if (result) setDone(`A test copy was sent to ${result.sentTo}. Check your inbox (and spam folder).`)
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send the test email.")
    } finally {
      setSending(null)
    }
  }

  // Sends a few at a time and keeps going until everyone has it or the mail account refuses.
  const sendAll = async () => {
    if (sending) return
    setConfirming(false)
    setSending("send")
    setError(null)
    setDone(null)
    setSentNow(0)
    let total = 0
    try {
      // One request that fails (a slow server, a dropped connection) must not end the whole run:
      // nobody is emailed twice, so it is safe to simply ask again.
      let retries = 0
      let stumbles = 0
      for (;;) {
        let result
        try {
          result = await post("send")
        } catch (requestError) {
          if (++retries > 5) throw requestError
          await new Promise((resolve) => setTimeout(resolve, 4000 * retries))
          continue
        }
        retries = 0
        if (!result) return
        total += result.sent
        setSentNow(total)
        const state = toStatus(result)
        setStatus(state)
        const limit = Boolean(result.limitReached) || !state.allowedNow
        if (state.remaining === 0) {
          setDone(`Sent ${total.toLocaleString()} ${total === 1 ? "email" : "emails"}. Everyone who can be reached has been asked for their receipt.`)
          return
        }
        if (limit) {
          setError(
            `Sent ${total.toLocaleString()}, then the mail account reached its sending limit. ${state.remaining.toLocaleString()} still to send. ` +
              `${state.resumeAt ? `Press the button again after ${manilaTime(state.resumeAt)} (Philippine time)` : "Press the button again tomorrow"}: it continues where it stopped.`,
          )
          return
        }
        // Nothing went out in this request: wait a little, and give up if it keeps happening.
        if (!result.sent) {
          if (++stumbles > 4) {
            setError(
              `Sent ${total.toLocaleString()}, then the emails stopped going out${result.lastError ? ` (${result.lastError})` : ""}. ${state.remaining.toLocaleString()} still to send. Press the button again later: it continues where it stopped.`,
            )
            return
          }
          await new Promise((resolve) => setTimeout(resolve, 10_000))
        } else {
          stumbles = 0
        }
      }
    } catch (sendError) {
      setError(`Sent ${total.toLocaleString()}, then stopped: ${sendError instanceof Error ? sendError.message : "the emails could not be sent."} Press the button again to continue.`)
    } finally {
      setSending(null)
    }
  }

  const sendable = status ? Math.min(status.remaining, status.allowedNow) : 0
  const stats = status
    ? [
        { label: "Paid, no receipt on file", value: status.owing },
        { label: "Already emailed", value: status.emailed },
        { label: "Still to email", value: status.remaining },
      ]
    : []

  return (
    <section className="mt-4 rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Payments</p>
      <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Missing receipts</h2>
      <p className="mt-3 max-w-xl leading-relaxed text-[#5c4a2a]">
        Every payment now needs a receipt. Agents, guests and team leaders whose payment was confirmed earlier without one can
        be emailed here and asked to upload it on the registration page with their email. They stay confirmed. Each person is
        emailed once, and is dropped from this list as soon as their receipt is on file.
      </p>

      {status ? (
        <dl className="mt-5 grid max-w-xl gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-[#e3d3a8] bg-[#fdf8ea] px-4 py-3">
              <dt className="text-xs font-semibold text-[#7a6a4a]">{stat.label}</dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-[#2a1458]">{stat.value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      ) : error ? null : (
        <p className="mt-5 inline-flex items-center gap-2 text-sm text-[#7a6a4a]">
          <Loader2 size={16} className="animate-spin" /> Checking who has no receipt…
        </p>
      )}

      {status && status.unreachable > 0 ? (
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#6b4a12]">
          {status.unreachable.toLocaleString()} could not be emailed after several tries. See the email log for the reason, and
          contact them another way.
        </p>
      ) : null}
      {status && status.remaining > 0 && status.allowedNow < status.remaining ? (
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#6b4a12]">
          {status.allowedNow === 0
            ? `The mail account has reached its sending limit for now. ${status.resumeAt ? `Sending can continue after ${manilaTime(status.resumeAt)} (Philippine time).` : "Sending can continue tomorrow."}`
            : `The mail account can send ${status.allowedNow.toLocaleString()} more ${status.allowedNow === 1 ? "email" : "emails"} right now. Press the button again later for the rest.`}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <button
              type="button"
              onClick={sendAll}
              className={`${buttonBase} border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] text-[#2a1408] hover:brightness-105`}
            >
              <Send size={16} /> Yes, email {sendable.toLocaleString()} now
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={`${buttonBase} border-[#e3d3a8] bg-white font-semibold text-[#6b4a12]`}>
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={sending !== null || sendable === 0}
            className={`${buttonBase} border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] text-[#2a1408] hover:brightness-105`}
          >
            {sending === "send" ? <Loader2 size={16} className="animate-spin" /> : <Receipt size={16} />}
            {sending === "send" ? `Sending… ${sentNow.toLocaleString()} sent` : "Email everyone with no receipt"}
          </button>
        )}
        <button type="button" onClick={sendTest} disabled={sending !== null} className={`${buttonBase} border-[#e3d3a8] bg-white font-semibold text-[#6b4a12] hover:bg-[#fdf3d7]`}>
          {sending === "test" ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} Send me a test copy
        </button>
      </div>
      {sending === "send" ? <p className="mt-3 text-sm text-[#6b4a12]">Keep this page open until it finishes.</p> : null}

      {done ? (
        <p role="status" className="mt-4 max-w-xl rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">
          {done}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 max-w-xl rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
          {error}
        </p>
      ) : null}
    </section>
  )
}
