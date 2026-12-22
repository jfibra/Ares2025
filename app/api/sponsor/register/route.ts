import { NextResponse } from "next/server"
import { claimSponsorInvite, resolveSponsorInvite } from "@/lib/sponsor-invites"
import { addSponsor, countSponsors, removeSponsor } from "@/lib/sponsor-store"
import { LOGO_TYPES, MAX_LOGO_BYTES, SPONSOR_EMAIL, SPONSOR_NUMBER, sponsorCategory, sponsorPackage } from "@/lib/sponsors"
import { getTlPaymentDetails } from "@/lib/tl-payment"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const refuse = (message: string, status = 400, field?: string) => NextResponse.json({ success: false, field, message }, { status })

/**
 * A developer registers as a sponsor through the private link in their sponsorship letter:
 * Major or Minor, their contact person and their logo. They are "unpaid", and not yet on the
 * public page, until the admin confirms their payment. The answer carries where to pay.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null)
  if (!form) return refuse("The form could not be read. The logo may be too large.")
  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === "string" ? value.trim() : ""
  }
  const chosen = sponsorPackage(text("package"))
  const category = chosen ? sponsorCategory(chosen.id) : undefined
  const developer_name = text("developer_name").replace(/\s+/g, " ")
  const contact_email = text("contact_email").toLowerCase()
  const contact_number = text("contact_number")
  const logo = form.get("logo")

  if (!chosen || !category) return refuse("Choose Major or Minor.", 400, "package")
  if (developer_name.length < 2 || developer_name.length > 120) return refuse("Enter your company's name.", 400, "developer_name")
  if (contact_email.length > 320 || !SPONSOR_EMAIL.test(contact_email)) return refuse("Enter a valid email address.", 400, "contact_email")
  if (!SPONSOR_NUMBER.test(contact_number)) return refuse("Enter a valid contact number.", 400, "contact_number")
  if (!(logo instanceof File) || logo.size === 0) return refuse("Upload your company's logo.", 400, "logo")
  if (!LOGO_TYPES[logo.type]) return refuse("The logo must be a PNG, JPG or WEBP image.", 400, "logo")
  if (logo.size > MAX_LOGO_BYTES) return refuse("The logo is larger than 3 MB.", 400, "logo")

  try {
    const invite = await resolveSponsorInvite(text("token"))
    if (!invite) return refuse("This link is not valid. Please use the link in your sponsorship letter, or contact us.", 403)
    if (invite.sponsor) return refuse("This link was already used to register. Refresh the page to see your registration.", 409)
    if ((await countSponsors(category.id)) >= category.slots) {
      return refuse(`All ${category.slots} ${category.label} places have been taken. Please choose the other package, or contact us.`, 409, "package")
    }

    const sponsor = await addSponsor({ category: category.id, developer_name, contact_email, contact_number, payment_status: "unpaid" }, logo)
    if (!(await claimSponsorInvite(invite.id, sponsor.id))) {
      await removeSponsor(sponsor.id)
      return refuse("This link was already used to register. Refresh the page to see your registration.", 409)
    }
    const payment = await getTlPaymentDetails("admin").catch(() => null)
    return NextResponse.json({ success: true, sponsor: { developer_name: sponsor.developer_name, logo_url: sponsor.logo_url, package: chosen.id, paid: false }, payment }, { status: 201 })
  } catch (error) {
    console.error("Sponsor registration failed:", error)
    return refuse("Could not register right now. Please try again in a moment.", 500)
  }
}
