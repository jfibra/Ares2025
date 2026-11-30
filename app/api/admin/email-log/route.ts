import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { loadEmailLog } from "@/lib/email-log"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Admin: every email the site sent, newest first, and whether each was seen. */
export async function GET() {
  if (!(await getAdmin())) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  try {
    return NextResponse.json({ success: true, ...(await loadEmailLog()) })
  } catch (error) {
    console.error("Email log failed:", error)
    return NextResponse.json({ success: false, message: "Could not load the email log." }, { status: 500 })
  }
}
