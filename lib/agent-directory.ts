// Looks an agent up in the company's other database (the Leuterio Realty agent API).
//
// LR_API in the environment is the address of that API, for example
//   https://leuteriorealty.com/api/public/agent
// The agent's email is added to the end of it. A sample email left on the end is ignored.

export type DirectoryAgent = {
  name: string
  email: string
  contact_number: string
  team: string
  team_leader_name: string
  /** Best way to match the agent to a registered team leader. May be missing. */
  team_leader_email: string | null
  /**
   * True when the LR records mark this person as a team leader. A team can have several, though
   * the record names only one of them as "the" leader of the team.
   */
  is_team_leader: boolean
}

export class DirectoryUnavailableError extends Error {
  constructor(message = "The agent directory is not available") {
    super(message)
    this.name = "DirectoryUnavailableError"
  }
}

/** The email is in the records, but the record has no name or no team, so the agent cannot be placed. */
export class DirectoryRecordIncompleteError extends Error {
  constructor() {
    super("The agent record has no team")
    this.name = "DirectoryRecordIncompleteError"
  }
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "")
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

/** Maps one agent record from the API to our shape. */
function fromApi(record: Record<string, unknown>, email: string): DirectoryAgent | null {
  const team = obj(record.team)
  const leader = obj(obj(team.team_leader).tl_info)
  const name = str(record.name) || [str(record.first_name), str(record.last_name)].filter(Boolean).join(" ")
  const teamName = str(team.teamname)
  if (!name || !teamName) return null
  const ownEmail = (str(record.email) || email).toLowerCase()
  const leaderEmail = str(leader.email).toLowerCase() || null
  // The records flag every team leader. A team names only one leader, so the other leaders of a
  // team with several are known by the flag alone. Older answers had no flag: there a leader is
  // the one their team names, by the same email or the same record id.
  const flagged = record.is_team_leader === true || record.is_team_leader === 1
  const sameId = str(record.id) !== "" && str(record.id) === str(leader.id)
  return {
    name,
    email: ownEmail,
    contact_number: str(record.mobile),
    team: teamName,
    team_leader_name: str(leader.completename),
    team_leader_email: leaderEmail,
    is_team_leader: flagged || leaderEmail === ownEmail || sameId,
  }
}

/** LR_API without a trailing slash, and the sample email left on the end of it (if any). */
function apiParts(): { base: string; sample: string | null } | null {
  const raw = process.env.LR_API?.trim()
  if (!raw) return null
  const url = new URL(raw)
  const segments = url.pathname.split("/").filter(Boolean)
  const last = segments.length ? decodeURIComponent(segments[segments.length - 1]) : ""
  const sample = last.includes("@") ? last.toLowerCase() : null
  if (sample) segments.pop()
  url.pathname = `/${segments.join("/")}`
  url.search = ""
  return { base: url.toString().replace(/\/$/, ""), sample }
}

const askOnce = (base: string, email: string) =>
  fetch(`${base}/${encodeURIComponent(email)}`, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15_000) })

/**
 * Asks the API about one email. The API accepts 60 requests a minute; when it says "too many"
 * (429), wait a moment and ask once more, so a busy minute does not turn agents away.
 */
async function ask(base: string, email: string) {
  const response = await askOnce(base, email)
  if (response.status !== 429) return response
  const wait = Math.min(Math.max(Number(response.headers.get("retry-after")) || 2, 1), 4)
  await new Promise((resolve) => setTimeout(resolve, wait * 1000))
  return askOnce(base, email)
}

// For an email it does not know, the API answers 500 "Server Error" instead of 404, exactly as it
// would if it were broken. To tell the two apart we ask it for someone it does know: when that
// works, the API is fine and the email simply is not in the records. Remembered for a minute.
let health: { up: boolean; at: number } | null = null

async function directoryIsUp(base: string, sample: string | null, asked: string): Promise<boolean> {
  if (health && Date.now() - health.at < 60_000) return health.up
  let up = false
  try {
    const known = sample && sample !== asked ? sample : await aRegisteredEmail(asked)
    if (known) {
      const response = await ask(base, known)
      up = response.ok && str(obj(obj(await response.json().catch(() => null)).data).email).toLowerCase() === known
    }
  } catch {
    up = false
  }
  health = { up, at: Date.now() }
  return up
}

/** Someone who has registered, so the API certainly knows them. Used when LR_API has no sample email. */
async function aRegisteredEmail(not: string): Promise<string | null> {
  const { createSupabaseAdmin } = await import("@/lib/supabase-server")
  const { data } = await createSupabaseAdmin().from("team_leaders").select("email").neq("email", not).order("id", { ascending: true }).limit(1)
  return data?.[0]?.email ? String(data[0].email).toLowerCase() : null
}

/**
 * Finds an agent by LR email; null when the records do not have them. With `strict`, a record
 * that exists but has no team throws DirectoryRecordIncompleteError instead of counting as missing.
 */
export async function lookupAgent(email: string, { strict = false } = {}): Promise<DirectoryAgent | null> {
  const wanted = email.trim().toLowerCase()
  const parts = apiParts()
  if (!parts) throw new DirectoryUnavailableError("LR_API is not set")
  const { base, sample } = parts

  let response: Response
  try {
    response = await ask(base, wanted)
  } catch (error) {
    throw new DirectoryUnavailableError(`Agent API request failed: ${String(error)}`)
  }

  const body = obj(await response.json().catch(() => null))
  if (response.status === 404) return null
  if (!response.ok) {
    // For an email it does not know, the API answers 500 instead of 404: with a
    // "read property ... on null" error, or with a bare "Server Error".
    if (response.status === 500 && /on null/i.test(str(body.message))) return null
    if (response.status === 500 && (await directoryIsUp(base, sample, wanted))) return null
    throw new DirectoryUnavailableError(`Agent API answered ${response.status}`)
  }

  const record = obj(body.data)
  // Guard against the API handing back someone other than the person asked for.
  if (str(record.email).toLowerCase() !== wanted) return null
  const agent = fromApi(record, wanted)
  if (!agent && strict) throw new DirectoryRecordIncompleteError()
  return agent
}
