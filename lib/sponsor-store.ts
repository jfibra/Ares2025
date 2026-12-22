import { randomUUID } from "crypto"
import { LOGO_TYPES, SPONSOR_LOGO_BUCKET, type PublicSponsor, type Sponsor, type SponsorCategory } from "@/lib/sponsors"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. Reads and writes the sponsors and their logos.

const TABLE = "sponsors"
const COLUMNS = "id, category, developer_name, logo_path, contact_email, contact_number, created_at, payment_status"

type SponsorRow = Omit<Sponsor, "logo_url"> & { logo_path: string }

const logoUrl = (path: string) => createSupabaseAdmin().storage.from(SPONSOR_LOGO_BUCKET).getPublicUrl(path).data.publicUrl

const toSponsor = ({ logo_path, ...row }: SponsorRow): Sponsor => ({ ...row, logo_url: logoUrl(logo_path) })

/** Every sponsor, oldest first, so each keeps its place on the page as more are added. */
export async function listSponsors(): Promise<Sponsor[]> {
  const { data, error } = await createSupabaseAdmin().from(TABLE).select(COLUMNS).order("created_at").order("id")
  if (error) throw error
  return ((data ?? []) as SponsorRow[]).map(toSponsor)
}

/** For the public page: names and logos only, and only the sponsors whose payment the admin has. */
export async function listPublicSponsors(): Promise<PublicSponsor[]> {
  return (await listSponsors()).filter((sponsor) => sponsor.payment_status === "paid").map(({ id, category, developer_name, logo_url }) => ({ id, category, developer_name, logo_url }))
}

export async function countSponsors(category: SponsorCategory): Promise<number> {
  const { count, error } = await createSupabaseAdmin().from(TABLE).select("id", { count: "exact", head: true }).eq("category", category)
  if (error) throw error
  return count ?? 0
}

/** Stores the logo, then the sponsor. If the sponsor cannot be saved, the logo is not kept. */
export async function addSponsor(
  details: { category: SponsorCategory; developer_name: string; contact_email: string; contact_number: string; payment_status?: "unpaid" | "paid" },
  logo: File,
): Promise<Sponsor> {
  const supabase = createSupabaseAdmin()
  const path = `${randomUUID()}.${LOGO_TYPES[logo.type]}`
  const upload = await supabase.storage
    .from(SPONSOR_LOGO_BUCKET)
    .upload(path, Buffer.from(await logo.arrayBuffer()), { contentType: logo.type, upsert: false })
  if (upload.error) throw upload.error

  const { data, error } = await supabase.from(TABLE).insert({ ...details, logo_path: path }).select(COLUMNS).single()
  if (error) {
    await supabase.storage.from(SPONSOR_LOGO_BUCKET).remove([path])
    throw error
  }
  return toSponsor(data as SponsorRow)
}

export async function getSponsor(id: string): Promise<Sponsor | null> {
  const { data, error } = await createSupabaseAdmin().from(TABLE).select(COLUMNS).eq("id", id).maybeSingle()
  if (error) throw error
  return data ? toSponsor(data as SponsorRow) : null
}

/** The admin has the sponsor's payment (they go on the public page), or takes that back. Null when there is no such sponsor. */
export async function setSponsorPaid(id: string, paid: boolean): Promise<Sponsor | null> {
  const { data, error } = await createSupabaseAdmin().from(TABLE).update({ payment_status: paid ? "paid" : "unpaid" }).eq("id", id).select(COLUMNS).maybeSingle()
  if (error) throw error
  return data ? toSponsor(data as SponsorRow) : null
}

/** Removes the sponsor and its logo. False when there was no such sponsor. */
export async function removeSponsor(id: string): Promise<boolean> {
  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase.from(TABLE).delete().eq("id", id).select("logo_path")
  if (error) throw error
  const paths = (data ?? []).map((row) => row.logo_path as string)
  if (paths.length) await supabase.storage.from(SPONSOR_LOGO_BUCKET).remove(paths)
  return paths.length > 0
}
