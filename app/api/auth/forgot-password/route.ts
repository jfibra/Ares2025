import { NextResponse } from "next/server"
import { EMAIL_PATTERN } from "@/lib/agent-registration"
import { requestPasswordReset } from "@/lib/password-reset"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * A team leader forgot their password: email them a link to choose a new one.
 * The answer is the same whether or not the email has an account (see lib/password-reset).
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : ""
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    return NextResponse.json({ success: false, message: "Please enter a valid email address." }, { status: 400 })
  }
  try {
    await requestPasswordReset(email)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Password reset email failed:", error)
    return NextResponse.json(
      { success: false, message: "We could not send the email right now. Please try again in a few minutes, or ask the ARES admin." },
      { status: 500 },
    )
  }
}
