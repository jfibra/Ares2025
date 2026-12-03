import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { setPaymentTimer } from "@/lib/payment-timer"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Admin: turn the 3-day payment timer off for everyone, or back on. */
export async function PUT(request: Request) {
  if (!(await getAdmin())) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (typeof body?.on !== "boolean") return NextResponse.json({ success: false, message: "Invalid request." }, { status: 400 })
  try {
    return NextResponse.json({ success: true, paymentTimer: await setPaymentTimer(body.on) })
  } catch (error) {
    console.error("Payment timer update failed:", error)
    return NextResponse.json({ success: false, message: "Could not save the timer setting." }, { status: 500 })
  }
}
