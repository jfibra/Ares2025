import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { EMAIL_PATTERN, parseRecipients } from "@/lib/custom-email-rules"
import { sendLoggedEmail } from "@/lib/mailer"
import { createSponsorInvite, dropSponsorInvite } from "@/lib/sponsor-invites"
import { LETTER_MAX_RECIPIENTS, readSponsorLetter, sponsorLetterEmail, sponsorLetterProblem, sponsorRegisterUrl } from "@/lib/sponsor-letter"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Admin: sends the sponsorship letter to one developer. The email is built here from what the
 * admin filled in, by the same code that drew their preview, with a private link through which
 * that developer registers as a sponsor. Each address gets its own copy (all with the same link)
 * and its own line in the email log.
 */
export async function POST(request: Request) {
  if (!(await getAdmin())) return NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
  const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })
  const body = await request.json().catch(() => null)
  const letter = readSponsorLetter(body?.letter)
  if (!letter || typeof body?.to !== "string") return refuse("Invalid request.")

  const to = parseRecipients(body.to)
  if (to.length === 0) return refuse("Enter at least one email address.")
  const bad = to.find((address) => address.length > 320 || !EMAIL_PATTERN.test(address))
  if (bad) return refuse(`"${bad}" is not a valid email address.`)
  if (to.length > LETTER_MAX_RECIPIENTS) return refuse(`Send one letter to at most ${LETTER_MAX_RECIPIENTS} addresses.`)
  const problem = sponsorLetterProblem(letter)
  if (problem) return refuse(problem)

  // The developer's own private link to register as a sponsor, in this letter only.
  let token: string
  try {
    token = await createSponsorInvite(letter.company, letter.name, to)
  } catch (error) {
    console.error("Could not make the sponsor's registration link:", error)
    return refuse("Could not make the registration link for this letter. Please try again.", 500)
  }
  const email = sponsorLetterEmail(letter, sponsorRegisterUrl(token))
  const sent: string[] = []
  const failed: { email: string; reason: string }[] = []
  for (const address of to) {
    try {
      await sendLoggedEmail("sponsor", { to: address, ...email })
      sent.push(address)
    } catch (error) {
      console.error(`Could not send the sponsorship letter to ${address}:`, error)
      failed.push({ email: address, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  if (sent.length === 0) await dropSponsorInvite(token).catch(() => undefined)
  if (sent.length === 0) return refuse(`The letter could not be sent: ${failed[0]?.reason ?? "unknown reason"}`, 502)
  return NextResponse.json({ success: true, sent, failed })
}
