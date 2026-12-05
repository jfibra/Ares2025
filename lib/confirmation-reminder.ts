import { aresEmail, emailButton, emailHeading, emailNotice, emailParagraph, emailSteps, escapeHtml } from "@/lib/email-layout"
import { SITE_URL, sendLoggedEmail } from "@/lib/mailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import type { LeaderContact } from "@/lib/tl-contact"
import { UNPAID_WINDOW } from "@/lib/unpaid-rule"

// Server only. An agent whose payment has still not been confirmed 24 hours after registering is
// emailed once to say so. The email log remembers who was told (kind "reminder"), so nobody is
// reminded twice for the same registration.

export const REMINDER_HOURS = 24
const REGISTRATION_URL = `${SITE_URL}/registration`
/** A reminder that could not be sent is tried again on later runs, this many times at most. */
const MAX_ATTEMPTS = 3

/**
 * The reminder itself. `leaderName` is the team leader who confirms the payment, or null when the
 * ARES admin does (no team leader on the registration). `hasReceipt`: they already uploaded proof
 * of payment, so they are only asked to follow up, and are not warned about losing the slot.
 */
export function reminderEmail(name: string, leaderName: string | null, hasReceipt: boolean, contact: LeaderContact | null = null) {
  const confirmer = leaderName ? `your team leader, ${leaderName}` : "the ARES admin"
  const payee = leaderName ?? "the ARES admin"
  const subject = "Your ARES 2027 registration is not yet confirmed"
  const opening = `Your registration for ARES 2027 has not yet been confirmed by ${confirmer}.`
  const reach = [contact?.contact_number ? `Contact number: ${contact.contact_number}` : "", contact?.facebook_url ? `Facebook: ${contact.facebook_url}` : ""].filter(Boolean)

  const text = [
    `Hi ${name},`,
    "",
    opening,
    "",
    ...(hasReceipt
      ? [`We have the receipt you uploaded, but your payment has not been confirmed yet. Please follow up with ${payee} so your slot can be confirmed.`]
      : [
          `Your slot is confirmed once your payment is received. Please pay the registration fee to ${payee} and upload your receipt within ${UNPAID_WINDOW} of registering. A registration that is still unpaid after ${UNPAID_WINDOW} is removed.`,
          "",
          "Open the registration page and enter your email to see where to pay and to upload your receipt:",
          REGISTRATION_URL,
        ]),
    ...(reach.length ? ["", `How to reach ${payee}:`, ...reach] : []),
    "",
    `If you have already paid, please let ${payee} know so they can confirm it.`,
    "",
    "Thank you,",
    "ARES 2027 Team",
  ].join("\n")

  const strong = (value: string) => `<strong style="color:#2a1458;">${value}</strong>`
  const safePayee = escapeHtml(payee)
  const html = aresEmail({
    thai: "สวัสดี",
    title: "Not yet confirmed",
    preview: `Your ARES 2027 registration has not yet been confirmed by ${confirmer}.`,
    body: [
      emailParagraph(`Hi ${strong(escapeHtml(name))},`),
      emailParagraph(`Your registration for ${strong("ARES 2027")} has ${strong("not yet been confirmed")} by ${escapeHtml(confirmer)}.`),
      ...(hasReceipt
        ? [
            emailNotice(
              `${strong("We have the receipt you uploaded,")} but your payment has not been confirmed yet. Please follow up with ${safePayee} so your slot can be confirmed.`,
            ),
            emailButton("View my registration", REGISTRATION_URL),
          ]
        : [
            emailNotice(
              `${strong("Your slot is confirmed once your payment is received.")} A registration that is still unpaid ${strong(UNPAID_WINDOW)} after registering is removed.`,
            ),
            emailHeading("To keep your slot"),
            emailSteps([
              `Pay the registration fee to ${safePayee}.`,
              "Open the registration page and enter your email to see where to pay.",
              `Upload your receipt there within ${strong(UNPAID_WINDOW)} of registering.`,
            ]),
            emailButton("Pay and upload my receipt", REGISTRATION_URL),
          ]),
      ...(contact?.contact_number || contact?.facebook_url
        ? [
            emailHeading(`How to reach ${payee}`),
            emailParagraph(
              [
                contact.contact_number ? `Contact number: ${strong(escapeHtml(contact.contact_number))}` : "",
                contact.facebook_url ? `Facebook: <a href="${escapeHtml(contact.facebook_url)}" style="color:#2a1458;">${escapeHtml(contact.facebook_url)}</a>` : "",
              ]
                .filter(Boolean)
                .join("<br>"),
            ),
          ]
        : []),
      emailParagraph(`<span style="font-size:14px;color:#7a6a4a;">Already paid? Please let ${safePayee} know so they can confirm it.</span>`),
    ].join(""),
  })
  return { subject, text, html }
}

type Waiting = {
  id: number
  name: string
  email: string
  team_leader_id: number | null
  team_leader_name: string | null
  agent_receipt_at: string | null
  registration_date: string
}

/**
 * Emails everyone who registered more than 24 hours ago and is still not confirmed, once each.
 * A team leader's own registration is left out. At most `limit` emails per run, oldest first;
 * the rest are picked up the next time this runs.
 */
export async function sendConfirmationReminders(now = Date.now(), limit = 30) {
  const supabase = createSupabaseAdmin()
  const cutoff = new Date(now - REMINDER_HOURS * 3_600_000).toISOString()

  const { data: leaders, error: leaderError } = await supabase.from("team_leaders").select("id,email,facebook_url,contact_number,agent_contact_number")
  if (leaderError) throw leaderError
  const leaderEmails = new Set((leaders ?? []).map((leader) => (leader.email as string).toLowerCase()))
  const contacts = new Map<number, LeaderContact>(
    (leaders ?? []).map((leader) => [leader.id as number, { facebook_url: leader.facebook_url ?? null, contact_number: leader.agent_contact_number || leader.contact_number || null }]),
  )

  const { data, error } = await supabase
    .from("registrations")
    .select("id,name,email,team_leader_id,team_leader_name,agent_receipt_at,registration_date")
    .eq("payment_status", "unpaid")
    .eq("confirmed_by_tl", false)
    .lt("registration_date", cutoff)
    .order("registration_date")
  if (error) throw error
  const waiting = ((data ?? []) as Waiting[]).filter((row) => !leaderEmails.has(row.email.toLowerCase()))

  // Who was already reminded. Asked for in small groups, so a long log is never cut short.
  const reminded = new Map<string, { sent_at: string; error: string | null }[]>()
  const emails = [...new Set(waiting.map((row) => row.email.toLowerCase()))]
  for (let i = 0; i < emails.length; i += 100) {
    const { data: logged, error: logError } = await supabase.from("email_log").select("email,sent_at,error").eq("kind", "reminder").in("email", emails.slice(i, i + 100))
    // Without the log we cannot tell who was told, and must not risk emailing people again.
    if (logError) throw logError
    for (const entry of logged ?? []) reminded.set(entry.email, [...(reminded.get(entry.email) ?? []), entry])
  }

  let sent = 0
  let failed = 0
  for (const row of waiting) {
    if (sent + failed >= limit) break
    // Only reminders since this registration count: someone removed who registered again is told again.
    const earlier = (reminded.get(row.email.toLowerCase()) ?? []).filter((entry) => new Date(entry.sent_at) >= new Date(row.registration_date))
    if (earlier.some((entry) => !entry.error) || earlier.length >= MAX_ATTEMPTS) continue
    // They may have been confirmed while the earlier emails were going out.
    const { data: still } = await supabase.from("registrations").select("id").eq("id", row.id).eq("payment_status", "unpaid").eq("confirmed_by_tl", false).maybeSingle()
    if (!still) continue
    try {
      const contact = row.team_leader_id === null ? null : (contacts.get(row.team_leader_id) ?? null)
      await sendLoggedEmail("reminder", { to: row.email, ...reminderEmail(row.name, row.team_leader_name, Boolean(row.agent_receipt_at), contact) })
      sent++
    } catch (mailError) {
      console.error(`Could not send the confirmation reminder to ${row.email}:`, mailError)
      failed++
    }
  }
  return { sent, failed }
}
