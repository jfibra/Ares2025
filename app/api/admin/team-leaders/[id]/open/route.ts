import { NextResponse } from "next/server"
import { HOME_OF, getAdmin, setSession } from "@/lib/auth"
import { createSupabaseAdmin } from "@/lib/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })

/**
 * An admin opens a team leader's account: this browser is signed in as that team leader, with a
 * note of which admin did it. They see and can do exactly what the team leader can, and go back
 * to the admin dashboard through /api/auth/return. The team leader's password is not involved.
 */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const admin = await getAdmin()
  if (!admin) return fail("Not signed in.", 401)
  const id = /^\d+$/.test(params.id) ? Number(params.id) : null
  if (id === null) return fail("Invalid request.")
  try {
    const { data: leader, error } = await createSupabaseAdmin().from("team_leaders").select("id,name,email,team").eq("id", id).maybeSingle()
    if (error) throw error
    if (!leader) return fail("That team leader was not found. Please refresh and try again.", 404)
    setSession(String(leader.email).toLowerCase(), "tl", admin)
    console.info(`Admin ${admin} opened the account of team leader ${leader.id} (${leader.team}).`)
    return NextResponse.json({ success: true, home: HOME_OF.tl })
  } catch (error) {
    console.error("Opening a team leader's account failed:", error)
    return fail("We could not open this account. Please try again.", 500)
  }
}
