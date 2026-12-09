"use client"

import { useEffect, useState } from "react"
import { Check, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { MONEY_HOLDER, type Cancellation } from "@/lib/cancellations"

// Admin, on the Cancelled tab: every cancelled registration, what is owed back, and a tick
// for each refund once the money has been returned.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>

const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })
const moneyFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })
const cardClass = "rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8"

export default function AdminCancellationsPanel({ call }: { call: Call }) {
  const [list, setList] = useState<Cancellation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [filter, setFilter] = useState("")

  useEffect(() => {
    call("/api/admin/cancellations", { cache: "no-store" })
      .then((result) => result && setList(result.cancellations as Cancellation[]))
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load the cancellations."))
    // Loaded once, when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setRefunded = async (item: Cancellation, refunded: boolean) => {
    setBusy(item.id)
    setError(null)
    try {
      const result = await call("/api/admin/cancellations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, refunded }),
      })
      if (result) setList((all) => (all ?? []).map((entry) => (entry.id === item.id ? (result.cancellation as Cancellation) : entry)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update the refund.")
    } finally {
      setBusy(null)
    }
  }

  const all = list ?? []
  const people = all.reduce((total, item) => total + item.people_cancelled, 0)
  const owed = all.filter((item) => item.refund_due > 0 && !item.refunded_at)
  const owedTotal = owed.reduce((total, item) => total + item.refund_due, 0)
  const refundedTotal = all.filter((item) => item.refunded_at).reduce((total, item) => total + item.refund_due, 0)
  const words = filter.trim().toLowerCase()
  const shown = words
    ? all.filter((item) => [item.cancelled_people, item.name, item.email, item.team, item.team_leader_name ?? ""].some((value) => value.toLowerCase().includes(words)))
    : all

  return (
    <div className="mt-6 space-y-6">
      <section className={cardClass}>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">No longer joining</p>
        <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Cancelled registrations</h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-[#5c4a2a]">
          To cancel someone, open their registration (click their row on any list) and use <span className="font-semibold">Cancel registration</span> at
          the bottom. Whatever they had paid is listed here until you mark it refunded.
        </p>
        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["People cancelled", list ? String(people) : "–"],
            ["Refunds still to give", list ? `${moneyFormat.format(owedTotal)}${owed.length ? ` · ${owed.length}` : ""}` : "–"],
            ["Refunded so far", list ? moneyFormat.format(refundedTotal) : "–"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-[#e3d3a8] bg-[#fbf5e6] px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8a6417]">{label}</dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-[#2a1458]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={cardClass}>
        {error ? (
          <p role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}

        {list === null && !error ? (
          <p className="flex items-center gap-2 text-sm text-[#7a6a4a]">
            <Loader2 size={16} className="animate-spin" /> Loading cancellations
          </p>
        ) : null}

        {list && all.length === 0 ? <p className="text-sm text-[#7a6a4a]">Nobody has cancelled.</p> : null}

        {all.length > 0 ? (
          <>
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search by name, email or team"
              aria-label="Search cancellations"
              className="h-11 w-full max-w-sm rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] focus:border-[#c9972f] focus:shadow-[0_0_0_4px_rgba(212,164,55,0.18)]"
            />
            {shown.length === 0 ? <p className="mt-4 text-sm text-[#7a6a4a]">No cancellation matches that search.</p> : null}
            <ul className="mt-2 divide-y divide-[#f0e6c8]">
              {shown.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="break-words font-bold text-[#2a1458]">{item.cancelled_people}</p>
                    <p className="mt-0.5 break-all text-sm text-[#0078b6]">{item.email}</p>
                    <p className="mt-1 text-sm text-[#5c4a2a]">
                      {item.team}
                      {item.team_leader_name ? ` · TL ${item.team_leader_name}` : ""}
                    </p>
                    <p className="mt-2 inline-flex rounded-full border border-[#e3d3a8] bg-[#fbf5e6] px-3 py-0.5 text-xs font-semibold text-[#6b4a12]">
                      {item.scope === "partial"
                        ? `One of a couple · ${item.still_joining} still joining`
                        : item.people_cancelled === 2
                          ? "Whole registration · 2 people"
                          : "Whole registration"}
                    </p>
                    {item.reason ? <p className="mt-2 whitespace-pre-wrap text-sm text-[#4a3413]">“{item.reason}”</p> : null}
                    <p className="mt-2 text-xs text-[#7a6a4a]">
                      Cancelled {dateFormat.format(new Date(item.cancelled_at))} by {item.cancelled_by}
                    </p>
                  </div>
                  <div className="w-full sm:w-64">
                    {item.refund_due > 0 ? (
                      <>
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8a6417]">{item.refunded_at ? "Refunded" : "To refund"}</p>
                        <p className={`mt-0.5 text-xl font-black tabular-nums ${item.refunded_at ? "text-green-800" : "text-[#9a1c15]"}`}>
                          {moneyFormat.format(item.refund_due)}
                        </p>
                        <p className="mt-0.5 text-xs text-[#7a6a4a]">
                          {item.refunded_at
                            ? `Marked ${dateFormat.format(new Date(item.refunded_at))}${item.refunded_by ? ` by ${item.refunded_by}` : ""}`
                            : `${MONEY_HOLDER[item.payment_status]} when cancelled`}
                        </p>
                        <button
                          type="button"
                          disabled={busy === item.id}
                          onClick={() => setRefunded(item, !item.refunded_at)}
                          className={`mt-3 inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                            item.refunded_at
                              ? "border-[#e3d3a8] bg-white text-[#6b4a12] hover:bg-[#fdf3d7]"
                              : "border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] text-[#2a1408] hover:brightness-105"
                          }`}
                        >
                          {busy === item.id ? <Loader2 size={15} className="animate-spin" /> : item.refunded_at ? <RotateCcw size={15} /> : <Check size={15} />}
                          {item.refunded_at ? "Undo" : "Mark refunded"}
                        </button>
                      </>
                    ) : (
                      <p className="text-sm text-[#7a6a4a]">Nothing was paid. No refund.</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </div>
  )
}
