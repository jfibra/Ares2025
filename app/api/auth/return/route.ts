import { NextResponse } from "next/server"
import { HOME_OF, getAccountOpener, setSession } from "@/lib/auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * An admin who opened a team leader's account goes back to their own admin dashboard. Only works
 * from a session that an admin opened (the signed cookie says so), and only while they are still an admin.
 */
export async function POST() {
  try {
    const admin = await getAccountOpener()
    if (!admin) return NextResponse.json({ success: false, message: "This account was not opened by an admin." }, { status: 403 })
    setSession(admin, "admin")
    return NextResponse.json({ success: true, home: HOME_OF.admin })
  } catch (error) {
    console.error("Returning to the admin dashboard failed:", error)
    return NextResponse.json({ success: false, message: "We could not go back to the admin dashboard. Please sign in again." }, { status: 500 })
  }
}
