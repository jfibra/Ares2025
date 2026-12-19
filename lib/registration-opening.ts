// The moment agent registration opens. Until then /registration shows a countdown
// instead of the form. Change this one line to move the opening.
// For testing before that, set NEXT_PUBLIC_REGISTRATION_OPENS_AT in .env.local to an earlier moment.
export const REGISTRATION_OPENS_AT =
  process.env.NEXT_PUBLIC_REGISTRATION_OPENS_AT || "2026-11-28T08:00:00+08:00" // Nov 28, 2026, 8:00 AM Philippine time

export const registrationOpensAtMs = new Date(REGISTRATION_OPENS_AT).getTime()

// Registration has two parts. From the opening above, only people who attended ARES 2025 may
// register (pre-registration). From the moment below, everyone may, first come, first served,
// until the slots are filled. Change this one line to move general registration.
export const GENERAL_REGISTRATION_OPENS_AT = "2026-12-05T08:00:00+08:00" // Dec 5, 2026, 8:00 AM Philippine time

/** The pre-registration days as announced to ARES 2025 attendees. It ends when general registration opens. */
export const PRE_REGISTRATION_DATES = "December 1-4, 2026"

export const generalRegistrationOpensAtMs = new Date(GENERAL_REGISTRATION_OPENS_AT).getTime()

/** Shown to someone who did not attend ARES 2025 and tries to register during pre-registration. */
export const GENERAL_REGISTRATION_NOTICE =
  "General Registration will be open on December 5, 2026, 8:00 AM, on a first-come, first-served basis."

/**
 * Slots the admin added that are not open yet: `slots` of them open at `at`. Until then they
 * cannot be registered for. Null when every slot is open.
 */
export type SlotOpening = { at: string; slots: number }

/** A moment as people read it, in Philippine time: "Monday, January 5, 2027 at 8:00 AM". */
export function formatOpening(at: string | number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
      .formatToParts(new Date(at))
      .map((part) => [part.type, part.value]),
  )
  return `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year} at ${parts.hour}:${parts.minute} ${parts.dayPeriod}`
}

/** What someone is told when no slot is open but more are on their way. */
export const slotsOpeningNotice = (opening: SlotOpening) =>
  `${opening.slots.toLocaleString()} more ${opening.slots === 1 ? "slot opens" : "slots open"} on ${formatOpening(opening.at)}, Philippine time, first come, first served.`
