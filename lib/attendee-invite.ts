import { aresEmail, emailButton, emailHeading, emailNotice, emailParagraph, emailSteps } from "@/lib/email-layout"
import { SITE_URL, sendLoggedEmail } from "@/lib/mailer"
import { getRegistrationFee } from "@/lib/payments"
import { GENERAL_REGISTRATION_OPENS_AT, PRE_REGISTRATION_DATES } from "@/lib/registration-opening"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import { UNPAID_WINDOW } from "@/lib/unpaid-rule"

// Server only. The invitation the admin sends to everyone who attended ARES 2025: they register
// first. Each address is emailed once; `invited_at` on the attendee list remembers who got it.

const TABLE = "ares_2025_attendees"
const REGISTRATION_URL = `${SITE_URL}/registration`

/** How many emails one request sends. Small, so a request always finishes in time. */
export const INVITE_BATCH = 10

/** "December 5, 2026 (8:00 am PHT)" */
const when = (iso: string) => {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", ...options }).format(new Date(iso))
  return `${part({ month: "long", day: "numeric", year: "numeric" })} (${part({ hour: "numeric", minute: "2-digit" }).toLowerCase()} PHT)`
}

export function inviteEmail(fee: number | null) {
  const general = when(GENERAL_REGISTRATION_OPENS_AT)
  const feeText = fee === null ? null : `₱${fee.toLocaleString("en-PH")}`
  const steps = [
    "Open the registration page and enter your LR email.",
    feeText ? `Pay the registration fee of ${feeText} per person.` : "Pay the registration fee.",
    `Upload your receipt within ${UNPAID_WINDOW} of registering.`,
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
    `Unpaid registrations are removed after ${UNPAID_WINDOW} and shall be opened for other delegates.`,
    "",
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
      emailParagraph(`Unpaid registrations are removed after ${UNPAID_WINDOW} and shall be opened for other delegates.`),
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
  const { pending, invited, registered, total } = await loadPending()
  return { total, invited, registered, remaining: pending.length }
}

/**
 * Sends the invitation to the next few people who have not had it. Stops early when the mail
 * account refuses (for example, its daily sending limit), so the rest can be sent later.
 */
export async function sendInviteBatch(limit = INVITE_BATCH) {
  const supabase = createSupabaseAdmin()
  const { pending } = await loadPending()
  const message = inviteEmail(await getRegistrationFee())
  let sent = 0
  let failed = 0
  let lastError: string | null = null
  for (const email of pending.slice(0, limit)) {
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
      await supabase.from(TABLE).update({ invited_at: null }).eq("email", email)
      failed++
      lastError = mailError instanceof Error ? mailError.message : String(mailError)
      if (failed >= 2) break
    }
  }
  return { sent, failed, lastError, ...(await inviteStatus()) }
}
