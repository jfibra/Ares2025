import { createSupabaseAdmin } from "@/lib/supabase-server"
import { UNPAID_RULE_STARTS_AT, type PaymentTimer } from "@/lib/unpaid-rule"

// Server only. The admin's switch for the 3-day payment timer, kept in app_settings.
// Off: nobody is removed for not paying. Only the admin knows it is off: team leaders and agents
// still see the 3 days and the countdowns exactly as before (see `publicPaymentTimer`).
// Back on: everyone who has not paid gets a fresh 3 days from the moment it was turned on,
// so nobody is removed for time that passed while the timer was off.

const KEY = "payment_timer"
/** When the timer was last turned ON. Turning it off leaves this alone, so the countdowns others see do not move. */
const SINCE_KEY = "payment_timer_since"

const laterOf = (a: string, b: string) => (new Date(a).getTime() > new Date(b).getTime() ? a : b)

/** The real setting. Only the admin may be shown `on: false`. */
export async function getPaymentTimer(): Promise<PaymentTimer> {
  const { data, error } = await createSupabaseAdmin().from("app_settings").select("key,value,updated_at").in("key", [KEY, SINCE_KEY])
  if (error) throw error
  const row = (key: string) => (data ?? []).find((item) => item.key === key)
  const state = row(KEY)
  const on = state?.value !== "off"
  const turnedOn = row(SINCE_KEY)?.value
  // Before the "since" row existed, turning the timer on was recorded only as the switch's own time.
  const since =
    typeof turnedOn === "string" && !Number.isNaN(new Date(turnedOn).getTime())
      ? turnedOn
      : on && typeof state?.updated_at === "string"
        ? state.updated_at
        : UNPAID_RULE_STARTS_AT
  // Never earlier than the day the rule began.
  return { on, since: laterOf(since, UNPAID_RULE_STARTS_AT) }
}

/**
 * What team leaders, team accounts and agents are given: always "on". That the admin has turned
 * the timer off is for the admin alone; everyone else keeps seeing the same 3-day countdown.
 */
export const publicPaymentTimer = (timer: PaymentTimer): PaymentTimer => ({ on: true, since: timer.since })

/** Turns the timer on or off. Saving the same choice again changes nothing (the 3 days do not restart). */
export async function setPaymentTimer(on: boolean): Promise<PaymentTimer> {
  const current = await getPaymentTimer()
  if (current.on === on) return current
  const now = new Date().toISOString()
  const rows = [{ key: KEY, value: on ? "on" : "off", updated_at: now }, ...(on ? [{ key: SINCE_KEY, value: now, updated_at: now }] : [])]
  const { error } = await createSupabaseAdmin().from("app_settings").upsert(rows, { onConflict: "key" })
  if (error) throw error
  return getPaymentTimer()
}
