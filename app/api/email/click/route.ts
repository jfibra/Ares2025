import { NextResponse } from "next/server"
import { recordClick } from "@/lib/email-log"
import { SITE_URL } from "@/lib/mailer"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** A link in an email: notes that it was pressed, then sends the person on to the page. Only ever to our own site. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const wanted = params.get("u") ?? ""
  const target = wanted === SITE_URL || wanted.startsWith(`${SITE_URL}/`) ? wanted : SITE_URL
  try {
    await recordClick(params.get("t") ?? "")
  } catch (error) {
    console.error("Recording an email click failed:", error)
  }
  return NextResponse.redirect(target, 302)
}
