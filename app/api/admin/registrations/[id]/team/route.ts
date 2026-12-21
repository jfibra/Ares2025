import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { dashboardLeaderOf } from "@/lib/co-leaders"
import { REGISTRATION_COLUMNS, TEAM_LEADER_COLUMNS, type Registration, type TeamLeader } from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: { id: string } }

const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status })

/**
 * An admin puts a registered guest on a team, so that team's leader handles the registration
 * (takes the payment and confirms it), or takes the guest back (`team_leader_id: null`) so the
 * admin handles it again. Only while the guest has not paid, so no money changes hands twice.
 * An agent who registered with no team leader (they typed a team that is not in the list, say)
 * can be put on their team leader's team the same way; they then belong to that team leader.
 */
export async function PATCH(request: Request, { params }: Context) {
  if (!(await getAdmin())) return fail("Not signed in.", 401)
  const id = /^\d+$/.test(params.id) ? Number(params.id) : null
  const body = await request.json().catch(() => null)
  const leaderId: unknown = body?.team_leader_id
  if (id === null || !(leaderId === null || (typeof leaderId === "number" && Number.isInteger(leaderId) && leaderId > 0))) {
    return fail("Invalid request.")
  }

  try {
    const supabase = createSupabaseAdmin()
    let change: { team_leader_id: number | null; team_leader_name: string | null; team?: string }
    if (leaderId === null) {
      change = { team_leader_id: null, team_leader_name: null }
    } else {
      const { data: chosen, error } = await supabase.from("team_leaders").select(TEAM_LEADER_COLUMNS).eq("id", leaderId).maybeSingle()
      if (error) throw error
      if (!chosen) return fail("That team leader was not found. Please refresh and try again.", 404)
      // A team with several team leaders shares one dashboard.
      const leader = await dashboardLeaderOf(chosen as TeamLeader)
      change = { team_leader_id: leader.id, team_leader_name: leader.name, team: leader.team }
    }

    const { data: current, error: findError } = await supabase.from("registrations").select("guest_type,team_leader_id").eq("id", id).maybeSingle()
    if (findError) throw findError
    if (!current) return fail("Registration not found.", 404)
    const guest = Boolean(current.guest_type)
    // An agent is only ever moved from "no team leader" to a team leader, never between team leaders or back.
    if (!guest && (leaderId === null || current.team_leader_id !== null)) return fail("Only an agent with no team leader can be moved to a team leader here.", 409)

    let update = supabase.from("registrations").update(change).eq("id", id).eq("payment_status", "unpaid")
    update = guest ? update.not("guest_type", "is", null) : update.is("guest_type", null).is("team_leader_id", null)
    const { data, error } = await update.select(REGISTRATION_COLUMNS).maybeSingle()
    if (error) throw error
    if (!data) {
      return fail(`This ${guest ? "guest" : "agent"}'s payment was already recorded, so the team cannot be changed. Undo the payment first.`, 409)
    }
    return NextResponse.json({ success: true, registration: { ...data, amount: data.amount === null ? null : Number(data.amount) } as Registration })
  } catch (error) {
    console.error("Guest team change failed:", error)
    return fail("Could not change the team. Please try again.", 500)
  }
}
