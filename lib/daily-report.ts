import type { Registration } from "@/lib/registrations"
import { isOnPaymentClock, paymentDeadlineMs, type PaymentTimer } from "@/lib/unpaid-rule"

// The numbers of the daily report, worked out one way for both the dashboard and the email:
// how many registered today, how many in all, who has paid, who has not, and who is about to
// run out of time. Days are Philippine days. Safe to import in the browser.

const HOUR = 3_600_000
/** "Almost out of time" means this long or less is left of the 3 days. */
export const ALMOST_HOURS = 24
export const REPORT_DAYS = 7

const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(date)
const longDay = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric" })
const shortDay = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" })
const people = (list: Registration[]) => list.reduce((total, r) => total + (r.attendee_count || 1), 0)
const isPaid = (r: Registration) => r.payment_status !== "unpaid"

export type DailyStats = {
  /** "Thursday, December 3, 2026" */
  day: string
  /** Registrations (one record each) and the people in them: a couple who are both joining is one registration, two people. */
  total: number
  totalPeople: number
  today: number
  todayPeople: number
  paid: number
  unpaid: number
  /** Unpaid, but they sent a receipt that is waiting to be checked. */
  receiptSent: number
  timerOn: boolean
  /** Unpaid with 24 hours or less left (or already past the 3 days), soonest first. Empty while the timer is off. */
  almost: { id: number; name: string; team: string; left: number }[]
  overdue: number
  /** Today first, then back in time. Paid counts where the people who registered that day stand now. */
  days: { key: string; label: string; isToday: boolean; registered: number; paid: number }[]
}

/** `leaderEmails`: team leaders' own registrations, which are never on the payment clock. */
export function dailyStats(registrations: Registration[], leaderEmails: Set<string>, timer: PaymentTimer, now: number): DailyStats {
  const byDay = new Map<string, Registration[]>()
  for (const r of registrations) {
    const key = dayKey(new Date(r.registration_date))
    byDay.set(key, [...(byDay.get(key) ?? []), r])
  }
  const days = Array.from({ length: REPORT_DAYS }, (_, back) => {
    const date = new Date(now - back * 24 * HOUR)
    const list = byDay.get(dayKey(date)) ?? []
    return { key: dayKey(date), label: shortDay.format(date), isToday: back === 0, registered: list.length, paid: list.filter(isPaid).length }
  })
  const today = byDay.get(dayKey(new Date(now))) ?? []
  const unpaid = registrations.filter((r) => !isPaid(r))
  const almost = timer.on
    ? unpaid
        .filter((r) => isOnPaymentClock(r) && !leaderEmails.has(r.email.toLowerCase()))
        .map((r) => ({ id: r.id, name: r.name, team: r.team, left: paymentDeadlineMs(r.registration_date, timer.since) - now }))
        .filter((item) => item.left <= ALMOST_HOURS * HOUR)
        .sort((a, b) => a.left - b.left)
    : []
  return {
    day: longDay.format(new Date(now)),
    total: registrations.length,
    totalPeople: people(registrations),
    today: today.length,
    todayPeople: people(today),
    paid: registrations.length - unpaid.length,
    unpaid: unpaid.length,
    receiptSent: unpaid.filter((r) => r.agent_receipt_at).length,
    timerOn: timer.on,
    almost,
    overdue: almost.filter((item) => item.left <= 0).length,
    days,
  }
}

/** "5 hours left", for someone almost out of time. */
export const timeLeftLabel = (left: number) => (left <= 0 ? "Past the 3 days" : left < HOUR ? "Less than 1 hour left" : `${Math.floor(left / HOUR)} hours left`)

/** The five headline numbers with their small print, in the order they are shown. */
export function reportTiles(stats: DailyStats, scope: "team" | "all") {
  const n = (value: number) => value.toLocaleString("en-PH")
  return [
    {
      key: "today",
      label: "Registered today",
      value: n(stats.today),
      note: stats.todayPeople !== stats.today ? `${n(stats.todayPeople)} people` : stats.today ? "New today" : "Nobody yet today",
      tone: "plain" as const,
    },
    {
      key: "total",
      label: "All registrants",
      value: n(stats.total),
      note: stats.totalPeople !== stats.total ? `${n(stats.totalPeople)} people` : `Everyone registered in ${scope === "team" ? "your team" : "all teams"}`,
      tone: "plain" as const,
    },
    {
      key: "paid",
      label: "Paid",
      value: n(stats.paid),
      note: stats.total ? `${Math.round((stats.paid / stats.total) * 100)}% of all registrants` : "No registrations yet",
      tone: "good" as const,
    },
    {
      key: "unpaid",
      label: "Not paid yet",
      value: n(stats.unpaid),
      note: stats.receiptSent ? `${n(stats.receiptSent)} sent a receipt to check` : "No receipts waiting to be checked",
      tone: "plain" as const,
    },
    {
      key: "almost",
      label: "Almost out of time",
      value: stats.timerOn ? n(stats.almost.length) : "—",
      note: !stats.timerOn ? "The payment timer is off" : stats.overdue ? `${n(stats.overdue)} already past the 3 days` : `${ALMOST_HOURS} hours or less left to pay`,
      tone: stats.timerOn && stats.almost.length ? ("warn" as const) : ("plain" as const),
    },
  ]
}
