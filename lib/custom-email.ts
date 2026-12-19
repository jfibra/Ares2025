import { type SignerId, customEmail } from "@/lib/custom-email-rules"
import { type MailAttachment, sendLoggedEmail } from "@/lib/mailer"

// Server only. An email the admin writes by hand: their own subject and message, in the ARES
// frame, with any files attached. Each address gets its own email and its own line in the log.

/** Sends the email to each address, one by one. Never throws: the result says who got it and who did not. */
export async function sendCustomEmail(to: string[], subject: string, message: string, attachments: MailAttachment[] = [], signedBy: SignerId = "team") {
  const email = customEmail(subject, message, signedBy)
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
