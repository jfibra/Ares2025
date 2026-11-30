import { randomBytes } from "crypto"
import nodemailer from "nodemailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. Sends email through the SMTP account in the environment:
// MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS, MAIL_FROM_NAME.

let transporter: nodemailer.Transporter | null = null

function getTransporter() {
  if (transporter) return transporter
  const host = process.env.MAIL_HOST
  const user = process.env.MAIL_USERNAME
  const pass = process.env.MAIL_PASSWORD
  if (!host || !user || !pass) throw new Error("Email is not set up: MAIL_HOST, MAIL_USERNAME and MAIL_PASSWORD are needed.")
  const port = Number(process.env.MAIL_PORT) || 465
  transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } })
  return transporter
}

type Message = { to: string; subject: string; text: string; html: string }

/** Sends one email as it is, with no record kept. Prefer `sendLoggedEmail`. */
export async function sendEmail(message: Message) {
  const address = process.env.MAIL_FROM_ADDRESS || process.env.MAIL_USERNAME || ""
  const name = process.env.MAIL_FROM_NAME || "ARES 2027"
  await getTransporter().sendMail({ from: { name, address }, ...message })
}

// The address people's email apps reach the site at. The tracking image and links must point at
// the live site even when the email is sent from a developer's computer.
export const SITE_URL = (process.env.NEXT_PUBLIC_BASE_URL || "https://asianrealestatesummit.com").replace(/\/$/, "")

/** What an email is, for the admin's email log. */
export type EmailKind = "invitation" | "registered" | "removed" | "test"

/**
 * Adds what lets us know the email was seen: a tiny invisible image that the email app loads
 * when the email is opened, and links that pass through the site on their way to the page.
 */
export function withTracking(html: string, token: string) {
  const pixel = `<img src="${SITE_URL}/api/email/open?t=${token}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">`
  const tracked = html.replace(/href="(https?:\/\/[^"]+)"/g, (whole, url: string) =>
    url.startsWith(`${SITE_URL}/`) || url === SITE_URL ? `href="${SITE_URL}/api/email/click?t=${token}&amp;u=${encodeURIComponent(url)}"` : whole,
  )
  return tracked.includes("</body>") ? tracked.replace("</body>", `${pixel}</body>`) : tracked + pixel
}

/**
 * Sends one email and records it in the email log, where the admin sees whether it was sent,
 * seen and clicked. Throws when the email cannot be sent (the log then shows why).
 * A problem with the log itself never stops the email.
 */
export async function sendLoggedEmail(kind: EmailKind, message: Message) {
  const supabase = createSupabaseAdmin()
  const token = randomBytes(18).toString("base64url")
  const { error: logError } = await supabase.from("email_log").insert({ kind, email: message.to.toLowerCase(), subject: message.subject.slice(0, 300), token })
  if (logError) console.error("Could not record the email in the log:", logError)
  try {
    await sendEmail(logError ? message : { ...message, html: withTracking(message.html, token) })
  } catch (mailError) {
    if (!logError) {
      const reason = (mailError instanceof Error ? mailError.message : String(mailError)).slice(0, 500)
      await supabase.from("email_log").update({ error: reason }).eq("token", token)
    }
    throw mailError
  }
}
