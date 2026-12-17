"use client"

import { useMemo, useRef, useState } from "react"
import { CircleCheck, Eye, EyeOff, Paperclip, Send, TriangleAlert, X } from "lucide-react"
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, MAX_MESSAGE, MAX_RECIPIENTS, MAX_SUBJECT, customEmail, customEmailProblem, fileSize, parseRecipients } from "@/lib/custom-email-rules"

// Admin: write an email by hand and send it, with files attached, to one or more addresses.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>
type Result = { sent: string[]; failed: { email: string; reason: string }[] }

const label = "block text-sm font-bold text-[#2a1458]"
const input =
  "mt-1.5 w-full rounded-xl border border-[#e3d3a8] bg-white px-3 text-sm text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] focus:border-[#c9972f] disabled:opacity-60"

export default function EmailCompose({ call, onClose, onSent }: { call: Call; onClose: () => void; onSent: () => void }) {
  const [to, setTo] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const recipients = parseRecipients(to)
  const attached = files.reduce((sum, file) => sum + file.size, 0)
  // Built by the same code that sends the email. Links are shown but do not open from the preview.
  const preview = useMemo(
    () => (previewing ? customEmail(subject.trim() || "Your subject", message.trim() || "Your message will appear here.").html.replace("<head>", '<head><base target="_blank">') : ""),
    [previewing, subject, message],
  )

  const addFiles = (picked: FileList | null) => {
    if (!picked?.length) return
    // The same file picked twice is kept once.
    setFiles((current) => [...current, ...Array.from(picked).filter((file) => !current.some((had) => had.name === file.name && had.size === file.size))])
    setError(null)
    if (picker.current) picker.current.value = ""
  }

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setResult(null)
    const problem = customEmailProblem(recipients, subject.trim(), message.trim(), files)
    if (problem) return setError(problem)
    setError(null)
    setSending(true)
    try {
      const form = new FormData()
      form.set("to", recipients.join(","))
      form.set("subject", subject.trim())
      form.set("message", message.trim())
      for (const file of files) form.append("files", file)
      const sent = await call("/api/admin/email-log", { method: "POST", body: form })
      if (!sent) return
      setResult({ sent: sent.sent, failed: sent.failed })
      // Keep what was written when some addresses failed, so it can be sent to them again.
      if (sent.failed.length === 0) {
        setTo("")
        setSubject("")
        setMessage("")
        setFiles([])
      } else {
        setTo(sent.failed.map((item: { email: string }) => item.email).join(", "))
      }
      onSent()
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send the email.")
      onSent()
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={send} className="mt-6 rounded-2xl border border-[#d4a437]/60 bg-[#fdf8ea] p-4 sm:p-6" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-black text-[#2a1458]">Write an email</h3>
          <p className="mt-1 text-sm leading-relaxed text-[#5c4a2a]">
            It is sent in the ARES 2027 design, from the site&apos;s email address. Each person gets their own copy and does not see the other addresses.
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={sending} aria-label="Close" className="rounded-lg p-2 text-[#5c4a2a] hover:bg-white disabled:opacity-50">
          <X size={18} />
        </button>
      </div>

      <div className="mt-5 grid gap-4">
        <div>
          <label htmlFor="compose-to" className={label}>
            To
          </label>
          <textarea
            id="compose-to"
            rows={2}
            value={to}
            onChange={(event) => setTo(event.target.value)}
            disabled={sending}
            placeholder="name@example.com, another@example.com"
            className={`${input} py-2.5`}
          />
          <p className="mt-1 text-xs text-[#7a6a4a]">
            Separate addresses with a comma or a new line, up to {MAX_RECIPIENTS} at a time.
            {recipients.length > 1 ? ` ${recipients.length} addresses.` : ""}
          </p>
        </div>

        <div>
          <label htmlFor="compose-subject" className={label}>
            Subject
          </label>
          <input id="compose-subject" type="text" value={subject} maxLength={MAX_SUBJECT} onChange={(event) => setSubject(event.target.value)} disabled={sending} className={`${input} h-11`} />
        </div>

        <div>
          <label htmlFor="compose-message" className={label}>
            Message
          </label>
          <textarea
            id="compose-message"
            rows={9}
            value={message}
            maxLength={MAX_MESSAGE}
            onChange={(event) => setMessage(event.target.value)}
            disabled={sending}
            placeholder={"Hi,\n\nWrite your message here. Leave an empty line between paragraphs."}
            className={`${input} py-2.5 leading-relaxed`}
          />
          <p className="mt-1 text-xs text-[#7a6a4a]">Web addresses you type become links. The email already ends with &ldquo;Thank you, the ARES 2027 Team&rdquo;.</p>
        </div>

        <div>
          <p className={label}>Attachments</p>
          <input ref={picker} type="file" multiple className="sr-only" id="compose-files" onChange={(event) => addFiles(event.target.files)} disabled={sending} />
          {files.length ? (
            <ul className="mt-2 grid gap-1.5">
              {files.map((file, index) => (
                <li key={`${file.name}-${file.size}`} className="flex items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-3 py-2 text-sm">
                  <Paperclip size={14} className="shrink-0 text-[#b8862b]" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-[#2a1458]">{file.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-[#7a6a4a]">{fileSize(file.size)}</span>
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
              ))}
            </ul>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label
              htmlFor="compose-files"
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#4a3413] transition-colors hover:border-[#c9972f] ${sending ? "pointer-events-none opacity-50" : ""}`}
            >
              <Paperclip size={15} /> Attach files
            </label>
            <span className={`text-xs ${attached > MAX_ATTACHMENT_BYTES || files.length > MAX_ATTACHMENTS ? "font-bold text-[#9a1c15]" : "text-[#7a6a4a]"}`}>
              Up to {MAX_ATTACHMENTS} files, {fileSize(MAX_ATTACHMENT_BYTES)} together.{files.length ? ` Attached: ${files.length}, ${fileSize(attached)}.` : ""}
            </span>
          </div>
        </div>
      </div>

      {previewing ? (
        <div className="mt-5 overflow-hidden rounded-2xl border border-[#e3d3a8] bg-white">
          <div className="border-b border-[#eadfc0] px-4 py-3 text-sm text-[#5c4a2a]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8a7a58]">Preview: what the person receives</p>
            <p className="mt-1.5 break-words">
              <span className="text-[#7a6a4a]">Subject:</span> <strong className="text-[#2a1458]">{subject.trim() || "Your subject"}</strong>
            </p>
            <p className="break-all">
              <span className="text-[#7a6a4a]">To:</span> {recipients.length ? recipients[0] : "the person's address"}
              {recipients.length > 1 ? ` (and ${recipients.length - 1} more, each in their own email)` : ""}
            </p>
          </div>
          <iframe title="Email preview" sandbox="" srcDoc={preview} className="block h-[34rem] w-full bg-[#fbf5e6]" />
          {files.length ? (
            <div className="border-t border-[#eadfc0] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8a7a58]">Attached files</p>
              <ul className="mt-1.5 flex flex-wrap gap-2">
                {files.map((file) => (
                  <li key={`${file.name}-${file.size}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#e3d3a8] bg-[#fdf8ea] px-2.5 py-1 text-xs text-[#2a1458]">
                    <Paperclip size={12} className="shrink-0 text-[#b8862b]" />
                    <span className="truncate font-semibold">{file.name}</span>
                    <span className="shrink-0 text-[#7a6a4a]">{fileSize(file.size)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}
      {result ? (
        <div role="status" className="mt-4 grid gap-2">
          {result.sent.length ? (
            <p className="flex items-start gap-2 rounded-xl border border-green-700/30 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
              <CircleCheck size={16} className="mt-0.5 shrink-0" />
              <span className="break-all">Sent to {result.sent.join(", ")}.</span>
            </p>
          ) : null}
          {result.failed.length ? (
            <div className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#9a1c15]">
              <p className="flex items-center gap-2 font-bold">
                <TriangleAlert size={16} /> Not sent to {result.failed.length === 1 ? "this address" : "these addresses"}. They are back in &ldquo;To&rdquo; so you can try again.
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

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} disabled={sending} className="h-11 rounded-xl border border-[#e3d3a8] bg-white px-5 text-sm font-semibold text-[#4a3413] hover:border-[#c9972f] disabled:opacity-50">
          Close
        </button>
        <button
          type="button"
          onClick={() => setPreviewing((shown) => !shown)}
          aria-pressed={previewing}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#c9972f] bg-white px-5 text-sm font-bold text-[#2a1458] hover:bg-[#fdf3d7]"
        >
          {previewing ? <EyeOff size={16} /> : <Eye size={16} />} {previewing ? "Hide preview" : "Preview"}
        </button>
        <button type="submit" disabled={sending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2a1458] px-6 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78] disabled:opacity-60">
          <Send size={16} /> {sending ? "Sending…" : recipients.length > 1 ? `Send to ${recipients.length} people` : "Send email"}
        </button>
      </div>
    </form>
  )
}
