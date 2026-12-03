import { DirectoryRecordIncompleteError, DirectoryUnavailableError, lookupAgent, type DirectoryAgent } from "@/lib/agent-directory"
import { isPastAttendee } from "@/lib/past-attendees"
import { generalRegistrationOpensAtMs } from "@/lib/registration-opening"
import { TEAM_LEADER_COLUMNS, type TeamLeader } from "@/lib/registrations"
import { createSupabaseAdmin } from "@/lib/supabase-server"
import { dashboardLeaderOf, sharedLeaderForTeam } from "@/lib/co-leaders"
import { ADMIN_TEAMS, isAdminTeam } from "@/lib/direct-teams"
import { getAssignmentForTeam, normaliseTeam, type TlAssignment } from "@/lib/tl-assignments"

export const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

/**
 * The registered team leader for an agent: the one the admin chose for the team (if they have
 * registered), else matched by the leader's email in the LR records, else by team name.
 */
async function findTeamLeaderFor(agent: DirectoryAgent, assigned: TlAssignment | null): Promise<TeamLeader | null> {
  const { data, error } = await createSupabaseAdmin().from("team_leaders").select(TEAM_LEADER_COLUMNS)
  if (error) throw error
  const leaders = (data ?? []) as TeamLeader[]
  // A team with several team leaders shares one dashboard: every agent of the team goes there.
  const shared = sharedLeaderForTeam(agent.team, leaders)
  if (shared) return shared
  if (assigned) {
    const chosen = leaders.find((leader) => leader.email === assigned.email)
    if (chosen) return dashboardLeaderOf(chosen)
  }
  if (agent.team_leader_email) {
    const byEmail = leaders.find((leader) => leader.email === agent.team_leader_email)
    if (byEmail) return dashboardLeaderOf(byEmail)
  }
  const team = normaliseTeam(agent.team)
  const sameTeam = leaders.filter((leader) => normaliseTeam(leader.team) === team)
  // Only trust a team-name match when it points at exactly one leader.
  return sameTeam.length === 1 ? sameTeam[0] : null
}

/** True when this agent's team leader told us they are not joining: matched by email, else by team name. */
async function teamLeaderDeclined(agent: DirectoryAgent): Promise<boolean> {
  const { data, error } = await createSupabaseAdmin().from("team_leader_declines").select("email,team")
  if (error) throw error
  const declines = (data ?? []) as { email: string; team: string }[]
  if (agent.team_leader_email && declines.some((decline) => decline.email === agent.team_leader_email)) return true
  const team = normaliseTeam(agent.team)
  return declines.some((decline) => normaliseTeam(decline.team) === team)
}

/**
 * What someone types about themselves when the LR records do not have their email (they changed
 * it, or their record has no team) but the admin put them on the ARES 2025 list.
 * `team` is a choice from `manualTeamOptions`: "tl:<id>", "admin:<team>" or "other:<team name>".
 */
export type ManualDetails = { name: string; contact_number: string; team: string }
export type TeamOption = { value: string; label: string }

/** The teams such a person can pick: every registered team leader's team, and the teams the admin handles. */
export async function manualTeamOptions(): Promise<TeamOption[]> {
  const { data, error } = await createSupabaseAdmin().from("team_leaders").select(TEAM_LEADER_COLUMNS).order("team")
  if (error) throw error
  const leaders = (data ?? []) as TeamLeader[]
  const seen = new Set<string>()
  const options: TeamOption[] = []
  for (const leader of leaders) {
    const dashboard = sharedLeaderForTeam(leader.team, leaders) ?? leader
    if (seen.has(String(dashboard.id))) continue
    seen.add(String(dashboard.id))
    options.push({ value: `tl:${dashboard.id}`, label: `${dashboard.team} (team leader: ${dashboard.name})` })
  }
  for (const team of ADMIN_TEAMS) options.push({ value: `admin:${team}`, label: `${team} (handled by the ARES admin)` })
  return options
}

/** Checks what was typed. The team itself is checked against the records in `resolveAgent`. */
export function parseManualDetails(input: { name?: string; contact_number?: string; team?: string }):
  | { ok: true; details: ManualDetails }
  | { ok: false; field: string; message: string } {
  const name = (input.name ?? "").trim().replace(/\s+/g, " ")
  if (name.length < 3 || name.length > 120 || !/\p{L}/u.test(name)) return { ok: false, field: "manual_name", message: "Please enter your full name." }
  const contact = (input.contact_number ?? "").trim()
  const digits = contact.replace(/\D/g, "")
  if (digits.length < 7 || digits.length > 15 || !/^[+\d][\d\s()-]*$/.test(contact)) return { ok: false, field: "manual_contact_number", message: "Please enter your contact number." }
  const team = (input.team ?? "").trim()
  const other = team.startsWith("other:") ? team.slice(6).trim() : ""
  if (!/^(tl:\d+|admin:.+|other:.+)$/.test(team) || (team.startsWith("other:") && (other.length < 2 || other.length > 120)))
    return { ok: false, field: "manual_team", message: "Please choose your team." }
  return { ok: true, details: { name, contact_number: contact, team: team.startsWith("other:") ? `other:${other}` : team } }
}

/** Places someone who typed their own details: under the team leader they chose, or with the admin. */
async function resolveManual(email: string, manual: ManualDetails): Promise<AgentResolution> {
  const person = { name: manual.name, email, contact_number: manual.contact_number, team_leader_email: null, is_team_leader: false }
  if (manual.team.startsWith("tl:")) {
    const { data, error } = await createSupabaseAdmin().from("team_leaders").select(TEAM_LEADER_COLUMNS).eq("id", Number(manual.team.slice(3))).maybeSingle()
    if (error) throw error
    if (!data) return { status: "needs_details" }
    const teamLeader = await dashboardLeaderOf(data as TeamLeader)
    return { status: "found", agent: { ...person, team: teamLeader.team, team_leader_name: teamLeader.name }, teamLeader, pastAttendee: true, manual: true }
  }
  // No team leader to confirm them: the admin takes the payment and confirms it.
  const team = manual.team.startsWith("admin:") ? ADMIN_TEAMS.find((name) => name === manual.team.slice(6)) : manual.team.slice(6)
  if (!team) return { status: "needs_details" }
  return { status: "found", agent: { ...person, team, team_leader_name: "" }, teamLeader: null, pastAttendee: true, manual: true }
}

export type AgentResolution =
  /**
   * `teamLeader` is null when the agent's team leader said they are not joining: the agent can
   * still register, and the admin looks after them (takes the payment and confirms it).
   * `pastAttendee`: they attended ARES 2025, so they are welcomed back.
   * `manual`: the LR records did not have them, so the name, number and team are what they typed.
   */
  | { status: "found"; agent: DirectoryAgent; teamLeader: TeamLeader | null; pastAttendee: boolean; manual?: boolean }
  /** On the ARES 2025 list, but the LR records cannot tell us who they are: they type their own details. */
  | { status: "needs_details" }
  | { status: "not_found" }
  /** Pre-registration is on and this agent did not attend ARES 2025: they wait for general registration. */
  | { status: "general_only" }
  | { status: "tl_not_registered"; team: string; teamLeaderName: string }
  | { status: "already_registered"; confirmed: boolean; teamLeaderName: string | null; teamLeaderId: number | null; attendeeCount: number; receiptAt: string | null; registeredAt: string; team: string }
  | { status: "unavailable" }
  /** Their LR email is right, but their agent record has no team, so nobody can confirm them yet. */
  | { status: "no_team" }

/** Everything the server needs to know before an agent may register. Never trusts the browser. */
export async function resolveAgent(rawEmail: string, manual: ManualDetails | null = null): Promise<AgentResolution> {
  const email = rawEmail.trim().toLowerCase()

  const { data: existing, error } = await createSupabaseAdmin()
    .from("registrations")
    .select("confirmed_by_tl,team_leader_name,team_leader_id,attendee_count,agent_receipt_at,registration_date,team")
    .eq("email", email)
    .maybeSingle()
  if (error) throw error
  if (existing) {
    return {
      status: "already_registered",
      confirmed: existing.confirmed_by_tl,
      teamLeaderName: existing.team_leader_name,
      teamLeaderId: existing.team_leader_id,
      attendeeCount: existing.attendee_count ?? 1,
      receiptAt: existing.agent_receipt_at ?? null,
      registeredAt: existing.registration_date,
      team: existing.team,
    }
  }

  let agent: DirectoryAgent | null = null
  let noTeam = false
  try {
    agent = await lookupAgent(email, { strict: true })
  } catch (lookupError) {
    if (lookupError instanceof DirectoryUnavailableError) {
      console.error("Agent lookup unavailable:", lookupError.message)
      return { status: "unavailable" }
    }
    if (!(lookupError instanceof DirectoryRecordIncompleteError)) throw lookupError
    noTeam = true
  }
  if (!agent) {
    // The admin put this email on the ARES 2025 list, so the person is welcome even though the
    // LR records cannot tell us who they are (a changed LR email, or a record with no team).
    if (!(await isPastAttendee(email))) return noTeam ? { status: "no_team" } : { status: "not_found" }
    return manual ? resolveManual(email, manual) : { status: "needs_details" }
  }

  // Until general registration opens, only people who attended ARES 2025 may register.
  const pastAttendee = await isPastAttendee(agent.email)
  if (!pastAttendee && Date.now() < generalRegistrationOpensAtMs) return { status: "general_only" }

  // A team the admin handles has no team leader: its agents register straight away and pay the admin.
  if (isAdminTeam(agent.team)) return { status: "found", agent, teamLeader: null, pastAttendee }

  const assigned = await getAssignmentForTeam(agent.team)
  const teamLeader = await findTeamLeaderFor(agent, assigned)
  if (!teamLeader) {
    // The admin's choice for the team is who the agent should be waiting for (or asking).
    const teamLeaderName = assigned?.name || agent.team_leader_name
    // A team leader who is not joining does not hold their agents back: the admin manages them instead.
    if (await teamLeaderDeclined(agent)) return { status: "found", agent, teamLeader: null, pastAttendee }
    return { status: "tl_not_registered", team: agent.team, teamLeaderName }
  }
  return { status: "found", agent, teamLeader, pastAttendee }
}

/** 09171234567 -> 0917•••4567, so the lookup page does not hand out full numbers. */
export function maskContactNumber(value: string) {
  const digits = value.replace(/\s+/g, "")
  if (digits.length <= 6) return digits
  return `${digits.slice(0, 4)}${"•".repeat(digits.length - 8 > 0 ? digits.length - 8 : 2)}${digits.slice(-4)}`
}
