"use client"

import { useEffect, useState } from "react"
import { Check, Copy, ExternalLink, Plug, Power, RefreshCw, ShieldAlert, TriangleAlert } from "lucide-react"

// Admin: connect Claude to the site. Claude can then answer questions about the registrations
// ("how many registered today?") and send email, through the link made here.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>
type Access = { url: string | null; createdAt: string | null; lastUsedAt: string | null }

const CLAUDE_CONNECTORS = "https://claude.ai/settings/connectors"
const dateFormat = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
const when = (iso: string | null) => (iso && !Number.isNaN(new Date(iso).getTime()) ? dateFormat.format(new Date(iso)) : null)

const ASKS = ["How many registered today?", "Who has not paid yet in Team Tycoons?", "How much has the admin received so far?", "Email the sponsors' contact people that the venue is confirmed."]

export default function AdminClaudePanel({ call }: { call: Call }) {
  const [access, setAccess] = useState<Access | null>(null)
  const [busy, setBusy] = useState<"load" | "make" | "off" | null>("load")
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // "Make a new link" and "Turn off" both cut Claude off, so each asks once more first.
  const [asking, setAsking] = useState<"make" | "off" | null>(null)

  const run = async (what: "load" | "make" | "off", method: "GET" | "POST" | "DELETE") => {
    setBusy(what)
    setError(null)
    setAsking(null)
    try {
      const result = await call("/api/admin/mcp", { method, cache: "no-store" })
      if (result) setAccess({ url: result.url, createdAt: result.createdAt, lastUsedAt: result.lastUsedAt })
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.")
    } finally {
      setBusy(null)
    }
  }
  useEffect(() => {
    run("load", "GET")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const copy = async () => {
    if (!access?.url) return
    try {
      await navigator.clipboard.writeText(access.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError("The link could not be copied. Select it and copy it yourself.")
    }
  }

  const plain = "inline-flex h-11 items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#4a3413] transition-colors hover:border-[#c9972f] disabled:opacity-50"
  const strong = "inline-flex h-11 items-center gap-2 rounded-xl bg-[#2a1458] px-5 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78] disabled:opacity-60"
  const steps = [
    <>Press <strong className="text-[#2a1458]">Copy link</strong> above.</>,
    <>Press <strong className="text-[#2a1458]">Open Claude</strong>. In Claude, go to Settings, then Connectors, and choose <strong className="text-[#2a1458]">Add custom connector</strong>.</>,
    <>Name it <strong className="text-[#2a1458]">ARES 2027</strong>, paste the link as the address, and press Add. Leave the other boxes empty.</>,
    <>Start a new chat in Claude and ask your question. The first time, Claude asks you to allow it.</>,
  ]

  return (
    <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Claude</p>
        <h2 className="mt-2 flex items-center gap-2 text-2xl font-black text-[#2a1458]">
          <Plug size={22} className="text-[#b8862b]" /> Connect Claude
        </h2>
        <p className="mt-3 leading-relaxed text-[#5c4a2a]">
          Connect your Claude account to this site, then ask Claude about the registrations, payments, team leaders, sponsors and
          emails, and have it send an email for you. Claude can read everything and send email. It cannot change or remove a
          registration or a payment.
        </p>
      </div>

      {error ? (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}

      {!access ? (
        !error ? <p className="mt-6 text-sm text-[#7a6a4a]">Loading…</p> : null
      ) : !access.url ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[#d4a437]/70 bg-[#fdf8ea] p-5 sm:p-6">
          <p className="font-bold text-[#2a1458]">Claude is not connected.</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5c4a2a]">Make a connection link, then add it to Claude. You can turn it off here at any time.</p>
          <button type="button" onClick={() => run("make", "POST")} disabled={busy !== null} className={`${strong} mt-4`}>
            <Plug size={16} /> {busy === "make" ? "Making the link…" : "Make the connection link"}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-2xl border border-[#d4a437]/60 bg-[#fdf8ea] p-4 sm:p-6">
            <label htmlFor="claude-link" className="block text-sm font-bold text-[#2a1458]">
              Connection link
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <input
                id="claude-link"
                readOnly
                value={access.url}
                onFocus={(event) => event.target.select()}
                className="h-11 min-w-0 flex-1 basis-64 rounded-xl border border-[#e3d3a8] bg-white px-3 font-mono text-xs text-[#2a1a3d] outline-none focus:border-[#c9972f]"
              />
              <button type="button" onClick={copy} className={strong}>
                {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy link"}
              </button>
              <a href={CLAUDE_CONNECTORS} target="_blank" rel="noreferrer" className={plain}>
                <ExternalLink size={16} /> Open Claude
              </a>
            </div>
            <p className="mt-2 text-xs text-[#7a6a4a]">
              {when(access.createdAt) ? `Made ${when(access.createdAt)}. ` : ""}
              {when(access.lastUsedAt) ? `Last used by Claude ${when(access.lastUsedAt)}.` : "Claude has not used it yet."}
            </p>
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-white px-4 py-3 text-sm leading-relaxed text-[#5c4a2a]">
              <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[#9a1c15]" />
              <span>
                <strong className="text-[#9a1c15]">Keep this link to yourself.</strong> Anyone who has it can read every registration and
                send email from the site without signing in. If it may have been seen by someone else, make a new link.
              </span>
            </p>
          </div>

          <h3 className="mt-7 text-lg font-black text-[#2a1458]">How to connect</h3>
          <ol className="mt-3 grid max-w-3xl gap-3">
            {steps.map((step, index) => (
              <li key={index} className="flex gap-3 text-sm leading-relaxed text-[#5c4a2a]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#f3d27a] bg-[#2a1458] text-xs font-bold text-[#fbe7a1]">{index + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>

          <h3 className="mt-7 text-lg font-black text-[#2a1458]">Things you can ask</h3>
          <ul className="mt-3 flex max-w-3xl flex-wrap gap-2">
            {ASKS.map((ask) => (
              <li key={ask} className="rounded-full border border-[#e3d3a8] bg-[#fdf8ea] px-3.5 py-1.5 text-sm text-[#4a3413]">
                &ldquo;{ask}&rdquo;
              </li>
            ))}
          </ul>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#7a6a4a]">Before Claude sends an email it shows you what it will send and asks you to allow it. Every email it sends is listed in the Email log.</p>

          <div className="mt-7 border-t border-[#eadfc0] pt-5">
            {asking ? (
              <div role="alertdialog" aria-labelledby="claude-ask" className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-4">
                <p id="claude-ask" className="text-sm font-bold text-[#9a1c15]">
                  {asking === "make" ? "Make a new link? The link in Claude now stops working, and you will need to add the new one to Claude." : "Turn the connection off? Claude will no longer reach this site until you make a new link."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => (asking === "make" ? run("make", "POST") : run("off", "DELETE"))} disabled={busy !== null} className="inline-flex h-10 items-center rounded-xl bg-[#9a1c15] px-4 text-sm font-bold text-white hover:bg-[#7f1711] disabled:opacity-60">
                    {asking === "make" ? "Yes, make a new link" : "Yes, turn it off"}
                  </button>
                  <button type="button" onClick={() => setAsking(null)} disabled={busy !== null} className={`${plain} h-10`}>
                    Keep it as it is
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setAsking("make")} disabled={busy !== null} className={plain}>
                  <RefreshCw size={16} className={busy === "make" ? "animate-spin" : ""} /> Make a new link
                </button>
                <button type="button" onClick={() => setAsking("off")} disabled={busy !== null} className={`${plain} text-[#9a1c15]`}>
                  <Power size={16} /> Turn off
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
