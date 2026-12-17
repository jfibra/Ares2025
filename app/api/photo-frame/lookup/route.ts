import { NextResponse } from "next/server"
import { EMAIL_PATTERN } from "@/lib/agent-registration"
import { frameAccessFor } from "@/lib/frame-access"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Photo Frame page: checks an email. Only someone whose payment is confirmed gets their photos. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === "string" ? body.email.trim() : ""
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    return NextResponse.json({ success: false, message: "Please enter a valid email address." }, { status: 400 })
  }
  try {
    return NextResponse.json({ success: true, ...(await frameAccessFor(email)) })
  } catch (error) {
    console.error("Photo frame lookup failed:", error)
    return NextResponse.json({ success: false, message: "We could not check your registration. Please try again." }, { status: 500 })
  }
}
