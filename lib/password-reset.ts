import { createHash, randomBytes, timingSafeEqual } from "crypto"
import { isAllowedAdmin } from "@/lib/auth"
import { aresEmail, emailButton, emailNotice, emailParagraph, escapeHtml } from "@/lib/email-layout"
import { SITE_URL, sendLoggedEmail } from "@/lib/mailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. "Forgot my password" for team leaders.
//
// A team leader types their email; we email that address a link; the link lets them choose a new
// password. The link holds a random secret. Only its fingerprint is kept, on the person's sign-in
// account (in `app_metadata`, which only the server can read or write), so:
//   - the link works once: choosing a password removes the fingerprint,
//   - it stops working after RESET_MINUTES,
//   - asking again replaces it, so only the newest link works.
// Admin accounts are never reset this way.

/** How long a link works. */
const RESET_MINUTES = 60
/** The same, in words, for the email and the pages. */
export const RESET_LASTS = "1 hour"
/** The shortest wait between two emails to the same account. */
const WAIT_SECONDS = 120
/** The most emails one account can ask for in a day. */
const MAX_PER_DAY = 5
const KEY = "ares_reset"
const TOKEN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/

type Stored = { hash: string; exp: number; sent: number; day: string; count: number }

const fingerprint = (secret: string) => createHash("sha256").update(secret).digest("hex")
const today = () => new Date().toISOString().slice(0, 10)

function stored(appMetadata: unknown): Stored | null {
  const value = (appMetadata as Record<string, unknown> | null | undefined)?.[KEY] as Partial<Stored> | null | undefined
  if (!value || typeof value !== "object") return null
  return {
    hash: typeof value.hash === "string" ? value.hash : "",
    exp: typeof value.exp === "number" ? value.exp : 0,
    sent: typeof value.sent === "number" ? value.sent : 0,
    day: typeof value.day === "string" ? value.day : "",
    count: typeof value.count === "number" ? value.count : 0,
  }
}

type LeaderAccount = { name: string; email: string; user_id: string }

/** The team leader whose sign-in account this is. Null for anyone else, and for an admin. */
async function leaderAccount(column: "email" | "user_id", value: string): Promise<LeaderAccount | null> {
  const { data, error } = await createSupabaseAdmin().from("team_leaders").select("name,email,user_id").eq(column, value).maybeSingle()
  if (error) throw error
  if (!data?.user_id || !data.email) return null
  if (await isAllowedAdmin(data.email)) return null
  return data as LeaderAccount
}

export function passwordResetEmail(name: string, url: string) {
  const first = name.trim().split(/\s+/)[0] || "there"
  const subject = "Choose a new password for your ARES 2027 team leader account"
  const text = [
    `Hi ${first},`,
    "",
    "Someone asked to reset the password of your ARES 2027 team leader account.",
    "Open this link to choose a new password:",
    url,
    "",
    `The link works once, and for ${RESET_LASTS}.`,
    "Did not ask for this? Ignore this email. Your password stays the same.",
    "",
    "Thank you, the ARES 2027 Team",
  ].join("\n")
  const html = aresEmail({
    thai: "",
    title: "Choose a new password",
    preview: `Open the link to choose a new password. It works for ${RESET_LASTS}.`,
    body: [
      emailParagraph(`Hi ${escapeHtml(first)},`),
      emailParagraph("Someone asked to reset the password of your ARES 2027 team leader account. Press the button to choose a new one."),
      emailButton("Choose a new password", url),
      emailNotice(
        `The button works <strong>once</strong>, and for <strong>${RESET_LASTS}</strong>.<br>Did not ask for this? Ignore this email. Your password stays the same.`,
      ),
    ].join(""),
  })
  return { subject, text, html }
}

/**
 * Emails the link, when the email belongs to a team leader. Says nothing about whether it did:
 * the page gives the same answer either way, so nobody can use it to find out who has an account.
 * Throws only when the email could not be sent.
 */
export async function requestPasswordReset(email: string): Promise<"sent" | "skipped"> {
  const leader = await leaderAccount("email", email.toLowerCase())
  if (!leader) return "skipped"

  const supabase = createSupabaseAdmin()
  const { data: found, error: findError } = await supabase.auth.admin.getUserById(leader.user_id)
  if (findError || !found?.user) {
    console.error("Password reset: the team leader has no sign-in account:", findError ?? leader.user_id)
    return "skipped"
  }

  const now = Math.floor(Date.now() / 1000)
  const before = stored(found.user.app_metadata)
  const sentToday = before && before.day === today() ? before.count : 0
  // Asked again too soon, or too often: the email already sent is the one to use.
  if (before && now - before.sent < WAIT_SECONDS) return "skipped"
  if (sentToday >= MAX_PER_DAY) return "skipped"

  const secret = randomBytes(32).toString("base64url")
  const next: Stored = { hash: fingerprint(secret), exp: now + RESET_MINUTES * 60, sent: now, day: today(), count: sentToday + 1 }
  const { error: saveError } = await supabase.auth.admin.updateUserById(leader.user_id, { app_metadata: { [KEY]: next } })
  if (saveError) throw saveError

  const url = `${SITE_URL}/tl/reset-password?token=${leader.user_id}.${secret}`
  try {
    await sendLoggedEmail("password", { to: leader.email, ...passwordResetEmail(leader.name, url) }, { plainLinks: true })
  } catch (mailError) {
    // Nothing was sent, so let them try again straight away.
    await supabase.auth.admin.updateUserById(leader.user_id, { app_metadata: { [KEY]: { ...next, hash: "", sent: 0, count: sentToday } } })
    throw mailError
  }
  return "sent"
}

/** Whose link this is, or null when it is wrong, used or too old. Uses nothing up. */
export async function checkResetToken(token: unknown): Promise<{ userId: string; email: string; name: string } | null> {
  const parts = typeof token === "string" ? TOKEN.exec(token) : null
  if (!parts) return null
  const [, userId, secret] = parts

  const { data, error } = await createSupabaseAdmin().auth.admin.getUserById(userId)
  if (error || !data?.user) return null
  const reset = stored(data.user.app_metadata)
  if (!reset?.hash || reset.exp < Date.now() / 1000) return null
  const expected = Buffer.from(reset.hash)
  const given = Buffer.from(fingerprint(secret))
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null

  const leader = await leaderAccount("user_id", userId)
  return leader ? { userId, email: leader.email, name: leader.name } : null
}

export type ResetResult = { ok: true; email: string } | { ok: false; reason: "invalid" | "weak" }

/** Sets the new password and uses the link up. */
export async function finishPasswordReset(token: unknown, password: string): Promise<ResetResult> {
  const account = await checkResetToken(token)
  if (!account) return { ok: false, reason: "invalid" }
  const { error } = await createSupabaseAdmin().auth.admin.updateUserById(account.userId, { password, app_metadata: { [KEY]: null } })
  if (error) {
    if (error.code === "weak_password") return { ok: false, reason: "weak" }
    throw error
  }
  return { ok: true, email: account.email }
}
