import { aresEmail, emailParagraph, escapeHtml } from "@/lib/email-layout"
import { type MailAttachment, sendLoggedEmail } from "@/lib/mailer"

// Server only. An email the admin writes by hand: their own subject and message, in the ARES
// frame, with any files attached. Each address gets its own email and its own line in the log.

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

/** Sends the email to each address, one by one. Never throws: the result says who got it and who did not. */
export async function sendCustomEmail(to: string[], subject: string, message: string, attachments: MailAttachment[] = []) {
  const email = customEmail(subject, message)
  const sent: string[] = []
  const failed: { email: string; reason: string }[] = []
  for (const address of to) {
    try {
      await sendLoggedEmail("custom", { to: address, ...email, ...(attachments.length ? { attachments } : {}) })
      sent.push(address)
    } catch (error) {
      console.error(`Could not send the custom email to ${address}:`, error)
      failed.push({ email: address, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  return { sent, failed }
}
