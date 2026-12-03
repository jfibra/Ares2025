"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { Clock, TriangleAlert } from "lucide-react"
import { DEFAULT_PAYMENT_TIMER, UNPAID_WINDOW, paymentDeadlineMs, type PaymentTimer } from "@/lib/unpaid-rule"

// The admin's timer switch for the page that is open. The dashboard sets it once it has loaded
// its data, and every countdown on the page follows it.
let pageTimer: PaymentTimer = DEFAULT_PAYMENT_TIMER
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Called by a dashboard with the timer setting it loaded. */
export function setPagePaymentTimer(timer: PaymentTimer) {
  if (timer.on === pageTimer.on && timer.since === pageTimer.since) return
  pageTimer = timer
  listeners.forEach((listener) => listener())
}

export const usePagePaymentTimer = () => useSyncExternalStore(subscribe, () => pageTimer, () => DEFAULT_PAYMENT_TIMER)

const deadlineFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })
const two = (value: number) => String(value).padStart(2, "0")

/**
 * Live countdown of the 3 days an agent has to pay, counted from when they registered.
 * Gold while there is time, red in the last 12 hours, and "Overdue" once it has run out
 * (the registration is then removed at the next hourly check).
 */
export function PaymentCountdown({ registrationDate }: { registrationDate: string }) {
  const timer = usePagePaymentTimer()
  const deadline = paymentDeadlineMs(registrationDate, timer.since)
  // Empty until the page is in the browser, so the server and the browser never disagree on the time.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  if (now === null) return <span className="text-xs text-[#7a6a4a]">…</span>

  if (!timer.on) {
    return (
      <div className="min-w-[9.5rem]">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e3d3a8] bg-white px-2.5 py-1 text-xs font-bold text-[#6b4a12]">
          <Clock size={13} /> No deadline
        </span>
        <p className="mt-1 whitespace-nowrap text-xs text-[#7a6a4a]">The payment timer is off.</p>
      </div>
    )
  }

  const left = deadline - now
  const due = `Pay by ${deadlineFormat.format(new Date(deadline))}`
  if (left <= 0) {
    return (
      <div className="min-w-[9.5rem]">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800">
          <TriangleAlert size={13} /> Overdue
        </span>
        <p className="mt-1 text-xs text-[#7a6a4a]">The {UNPAID_WINDOW} are up. This registration will be removed.</p>
      </div>
    )
  }

  const seconds = Math.floor(left / 1000)
  const urgent = left <= 12 * 3_600_000
  return (
    <div className="min-w-[9.5rem]">
      <span
        role="timer"
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums ${
          urgent ? "border-red-200 bg-red-50 text-red-800" : "border-[#e3d3a8] bg-[#fdf3d7] text-[#8a5a00]"
        }`}
      >
        <Clock size={13} /> {Math.floor(seconds / 3600)}h {two(Math.floor((seconds % 3600) / 60))}m {two(seconds % 60)}s left
      </span>
      <p className="mt-1 whitespace-nowrap text-xs text-[#7a6a4a]">{due}</p>
    </div>
  )
}
