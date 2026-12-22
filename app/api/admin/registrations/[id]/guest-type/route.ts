import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { REGISTRATION_COLUMNS, type Registration } from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: { id: string } }

const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })

/**
 * An admin corrects whether a guest is an LR agent. The mark is set at registration from the
 * guest's email, so an LR agent who registered with another email is marked "not in LR" until
 * the admin changes it here. Only the mark changes: the name, team and handler stay as they are.
 */
export async function PATCH(request: Request, { params }: Context) {
  if (!(await getAdmin())) return fail("Not signed in.", 401)
  const id = /^\d+$/.test(params.id) ? Number(params.id) : null
  const body = await request.json().catch(() => null)
  const guestType: unknown = body?.guest_type
  if (id === null || (guestType !== "lr_agent" && guestType !== "non_lr")) return fail("Invalid request.")

  try {
    // Only a guest has this mark: an ordinary registration is never turned into a guest here.
    const { data, error } = await createSupabaseAdmin()
      .from("registrations")
      .update({ guest_type: guestType })
      .eq("id", id)
      .not("guest_type", "is", null)
      .select(REGISTRATION_COLUMNS)
      .maybeSingle()
    if (error) throw error
    if (!data) return fail("Guest not found. Please refresh and try again.", 404)
    return NextResponse.json({ success: true, registration: { ...data, amount: data.amount === null ? null : Number(data.amount) } as Registration })
  } catch (error) {
    console.error("Guest LR mark change failed:", error)
    return fail("Could not change the LR agent mark. Please try again.", 500)
  }
}
