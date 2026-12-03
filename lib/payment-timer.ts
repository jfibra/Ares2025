import { createSupabaseAdmin } from "@/lib/supabase-server"
import { UNPAID_RULE_STARTS_AT, type PaymentTimer } from "@/lib/unpaid-rule"

// Server only. The admin's switch for the 3-day payment timer, kept in app_settings.
// Off: nobody is removed for not paying, and no countdown is shown.
// Back on: everyone who has not paid gets a fresh 3 days from the moment it was turned on,
// so nobody is removed for time that passed while the timer was off.

const KEY = "payment_timer"

export async function getPaymentTimer(): Promise<PaymentTimer> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("value,updated_at").eq("key", KEY).maybeSingle()
  if (error) throw error
  if (!data) return { on: true, since: UNPAID_RULE_STARTS_AT }
  const on = data.value !== "off"
  const changed = typeof data.updated_at === "string" ? data.updated_at : UNPAID_RULE_STARTS_AT
  // Never earlier than the day the rule began.
  const since = new Date(changed).getTime() > new Date(UNPAID_RULE_STARTS_AT).getTime() ? changed : UNPAID_RULE_STARTS_AT
  return { on, since }
}

/** Turns the timer on or off. Saving the same choice again changes nothing (the 3 days do not restart). */
export async function setPaymentTimer(on: boolean): Promise<PaymentTimer> {
  const current = await getPaymentTimer()
  if (current.on === on) return current
  const { error } = await createSupabaseAdmin()
    .from("app_settings")
    .upsert({ key: KEY, value: on ? "on" : "off", updated_at: new Date().toISOString() }, { onConflict: "key" })
  if (error) throw error
  return getPaymentTimer()
}
