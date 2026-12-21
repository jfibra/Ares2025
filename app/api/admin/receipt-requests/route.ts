import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { sendLoggedEmail } from "@/lib/mailer"
import { receiptRequestEmail, receiptRequestStatus, sendReceiptRequestBatch } from "@/lib/receipt-request"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })

/** Admin: how many people paid without a receipt, and how many of them have been asked for one. */
export async function GET() {
  if (!(await getAdmin())) return fail("Not signed in.", 401)
  try {
    return NextResponse.json({ success: true, ...(await receiptRequestStatus()) })
  } catch (error) {
    console.error("Receipt request status failed:", error)
    return fail("Could not load who still has to upload a receipt.", 500)
  }
}

/** Admin: send a test copy to the admin's own email, or ask the next few people for their receipt. */
export async function POST(request: Request) {
  const admin = await getAdmin()
  if (!admin) return fail("Not signed in.", 401)
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === "test") {
      await sendLoggedEmail("test", { to: admin, ...receiptRequestEmail("Juan Dela Cruz") })
      return NextResponse.json({ success: true, sentTo: admin })
    }
    if (body?.action === "send") return NextResponse.json({ success: true, ...(await sendReceiptRequestBatch()) })
    return fail("Invalid request.")
  } catch (error) {
    console.error("Sending receipt requests failed:", error)
    return fail(error instanceof Error && /Email is not set up/.test(error.message) ? error.message : "Could not send the email. Please try again.", 500)
  }
}
