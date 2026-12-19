import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { OpeningTimeNeeded, setSlotLimit } from "@/lib/payments"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Sets how many people can register in total. Registration closes by itself once they are taken.
 * Adding slots needs `opensAt`, the moment they open for registration. With the same total,
 * `opensAt` moves the opening of the slots that are still waiting.
 */
export async function PUT(request: Request) {
  if (!(await getAdmin())) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  const body = await request.json().catch(() => null)
  const slots = typeof body?.slots === "number" ? body.slots : Number.NaN
  if (!Number.isInteger(slots) || slots < 0 || slots > 100_000) {
    return NextResponse.json({ success: false, message: "Enter a whole number of slots." }, { status: 400 })
  }
  const given = body?.opensAt
  const moment = typeof given === "string" && given ? new Date(given).getTime() : null
  if (moment !== null && !Number.isFinite(moment)) {
    return NextResponse.json({ success: false, message: "Enter the date and time the slots open." }, { status: 400 })
  }
  // More than a year away is a mistyped year.
  if (moment !== null && moment > Date.now() + 366 * 86_400_000) {
    return NextResponse.json({ success: false, message: "The opening is more than a year away. Check the date." }, { status: 400 })
  }
  try {
    const saved = await setSlotLimit(slots, moment === null ? null : new Date(moment).toISOString())
    return NextResponse.json({ success: true, ...saved })
  } catch (error) {
    if (error instanceof OpeningTimeNeeded) {
      return NextResponse.json({ success: false, message: "Choose the date and time the added slots open for registration." }, { status: 400 })
    }
    console.error("Slot limit update failed:", error)
    return NextResponse.json({ success: false, message: "Could not save the number of slots." }, { status: 500 })
  }
}
