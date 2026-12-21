import { inviteAllowance } from "@/lib/attendee-invite"
import { aresEmail, emailButton, emailHeading, emailNotice, emailParagraph, emailSteps, escapeHtml } from "@/lib/email-layout"
import { MailError, SITE_URL, isLimitError, sendLoggedEmail } from "@/lib/mailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. Everyone whose payment was confirmed before a receipt was required, and who has
// no receipt on file, is asked by email to upload one. The admin sends these from Settings.
// The email log remembers who was asked (kind "receipt"), so nobody is asked twice.

const REGISTRATION_URL = `${SITE_URL}/registration`
/** How many emails one request sends. Small, so a request always finishes in time. */
const BATCH = 5
const PAUSE_BETWEEN_EMAILS_MS = 2000
/** One request stops starting new emails after this long (requests are cut off at 60 seconds). */
const BATCH_TIME_MS = 30_000
/** An email that could not be sent is tried again on later presses, this many times at most. */
const MAX_ATTEMPTS = 3

export function receiptRequestEmail(name: string) {
  const subject = "Please upload your ARES 2027 payment receipt"
  const steps = [
    "Open the registration page.",
    "Enter the email you registered with.",
    "Attach a photo or screenshot of your payment receipt and send it.",
  ]
  const text = [
    `Hi ${name},`,
    "",
    "Your payment for ARES 2027 has been confirmed, but we do not have your receipt on file.",
    "Every payment now needs a receipt, so please upload yours.",
    "",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    REGISTRATION_URL,
    "",
    "Your registration stays confirmed. This is only to complete our records.",
    "",
    "Thank you,",
    "ARES 2027 Team",
  ].join("\n")

  const strong = (value: string) => `<strong style="color:#2a1458;">${value}</strong>`
  const html = aresEmail({
    thai: "สวัสดี",
    title: "Upload your receipt",
    preview: "Your ARES 2027 payment is confirmed, but we do not have your receipt on file. Please upload it.",
    body: [
      emailParagraph(`Hi ${strong(escapeHtml(name))},`),
      emailParagraph(`Your payment for ${strong("ARES 2027")} has been confirmed, but ${strong("we do not have your receipt on file")}.`),
      emailNotice(`${strong("Every payment now needs a receipt.")} Please upload a photo or screenshot of yours.`),
      emailHeading("How to upload it"),
      emailSteps(steps),
      emailButton("Upload my receipt", REGISTRATION_URL),
      emailParagraph(`<span style="font-size:14px;color:#7a6a4a;">Your registration stays confirmed. This is only to complete our records.</span>`),
    ].join(""),
  })
  return { subject, text, html }
}

type Owing = { id: number; name: string; email: string; registration_date: string }
type Logged = { sent_at: string; error: string | null }

/** Everyone who has paid and has no receipt on file, and which of them still have to be emailed. */
async function loadOwing() {
  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase
    .from("registrations")
    .select("id,name,email,registration_date")
    .neq("payment_status", "unpaid")
    .is("agent_receipt_path", null)
    .order("registration_date")
    .limit(100_000)
  if (error) throw error
  const owing = (data ?? []) as Owing[]

  // Who was already asked. Looked up in small groups, so a long log is never cut short.
  const asked = new Map<string, Logged[]>()
  const emails = [...new Set(owing.map((row) => row.email.toLowerCase()))]
  for (let i = 0; i < emails.length; i += 100) {
    const { data: logged, error: logError } = await supabase.from("email_log").select("email,sent_at,error").eq("kind", "receipt").in("email", emails.slice(i, i + 100))
    // Without the log we cannot tell who was asked, and must not risk emailing people again.
    if (logError) throw logError
    for (const entry of logged ?? []) asked.set(entry.email, [...(asked.get(entry.email) ?? []), entry])
  }
  // Only emails since this registration count: someone who registered again is asked again.
  const since = (row: Owing) => (asked.get(row.email.toLowerCase()) ?? []).filter((entry) => new Date(entry.sent_at) >= new Date(row.registration_date))
  const emailed = owing.filter((row) => since(row).some((entry) => !entry.error))
  const pending = owing.filter((row) => !since(row).some((entry) => !entry.error) && since(row).length < MAX_ATTEMPTS)
  return { owing, emailed, pending }
}

/** For the admin: how many paid without a receipt, how many of them were emailed, and how many are left. */
export async function receiptRequestStatus() {
  const [{ owing, emailed, pending }, allowance] = await Promise.all([loadOwing(), inviteAllowance()])
  return {
    owing: owing.length,
    emailed: emailed.length,
    remaining: pending.length,
    /** Could not be emailed after several tries (a wrong address, for example). */
    unreachable: owing.length - emailed.length - pending.length,
    allowedNow: allowance.allowedNow,
    resumeAt: allowance.resumeAt,
  }
}

/**
 * Emails the next few people who paid without a receipt, within the mail accounts' daily budget.
 * Stops at once when the mail account says its limit is reached, so the rest can be sent later.
 */
export async function sendReceiptRequestBatch(limit = BATCH) {
  const supabase = createSupabaseAdmin()
  const [{ pending }, allowance] = await Promise.all([loadOwing(), inviteAllowance()])
  let sent = 0
  let failed = 0
  let lastError: string | null = null
  const started = Date.now()
  for (const row of pending.slice(0, Math.min(limit, allowance.allowedNow))) {
    // A slow mail server must not push one request past its time limit: the next request continues.
    if (Date.now() - started > BATCH_TIME_MS) break
    if (sent || failed) await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_EMAILS_MS))
    // They may have uploaded a receipt, or been emailed by another press of the button, a moment ago.
    const [{ data: still }, { data: justAsked }] = await Promise.all([
      supabase.from("registrations").select("id").eq("id", row.id).neq("payment_status", "unpaid").is("agent_receipt_path", null).maybeSingle(),
      supabase.from("email_log").select("sent_at").eq("kind", "receipt").eq("email", row.email.toLowerCase()).is("error", null).gt("sent_at", new Date(started - 120_000).toISOString()).limit(1),
    ])
    if (!still || justAsked?.length) continue
    try {
      await sendLoggedEmail("receipt", { to: row.email, ...receiptRequestEmail(row.name) })
      sent++
    } catch (mailError) {
      console.error(`Could not send the receipt request to ${row.email}:`, mailError)
      failed++
      // An address the mail server turns down is not the mail account's fault: carry on with the rest.
      if (mailError instanceof MailError && mailError.badAddress) continue
      lastError = mailError instanceof Error ? mailError.message : String(mailError)
      if (failed >= 2 || isLimitError(lastError)) break
    }
  }
  return { sent, failed, lastError, limitReached: isLimitError(lastError), ...(await receiptRequestStatus()) }
}
