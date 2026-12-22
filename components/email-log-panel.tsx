"use client"

import { useEffect, useMemo, useState } from "react"
import { Award, Eye, EyeOff, Mail, MousePointerClick, PenLine, RefreshCw, Search, TriangleAlert } from "lucide-react"
import EmailCompose from "@/components/email-compose"
import { Pager, usePaged } from "@/components/pager"
import SponsorLetterCompose from "@/components/sponsor-letter-compose"

// Admin: every email the site sent, and whether the person has seen it.

/** The dashboard's request helper: null when the session ended, throws with the reason on failure. */
type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>

type Row = {
  id: number
  kind: string
  email: string
  subject: string
  sent_at: string
  error: string | null
  opened_at: string | null
  open_count: number
  clicked_at: string | null
}
type Log = { rows: Row[]; total: number; failed: number; seen: number; clicked: number }

const KIND_LABEL: Record<string, string> = {
  invitation: "Pre-registration invitation",
  registered: "Payment received",
  removed: "Registration removed",
  reminder: "Not yet confirmed reminder",
  receipt: "Upload your receipt request",
  report: "Daily report",
  password: "Password reset",
  test: "Test",
  custom: "Custom email",
  sponsor: "Sponsorship letter",
}
const FILTERS = [
  ["all", "All"],
  ["seen", "Seen"],
  ["unseen", "Not seen yet"],
  ["failed", "Not sent"],
] as const
type Filter = (typeof FILTERS)[number][0]

const dateFormat = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
const when = (iso: string) => dateFormat.format(new Date(iso))
const isSeen = (row: Row) => Boolean(row.opened_at || row.clicked_at)

function Status({ row }: { row: Row }) {
  const pill = "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold"
  if (row.error) {
    return (
      <span className={`${pill} border-[#b3261e]/30 bg-[#b3261e]/5 text-[#9a1c15]`}>
        <TriangleAlert size={13} /> Not sent
      </span>
    )
  }
  if (isSeen(row)) {
    return (
      <span className={`${pill} border-green-700/30 bg-green-50 text-green-800`}>
        <Eye size={13} /> Seen
      </span>
    )
  }
  return (
    <span className={`${pill} border-[#d4a437]/60 bg-[#fdf3d7] text-[#6b4a12]`}>
      <EyeOff size={13} /> Not seen yet
    </span>
  )
}

export default function EmailLogPanel({ call }: { call: Call }) {
  const [log, setLog] = useState<Log | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")
  const [kind, setKind] = useState("all")
  const [search, setSearch] = useState("")
  const [composing, setComposing] = useState<"email" | "sponsor" | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await call("/api/admin/email-log", { cache: "no-store" })
      if (result) setLog({ rows: result.rows, total: result.total, failed: result.failed, seen: result.seen, clicked: result.clicked })
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the email log.")
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const kinds = useMemo(() => [...new Set((log?.rows ?? []).map((row) => row.kind))], [log])
  const q = search.trim().toLowerCase()
  const shown = (log?.rows ?? []).filter(
    (row) =>
      (kind === "all" || row.kind === kind) &&
      (filter === "all" || (filter === "failed" ? Boolean(row.error) : !row.error && (filter === "seen") === isSeen(row))) &&
      (!q || row.email.includes(q)),
  )
  // Ten emails at a time. A new filter or search starts again from page 1.
  const paged = usePaged(shown, `${kind}|${filter}|${q}`)
  const delivered = log ? log.total - log.failed : 0
  const tiles: [string, number, string][] = log
    ? [
        ["Sent", delivered, "accepted by the mail account"],
        ["Seen", log.seen, delivered ? `${Math.round((log.seen / delivered) * 100)}% of sent` : "opened or clicked"],
        ["Pressed the button", log.clicked, "opened the link in the email"],
        ["Not sent", log.failed, "the mail account refused"],
      ]
    : []

  return (
    <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Emails</p>
          <h2 className="mt-2 flex items-center gap-2 text-2xl font-black text-[#2a1458]">
            <Mail size={22} className="text-[#b8862b]" /> Email log
          </h2>
          <p className="mt-3 leading-relaxed text-[#5c4a2a]">
            Every email the site sends is listed here. An email is marked <strong className="text-[#2a1458]">Seen</strong> when the
            person opens it or presses its button.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!composing ? (
            <button
              type="button"
              onClick={() => setComposing("email")}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2a1458] px-4 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78]"
            >
              <PenLine size={16} /> Write an email
            </button>
          ) : null}
          {!composing ? (
            <button
              type="button"
              onClick={() => setComposing("sponsor")}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#2a1458] bg-white px-4 text-sm font-bold text-[#2a1458] transition-colors hover:bg-[#f3ecff]"
            >
              <Award size={16} /> Sponsorship letter
            </button>
          ) : null}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#4a3413] transition-colors hover:border-[#c9972f] disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {composing === "email" ? <EmailCompose call={call} onClose={() => setComposing(null)} onSent={load} /> : null}
      {composing === "sponsor" ? <SponsorLetterCompose call={call} onClose={() => setComposing(null)} onSent={load} /> : null}

      {error ? (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}

      {log ? (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map(([label, value, hint]) => (
              <div key={label} className="rounded-xl border border-[#e3d3a8] bg-[#fdf8ea] px-4 py-3">
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#8a7a58]">{label}</dt>
                <dd className="mt-1 text-3xl font-black tabular-nums text-[#2a1458]">{value.toLocaleString()}</dd>
                <p className="text-xs text-[#7a6a4a]">{hint}</p>
              </div>
            ))}
          </dl>

          <p className="mt-4 max-w-3xl rounded-xl border border-[#e3d3a8] bg-[#fdf8ea] px-4 py-3 text-sm leading-relaxed text-[#5c4a2a]">
            <strong className="text-[#2a1458]">How to read this:</strong> &ldquo;Seen&rdquo; is counted when the person&apos;s email app
            loads a hidden image in the email. Some apps hide images, so a person may have read it and still show &ldquo;Not seen
            yet&rdquo;; a few apps load images by themselves before the person reads it. &ldquo;Pressed the button&rdquo; is always
            certain.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#e3d3a8] bg-[#fdf8ea] p-1">
              {FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  aria-pressed={filter === id}
                  className={`h-9 rounded-lg px-3 text-sm font-semibold transition-colors ${
                    filter === id ? "bg-[#2a1458] text-[#fbe7a1]" : "text-[#4a3413] hover:bg-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {kinds.length > 1 ? (
              <select
                aria-label="Kind of email"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                className="h-11 rounded-xl border border-[#e3d3a8] bg-white px-3 text-sm font-semibold text-[#2a1458] outline-none focus:border-[#c9972f]"
              >
                <option value="all">All kinds of email</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k] ?? k}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="relative min-w-0 flex-1 basis-56">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a89a7c]" />
              <input
                type="search"
                aria-label="Search by email"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by email"
                className="h-11 w-full rounded-xl border border-[#e3d3a8] bg-white pl-9 pr-3 text-sm text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] focus:border-[#c9972f]"
              />
            </div>
          </div>

          {log.total > log.rows.length ? (
            <p className="mt-3 text-sm text-[#7a6a4a]">
              Showing the newest {log.rows.length.toLocaleString()} of {log.total.toLocaleString()} emails. The numbers above count all of them.
            </p>
          ) : null}

          {shown.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-[#e3d3a8] px-4 py-8 text-center text-sm text-[#7a6a4a]">
              {log.total === 0 ? "No email has been sent yet. Emails appear here as soon as the site sends them." : "No email matches this."}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#eadfc0] overflow-hidden rounded-xl border border-[#e3d3a8]">
              <li className="hidden bg-[#2a1458] px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#fbe7a1] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_7.5rem_minmax(0,1.6fr)] md:gap-4">
                <span>Sent to</span>
                <span>Email</span>
                <span>Sent</span>
                <span>Status</span>
              </li>
              {paged.pageRows.map((row) => (
                <li key={row.id} className="grid gap-1.5 bg-white px-4 py-3 text-sm odd:bg-[#fffdf6] md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_7.5rem_minmax(0,1.6fr)] md:items-center md:gap-4">
                  <span className="break-all font-semibold text-[#2a1458]">{row.email}</span>
                  <span className="min-w-0 text-[#5c4a2a]" title={row.subject}>
                    {KIND_LABEL[row.kind] ?? row.kind}
                    {row.kind === "custom" || row.kind === "sponsor" ? <span className="block truncate text-xs text-[#7a6a4a]">{row.subject}</span> : null}
                  </span>
                  <span className="tabular-nums text-[#5c4a2a]">{when(row.sent_at)}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Status row={row} />
                    {row.error ? (
                      <span className="text-xs text-[#9a1c15]">{row.error}</span>
                    ) : (
                      <>
                        {row.opened_at ? (
                          <span className="text-xs text-[#5c4a2a]">
                            {when(row.opened_at)}
                            {row.open_count > 1 ? ` · opened ${row.open_count} times` : ""}
                          </span>
                        ) : null}
                        {row.clicked_at ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2a1458]">
                            <MousePointerClick size={13} /> Pressed the button
                          </span>
                        ) : null}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Pager page={paged.page} pages={paged.pages} start={paged.start} total={paged.total} onPage={paged.setPage} noun="emails" />
        </>
      ) : !error ? (
        <p className="mt-6 text-sm text-[#7a6a4a]">Loading…</p>
      ) : null}
    </section>
  )
}
