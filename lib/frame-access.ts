import { createHmac, timingSafeEqual } from "crypto"
import { getAdminPaymentFor } from "@/lib/admin-team"
import { PHOTO_BUCKET } from "@/lib/photo"
import { splitCouple } from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import type { LeaderContact } from "@/lib/tl-contact"
import { getLeaderContact } from "@/lib/tl-payment"

// Server only. Who may use the public Photo Frame page: a registered agent or team leader whose
// payment their team leader has confirmed (or that has gone further: sent to or received by the
// admin). They enter their email, and the frame is made with the photo they uploaded when they
// registered; no other photo can be put in.

const COLUMNS = "id,name,attendees,attendee_count,team_leader_id,team_leader_name,team,confirmed_by_tl,payment_status,photo_paths"
const PASS_MINUTES = 60

export type FrameAccess =
  | { status: "not_registered" }
  | {
      status: "not_confirmed"
      /** Who to follow up with; null means the ARES admin. */
      team_leader: string | null
      contact: LeaderContact | null
    }
  | {
      status: "ready"
      name: string
      /** One entry for each photo on file, with whose photo it is. Empty when they registered before photos were asked for. */
      photos: { url: string; of: string }[]
    }

const isPaid = (row: { confirmed_by_tl: boolean; payment_status: string }) => row.confirmed_by_tl || row.payment_status !== "unpaid"

function key() {
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!secret) throw new Error("SUPABASE_SECRET_KEY must be set")
  return createHmac("sha256", secret).update("ares-frame-photo-v1").digest()
}
const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url")

/** A pass to open one registration's photos for an hour. It is what the photo links carry instead of the email. */
function passFor(id: number) {
  const payload = `${id}.${Math.floor(Date.now() / 1000) + PASS_MINUTES * 60}`
  return `${payload}.${sign(payload)}`
}

/** The registration id in a pass that is genuine and has not run out, else null. */
function readPass(pass: string): number | null {
  const [id, expires, signature] = pass.split(".")
  if (!/^\d+$/.test(id ?? "") || !/^\d+$/.test(expires ?? "") || !signature) return null
  const expected = Buffer.from(sign(`${id}.${expires}`))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  return Number(expires) < Date.now() / 1000 ? null : Number(id)
}

export async function frameAccessFor(rawEmail: string): Promise<FrameAccess> {
  const { data: row, error } = await createSupabaseAdmin().from("registrations").select(COLUMNS).eq("email", rawEmail.trim().toLowerCase()).maybeSingle()
  if (error) throw error
  if (!row) return { status: "not_registered" }

  if (!isPaid(row)) {
    // With no team leader on the registration, the admin (or the person named for that team) handles it.
    const contact =
      row.team_leader_id === null
        ? await getAdminPaymentFor(row.team).then((admin) => admin.contact, () => null)
        : await getLeaderContact(row.team_leader_id).catch(() => null)
    return { status: "not_confirmed", team_leader: row.team_leader_id === null ? null : row.team_leader_name, contact }
  }

  const joining: string = row.attendees || row.name
  const couple = row.attendee_count === 2 ? splitCouple(joining) : null
  const paths = (row.photo_paths as string[] | null) ?? []
  const pass = passFor(row.id)
  return {
    status: "ready",
    name: joining,
    photos: paths.map((_, index) => ({ url: `/api/photo-frame/photo?p=${pass}&n=${index + 1}`, of: couple?.[index] ?? joining })),
  }
}

/** The photo itself, for a genuine pass whose registration is still paid. Null when it may not be opened. */
export async function framePhoto(pass: string, number: number): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const id = readPass(pass)
  if (id === null) return null
  const supabase = createSupabaseAdmin()
  const { data: row, error } = await supabase.from("registrations").select("confirmed_by_tl,payment_status,photo_paths").eq("id", id).maybeSingle()
  if (error) throw error
  const path = row && isPaid(row) ? ((row.photo_paths as string[] | null) ?? [])[number - 1] : undefined
  if (!path) return null
  const { data: file, error: fileError } = await supabase.storage.from(PHOTO_BUCKET).download(path)
  if (fileError || !file) throw fileError ?? new Error("The photo could not be read")
  return { bytes: await file.arrayBuffer(), type: file.type || "image/jpeg" }
}
