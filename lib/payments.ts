import { randomUUID } from "crypto"
import {
  REGISTRATION_COLUMNS,
  REMITTANCE_COLUMNS,
  toRemittance,
  type Registration,
  type Remittance,
} from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import { getPaymentTimer, publicPaymentTimer } from "@/lib/payment-timer"
import { DEFAULT_PAYMENT_TIMER, type PaymentTimer } from "@/lib/unpaid-rule"
import type { SlotOpening } from "@/lib/registration-opening"

// Server only.

export const RECEIPT_BUCKET = "remittance-receipts"
const FEE_KEY = "registration_fee"

/** The registration fee per agent, or null until an admin sets it. */
export async function getRegistrationFee(): Promise<number | null> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("value").eq("key", FEE_KEY).maybeSingle()
  if (error) throw error
  const fee = data ? Number(data.value) : NaN
  return Number.isFinite(fee) && fee >= 0 ? fee : null
}

/** When the fee was last changed, or null if it was never set. Someone who registered before this and has not paid owes the new fee. */
export async function getFeeChangedAt(): Promise<string | null> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("updated_at").eq("key", FEE_KEY).maybeSingle()
  if (error) throw error
  return data?.updated_at ?? null
}

export async function setRegistrationFee(fee: number) {
  // Saving the same fee again is not a change, so it must not move the "changed at" time.
  if ((await getRegistrationFee()) === fee) return
  const { error } = await createSupabaseAdmin()
    .from("app_settings")
    .upsert({ key: FEE_KEY, value: fee.toFixed(2), updated_at: new Date().toISOString() }, { onConflict: "key" })
  if (error) throw error
}

const SLOTS_KEY = "registration_slots"
/** How many people can register until an admin changes it in Settings. */
export const DEFAULT_SLOT_LIMIT = 300

/** The most people who may register. A couple who are both joining takes two slots. */
export async function getSlotLimit(): Promise<number> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("value").eq("key", SLOTS_KEY).maybeSingle()
  if (error) throw error
  const limit = data ? Number(data.value) : NaN
  return Number.isInteger(limit) && limit >= 0 ? limit : DEFAULT_SLOT_LIMIT
}

const SLOTS_OPENING_KEY = "registration_slots_opening"

/** The added slots that are still waiting for their opening time, or null when every slot is open. */
export async function getSlotOpening(): Promise<SlotOpening | null> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("value").eq("key", SLOTS_OPENING_KEY).maybeSingle()
  if (error) throw error
  if (!data?.value) return null
  try {
    const { at, slots } = JSON.parse(data.value) as Partial<SlotOpening>
    const moment = typeof at === "string" ? new Date(at).getTime() : NaN
    // Once the time has come the slots are simply open: nothing needs to run at that moment.
    if (!Number.isFinite(moment) || moment <= Date.now() || !Number.isInteger(slots) || (slots as number) <= 0) return null
    return { at: new Date(moment).toISOString(), slots: slots as number }
  } catch {
    return null
  }
}

/** Thrown when slots are added without saying when they open. */
export class OpeningTimeNeeded extends Error {}

/**
 * Sets the total number of slots. Slots that are added open at `opensAt`, which is then required;
 * until that moment they cannot be registered for. A time that has already come opens them at once.
 * With the total unchanged, `opensAt` moves the opening of the slots that are still waiting.
 */
export async function setSlotLimit(limit: number, opensAt?: string | null): Promise<{ slots: number; opening: SlotOpening | null }> {
  const supabase = createSupabaseAdmin()
  const [current, waiting] = await Promise.all([getSlotLimit(), getSlotOpening()])
  const added = limit - current
  if (added > 0 && !opensAt) throw new OpeningTimeNeeded()
  const at = opensAt ?? waiting?.at ?? null
  // Lowering the total takes from the slots that are still waiting first.
  const held = Math.min(limit, Math.max(0, (waiting?.slots ?? 0) + added))
  const opening = held > 0 && at && new Date(at).getTime() > Date.now() ? { at: new Date(at).toISOString(), slots: held } : null

  const now = new Date().toISOString()
  // The waiting slots are saved first, so added slots are never open before their time.
  if (opening) {
    const { error } = await supabase.from("app_settings").upsert({ key: SLOTS_OPENING_KEY, value: JSON.stringify(opening), updated_at: now }, { onConflict: "key" })
    if (error) throw error
  }
  const { error } = await supabase.from("app_settings").upsert({ key: SLOTS_KEY, value: String(limit), updated_at: now }, { onConflict: "key" })
  if (error) throw error
  if (!opening) {
    const { error: clearError } = await supabase.from("app_settings").delete().eq("key", SLOTS_OPENING_KEY)
    if (clearError) throw clearError
  }
  return { slots: limit, opening }
}

/** Slots still open: the limit minus every person already registered, paid or not. */
export async function getSlotsLeft(): Promise<number> {
  return (await getSlotStatus()).left
}

/**
 * The slots that can be registered for now and how many of them are still open. Added slots that
 * are waiting for their opening time are not counted in either; `opening` says when they open.
 */
export async function getSlotStatus(): Promise<{ limit: number; left: number; opening: SlotOpening | null }> {
  const supabase = createSupabaseAdmin()
  const [total, opening, taken] = await Promise.all([getSlotLimit(), getSlotOpening(), supabase.from("registrations").select("attendee_count").limit(100_000)])
  if (taken.error) throw taken.error
  const people = (taken.data ?? []).reduce((sum, row) => sum + (row.attendee_count ?? 1), 0)
  const limit = Math.max(0, total - (opening?.slots ?? 0))
  return { limit, left: Math.max(0, limit - people), opening }
}

/** Everything a dashboard shows. `teamLeaderId` limits it to one team leader's own records. */
export async function loadDashboardData(teamLeaderId?: number): Promise<{
  registrations: Registration[]
  remittances: Remittance[]
  fee: number | null
  /** When the fee last changed: unpaid registrations made before this now owe the new fee. */
  feeChangedAt: string | null
  slotLimit: number
  /** Added slots that are not open yet, counted in `slotLimit`. */
  slotOpening: SlotOpening | null
  /** The 3-day payment timer. Only the admin is told when it is off; a team leader always gets "on". */
  paymentTimer: PaymentTimer
}> {
  const supabase = createSupabaseAdmin()
  let registrations = supabase.from("registrations").select(REGISTRATION_COLUMNS).order("registration_date", { ascending: false })
  let remittances = supabase.from("remittances").select(REMITTANCE_COLUMNS).order("submitted_at", { ascending: false })
  if (teamLeaderId !== undefined) {
    registrations = registrations.eq("team_leader_id", teamLeaderId)
    remittances = remittances.eq("team_leader_id", teamLeaderId)
  }
  const [regs, rems, fee, slotLimit, slotOpening, feeChangedAt, paymentTimer] = await Promise.all([
    registrations,
    remittances,
    getRegistrationFee(),
    getSlotLimit(),
    getSlotOpening(),
    getFeeChangedAt().catch(() => null),
    getPaymentTimer().catch(() => DEFAULT_PAYMENT_TIMER),
  ])
  if (regs.error) throw regs.error
  if (rems.error) throw rems.error
  return {
    registrations: (regs.data ?? []).map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) })) as Registration[],
    remittances: (rems.data ?? []).map((r) => toRemittance(r as Record<string, unknown>)),
    fee,
    feeChangedAt,
    slotLimit,
    slotOpening,
    paymentTimer: teamLeaderId === undefined ? paymentTimer : publicPaymentTimer(paymentTimer),
  }
}

export type ConfirmResult =
  | { ok: true; registration: Registration }
  | { ok: false; status: number; message: string }

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024
const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
}

/**
 * Reads a "payment received" request. It is JSON, or a form when a receipt comes with it.
 * Null when the request is not valid.
 */
export async function readPaymentRequest(request: Request): Promise<{ received: boolean; receipt: File | null } | null> {
  if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null)
    const value = form?.get("confirmed_by_tl")
    if (!form || (value !== "true" && value !== "false")) return null
    const receipt = form.get("receipt")
    return { received: value === "true", receipt: receipt instanceof File && receipt.size > 0 ? receipt : null }
  }
  const body = await request.json().catch(() => null)
  return typeof body?.confirmed_by_tl === "boolean" ? { received: body.confirmed_by_tl, receipt: null } : null
}

/**
 * "I received this agent's payment" (or undo it). `teamLeaderId` restricts a team
 * leader to their own agents; admins pass undefined.
 *
 * A payment is only confirmed with a receipt on file: the one the agent uploaded, or `receipt`,
 * attached by whoever confirms it.
 */
export async function setPaymentReceived(id: number, received: boolean, teamLeaderId?: number, receipt?: File | null): Promise<ConfirmResult> {
  const supabase = createSupabaseAdmin()
  let fee: number | null = null
  if (received) {
    fee = await getRegistrationFee()
    if (fee === null) {
      return { ok: false, status: 409, message: "The registration fee has not been set yet. Ask the admin to set it first." }
    }
  }

  // Each person pays the fee, so a couple who are both joining owes double.
  let lookup = supabase.from("registrations").select("attendee_count,team_leader_id,agent_receipt_path").eq("id", id)
  if (teamLeaderId !== undefined) lookup = lookup.eq("team_leader_id", teamLeaderId)
  const { data: row, error: lookupError } = await lookup.maybeSingle()
  if (lookupError) throw lookupError
  const people = row?.attendee_count ?? 1
  // A registration with no team leader (theirs is not joining) is managed by the admin: the agent
  // pays the admin directly, so the admin's confirmation makes it fully paid, with no remittance.
  const adminManaged = teamLeaderId === undefined && Boolean(row) && row?.team_leader_id === null
  const paidStatus = adminManaged ? "verified" : "paid_to_tl"

  // The receipt attached with the confirmation, stored before the payment is marked as received.
  let receiptPath: string | null = null
  if (received && row) {
    if (receipt) {
      if (receipt.size > MAX_RECEIPT_BYTES) return { ok: false, status: 400, message: "The receipt file is larger than 5 MB." }
      const extension = RECEIPT_TYPES[receipt.type]
      if (!extension) return { ok: false, status: 400, message: "The receipt must be a JPG, PNG, WEBP or HEIC image, or a PDF." }
      receiptPath = `agents/${id}/${randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .upload(receiptPath, Buffer.from(await receipt.arrayBuffer()), { contentType: receipt.type, upsert: false })
      if (uploadError) throw uploadError
    } else if (!row.agent_receipt_path) {
      return { ok: false, status: 400, message: "Attach a photo or screenshot of the receipt to confirm this payment." }
    }
  }
  const dropNewReceipt = async () => {
    if (receiptPath) await supabase.storage.from(RECEIPT_BUCKET).remove([receiptPath])
  }

  let query = supabase
    .from("registrations")
    .update(
      received
        ? {
            confirmed_by_tl: true,
            confirmed_at: new Date().toISOString(),
            payment_status: paidStatus,
            amount: (fee ?? 0) * people,
            ...(receiptPath ? { agent_receipt_path: receiptPath, agent_receipt_at: new Date().toISOString() } : {}),
          }
        : { confirmed_by_tl: false, confirmed_at: null, payment_status: "unpaid", amount: null },
    )
    .eq("id", id)
    // Only these moves are allowed; anything already sent to the admin is locked.
    .eq("payment_status", received ? "unpaid" : paidStatus)
  // "verified" may only be undone here for an admin-managed registration, never one paid through a remittance.
  if (adminManaged) query = query.is("team_leader_id", null).is("remittance_id", null)
  if (teamLeaderId !== undefined) query = query.eq("team_leader_id", teamLeaderId)

  const { data, error } = await query.select(REGISTRATION_COLUMNS).maybeSingle()
  if (error || !data) await dropNewReceipt() // nothing was recorded, so drop the file
  if (error) throw error
  // A newer receipt replaces the earlier one.
  if (data && receiptPath && row?.agent_receipt_path) await supabase.storage.from(RECEIPT_BUCKET).remove([row.agent_receipt_path])
  if (!data) {
    return {
      ok: false,
      status: 409,
      message: received
        ? "This registration is no longer pending. Refresh to see its current status."
        : "This payment has already been sent to the admin, so it can no longer be undone.",
    }
  }
  return { ok: true, registration: { ...data, amount: data.amount === null ? null : Number(data.amount) } as Registration }
}

