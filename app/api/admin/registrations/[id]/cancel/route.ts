import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { cancelRegistration } from "@/lib/cancellation-store"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: { id: string } }

/**
 * An admin cancels a registration: everyone on it ("all"), or one person of a couple who
 * were both joining ("first" / "second"). Allowed at any payment stage; what was paid is
 * kept on the Cancelled list as a refund due.
 */
export async function POST(request: Request, { params }: Context) {
  const admin = await getAdmin()
  if (!admin) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  const id = /^\d+$/.test(params.id) ? Number(params.id) : null
  const body = await request.json().catch(() => null)
  const who = body?.who
  if (id === null || (who !== "all" && who !== "first" && who !== "second")) {
    return NextResponse.json({ success: false, message: "Invalid request." }, { status: 400 })
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : ""
  try {
    const result = await cancelRegistration(id, who, reason || null, admin)
    if (!result.ok) return NextResponse.json({ success: false, message: result.message }, { status: result.status })
    return NextResponse.json({ success: true, cancellation: result.cancellation, registration: result.registration })
  } catch (error) {
    console.error("Cancellation failed:", error)
    return NextResponse.json({ success: false, message: "Could not cancel the registration." }, { status: 500 })
  }
}
