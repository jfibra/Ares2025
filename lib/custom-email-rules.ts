import { aresEmail, emailParagraph, escapeHtml } from "@/lib/email-layout"

// An email the admin writes by hand: its limits, and how it is built. Safe to import in the browser,
// where the same builder draws the preview, so the preview is exactly what is sent.

export const MAX_RECIPIENTS = 20
export const MAX_SUBJECT = 200
export const MAX_MESSAGE = 10_000
export const MAX_ATTACHMENTS = 5
/** All attachments together. Kept under what the host accepts in one request. */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Files that mail servers refuse to carry. */
const BLOCKED = /\.(exe|bat|cmd|com|scr|msi|js|jse|vbs|vbe|ps1|jar|lnk|dll|apk|app|sh|hta|cpl|reg|iso)$/i
export const isBlockedFile = (name: string) => BLOCKED.test(name.trim())

/** Splits what was typed in "To" into addresses: commas, semicolons, spaces or new lines. No repeats. */
export const parseRecipients = (value: string) => [...new Set(value.split(/[\s,;]+/).map((part) => part.trim().toLowerCase()).filter(Boolean))]

export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** What is wrong with the email, in words for the admin; null when it can be sent. */
export function customEmailProblem(to: string[], subject: string, message: string, files: { name: string; size: number }[]) {
  if (to.length === 0) return "Enter at least one email address."
  const bad = to.find((address) => address.length > 320 || !EMAIL_PATTERN.test(address))
  if (bad) return `"${bad}" is not a valid email address.`
  if (to.length > MAX_RECIPIENTS) return `Send to at most ${MAX_RECIPIENTS} addresses at a time.`
  if (!subject) return "Enter a subject."
  if (subject.length > MAX_SUBJECT) return `The subject is longer than ${MAX_SUBJECT} characters.`
  if (!message) return "Write the message."
  if (message.length > MAX_MESSAGE) return `The message is longer than ${MAX_MESSAGE.toLocaleString()} characters.`
  if (files.length > MAX_ATTACHMENTS) return `Attach at most ${MAX_ATTACHMENTS} files.`
  const blocked = files.find((file) => isBlockedFile(file.name))
  if (blocked) return `"${blocked.name}" is a kind of file that email does not accept.`
  if (files.some((file) => file.size === 0)) return "One of the files is empty."
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES) return `The files together are larger than ${fileSize(MAX_ATTACHMENT_BYTES)}.`
  return null
}

/** Web addresses in the message become links. `escaped` is already safe HTML text. */
const linkify = (escaped: string) =>
  escaped.replace(/https?:\/\/[^\s<]+/g, (found) => {
    const url = found.replace(/(&quot;|&#39;|[.,!?;:)])+$/, "")
    return `<a href="${url}" style="color:#2a1458;font-weight:bold;">${url}</a>${found.slice(url.length)}`
  })

export function customEmail(subject: string, message: string) {
  const text = message.replace(/\r\n/g, "\n").trim()
  const paragraphs = text.split(/\n{2,}/).map((block) => emailParagraph(linkify(escapeHtml(block)).replace(/\n/g, "<br>")))
  const html = aresEmail({ thai: "", title: subject, preview: text.replace(/\s+/g, " ").slice(0, 140), body: paragraphs.join("") })
  return { subject, text, html }
}
