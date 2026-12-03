import { aresEmail, emailButton, emailHeading, emailNotice, emailParagraph, emailSteps } from "@/lib/email-layout"
import { MailError, SITE_URL, hasFallbackMail, isLimitError, sendLoggedEmail } from "@/lib/mailer"
import { getRegistrationFee } from "@/lib/payments"
import { getPaymentTimer } from "@/lib/payment-timer"
import { GENERAL_REGISTRATION_OPENS_AT, PRE_REGISTRATION_DATES } from "@/lib/registration-opening"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import { UNPAID_WINDOW } from "@/lib/unpaid-rule"

// Server only. The invitation the admin sends to everyone who attended ARES 2025: they register
// first. Each address is emailed once; `invited_at` on the attendee list remembers who got it.

const TABLE = "ares_2025_attendees"
const REGISTRATION_URL = `${SITE_URL}/registration`

/** How many emails one request sends. Small, so a request always finishes in time. */
export const INVITE_BATCH = 5

// A mail account only accepts so many emails in 24 hours, and when it refuses it refuses
// everything, including the "you are registered" emails. So invitations stay under a daily
// budget for each account (counting every email the site sent through it in the last 24 hours),
// go out with a short pause between them, and stop the moment the last account that can send
// says its limit is reached.
const DAY_MS = 24 * 60 * 60 * 1000
/** Emails per 24 hours through the first account, after which invitations stop using it. */
export const INVITE_DAILY_LIMIT = Math.max(0, Number(process.env.INVITE_DAILY_LIMIT) || 60)
/** The same for the second account. Set it to a little under what the mailbox's plan allows. */
export const FALLBACK_DAILY_LIMIT = Math.max(0, Number(process.env.MAIL_HOSTINGER_DAILY_LIMIT) || 90)
const PAUSE_BETWEEN_EMAILS_MS = 2000
/** One request stops starting new emails after this long (requests are cut off at 60 seconds). */
const BATCH_TIME_MS = 30_000

export type InviteAllowance = { allowedNow: number; dailyLimit: number; resumeAt: string | null; reason: "limit_reached" | "daily_budget" | null }

/** How many invitations may go out right now, and when sending may continue if none. */
export async function inviteAllowance(): Promise<InviteAllowance> {
  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase
    .from("email_log")
    .select("sent_at,error,via")
    .gt("sent_at", new Date(Date.now() - DAY_MS).toISOString())
    .order("sent_at", { ascending: true })
    .limit(10_000)
  if (error) throw error
  const rows = data ?? []
  const fallback = hasFallbackMail()
  const after = (iso: string) => new Date(new Date(iso).getTime() + DAY_MS).toISOString()
  const sentBy = (route: "primary" | "fallback") => rows.filter((row) => !row.error && (row.via ?? "primary") === route)
  /** When an account that is at its budget has room again: once its oldest counted email is a day old. */
  const freesAt = (sent: typeof rows, limit: number) => (limit > 0 && sent.length >= limit ? after(sent[sent.length - limit].sent_at) : null)

  // The first account is trusted only while its last email went through.
  const last = rows[rows.length - 1]
  const primaryWorking = !last || (!last.error && (last.via ?? "primary") === "primary")
  const primarySent = sentBy("primary")
  const fallbackSent = sentBy("fallback")
  const primaryLeft = primaryWorking || !fallback ? Math.max(0, INVITE_DAILY_LIMIT - primarySent.length) : 0
  const fallbackLeft = fallback ? Math.max(0, FALLBACK_DAILY_LIMIT - fallbackSent.length) : 0
  const dailyLimit = INVITE_DAILY_LIMIT + (fallback ? FALLBACK_DAILY_LIMIT : 0)

  // Refused by the last account there is, with nothing sent since: wait a full day.
  const lastRoute = fallback ? "fallback" : "primary"
  if (last?.error && isLimitError(last.error) && (last.via ?? "primary") === lastRoute)
    return { dailyLimit, allowedNow: 0, resumeAt: after(last.sent_at), reason: "limit_reached" }

  const allowedNow = primaryLeft + fallbackLeft
  if (allowedNow > 0) return { dailyLimit, allowedNow, resumeAt: null, reason: null }
  const times = [freesAt(primarySent, INVITE_DAILY_LIMIT), fallback ? freesAt(fallbackSent, FALLBACK_DAILY_LIMIT) : null].filter(Boolean) as string[]
  return { dailyLimit, allowedNow: 0, resumeAt: times.sort()[0] ?? null, reason: "daily_budget" }
}

/** "December 5, 2026 (8:00 am PHT)" */
const when = (iso: string) => {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", ...options }).format(new Date(iso))
  return `${part({ month: "long", day: "numeric", year: "numeric" })} (${part({ hour: "numeric", minute: "2-digit" }).toLowerCase()} PHT)`
}

export function inviteEmail(fee: number | null, timerOn = true) {
  const general = when(GENERAL_REGISTRATION_OPENS_AT)
  const feeText = fee === null ? null : `₱${fee.toLocaleString("en-PH")}`
  const steps = [
    "Open the registration page and enter your LR email.",
    feeText ? `Pay the registration fee of ${feeText} per person.` : "Pay the registration fee.",
    timerOn ? `Upload your receipt within ${UNPAID_WINDOW} of registering.` : "Upload your receipt.",
  ]
  const subject = "Welcome to ARES 2027: you are eligible for Pre-Registration"
  const text = [
    "Welcome to ARES 2027",
    "",
    "Sawadeeka,",
    "",
    "For being an attendee of ARES 2025, you are eligible to register for the Pre-Registration of ARES 2027.",
    "",
    "FIRST COME, FIRST SERVED",
    `Pre-Registration: ${PRE_REGISTRATION_DATES}`,
    `General Registration: ${general} until slots are full`,
    "",
    `Register here: ${REGISTRATION_URL}`,
    "",
    "Registering does not secure your slot yet. Your slot is confirmed ONLY AFTER PAYMENT.",
    "",
    ...(timerOn ? [`Unpaid registrations are removed after ${UNPAID_WINDOW} and shall be opened for other delegates.`, ""] : []),
    "Steps",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "HURRY WHILE SLOTS ARE OPEN! Slots are limited and are given on a first come, first served basis.",
    "",
    "Khap Khun Ka and See You!",
  ].join("\n")
  const strong = (value: string) => `<strong style="color:#2a1458;">${value}</strong>`
  const html = aresEmail({
    thai: "",
    title: "Welcome to ARES 2027",
    preview: `You are eligible to register for the Pre-Registration of ARES 2027, ${PRE_REGISTRATION_DATES}.`,
    closing: "Khap Khun Ka and See You!",
    body: [
      emailParagraph("Sawadeeka,"),
      emailParagraph(`For being an attendee of ARES 2025, you are eligible to register for the ${strong("Pre-Registration of ARES 2027")}.`),
      emailNotice(
        `${strong("FIRST COME, FIRST SERVED")}<br>${strong("Pre-Registration:")} ${PRE_REGISTRATION_DATES}<br>${strong("General Registration:")} ${general} until slots are full`,
      ),
      emailButton("Register now", REGISTRATION_URL),
      emailParagraph(`Registering does not secure your slot yet. Your slot is confirmed ${strong("ONLY AFTER PAYMENT")}.`),
      timerOn ? emailParagraph(`Unpaid registrations are removed after ${UNPAID_WINDOW} and shall be opened for other delegates.`) : "",
      emailHeading("Steps"),
      emailSteps(steps.map((step) => step.replace("LR email", strong("LR email")).replace(feeText ?? "\u0000", strong(feeText ?? "")).replace(`within ${UNPAID_WINDOW}`, `within ${strong(UNPAID_WINDOW)}`))),
      emailNotice(`${strong("HURRY WHILE SLOTS ARE OPEN!")} Slots are limited and are given on a first come, first served basis.`),
    ].join(""),
  })
  return { subject, text, html }
}

type Pending = { pending: string[]; invited: number; registered: number; total: number }

/** Who is still to be invited. People who have already registered are left out. */
async function loadPending(): Promise<Pending> {
  const supabase = createSupabaseAdmin()
  const [attendees, registrations, leaders] = await Promise.all([
    supabase.from(TABLE).select("email,invited_at").order("email").limit(100_000),
    supabase.from("registrations").select("email").limit(100_000),
    supabase.from("team_leaders").select("email").limit(100_000),
  ])
  if (attendees.error) throw attendees.error
  if (registrations.error) throw registrations.error
  if (leaders.error) throw leaders.error
  const joined = new Set([...(registrations.data ?? []), ...(leaders.data ?? [])].map((row) => String(row.email).toLowerCase()))
  const rows = attendees.data ?? []
  const notInvited = rows.filter((row) => !row.invited_at)
  const pending = notInvited.filter((row) => !joined.has(row.email)).map((row) => row.email as string)
  return { pending, invited: rows.length - notInvited.length, registered: notInvited.length - pending.length, total: rows.length }
}

export async function inviteStatus() {
  const [{ pending, invited, registered, total }, allowance] = await Promise.all([loadPending(), inviteAllowance()])
  return { total, invited, registered, remaining: pending.length, ...allowance }
}

/**
 * Sends the invitation to the next few people who have not had it, within today's budget. Stops
 * at once when the mail account says its limit is reached, so the rest can be sent later.
 */
export async function sendInviteBatch(limit = INVITE_BATCH) {
  const supabase = createSupabaseAdmin()
  const [{ pending }, allowance] = await Promise.all([loadPending(), inviteAllowance()])
  const message = inviteEmail(await getRegistrationFee(), await getPaymentTimer().then((timer) => timer.on, () => true))
  let sent = 0
  let failed = 0
  let rejected = 0
  let lastError: string | null = null
  const started = Date.now()
  for (const email of pending.slice(0, Math.min(limit, allowance.allowedNow))) {
    // A slow mail server must not push one request past its time limit: the next request continues.
    if (Date.now() - started > BATCH_TIME_MS) break
    if (sent || failed || rejected) await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_EMAILS_MS))
    // Claim the address first, so two presses of the button can never email one person twice.
    const { data, error } = await supabase
      .from(TABLE)
      .update({ invited_at: new Date().toISOString() })
      .eq("email", email)
      .is("invited_at", null)
      .select("email")
      .maybeSingle()
    if (error) throw error
    if (!data) continue
    try {
      await sendLoggedEmail("invitation", { to: email, ...message })
      sent++
    } catch (mailError) {
      console.error(`Could not send the ARES 2025 invitation to ${email}:`, mailError)
      // An address the mail server turns down stays marked, or it would be tried first in every
      // request for ever. It shows as "Not sent" in the email log.
      if (mailError instanceof MailError && mailError.badAddress) {
        rejected++
        continue
      }
      await supabase.from(TABLE).update({ invited_at: null }).eq("email", email)
      failed++
      lastError = mailError instanceof Error ? mailError.message : String(mailError)
      if (failed >= 2 || isLimitError(lastError)) break
    }
  }
  return { sent, failed, rejected, lastError, limitReached: isLimitError(lastError), ...(await inviteStatus()) }
}
