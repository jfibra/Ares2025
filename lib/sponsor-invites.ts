import { randomBytes } from "crypto"
import { getSponsor } from "@/lib/sponsor-store"
import type { Sponsor } from "@/lib/sponsors"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. The private link in each sponsorship letter, through which that developer
// registers as a sponsor. One link is for one developer: once used, it shows their registration.

const TABLE = "sponsor_invites"
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/

export type SponsorInvite = { id: string; company: string; contact_name: string; sponsor: Sponsor | null }

/** Makes the link for a letter that is about to be sent. Returns its token. */
export async function createSponsorInvite(company: string, contactName: string, emails: string[]): Promise<string> {
  const token = randomBytes(24).toString("base64url")
  const { error } = await createSupabaseAdmin()
    .from(TABLE)
    .insert({ token, company: company.slice(0, 120), contact_name: contactName.slice(0, 120), email: emails.join(", ").slice(0, 2000) })
  if (error) throw error
  return token
}

/** The letter could not be sent to anyone, so its link is not kept. */
export async function dropSponsorInvite(token: string) {
  await createSupabaseAdmin().from(TABLE).delete().eq("token", token).is("sponsor_id", null)
}

/** The invite behind a link, with the sponsor who registered through it; null for a link we do not know. */
export async function resolveSponsorInvite(token: string): Promise<SponsorInvite | null> {
  if (!TOKEN.test(token)) return null
  const { data, error } = await createSupabaseAdmin().from(TABLE).select("id,company,contact_name,sponsor_id").eq("token", token).maybeSingle()
  if (error) throw error
  if (!data) return null
  return { id: data.id, company: data.company, contact_name: data.contact_name, sponsor: data.sponsor_id ? await getSponsor(data.sponsor_id) : null }
}

/** Marks the link as used by this sponsor. False when someone used it a moment before. */
export async function claimSponsorInvite(inviteId: string, sponsorId: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdmin()
    .from(TABLE)
    .update({ sponsor_id: sponsorId, registered_at: new Date().toISOString() })
    .eq("id", inviteId)
    .is("sponsor_id", null)
    .select("id")
  if (error) throw error
  return (data ?? []).length > 0
}
