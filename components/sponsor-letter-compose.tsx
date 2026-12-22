"use client"

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { Award, Bold, CircleCheck, Eye, Heading, List, Monitor, PenLine, RotateCcw, Send, Smartphone, TriangleAlert, X } from "lucide-react"
import { EmailFrame } from "@/components/email-compose"
import { EMAIL_PATTERN, parseRecipients } from "@/lib/custom-email-rules"
import {
  LETTER_LIMITS,
  LETTER_MAX_RECIPIENTS,
  SPONSOR_LETTER_LINKS,
  type SponsorLetter,
  defaultSponsorLetter,
  sponsorLetterEmail,
  sponsorLetterProblem,
} from "@/lib/sponsor-letter"

// Admin: the sponsorship letter for one developer. The admin fills in who it is for, may change
// any of the wording, and sees the email as the developer will receive it while they type.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>
type Result = { sent: string[]; failed: { email: string; reason: string }[] }

const label = "block text-sm font-bold text-[#2a1458]"
const field =
  "w-full rounded-xl border border-[#e3d3a8] bg-white px-3 text-sm text-[#2a1a3d] outline-none transition-colors placeholder:text-[#a89a7c] focus:border-[#c9972f] focus:ring-2 focus:ring-[#f3d27a]/50 disabled:opacity-60"
const hint = "mt-1.5 text-xs leading-relaxed text-[#7a6a4a]"

/** Today in the Philippines, as a letter writes it: "January 5, 2027". */
const today = () => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "long", day: "numeric", year: "numeric" }).format(new Date())

// The wording the admin changed is kept on this computer, so the next letter starts from it.
// Who the letter is for is never kept: each developer is typed fresh.
const SAVED = "ares-sponsor-letter-wording"
const WORDING = ["greeting", "subject", "body", "signature", "packages"] as const

function startingLetter(): SponsorLetter {
  const letter = defaultSponsorLetter(today())
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED) ?? "null")
    for (const key of WORDING) if (typeof saved?.[key] === "string" && saved[key].trim()) letter[key] = saved[key]
  } catch {
    // Nothing saved, or it cannot be read: the original wording is used.
  }
  return letter
}

// The two long texts are kept as plain text with marks (see lib/sponsor-letter.ts). The box below
// shows that text formatted and turns what is in the box back into the marked text, so the admin
// works with bold words, headings and bullets, never with the marks themselves.

const escape = (value: string) => value.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] as string)
const boldHtml = (text: string) => escape(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")

/** The marked text as what the box shows. */
function toHtml(marked: string) {
  const out: string[] = []
  for (const block of marked.split(/\n{2,}/)) {
    let lines: string[] = []
    let items: string[] = []
    const flush = () => {
      if (lines.length) out.push(`<p>${lines.map(boldHtml).join("<br>")}</p>`)
      if (items.length) out.push(`<ul>${items.map((item) => `<li>${boldHtml(item)}</li>`).join("")}</ul>`)
      lines = []
      items = []
    }
    for (const raw of block.split("\n")) {
      const line = raw.trim()
      if (!line) continue
      const bullet = /^[-•]\s+(.*)$/.exec(line)
      if (line.startsWith("# ")) {
        flush()
        out.push(`<h3>${escape(line.slice(2).trim())}</h3>`)
      } else if (bullet) {
        if (lines.length) flush()
        items.push(bullet[1])
      } else {
        if (items.length) flush()
        lines.push(line)
      }
    }
    flush()
  }
  return out.join("")
}

const BLOCKS = new Set(["DIV", "P", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"])
const isBold = (element: HTMLElement) => element.tagName === "B" || element.tagName === "STRONG" || /^(bold|[6-9]00)$/.test(element.style.fontWeight)

/** The words inside one paragraph, heading or bullet, with the bold ones marked. */
function inlineText(node: Node, bold = true): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\u00a0/g, " ").replace(/\n/g, " ")
  if (!(node instanceof HTMLElement)) return ""
  if (node.tagName === "BR") return "\n"
  const inner = Array.from(node.childNodes).map((child) => inlineText(child, bold)).join("")
  if (!bold || !isBold(node) || !inner.trim()) return inner
  // The stars hug the words, so a space picked up with them stays outside.
  return inner
    .split("\n")
    .map((line) => (line.trim() ? `${/^\s*/.exec(line)![0]}**${line.trim()}**${/\s*$/.exec(line)![0]}` : line))
    .join("\n")
}

/** What is in the box as the marked text. */
function toMarked(root: HTMLElement) {
  const out: string[] = []
  let loose: Node[] = []
  const paragraph = (text: string) => {
    const clean = text.split("\n").map((line) => line.trim()).filter(Boolean).join("\n")
    if (clean) out.push(clean)
  }
  const flushLoose = () => {
    if (loose.length) paragraph(loose.map((node) => inlineText(node)).join(""))
    loose = []
  }
  const walk = (parent: Node) => {
    for (const child of Array.from(parent.childNodes)) {
      if (!(child instanceof HTMLElement) || !BLOCKS.has(child.tagName)) {
        loose.push(child)
        continue
      }
      flushLoose()
      if (/^H[1-6]$/.test(child.tagName)) {
        const text = inlineText(child, false).replace(/\s+/g, " ").trim()
        if (text) out.push(`# ${text}`)
      } else if (child.tagName === "UL" || child.tagName === "OL") {
        const items = Array.from(child.querySelectorAll("li"))
          .map((item) => inlineText(item).replace(/\s+/g, " ").trim())
          .filter(Boolean)
        if (items.length) out.push(items.map((item) => `- ${item}`).join("\n"))
      } else if (Array.from(child.children).some((inner) => BLOCKS.has(inner.tagName))) {
        walk(child)
        flushLoose()
      } else {
        paragraph(inlineText(child))
      }
    }
  }
  walk(root)
  flushLoose()
  return out.join("\n\n")
}

/** A box to write in, where bold is bold and a heading is a heading. */
function RichBox({ id, value, onChange, disabled }: { id: string; value: string; onChange: (marked: string) => void; disabled: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  // What the box itself last reported: a different value came from outside and is drawn again.
  const reported = useRef<string | null>(null)

  useEffect(() => {
    if (box.current && value !== reported.current) {
      box.current.innerHTML = toHtml(value)
      reported.current = value
    }
  }, [value])

  const report = () => {
    if (!box.current) return
    reported.current = toMarked(box.current)
    onChange(reported.current)
  }
  const command = (name: string, argument?: string) => {
    box.current?.focus()
    document.execCommand(name, false, argument)
    report()
  }
  const button = (text: string, Icon: typeof Bold, run: () => void) => (
    <button
      type="button"
      // Keeps the selected words selected while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={run}
      disabled={disabled}
      className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold text-[#2a1458] transition-colors hover:bg-[#f3ecff] disabled:opacity-50"
    >
      <Icon size={14} /> {text}
    </button>
  )

  return (
    <div className={`mt-1.5 overflow-hidden rounded-xl border border-[#e3d3a8] bg-white transition-colors focus-within:border-[#c9972f] focus-within:ring-2 focus-within:ring-[#f3d27a]/50 ${disabled ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap gap-0.5 border-b border-[#eadfc0] bg-[#fdf8ea] p-1">
        {button("Bold", Bold, () => command("bold"))}
        {button("Heading", Heading, () => command("formatBlock", /^h\d$/i.test(document.queryCommandValue("formatBlock")) ? "p" : "h3"))}
        {button("Bullets", List, () => command("insertUnorderedList"))}
      </div>
      <div
        ref={box}
        id={id}
        role="textbox"
        aria-multiline="true"
        aria-labelledby={`${id}-label`}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={report}
        onPaste={(event) => {
          // Pasted words come in plain, without the look they had where they were copied.
          event.preventDefault()
          document.execCommand("insertText", false, event.clipboardData.getData("text/plain"))
        }}
        className="max-h-[30rem] min-h-[12rem] overflow-y-auto px-3 py-3 text-sm leading-relaxed text-[#2a1a3d] outline-none [&>div]:mb-3 [&_b]:font-bold [&_b]:text-[#2a1458] [&_h3]:mb-2 [&_h3]:mt-1 [&_h3]:text-base [&_h3]:font-black [&_h3]:text-[#2a1458] [&_li]:mb-1 [&_p]:mb-3 [&_strong]:font-bold [&_strong]:text-[#2a1458] [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
      />
    </div>
  )
}

export default function SponsorLetterCompose({ call, onClose, onSent }: { call: Call; onClose: () => void; onSent: () => void }) {
  const [to, setTo] = useState("")
  const [letter, setLetter] = useState<SponsorLetter>(() => defaultSponsorLetter(today()))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [view, setView] = useState<"write" | "preview">("write")
  const [device, setDevice] = useState<"desktop" | "phone">("desktop")

  useEffect(() => setLetter(startingLetter()), [])

  const set = (key: keyof SponsorLetter, value: string) => {
    setLetter((current) => {
      const next = { ...current, [key]: value }
      if ((WORDING as readonly string[]).includes(key)) {
        try {
          window.localStorage.setItem(SAVED, JSON.stringify(Object.fromEntries(WORDING.map((part) => [part, next[part]]))))
        } catch {
          // The wording is simply not kept for next time.
        }
      }
      return next
    })
    setError(null)
  }

  const resetWording = () => {
    try {
      window.localStorage.removeItem(SAVED)
    } catch {
      // Nothing to remove.
    }
    const original = defaultSponsorLetter(letter.date)
    setLetter((current) => ({ ...current, ...Object.fromEntries(WORDING.map((part) => [part, original[part]])) }))
  }

  const everyone = useMemo(() => parseRecipients(to), [to])
  const shown = useDeferredValue(letter)
  // The QR pictures are read from this same site, so the preview works before the site is updated.
  const html = useMemo(() => sponsorLetterEmail(shown, "#", "").html.replace("<head>", '<head><base target="_blank">'), [shown])

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setResult(null)
    const trimmed = Object.fromEntries(Object.entries(letter).map(([key, value]) => [key, value.trim()])) as SponsorLetter
    const bad = everyone.find((address) => address.length > 320 || !EMAIL_PATTERN.test(address))
    const problem =
      everyone.length === 0
        ? "Enter the email address the letter goes to."
        : bad
          ? `"${bad}" is not a valid email address.`
          : everyone.length > LETTER_MAX_RECIPIENTS
            ? `Send one letter to at most ${LETTER_MAX_RECIPIENTS} addresses.`
            : sponsorLetterProblem(trimmed)
    if (problem) {
      setView("write")
      return setError(problem)
    }
    setError(null)
    setSending(true)
    try {
      const sent = await call("/api/admin/sponsor-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: everyone.join(","), letter: trimmed }),
      })
      if (!sent) return
      setResult({ sent: sent.sent, failed: sent.failed })
      if (sent.failed.length === 0) {
        // Ready for the next developer: the wording stays, the person does not.
        setTo("")
        setLetter((current) => ({ ...current, name: "", title: "", company: "", address: "" }))
      } else {
        setTo(sent.failed.map((item: { email: string }) => item.email).join(", "))
      }
      onSent()
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send the letter.")
      onSent()
    } finally {
      setSending(false)
    }
  }

  const input = (key: keyof SponsorLetter, text: string, placeholder: string, note?: string) => (
    <div>
      <label htmlFor={`letter-${key}`} className={label}>
        {text}
      </label>
      <input
        id={`letter-${key}`}
        type="text"
        value={letter[key]}
        maxLength={LETTER_LIMITS[key]}
        onChange={(event) => set(key, event.target.value)}
        disabled={sending}
        placeholder={placeholder}
        className={`${field} mt-1.5 h-11`}
      />
      {note ? <p className={hint}>{note}</p> : null}
    </div>
  )
  const area = (key: keyof SponsorLetter, text: string, rows: number, note: string, placeholder = "") => (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`letter-${key}`} className={label}>
          {text}
        </label>
        <span className="text-xs tabular-nums text-[#7a6a4a]">
          {letter[key].length.toLocaleString()} of {LETTER_LIMITS[key].toLocaleString()}
        </span>
      </div>
      <textarea
        id={`letter-${key}`}
        value={letter[key]}
        rows={rows}
        maxLength={LETTER_LIMITS[key]}
        onChange={(event) => set(key, event.target.value)}
        disabled={sending}
        placeholder={placeholder}
        className={`${field} mt-1.5 resize-y py-3 leading-relaxed`}
      />
      <p className={hint}>{note}</p>
    </div>
  )
  const rich = (key: "body" | "packages", text: string, note: string) => (
    <div>
      <p id={`letter-${key}-label`} className={label}>
        {text}
      </p>
      <RichBox id={`letter-${key}`} value={letter[key]} onChange={(marked) => set(key, marked)} disabled={sending} />
      <p className={hint}>{note}</p>
    </div>
  )
  const tab = (id: "write" | "preview", text: string, Icon: typeof Eye) => (
    <button
      type="button"
      onClick={() => setView(id)}
      aria-pressed={view === id}
      className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-bold transition-colors ${view === id ? "bg-[#2a1458] text-[#fbe7a1]" : "text-[#4a3413] hover:bg-white"}`}
    >
      <Icon size={15} /> {text}
    </button>
  )
  const deviceButton = (id: "desktop" | "phone", text: string, Icon: typeof Eye) => (
    <button
      type="button"
      onClick={() => setDevice(id)}
      aria-pressed={device === id}
      aria-label={`Show as on a ${text.toLowerCase()}`}
      title={text}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold transition-colors ${device === id ? "bg-[#2a1458] text-[#fbe7a1]" : "text-[#4a3413] hover:bg-[#fdf3d7]"}`}
    >
      <Icon size={14} /> {text}
    </button>
  )
  const section = (text: string) => <p className="border-b border-[#e3d3a8] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#6b4a12]">{text}</p>

  return (
    <form onSubmit={send} noValidate className="mt-6 overflow-hidden rounded-2xl border border-[#d4a437]/60 bg-[#fdf8ea] shadow-[0_18px_44px_-30px_rgba(58,13,42,0.55)]">
      <header className="flex items-center justify-between gap-3 bg-[#2a1458] px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-lg font-black text-[#fbe7a1]">
            <Award size={18} /> Sponsorship letter
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#c9bfe0]">The invitation to sponsor ARES 2027, for one developer at a time. Fill in who it is for; change any wording you need.</p>
        </div>
        <button type="button" onClick={onClose} disabled={sending} aria-label="Close" className="shrink-0 rounded-lg p-2 text-[#fbe7a1] hover:bg-white/10 disabled:opacity-50">
          <X size={18} />
        </button>
      </header>

      <div className="flex gap-1 border-b border-[#e3d3a8] bg-[#fbf1d6] p-1.5 xl:hidden">
        {tab("write", "Write", PenLine)}
        {tab("preview", "Preview", Eye)}
      </div>

      <div className="grid xl:grid-cols-2 xl:items-start">
        <div className={`${view === "write" ? "" : "hidden"} min-w-0 p-4 sm:p-6 xl:block`}>
          <div className="grid gap-5">
            {section("Who the letter is for")}
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="letter-to" className={label}>
                  Send to
                </label>
                <span className={`text-xs tabular-nums ${everyone.length > LETTER_MAX_RECIPIENTS ? "font-bold text-[#9a1c15]" : "text-[#7a6a4a]"}`}>
                  {everyone.length} of {LETTER_MAX_RECIPIENTS}
                </span>
              </div>
              <input
                id="letter-to"
                type="text"
                inputMode="email"
                autoComplete="off"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setError(null)
                }}
                disabled={sending}
                placeholder="name@developer.com"
                className={`${field} mt-1.5 h-11`}
              />
              <p className={hint}>The developer&apos;s email address. For more than one, put a comma between them: each gets their own copy.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {input("company", "Company", "Cebu Landmasters Inc.", "Also fills in the company name inside the letter.")}
              {input("date", "Date on the letter", "January 5, 2027")}
              {input("name", "Name of the person", "Jose R. Soberano III")}
              {input("title", "Position", "President & Chief Executive Officer")}
            </div>
            {area("address", "Address", 3, "One line under another, as it should appear under the company name. May be left empty.", "Park Centrale, 10 Fl. I.T. Park,\nJose Maria del Mar St, Apas,\nCebu City, Cebu")}

            <div className="flex items-end justify-between gap-3 border-b border-[#e3d3a8] pb-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6b4a12]">The wording</p>
              <button type="button" onClick={resetWording} disabled={sending} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-[#2a1458] hover:bg-[#f3ecff] disabled:opacity-50">
                <RotateCcw size={13} /> Back to the original wording
              </button>
            </div>
            <p className="-mt-2 text-xs leading-relaxed text-[#7a6a4a]">Changes you make to the wording are kept on this computer for the next letter. Select words and press Bold, Heading or Bullets above the text to change how they look. Where the text says {"{company}"}, the email shows the company name.</p>
            {input("subject", "Subject of the email", "Invitation to sponsor ARES 2027")}
            {input("greeting", "Greeting", "Good Morning Boss,")}
            {rich("body", "The letter", "The date, the place and every figure are in this text: change them here.")}
            {area("signature", "Signature", 4, "Under \u201cWarm regards\u201d: the name on the first line, then each title on its own line.")}
            {rich("packages", "Sponsorship packages", "Shown under the letter. Change the amounts and what each package includes here. Empty it to leave the packages out.")}
            <div className="rounded-xl border border-[#e3d3a8] bg-white px-4 py-3 text-xs leading-relaxed text-[#5c4a2a]">
              <p className="font-bold text-[#2a1458]">The &ldquo;Register as a sponsor&rdquo; button</p>
              <p className="mt-1">Each letter gets its own private link. The developer chooses Major or Minor there, uploads their logo and sees your payment details from Settings. They appear under Sponsors as waiting for payment; their logo goes on the Sponsors page when you press Payment received.</p>
              <p className="mt-3 font-bold text-[#2a1458]">The two QR codes at the bottom</p>
              <p className="mt-1 break-all">ARES Website: {SPONSOR_LETTER_LINKS.website}</p>
              <p className="break-all">ARES Video (the teaser): {SPONSOR_LETTER_LINKS.teaser}</p>
            </div>
          </div>
        </div>

        <div className={`${view === "preview" ? "" : "hidden"} min-w-0 border-[#e3d3a8] bg-[#f6ecd0] p-4 sm:p-6 xl:sticky xl:top-4 xl:block xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:border-l`}>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6b4a12]">
              <Eye size={14} /> What the developer receives
            </p>
            <div className="flex gap-0.5 rounded-lg border border-[#e3d3a8] bg-white p-0.5">
              {deviceButton("desktop", "Computer", Monitor)}
              {deviceButton("phone", "Phone", Smartphone)}
            </div>
          </div>
          <div className={`mx-auto mt-3 overflow-hidden rounded-2xl border border-[#d9c999] bg-white shadow-[0_14px_34px_-22px_rgba(58,13,42,0.6)] transition-[max-width] duration-300 ${device === "phone" ? "max-w-[390px]" : "max-w-full"}`}>
            <div className="flex items-start gap-3 border-b border-[#eadfc0] px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#f3d27a] bg-[#2a1458] text-xs font-black text-[#fbe7a1]">AR</span>
              <div className="min-w-0 flex-1 text-sm">
                <p className={`break-words font-bold leading-snug ${letter.subject.trim() ? "text-[#2a1458]" : "text-[#a89a7c]"}`}>{letter.subject.trim() || "Your subject"}</p>
                <p className="mt-0.5 truncate text-xs text-[#5c4a2a]">
                  <strong className="text-[#2a1458]">ARES 2027</strong> to {everyone.length ? everyone[0] : "the developer's address"}
                </p>
                {everyone.length > 1 ? <p className="text-xs text-[#7a6a4a]">and {everyone.length - 1} more, each in their own email</p> : null}
              </div>
            </div>
            <EmailFrame html={html} />
          </div>
          <p className="mt-3 text-center text-xs text-[#7a6a4a]">The preview changes as you write. Links do not open from here.</p>
        </div>
      </div>

      <footer className="border-t border-[#e3d3a8] bg-white px-4 py-4 sm:px-6">
        {error ? (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
          </p>
        ) : null}
        {result ? (
          <div role="status" className="mb-3 grid gap-2">
            {result.sent.length ? (
              <p className="flex items-start gap-2 rounded-xl border border-green-700/30 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
                <CircleCheck size={16} className="mt-0.5 shrink-0" />
                <span className="break-all">Sent to {result.sent.join(", ")}. The form is ready for the next developer.</span>
              </p>
            ) : null}
            {result.failed.length ? (
              <div className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#9a1c15]">
                <p className="flex items-start gap-2 font-bold">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" /> Not sent to {result.failed.length === 1 ? "this address" : "these addresses"}. They are back in &ldquo;Send to&rdquo; so you can try again.
                </p>
                <ul className="mt-1.5 grid gap-1 pl-6">
                  {result.failed.map((item) => (
                    <li key={item.email} className="break-all">
                      <strong>{item.email}</strong>: {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#7a6a4a]">{letter.company.trim() ? `Letter for ${letter.company.trim()}.` : "Enter the company and who the letter is for."}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onClose} disabled={sending} className="h-11 rounded-xl border border-[#e3d3a8] bg-white px-5 text-sm font-semibold text-[#4a3413] hover:border-[#c9972f] disabled:opacity-50">
              Close
            </button>
            <button type="submit" disabled={sending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2a1458] px-6 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78] disabled:opacity-60">
              <Send size={16} /> {sending ? "Sending…" : "Send the letter"}
            </button>
          </div>
        </div>
      </footer>
    </form>
  )
}
