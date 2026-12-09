import { CANCELLATION_COLUMNS, refundDue, type CancelWho, type Cancellation } from "@/lib/cancellations"
import { RECEIPT_BUCKET } from "@/lib/payments"
import { PHOTO_BUCKET } from "@/lib/photo"
import { REGISTRATION_COLUMNS, splitCouple, type Registration } from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. Cancels registrations and keeps the list of what was cancelled.

const TABLE = "registration_cancellations"

const toCancellation = (row: Record<string, any>): Cancellation => ({ ...(row as Cancellation), refund_due: Number(row.refund_due) })
const toRegistration = (row: Record<string, any>): Registration =>
  ({ ...row, amount: row.amount === null ? null : Number(row.amount) }) as Registration

export type CancelResult =
  | { ok: true; cancellation: Cancellation; /** The registration as it is now; null when the whole of it was cancelled. */ registration: Registration | null }
  | { ok: false; status: number; message: string }

/**
 * Cancels a registration, at any payment stage.
 * - "all": the registration is removed, with its photos and receipt. Its slots open again.
 * - "first" / "second": for a couple who were both joining, that person is taken off; the
 *   registration stays for the other, as one person, owing or having paid one fee.
 * What had been paid for the people cancelled is recorded as a refund due.
 */
export async function cancelRegistration(id: number, who: CancelWho, reason: string | null, admin: string): Promise<CancelResult> {
  const supabase = createSupabaseAdmin()
  const { data: row, error: lookupError } = await supabase.from("registrations").select("*").eq("id", id).maybeSingle()
  if (lookupError) throw lookupError
  if (!row) return { ok: false, status: 404, message: "Registration not found. It may already have been cancelled." }

  const amount = row.amount === null ? null : Number(row.amount)
  const everyone: string = row.attendees || row.name
  let cancelledPeople = everyone
  let stillJoining: string | null = null
  let gone = -1
  if (who !== "all") {
    const couple = row.attendee_count === 2 ? splitCouple(row.attendees ?? "") : null
    if (!couple) {
      return { ok: false, status: 409, message: "Only one person is joining on this registration, so cancel the whole registration instead." }
    }
    gone = who === "first" ? 0 : 1
    cancelledPeople = couple[gone]
    stillJoining = couple[1 - gone]
  }
  const refund = refundDue(row.payment_status, amount, who)

  const { data: logged, error: logError } = await supabase
    .from(TABLE)
    .insert({
      registration_id: row.id,
      scope: who === "all" ? "full" : "partial",
      name: row.name,
      email: row.email,
      team: row.team,
      team_leader_id: row.team_leader_id,
      team_leader_name: row.team_leader_name,
      cancelled_people: cancelledPeople,
      people_cancelled: who === "all" ? (row.attendee_count ?? 1) : 1,
      still_joining: stillJoining,
      payment_status: row.payment_status,
      refund_due: refund,
      reason,
      cancelled_by: admin,
      snapshot: row,
    })
    .select(CANCELLATION_COLUMNS)
    .single()
  if (logError) throw logError
  // If the registration then cannot be changed, the cancellation is not kept either.
  const undoLog = () => supabase.from(TABLE).delete().eq("id", logged.id)

  const photoPaths: string[] = row.photo_paths ?? []

  if (who === "all") {
    const { data: removed, error } = await supabase.from("registrations").delete().eq("id", id).select("id").maybeSingle()
    if (error || !removed) {
      await undoLog()
      if (error) throw error
      return { ok: false, status: 409, message: "This registration was just changed by someone else. Refresh and try again." }
    }
    if (photoPaths.length) await supabase.storage.from(PHOTO_BUCKET).remove(photoPaths)
    if (row.agent_receipt_path) await supabase.storage.from(RECEIPT_BUCKET).remove([row.agent_receipt_path])
    return { ok: true, cancellation: toCancellation(logged), registration: null }
  }

  // One of a couple: the person staying becomes the only person on the registration.
  const keepSecond = gone === 0
  const twoPhotos = photoPaths.length === 2
  const { data: updated, error } = await supabase
    .from("registrations")
    .update({
      attendee_count: 1,
      attendees: stillJoining,
      polo_shirt_size: keepSecond ? (row.polo_shirt_size_2 ?? row.polo_shirt_size) : row.polo_shirt_size,
      polo_shirt_size_2: null,
      birth_date: keepSecond ? (row.birth_date_2 ?? row.birth_date) : row.birth_date,
      birth_date_2: null,
      ...(twoPhotos ? { photo_paths: [photoPaths[1 - gone]] } : {}),
      // One fee instead of two, if the payment had already been recorded.
      amount: amount === null ? null : Math.round((amount - refundDue("verified", amount, who)) * 100) / 100,
    })
    .eq("id", id)
    .eq("attendee_count", 2)
    .select(REGISTRATION_COLUMNS)
    .maybeSingle()
  if (error || !updated) {
    await undoLog()
    if (error) throw error
    return { ok: false, status: 409, message: "This registration was just changed by someone else. Refresh and try again." }
  }
  if (twoPhotos) await supabase.storage.from(PHOTO_BUCKET).remove([photoPaths[gone]])
  return { ok: true, cancellation: toCancellation(logged), registration: toRegistration(updated) }
}

/** Every cancellation, newest first. */
export async function listCancellations(): Promise<Cancellation[]> {
  const { data, error } = await createSupabaseAdmin().from(TABLE).select(CANCELLATION_COLUMNS).order("cancelled_at", { ascending: false }).limit(10_000)
  if (error) throw error
  return (data ?? []).map(toCancellation)
}

/** Ticks a refund as given back (or unticks it). Null when there is no such cancellation. */
export async function setRefunded(id: number, refunded: boolean, admin: string): Promise<Cancellation | null> {
  const { data, error } = await createSupabaseAdmin()
    .from(TABLE)
    .update(refunded ? { refunded_at: new Date().toISOString(), refunded_by: admin } : { refunded_at: null, refunded_by: null })
    .eq("id", id)
    .select(CANCELLATION_COLUMNS)
    .maybeSingle()
  if (error) throw error
  return data ? toCancellation(data) : null
}
