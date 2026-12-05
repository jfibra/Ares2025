import { timingSafeEqual } from "crypto"
import { NextResponse } from "next/server"
import { sendPendingConfirmationEmails } from "@/lib/confirmation-email"
import { sendConfirmationReminders } from "@/lib/confirmation-reminder"
import { removeUnpaidRegistrations } from "@/lib/unpaid-expiry"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Run on a schedule (about once an hour): removes registrations left unpaid for 3 days and
 * emails those agents, then reminds anyone still not confirmed 24 hours after registering. Needs "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const wanted = Buffer.from(`Bearer ${secret ?? ""}`)
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return NextResponse.json({ success: false, message: "Not allowed." }, { status: 401 })
  }
  try {
    const result = await removeUnpaidRegistrations()
    // Also retries any "you are registered" email that could not be sent earlier.
    const confirmations = await sendPendingConfirmationEmails()
    // After the removals, so nobody is reminded about a registration that was just removed.
    // A problem here must not make the whole job report a failure.
    const reminders = await sendConfirmationReminders().catch((reminderError) => {
      console.error("Sending confirmation reminders failed:", reminderError)
      return { sent: 0, failed: 0, error: true }
    })
    return NextResponse.json({ success: true, ...result, confirmations, reminders })
  } catch (error) {
    console.error("Removing unpaid registrations failed:", error)
    return NextResponse.json({ success: false, message: "Could not remove unpaid registrations." }, { status: 500 })
  }
}
