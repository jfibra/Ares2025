import { randomBytes } from "crypto"
import nodemailer from "nodemailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. Sends email through the SMTP account in the environment:
// MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS, MAIL_FROM_NAME.
// A second account is used when the first refuses (its daily limit) or fails:
// MAIL_HOSTINGER_HOST, MAIL_HOSTINGER_PORT, MAIL_HOSTINGER_USERNAME, MAIL_HOSTINGER_PASSWORD.

/** Which account carried an email. */
export type MailRoute = "primary" | "fallback"

type Account = { transporter: nodemailer.Transporter; address: string }
const accounts: Partial<Record<MailRoute, Account>> = {}

function account(route: MailRoute): Account | null {
  const existing = accounts[route]
  if (existing) return existing
  const prefix = route === "primary" ? "MAIL" : "MAIL_HOSTINGER"
  const host = process.env[`${prefix}_HOST`]
  const user = process.env[`${prefix}_USERNAME`]
  const pass = process.env[`${prefix}_PASSWORD`]
  if (!host || !user || !pass) return null
  const port = Number(process.env[`${prefix}_PORT`]) || 465
  const created = {
    transporter: nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 15_000, socketTimeout: 30_000 }),
    // The second account may only send as its own mailbox.
    address: process.env[`${prefix}_FROM_ADDRESS`] || user,
  }
  accounts[route] = created
  return created
}

/** True when a second mail account is set up. */
export const hasFallbackMail = () => account("fallback") !== null

/** True when the mail account refused because of how much it has sent, not because of this email. */
export const isLimitError = (reason: string | null | undefined) =>
  /sending limit|limit exceeded|rate limit|ratelimit|5\.4\.5|quota|too many/i.test(reason ?? "")

// After the first account fails, go straight to the second one for a while instead of knocking
// on the first for every email. Kept in memory, so it is only a shortcut, never a rule.
let primaryDownUntil = 0

type Message = { to: string; subject: string; text: string; html: string }

/** Thrown when no account could send. `route` is the last account that was tried. */
export class MailError extends Error {
  constructor(
    message: string,
    public route: MailRoute,
  ) {
    super(message)
  }
}

/**
 * Sends one email as it is, with no record kept. Prefer `sendLoggedEmail`.
 * Tries the first account, then the second. Returns the account that sent it.
 */
export async function sendEmail(message: Message): Promise<MailRoute> {
  const primary = account("primary")
  const fallback = account("fallback")
  if (!primary && !fallback) throw new Error("Email is not set up: MAIL_HOST, MAIL_USERNAME and MAIL_PASSWORD are needed.")
  const name = process.env.MAIL_FROM_NAME || "ARES 2027"
  const send = (from: Account) => from.transporter.sendMail({ from: { name, address: from.address }, ...message })
  const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

  if (primary && (!fallback || Date.now() >= primaryDownUntil)) {
    try {
      await send(primary)
      return "primary"
    } catch (primaryError) {
      if (!fallback) throw new MailError(reason(primaryError), "primary")
      console.error("The first mail account could not send, using the second:", reason(primaryError))
      primaryDownUntil = Date.now() + (isLimitError(reason(primaryError)) ? 60 : 2) * 60_000
    }
  }
  try {
    await send(fallback as Account)
    return "fallback"
  } catch (fallbackError) {
    throw new MailError(reason(fallbackError), "fallback")
  }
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
    const via = await sendEmail(logError ? message : { ...message, html: withTracking(message.html, token) })
    if (!logError) await supabase.from("email_log").update({ via }).eq("token", token)
  } catch (mailError) {
    if (!logError) {
      const reason = (mailError instanceof Error ? mailError.message : String(mailError)).slice(0, 500)
      await supabase.from("email_log").update({ error: reason, via: mailError instanceof MailError ? mailError.route : null }).eq("token", token)
    }
    throw mailError
  }
}
