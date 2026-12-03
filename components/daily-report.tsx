"use client"

import { useEffect, useMemo, useState } from "react"
import { BadgeCheck, CalendarDays, Clock, TriangleAlert, Users } from "lucide-react"
import { usePagePaymentTimer } from "@/components/payment-countdown"
import { REPORT_DAYS, dailyStats, reportTiles, timeLeftLabel } from "@/lib/daily-report"
import type { Registration } from "@/lib/registrations"

// The daily report on a dashboard: how many registered today, how many in all, who has paid,
// who has not, and who is about to run out of time. A team leader sees their own agents; the
// admin sees everyone. The numbers come from lib/daily-report, the same as the emailed report.

const ICONS = { today: CalendarDays, total: Users, paid: BadgeCheck, unpaid: Clock, almost: TriangleAlert }
const count = (value: number) => value.toLocaleString()

export default function DailyReport({
  registrations,
  leaderEmails,
  scope,
}: {
  registrations: Registration[]
  /** Team leaders' own registrations are never on the payment clock. */
  leaderEmails: Set<string>
  /** "team": a team leader's own agents. "all": every registration, for the admin. */
  scope: "team" | "all"
}) {
  const timer = usePagePaymentTimer()
  // Empty until the page is in the browser, so the server and the browser never disagree on the day.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [])

  const stats = useMemo(() => (now === null ? null : dailyStats(registrations, leaderEmails, timer, now)), [registrations, leaderEmails, timer, now])
  const tiles = stats ? reportTiles(stats, scope) : []
  const almost = stats?.almost ?? []
  const toneClass: Record<string, string> = {
    plain: "border-[#e3d3a8] bg-white",
    good: "border-green-200 bg-green-50",
    warn: "border-red-200 bg-red-50",
  }

  return (
    <section aria-label="Daily report" className="rounded-2xl border border-[#d4a437]/50 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-7">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Daily report</p>
      <h2 className="mt-2 text-2xl font-black text-[#2a1458]">{stats ? stats.day : "Today"}</h2>
      <p className="mt-1 text-sm text-[#7a6a4a]">
        {scope === "team" ? "Your agents' registrations" : "Every registration"}, counted by Philippine time. It updates when you press Refresh.
      </p>

      <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {tiles.map((tile) => {
          const Icon = ICONS[tile.key as keyof typeof ICONS]
          return (
          <div key={tile.key} className={`rounded-xl border px-4 py-4 ${toneClass[tile.tone]}`}>
            <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#5c4a2a]">
              <Icon size={15} className={tile.tone === "warn" ? "text-red-700" : tile.tone === "good" ? "text-green-700" : "text-[#b8862b]"} />
              {tile.label}
            </dt>
            <dd className="mt-2 text-4xl font-black leading-none tabular-nums text-[#2a1458]">{tile.value}</dd>
            <p className="mt-2 min-h-[2.5rem] text-sm leading-snug text-[#5c4a2a]">{tile.note}</p>
          </div>
          )
        })}
      </dl>

      {almost.length ? (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50/60 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-red-900">
            <TriangleAlert size={16} /> Follow up with {almost.length === 1 ? "this agent" : "these agents"} first
          </p>
          <ul className="mt-3 divide-y divide-red-100">
            {almost.slice(0, 10).map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-sm">
                <span className="min-w-0 break-words font-semibold text-[#2a1458]">
                  {r.name}
                  {scope === "all" ? <span className="font-normal text-[#5c4a2a]"> · {r.team}</span> : null}
                </span>
                <span className="whitespace-nowrap font-semibold tabular-nums text-red-800">{timeLeftLabel(r.left)}</span>
              </li>
            ))}
          </ul>
          {almost.length > 10 ? (
            <p className="mt-2 text-sm text-[#5c4a2a]">And {count(almost.length - 10)} more. See the Pending list for everyone.</p>
          ) : null}
        </div>
      ) : null}

      {stats ? (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="mb-2 text-left text-sm font-bold text-[#2a1458]">The last {REPORT_DAYS} days</caption>
            <thead>
              <tr className="border-b border-[#e3d3a8] text-xs uppercase tracking-[0.06em] text-[#7a6a4a]">
                <th scope="col" className="py-2 pr-2 font-semibold">Day</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">Registered</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">Paid</th>
                <th scope="col" className="py-2 pl-2 pr-2 text-right font-semibold">Not paid</th>
              </tr>
            </thead>
            <tbody>
              {stats.days.map((day) => (
                <tr key={day.key} className={`border-b border-[#f1e6c8] last:border-0 ${day.isToday ? "bg-[#fdf8ea]" : ""}`}>
                  <th scope="row" className="py-2 pl-2 pr-2 font-semibold text-[#2a1458]">
                    <span className="whitespace-nowrap">{day.label}</span>
                    {/* On a phone the highlighted row says it; the badge would push the last column off the screen. */}
                    {day.isToday ? <span className="ml-2 hidden whitespace-nowrap rounded-full bg-[#2a1458] px-2 py-0.5 text-xs font-semibold text-[#fbe7a1] sm:inline-block">Today</span> : null}
                  </th>
                  <td className="px-2 py-2 text-right font-bold tabular-nums text-[#2a1458]">{count(day.registered)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-[#3d2a0c]">{count(day.paid)}</td>
                  <td className="py-2 pl-2 pr-2 text-right tabular-nums text-[#3d2a0c]">{count(day.registered - day.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-[#7a6a4a]">Paid and Not paid show where the people who registered that day stand now.</p>
        </div>
      ) : null}
    </section>
  )
}
