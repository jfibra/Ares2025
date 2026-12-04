import { NextResponse } from "next/server"
import { setSession } from "@/lib/auth"
import { finishPasswordReset } from "@/lib/password-reset"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const fail = (message: string, status = 400, expired = false) => NextResponse.json({ success: false, message, expired }, { status })

/** Sets the new password from the emailed link, and signs the team leader in. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const password = typeof body?.password === "string" ? body.password : ""
  if (password.length < 8 || password.length > 72) return fail("Your password must be 8 to 72 characters.")
  try {
    const result = await finishPasswordReset(body?.token, password)
    if (!result.ok) {
      return result.reason === "weak"
        ? fail("That password is too easy to guess. Please choose a longer or less common one.")
        : fail("This link can no longer be used. Please ask for a new one.", 410, true)
    }
    // They opened the link from their own inbox, which is what signing in would prove.
    setSession(result.email, "tl")
    return NextResponse.json({ success: true, home: "/tl" })
  } catch (error) {
    console.error("Password reset failed:", error)
    return fail("We could not save your new password. Please try again.", 500)
  }
}
