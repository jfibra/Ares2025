import { randomBytes, timingSafeEqual } from "crypto"
import { SITE_URL } from "@/lib/mailer"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. The secret link that lets the admin's Claude read the registrations and send
// email (see app/api/mcp). There is no link until the admin makes one; making a new one or
// turning it off stops the old link at once. Kept in app_settings, which only the server can read.

const TOKEN_KEY = "mcp_token"
const USED_KEY = "mcp_last_used"
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/

export type McpAccess = { url: string | null; createdAt: string | null; lastUsedAt: string | null }

const urlFor = (token: string) => `${SITE_URL}/api/mcp/${token}`

async function read() {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("key,value,updated_at").in("key", [TOKEN_KEY, USED_KEY])
  if (error) throw error
  const row = (key: string) => (data ?? []).find((item) => item.key === key)
  const token = row(TOKEN_KEY)
  return { token: typeof token?.value === "string" && TOKEN.test(token.value) ? token.value : null, createdAt: token?.updated_at ?? null, lastUsedAt: row(USED_KEY)?.value ?? null }
}

export async function getMcpAccess(): Promise<McpAccess> {
  const { token, createdAt, lastUsedAt } = await read()
  return token ? { url: urlFor(token), createdAt, lastUsedAt } : { url: null, createdAt: null, lastUsedAt: null }
}

/** Makes the link, or replaces it: the link that was there before stops working. */
export async function createMcpAccess(): Promise<McpAccess> {
  const supabase = createSupabaseAdmin()
  const token = randomBytes(32).toString("base64url")
  const now = new Date().toISOString()
  const { error } = await supabase.from("app_settings").upsert({ key: TOKEN_KEY, value: token, updated_at: now }, { onConflict: "key" })
  if (error) throw error
  await supabase.from("app_settings").delete().eq("key", USED_KEY)
  return { url: urlFor(token), createdAt: now, lastUsedAt: null }
}

/** Turns the connection off: the link stops working. */
export async function removeMcpAccess() {
  const { error } = await createSupabaseAdmin().from("app_settings").delete().in("key", [TOKEN_KEY, USED_KEY])
  if (error) throw error
}

/** True for the current link's secret. Also notes, at most every few minutes, that the link was used. */
export async function isValidMcpToken(candidate: string): Promise<boolean> {
  if (!TOKEN.test(candidate)) return false
  const { token, lastUsedAt } = await read()
  if (!token) return false
  const expected = Buffer.from(token)
  const given = Buffer.from(candidate)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false
  if (!lastUsedAt || Date.now() - new Date(lastUsedAt).getTime() > 5 * 60_000) {
    const now = new Date().toISOString()
    // Only for the admin's information: a problem here must not stop the request.
    await createSupabaseAdmin().from("app_settings").upsert({ key: USED_KEY, value: now, updated_at: now }, { onConflict: "key" }).then(() => undefined, () => undefined)
  }
  return true
}
