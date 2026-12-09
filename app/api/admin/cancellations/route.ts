import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { listCancellations, setRefunded } from "@/lib/cancellation-store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const signedOut = () => NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })

/** The cancelled registrations, newest first. */
export async function GET() {
  if (!(await getAdmin())) return signedOut()
  try {
    return NextResponse.json({ success: true, cancellations: await listCancellations() })
  } catch (error) {
    console.error("Cancellations could not be loaded:", error)
    return NextResponse.json({ success: false, message: "Could not load the cancellations." }, { status: 500 })
  }
}

/** Ticks a cancellation's refund as given back, or unticks it. */
export async function PATCH(request: Request) {
  const admin = await getAdmin()
  if (!admin) return signedOut()
  const body = await request.json().catch(() => null)
  if (!Number.isInteger(body?.id) || typeof body?.refunded !== "boolean") {
    return NextResponse.json({ success: false, message: "Invalid request." }, { status: 400 })
  }
  try {
    const cancellation = await setRefunded(body.id, body.refunded, admin)
    if (!cancellation) return NextResponse.json({ success: false, message: "That cancellation was not found." }, { status: 404 })
    return NextResponse.json({ success: true, cancellation })
  } catch (error) {
    console.error("Refund could not be updated:", error)
    return NextResponse.json({ success: false, message: "Could not update the refund." }, { status: 500 })
  }
}
