// Cancelled registrations. Shared by the admin dashboard (browser) and the API (server).

import type { PaymentStatus } from "@/lib/registrations"

/** Who is cancelling: everyone on the registration, or one person of a couple who were both joining. */
export type CancelWho = "all" | "first" | "second"

export type Cancellation = {
  id: number
  registration_id: number
  /** "full": the whole registration was cancelled. "partial": one person of a couple; the other stays registered. */
  scope: "full" | "partial"
  name: string
  email: string
  team: string
  team_leader_id: number | null
  team_leader_name: string | null
  cancelled_people: string
  people_cancelled: number
  still_joining: string | null
  payment_status: PaymentStatus
  /** What had been paid for the people cancelled. 0 when nothing was paid. */
  refund_due: number
  refunded_at: string | null
  refunded_by: string | null
  reason: string | null
  cancelled_by: string
  cancelled_at: string
}

export const CANCELLATION_COLUMNS =
  "id,registration_id,scope,name,email,team,team_leader_id,team_leader_name,cancelled_people,people_cancelled,still_joining,payment_status,refund_due,refunded_at,refunded_by,reason,cancelled_by,cancelled_at"

/** Who holds the money for a payment at this stage, in plain words. */
export const MONEY_HOLDER: Record<PaymentStatus, string> = {
  unpaid: "Nothing was paid",
  paid_to_tl: "Paid to the team leader",
  remitted: "Sent to the admin, not yet verified",
  verified: "Received by the admin",
}

/** What had been paid for the people cancelled: all of it, or one person's half of a couple's payment. */
export function refundDue(paymentStatus: PaymentStatus, amount: number | null, who: CancelWho): number {
  if (paymentStatus === "unpaid" || !amount) return 0
  return who === "all" ? amount : Math.round((amount / 2) * 100) / 100
}
