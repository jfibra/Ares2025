"use client"

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { CircleCheck, Eye, Monitor, Paperclip, PenLine, Send, Smartphone, TriangleAlert, UploadCloud, X } from "lucide-react"
import {
  EMAIL_PATTERN,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_MESSAGE,
  MAX_RECIPIENTS,
  MAX_SUBJECT,
  SIGNERS,
  type SignerId,
  customEmail,
  customEmailProblem,
  fileSize,
  isBlockedFile,
  parseRecipients,
} from "@/lib/custom-email-rules"

// Admin: write an email by hand and send it, with files attached, to one or more addresses.
// The form and the email as the person will receive it sit side by side; the preview follows
// every keystroke. On a narrow screen the two are one tap apart.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>
type Result = { sent: string[]; failed: { email: string; reason: string }[] }

const label = "block text-sm font-bold text-[#2a1458]"
const field =
  "w-full rounded-xl border border-[#e3d3a8] bg-white px-3 text-sm text-[#2a1a3d] outline-none transition-colors placeholder:text-[#a89a7c] focus:border-[#c9972f] focus:ring-2 focus:ring-[#f3d27a]/50 disabled:opacity-60"
const isValid = (address: string) => address.length <= 320 && EMAIL_PATTERN.test(address)

/**
 * The email itself, drawn by the same code that sends it, in a frame that grows and shrinks
 * with its content. Nothing in it can run or open: it is only to look at.
 */
export function EmailFrame({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(640)

  const fit = useCallback(() => {
    const body = frame.current?.contentDocument?.body
    if (body) setHeight(Math.max(200, Math.ceil(body.getBoundingClientRect().height)))
  }, [])

  // Written straight into the frame, so typing does not make it blink.
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    doc.open()
    doc.write(html)
    doc.close()
    fit()
    const images = Array.from(frame.current?.contentDocument?.images ?? [])
    images.forEach((image) => image.addEventListener("load", fit))
    return () => images.forEach((image) => image.removeEventListener("load", fit))
  }, [html, fit])

  // A narrower frame wraps the text, so the height is measured again when the width changes.
  useEffect(() => {
    const element = frame.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fit])

  return <iframe ref={frame} title="Email preview" sandbox="allow-same-origin" scrolling="no" tabIndex={-1} style={{ height }} className="block w-full bg-[#fbf5e6]" />
}

export default function EmailCompose({ call, onClose, onSent }: { call: Call; onClose: () => void; onSent: () => void }) {
  const [recipients, setRecipients] = useState<string[]>([])
  const [draft, setDraft] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [signedBy, setSignedBy] = useState<SignerId>("team")
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [view, setView] = useState<"write" | "preview">("write")
  const [device, setDevice] = useState<"desktop" | "phone">("desktop")
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const toInput = useRef<HTMLInputElement>(null)
  const messageBox = useRef<HTMLTextAreaElement>(null)

  // Everyone the email will go to: the addresses already added, and the one still being typed.
  const everyone = useMemo(() => [...new Set([...recipients, ...parseRecipients(draft)])], [recipients, draft])
  const attached = files.reduce((sum, file) => sum + file.size, 0)
  const tooMuch = attached > MAX_ATTACHMENT_BYTES || files.length > MAX_ATTACHMENTS

  // The preview may lag a keystroke behind, so typing never waits for it.
  const shownSubject = useDeferredValue(subject)
  const shownMessage = useDeferredValue(message)
  const html = useMemo(
    () => customEmail(shownSubject.trim() || "Your subject", shownMessage.trim() || "Your message will appear here as you write it.", signedBy).html.replace("<head>", '<head><base target="_blank">'),
    [shownSubject, shownMessage, signedBy],
  )

  // The message box grows with what is written in it.
  useEffect(() => {
    const box = messageBox.current
    if (!box) return
    box.style.height = "auto"
    box.style.height = `${Math.min(Math.max(box.scrollHeight + 2, 190), 520)}px`
  }, [message, view])

  const addRecipients = (typed: string) => {
    const added = parseRecipients(typed)
    if (added.length) setRecipients((current) => [...new Set([...current, ...added])])
    setDraft("")
    setError(null)
  }

  const addFiles = (picked: FileList | File[] | null) => {
    const list = Array.from(picked ?? [])
    if (!list.length) return
    // The same file picked twice is kept once.
    setFiles((current) => [...current, ...list.filter((file) => !current.some((had) => had.name === file.name && had.size === file.size))])
    setError(null)
    if (picker.current) picker.current.value = ""
  }

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setResult(null)
    const problem = customEmailProblem(everyone, subject.trim(), message.trim(), files)
    if (problem) {
      setView("write")
      return setError(problem)
    }
    setError(null)
    setRecipients(everyone)
    setDraft("")
    setSending(true)
    try {
      const form = new FormData()
      form.set("to", everyone.join(","))
      form.set("subject", subject.trim())
      form.set("message", message.trim())
      form.set("signedBy", signedBy)
      for (const file of files) form.append("files", file)
      const sent = await call("/api/admin/email-log", { method: "POST", body: form })
      if (!sent) return
      setResult({ sent: sent.sent, failed: sent.failed })
      // Keep what was written when some addresses failed, so it can be sent to them again.
      if (sent.failed.length === 0) {
        setRecipients([])
        setSubject("")
        setMessage("")
        setFiles([])
      } else {
        setRecipients(sent.failed.map((item: { email: string }) => item.email))
      }
      onSent()
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send the email.")
      onSent()
    } finally {
      setSending(false)
    }
  }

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

  return (
    <form onSubmit={send} noValidate className="mt-6 overflow-hidden rounded-2xl border border-[#d4a437]/60 bg-[#fdf8ea] shadow-[0_18px_44px_-30px_rgba(58,13,42,0.55)]">
      <header className="flex items-center justify-between gap-3 bg-[#2a1458] px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-lg font-black text-[#fbe7a1]">
            <PenLine size={18} /> Write an email
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#c9bfe0]">Sent in the ARES 2027 design from the site&apos;s address. Each person gets their own copy.</p>
        </div>
        <button type="button" onClick={onClose} disabled={sending} aria-label="Close" className="shrink-0 rounded-lg p-2 text-[#fbe7a1] hover:bg-white/10 disabled:opacity-50">
          <X size={18} />
        </button>
      </header>

      {/* On a narrow screen: one at a time. */}
      <div className="flex gap-1 border-b border-[#e3d3a8] bg-[#fbf1d6] p-1.5 xl:hidden">
        {tab("write", "Write", PenLine)}
        {tab("preview", "Preview", Eye)}
      </div>

      <div className="grid xl:grid-cols-2 xl:items-start">
        {/* The form */}
        <div className={`${view === "write" ? "" : "hidden"} min-w-0 p-4 sm:p-6 xl:sticky xl:top-4 xl:block`}>
          <div className="grid gap-5">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="compose-to" className={label}>
                  To
                </label>
                <span className={`text-xs tabular-nums ${everyone.length > MAX_RECIPIENTS ? "font-bold text-[#9a1c15]" : "text-[#7a6a4a]"}`}>
                  {everyone.length} of {MAX_RECIPIENTS}
                </span>
              </div>
              <div
                onClick={() => toInput.current?.focus()}
                className={`mt-1.5 flex min-h-[2.75rem] cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-[#e3d3a8] bg-white px-2 py-1.5 transition-colors focus-within:border-[#c9972f] focus-within:ring-2 focus-within:ring-[#f3d27a]/50 ${sending ? "opacity-60" : ""}`}
              >
                {recipients.map((address) => (
                  <span
                    key={address}
                    title={isValid(address) ? undefined : "This is not a valid email address"}
                    className={`inline-flex max-w-full items-center gap-1 rounded-lg border py-0.5 pl-2.5 pr-1 text-sm font-semibold ${isValid(address) ? "border-[#d4a437]/60 bg-[#fdf3d7] text-[#2a1458]" : "border-[#b3261e]/40 bg-[#b3261e]/5 text-[#9a1c15]"}`}
                  >
                    <span className="truncate">{address}</span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        setRecipients((current) => current.filter((item) => item !== address))
                      }}
                      disabled={sending}
                      aria-label={`Remove ${address}`}
                      className="shrink-0 rounded-md p-0.5 hover:bg-black/10"
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
                <input
                  ref={toInput}
                  id="compose-to"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={draft}
                  disabled={sending}
                  onChange={(event) => (/[\s,;]/.test(event.target.value) ? addRecipients(event.target.value) : setDraft(event.target.value))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && draft.trim()) {
                      event.preventDefault()
                      addRecipients(draft)
                    } else if (event.key === "Backspace" && !draft && recipients.length) {
                      setRecipients((current) => current.slice(0, -1))
                    }
                  }}
                  onBlur={() => draft.trim() && addRecipients(draft)}
                  onPaste={(event) => {
                    const pasted = event.clipboardData.getData("text")
                    if (/[\s,;]/.test(pasted.trim())) {
                      event.preventDefault()
                      addRecipients(`${draft} ${pasted}`)
                    }
                  }}
                  placeholder={recipients.length ? "Add another" : "name@example.com"}
                  className="h-8 min-w-[9rem] flex-1 bg-transparent px-1 text-sm text-[#2a1a3d] outline-none placeholder:text-[#a89a7c]"
                />
              </div>
              <p className="mt-1.5 text-xs text-[#7a6a4a]">Press Enter or a comma after each address. You can paste a whole list. Anyone can be emailed, registered or not.</p>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="compose-subject" className={label}>
                  Subject
                </label>
                <span className="text-xs tabular-nums text-[#7a6a4a]">
                  {subject.length} of {MAX_SUBJECT}
                </span>
              </div>
              <input
                id="compose-subject"
                type="text"
                value={subject}
                maxLength={MAX_SUBJECT}
                onChange={(event) => setSubject(event.target.value)}
                disabled={sending}
                placeholder="What the email is about"
                className={`${field} mt-1.5 h-11`}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="compose-message" className={label}>
                  Message
                </label>
                <span className="text-xs tabular-nums text-[#7a6a4a]">
                  {message.length.toLocaleString()} of {MAX_MESSAGE.toLocaleString()}
                </span>
              </div>
              <textarea
                ref={messageBox}
                id="compose-message"
                value={message}
                maxLength={MAX_MESSAGE}
                onChange={(event) => setMessage(event.target.value)}
                disabled={sending}
                placeholder={"Hi,\n\nWrite your message here.\n\nLeave an empty line to start a new paragraph."}
                className={`${field} mt-1.5 resize-none py-3 leading-relaxed`}
              />
              <p className="mt-1.5 text-xs text-[#7a6a4a]">Web addresses become links. The email already ends with the name you choose below.</p>
            </div>

            <fieldset disabled={sending} className="min-w-0 disabled:opacity-60">
              <legend className={label}>Signed by</legend>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {SIGNERS.map((signer) => (
                  <label
                    key={signer.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-[#f3d27a]/50 ${signedBy === signer.id ? "border-[#2a1458] bg-[#f3ecff]" : "border-[#e3d3a8] bg-white hover:border-[#c9972f]"}`}
                  >
                    <input type="radio" name="compose-signed-by" value={signer.id} checked={signedBy === signer.id} onChange={() => setSignedBy(signer.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2a1458]" />
                    <span className="min-w-0">
                      <span className="block font-bold leading-snug text-[#2a1458]">{signer.label}</span>
                      {signer.role ? <span className="mt-0.5 block text-xs leading-snug text-[#7a6a4a]">{signer.role}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-[#7a6a4a]">The name at the bottom of the email. It is still sent from the site&apos;s address, as ARES 2027.</p>
            </fieldset>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className={label}>Attachments</p>
                <span className={`text-xs tabular-nums ${tooMuch ? "font-bold text-[#9a1c15]" : "text-[#7a6a4a]"}`}>
                  {files.length} of {MAX_ATTACHMENTS} files · {files.length ? fileSize(attached) : "0 KB"} of {fileSize(MAX_ATTACHMENT_BYTES)}
                </span>
              </div>
              <input ref={picker} type="file" multiple className="sr-only" id="compose-files" onChange={(event) => addFiles(event.target.files)} disabled={sending} />
              <label
                htmlFor="compose-files"
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setDragging(false)
                  if (!sending) addFiles(event.dataTransfer.files)
                }}
                className={`mt-1.5 flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-4 py-4 text-sm transition-colors ${dragging ? "border-[#2a1458] bg-[#f3ecff] text-[#2a1458]" : "border-[#d4a437]/70 bg-white text-[#5c4a2a] hover:border-[#c9972f] hover:bg-[#fffdf6]"} ${sending ? "pointer-events-none opacity-50" : ""}`}
              >
                <UploadCloud size={20} className="shrink-0 text-[#b8862b]" />
                <span>
                  <strong className="text-[#2a1458]">Choose files</strong> or drop them here
                </span>
              </label>
              {files.length ? (
                <>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eadfc0]" aria-hidden>
                    <div className={`h-full rounded-full transition-all ${tooMuch ? "bg-[#b3261e]" : "bg-[#c9972f]"}`} style={{ width: `${Math.min(100, (attached / MAX_ATTACHMENT_BYTES) * 100)}%` }} />
                  </div>
                  <ul className="mt-2 grid gap-1.5">
                    {files.map((file, index) => {
                      const bad = isBlockedFile(file.name) || file.size === 0
                      return (
                        <li key={`${file.name}-${file.size}`} className={`flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm ${bad ? "border-[#b3261e]/40" : "border-[#e3d3a8]"}`}>
                          <Paperclip size={14} className="shrink-0 text-[#b8862b]" />
                          <span className="min-w-0 flex-1 truncate font-semibold text-[#2a1458]">{file.name}</span>
                          <span className={`shrink-0 text-xs tabular-nums ${bad ? "font-bold text-[#9a1c15]" : "text-[#7a6a4a]"}`}>{bad ? (file.size === 0 ? "Empty file" : "Not accepted by email") : fileSize(file.size)}</span>
                          <button
                            type="button"
                            onClick={() => setFiles((current) => current.filter((_, at) => at !== index))}
                            disabled={sending}
                            aria-label={`Remove ${file.name}`}
                            className="shrink-0 rounded-md p-1 text-[#9a1c15] hover:bg-[#b3261e]/10 disabled:opacity-50"
                          >
                            <X size={15} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* The email, as the person receives it */}
        <div className={`${view === "preview" ? "" : "hidden"} min-w-0 border-[#e3d3a8] bg-[#f6ecd0] p-4 sm:p-6 xl:block xl:border-l`}>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6b4a12]">
              <Eye size={14} /> What the person receives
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
                <p className={`break-words font-bold leading-snug ${subject.trim() ? "text-[#2a1458]" : "text-[#a89a7c]"}`}>{subject.trim() || "Your subject"}</p>
                <p className="mt-0.5 truncate text-xs text-[#5c4a2a]">
                  <strong className="text-[#2a1458]">ARES 2027</strong> to {everyone.length ? everyone[0] : "the person's address"}
                </p>
                {everyone.length > 1 ? <p className="text-xs text-[#7a6a4a]">and {everyone.length - 1} more, each in their own email</p> : null}
              </div>
            </div>
            <EmailFrame html={html} />
            {files.length ? (
              <div className="border-t border-[#eadfc0] px-4 py-3">
                <p className="text-xs font-semibold text-[#7a6a4a]">
                  {files.length} attached {files.length === 1 ? "file" : "files"}
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {files.map((file) => (
                    <li key={`${file.name}-${file.size}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#e3d3a8] bg-[#fdf8ea] px-2.5 py-1.5 text-xs text-[#2a1458]">
                      <Paperclip size={12} className="shrink-0 text-[#b8862b]" />
                      <span className="truncate font-semibold">{file.name}</span>
                      <span className="shrink-0 text-[#7a6a4a]">{fileSize(file.size)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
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
                <span className="break-all">Sent to {result.sent.join(", ")}.</span>
              </p>
            ) : null}
            {result.failed.length ? (
              <div className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#9a1c15]">
                <p className="flex items-start gap-2 font-bold">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" /> Not sent to {result.failed.length === 1 ? "this address" : "these addresses"}. They are back in &ldquo;To&rdquo; so you can try again.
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
          <p className="text-xs text-[#7a6a4a]">
            {everyone.length === 0 ? "Add at least one address to send." : `Goes to ${everyone.length} ${everyone.length === 1 ? "person" : "people"}${files.length ? `, with ${files.length} ${files.length === 1 ? "file" : "files"}` : ""}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onClose} disabled={sending} className="h-11 rounded-xl border border-[#e3d3a8] bg-white px-5 text-sm font-semibold text-[#4a3413] hover:border-[#c9972f] disabled:opacity-50">
              Close
            </button>
            <button type="submit" disabled={sending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2a1458] px-6 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78] disabled:opacity-60">
              <Send size={16} /> {sending ? "Sending…" : everyone.length > 1 ? `Send to ${everyone.length} people` : "Send email"}
            </button>
          </div>
        </div>
      </footer>
    </form>
  )
}
