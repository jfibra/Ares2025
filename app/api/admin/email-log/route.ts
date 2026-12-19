import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { sendCustomEmail } from "@/lib/custom-email"
import { customEmailProblem, isSignerId, parseRecipients } from "@/lib/custom-email-rules"
import { loadEmailLog } from "@/lib/email-log"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
// Several addresses, each with files, take a while to send.
export const maxDuration = 60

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

/** Admin: sends an email they wrote themselves, with any files attached, to one or more addresses. */
export async function POST(request: Request) {
  if (!(await getAdmin())) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })
  const form = await request.formData().catch(() => null)
  if (!form) return refuse("The email could not be read. The files may be too large.")

  const field = (key: string) => {
    const value = form.get(key)
    return typeof value === "string" ? value.trim() : ""
  }
  const to = parseRecipients(field("to"))
  const subject = field("subject").replace(/\s+/g, " ")
  const message = field("message")
  const signedBy = field("signedBy") || "team"
  if (!isSignerId(signedBy)) return refuse("Choose who the email is signed by.")
  const files = form.getAll("files").filter((entry): entry is File => entry instanceof File)
  const problem = customEmailProblem(to, subject, message, files)
  if (problem) return refuse(problem)

  try {
    const attachments = await Promise.all(
      files.map(async (file) => ({
        filename: file.name.replace(/[\\/\r\n]/g, "_").slice(0, 150),
        content: Buffer.from(await file.arrayBuffer()),
        contentType: file.type || undefined,
      })),
    )
    const result = await sendCustomEmail(to, subject, message, attachments, signedBy)
    if (result.sent.length === 0) return refuse(`The email could not be sent: ${result.failed[0]?.reason ?? "unknown reason"}`, 502)
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("Custom email failed:", error)
    return refuse("Could not send the email.", 500)
  }
}
