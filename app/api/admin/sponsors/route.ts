import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { addSponsor, countSponsors, listSponsors, removeSponsor, setSponsorPaid } from "@/lib/sponsor-store"
import { LOGO_TYPES, MAX_LOGO_BYTES, sponsorCategory } from "@/lib/sponsors"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const signedOut = () => NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NUMBER = /^\+?[\d\s().-]{7,30}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The sponsors, with their contact details, for the admin. */
export async function GET() {
  if (!(await getAdmin())) return signedOut()
  try {
    return NextResponse.json({ success: true, sponsors: await listSponsors() })
  } catch (error) {
    console.error("Sponsors could not be loaded:", error)
    return refuse("Could not load the sponsors.", 500)
  }
}

/** Registers a sponsor: category, developer name, logo and the contact person's email and number. */
export async function POST(request: Request) {
  if (!(await getAdmin())) return signedOut()
  const form = await request.formData().catch(() => null)
  if (!form) return refuse("The form could not be read. Please try again.")

  const text = (key: string) => {
    const value = form.get(key)
    return typeof value === "string" ? value.trim() : ""
  }
  const category = sponsorCategory(text("category"))
  const developer_name = text("developer_name").replace(/\s+/g, " ")
  const contact_email = text("contact_email").toLowerCase()
  const contact_number = text("contact_number")
  const logo = form.get("logo")

  if (!category) return refuse("Choose a category.")
  if (developer_name.length < 2 || developer_name.length > 120) return refuse("Enter the developer's name.")
  if (!(logo instanceof File) || logo.size === 0) return refuse("Upload the developer's logo.")
  if (!LOGO_TYPES[logo.type]) return refuse("The logo must be a PNG, JPG or WEBP image.")
  if (logo.size > MAX_LOGO_BYTES) return refuse("The logo is larger than 3 MB.")
  if (contact_email.length > 320 || !EMAIL.test(contact_email)) return refuse("Enter a valid email for the contact person.")
  if (!NUMBER.test(contact_number)) return refuse("Enter a valid contact number.")

  try {
    if ((await countSponsors(category.id)) >= category.slots) {
      return refuse(`All ${category.slots} ${category.plural.toLowerCase()} slots are taken. Remove one first, or choose another category.`, 409)
    }
    const sponsor = await addSponsor({ category: category.id, developer_name, contact_email, contact_number }, logo)
    return NextResponse.json({ success: true, sponsor })
  } catch (error) {
    console.error("Sponsor could not be saved:", error)
    return refuse("Could not save the sponsor.", 500)
  }
}

/** Records that a sponsor's payment was received, which puts them on the public page, or undoes it. */
export async function PATCH(request: Request) {
  if (!(await getAdmin())) return signedOut()
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== "string" || !UUID.test(body.id) || typeof body?.paid !== "boolean") return refuse("Invalid request.")
  try {
    const sponsor = await setSponsorPaid(body.id, body.paid)
    if (!sponsor) return refuse("That sponsor was not found. Please refresh.", 404)
    return NextResponse.json({ success: true, sponsor })
  } catch (error) {
    console.error("Sponsor payment could not be changed:", error)
    return refuse("Could not change the payment.", 500)
  }
}

/** Removes a sponsor and its logo: /api/admin/sponsors?id=... */
export async function DELETE(request: Request) {
  if (!(await getAdmin())) return signedOut()
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!UUID.test(id)) return refuse("That sponsor was not found.", 404)
  try {
    if (!(await removeSponsor(id))) return refuse("That sponsor was already removed.", 404)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Sponsor could not be removed:", error)
    return refuse("Could not remove the sponsor.", 500)
  }
}
