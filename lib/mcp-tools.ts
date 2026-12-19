import { listCancellations } from "@/lib/cancellation-store"
import { sendConfirmationEmailTo } from "@/lib/confirmation-email"
import { sendCustomEmail } from "@/lib/custom-email"
import { SIGNERS, customEmailProblem, isSignerId, parseRecipients } from "@/lib/custom-email-rules"
import { dailyStats } from "@/lib/daily-report"
import { loadEmailLog } from "@/lib/email-log"
import { loadDashboardData } from "@/lib/payments"
import { TEAM_LEADER_COLUMNS, TL_DECLINE_COLUMNS, type Registration, type TeamLeader } from "@/lib/registrations"
import { listSponsors } from "@/lib/sponsor-store"
import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. What the admin's Claude can do through the MCP link (app/api/mcp): read the
// registrations, payments, team leaders, sponsors, cancellations and the email log, and send email.
// It cannot change or remove a registration or a payment.

type Args = Record<string, unknown>
type Tool = {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  /** True when the tool only reads. */
  readOnly: boolean
  run: (args: Args) => Promise<unknown>
}

/** A mistake in what was asked for: its message is given back to Claude as it is. */
export class ToolInputError extends Error {}

const STATUSES = ["unpaid", "paid_to_tl", "remitted", "verified"] as const
const STATUS_NOTE =
  "Payment statuses: unpaid (not paid yet); paid_to_tl (the team leader confirmed the payment); remitted (the team leader sent it to the admin, waiting to be checked); verified (received by the admin, officially registered). Everything except unpaid counts as paid."
const DAY_NOTE = "Days are Philippine days (Asia/Manila), written YYYY-MM-DD."

const manilaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" })
const dayOf = (iso: string) => manilaDay.format(new Date(iso))

const text = (args: Args, key: string) => {
  const value = args[key]
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string") throw new ToolInputError(`"${key}" must be text.`)
  return value.trim() || null
}
const day = (args: Args, key: string) => {
  const value = text(args, key)
  if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ToolInputError(`"${key}" must be a date like 2026-12-16.`)
  return value
}
const whole = (args: Args, key: string, fallback: number, max: number) => {
  const value = args[key]
  if (value === undefined || value === null) return fallback
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0) throw new ToolInputError(`"${key}" must be a whole number.`)
  return Math.min(number, max)
}
const oneOf = <T extends string>(args: Args, key: string, choices: readonly T[]) => {
  const value = text(args, key)
  if (value && !(choices as readonly string[]).includes(value)) throw new ToolInputError(`"${key}" must be one of: ${choices.join(", ")}.`)
  return value as T | null
}

const people = (rows: Registration[]) => rows.reduce((total, row) => total + (row.attendee_count || 1), 0)
const isPaid = (row: Registration) => row.payment_status !== "unpaid"
const money = (rows: Registration[]) => Math.round(rows.reduce((total, row) => total + (row.amount ?? 0), 0) * 100) / 100
/** The person or people who are joining: for a couple's record, only those coming. */
const joining = (row: Registration) => row.attendees || row.name

const brief = (row: Registration) => ({
  id: row.id,
  name: joining(row),
  email: row.email,
  contact_number: row.contact_number,
  team: row.team,
  team_leader: row.team_leader_name,
  people: row.attendee_count || 1,
  payment_status: row.payment_status,
  amount: row.amount,
  receipt_uploaded: Boolean(row.agent_receipt_at),
  guest: row.guest_type ? (row.guest_type === "lr_agent" ? "guest (LR agent)" : "guest (not LR)") : null,
  registered_at: row.registration_date,
  registered_day: dayOf(row.registration_date),
})

// The codes of people's guest links are secrets, so they are never given out.
const full = ({ guest_code, guest_link_code, ...row }: Registration) => ({ ...row, joining: joining(row as Registration), has_own_guest_link: Boolean(guest_code), registered_day: dayOf(row.registration_date) })

async function leaders(): Promise<TeamLeader[]> {
  const { data, error } = await createSupabaseAdmin().from("team_leaders").select(TEAM_LEADER_COLUMNS).order("created_at", { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as TeamLeader[]
}

/** The registrations that match the filters shared by the list and the totals. */
function filterRegistrations(rows: Registration[], args: Args) {
  const search = text(args, "search")?.toLowerCase()
  const team = text(args, "team")?.toLowerCase()
  const leader = text(args, "team_leader")?.toLowerCase()
  const status = oneOf(args, "payment_status", [...STATUSES, "paid"] as const)
  const from = day(args, "registered_from")
  const to = day(args, "registered_to")
  const guestsOnly = args.guests_only === true
  return rows.filter((row) => {
    const registered = dayOf(row.registration_date)
    return (
      (!search || [row.name, row.attendees, row.email, row.contact_number].some((value) => value?.toLowerCase().includes(search))) &&
      (!team || row.team.toLowerCase().includes(team)) &&
      (!leader || (row.team_leader_name ?? "").toLowerCase().includes(leader)) &&
      (!status || (status === "paid" ? isPaid(row) : row.payment_status === status)) &&
      (!from || registered >= from) &&
      (!to || registered <= to) &&
      (!guestsOnly || Boolean(row.guest_type))
    )
  })
}

const FILTERS = {
  search: { type: "string", description: "Part of a name, email or contact number." },
  team: { type: "string", description: "Part of a team's name." },
  team_leader: { type: "string", description: "Part of a team leader's name." },
  payment_status: { type: "string", enum: [...STATUSES, "paid"], description: `"paid" means every status except unpaid.` },
  registered_from: { type: "string", description: "First day to include, YYYY-MM-DD (Philippine time)." },
  registered_to: { type: "string", description: "Last day to include, YYYY-MM-DD (Philippine time)." },
  guests_only: { type: "boolean", description: "Only guests who registered through a guest link." },
}

export const MCP_TOOLS: Tool[] = [
  {
    name: "get_summary",
    title: "Registration summary",
    readOnly: true,
    description: `The headline numbers of ARES 2027 registration right now: registered today, all registrants, paid and not paid, slots left, the fee, money by payment stage, and the last 7 days. Start here for "how many registered today" or "how are we doing". A registration is one record; a couple who are both joining is one registration and two people. ${STATUS_NOTE} ${DAY_NOTE}`,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const [data, teamLeaders] = await Promise.all([loadDashboardData(), leaders()])
      const stats = dailyStats(data.registrations, new Set(teamLeaders.map((leader) => leader.email.toLowerCase())), data.paymentTimer, Date.now())
      const taken = people(data.registrations)
      return {
        today: stats.day,
        registered_today: { registrations: stats.today, people: stats.todayPeople },
        all_registrants: { registrations: stats.total, people: stats.totalPeople },
        paid: stats.paid,
        not_paid_yet: stats.unpaid,
        not_paid_but_sent_a_receipt: stats.receiptSent,
        by_payment_status: STATUSES.map((status) => {
          const rows = data.registrations.filter((row) => row.payment_status === status)
          return { payment_status: status, registrations: rows.length, people: people(rows), amount: money(rows) }
        }),
        slots: {
          limit: data.slotLimit,
          taken,
          left: Math.max(0, data.slotLimit - taken),
          // Part of "left": added slots nobody can register for until this moment.
          not_open_yet: data.slotOpening ? { slots: data.slotOpening.slots, opens_at: data.slotOpening.at } : null,
        },
        fee_per_person: data.fee,
        currency: "PHP",
        payment_timer: stats.timerOn ? { on: true, almost_out_of_time: stats.almost.length, already_past_3_days: stats.overdue } : { on: false },
        team_leaders: teamLeaders.length,
        last_7_days: stats.days.map((item) => ({ day: item.key, registered: item.registered, paid: item.paid, not_paid: item.registered - item.paid })),
      }
    },
  },
  {
    name: "count_registrations",
    title: "Count registrations",
    readOnly: true,
    description: `Counts and totals of registrations, grouped by day, team, team leader, payment status or polo shirt size, with the same filters as list_registrations. Use it for any "how many" or "how much" question over a period or a group; it adds up every matching registration. ${STATUS_NOTE} ${DAY_NOTE}`,
    inputSchema: {
      type: "object",
      properties: { group_by: { type: "string", enum: ["day", "team", "team_leader", "payment_status", "polo_size"], description: "Default: day." }, ...FILTERS },
      additionalProperties: false,
    },
    run: async (args) => {
      const groupBy = oneOf(args, "group_by", ["day", "team", "team_leader", "payment_status", "polo_size"] as const) ?? "day"
      const rows = filterRegistrations((await loadDashboardData()).registrations, args)
      const totals = { registrations: rows.length, people: people(rows), paid: rows.filter(isPaid).length, not_paid: rows.filter((row) => !isPaid(row)).length, amount: money(rows) }
      if (groupBy === "polo_size") {
        const shirts = new Map<string, number>()
        for (const row of rows) for (const size of [row.polo_shirt_size, row.polo_shirt_size_2]) if (size) shirts.set(size, (shirts.get(size) ?? 0) + 1)
        return { group_by: groupBy, totals, groups: [...shirts].map(([size, count]) => ({ polo_size: size, shirts: count })).sort((a, b) => b.shirts - a.shirts) }
      }
      const groups = new Map<string, Registration[]>()
      for (const row of rows) {
        const key = groupBy === "day" ? dayOf(row.registration_date) : groupBy === "team" ? row.team : groupBy === "team_leader" ? (row.team_leader_name ?? "No team leader") : row.payment_status
        groups.set(key, [...(groups.get(key) ?? []), row])
      }
      const list = [...groups].map(([key, group]) => ({ [groupBy]: key, registrations: group.length, people: people(group), paid: group.filter(isPaid).length, not_paid: group.filter((row) => !isPaid(row)).length, amount: money(group) }))
      list.sort((a, b) => (groupBy === "day" ? String(b.day).localeCompare(String(a.day)) : (b.registrations as number) - (a.registrations as number)))
      return { group_by: groupBy, totals, groups: list }
    },
  },
  {
    name: "list_registrations",
    title: "List registrations",
    readOnly: true,
    description: `The registrations, newest first, with filters. Returns at most "limit" rows; "total_matching" says how many match in all, so never count the rows to answer "how many" (use count_registrations). ${STATUS_NOTE} ${DAY_NOTE}`,
    inputSchema: {
      type: "object",
      properties: { ...FILTERS, limit: { type: "integer", description: "How many rows, 1 to 200. Default 50." }, offset: { type: "integer", description: "Rows to skip, for the next page." } },
      additionalProperties: false,
    },
    run: async (args) => {
      const limit = Math.max(1, whole(args, "limit", 50, 200))
      const offset = whole(args, "offset", 0, 1_000_000)
      const rows = filterRegistrations((await loadDashboardData()).registrations, args)
      return { total_matching: rows.length, people: people(rows), offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), registrations: rows.slice(offset, offset + limit).map(brief) }
    },
  },
  {
    name: "get_registration",
    title: "One registration",
    readOnly: true,
    description: `Everything about one registration, by its id or by the person's exact email: who is joining, contact details, birth dates, polo sizes, team, payment and when the confirmation email was sent. ${STATUS_NOTE}`,
    inputSchema: { type: "object", properties: { id: { type: "integer" }, email: { type: "string" } }, additionalProperties: false },
    run: async (args) => {
      const email = text(args, "email")?.toLowerCase()
      const id = args.id === undefined || args.id === null ? null : whole(args, "id", 0, Number.MAX_SAFE_INTEGER)
      if (id === null && !email) throw new ToolInputError("Give the registration's id or the person's email.")
      const found = (await loadDashboardData()).registrations.filter((row) => (id !== null ? row.id === id : row.email.toLowerCase() === email))
      if (found.length === 0) return { found: false, message: "No registration matches. It may have been cancelled; see list_cancellations." }
      return { found: true, registrations: found.map(full) }
    },
  },
  {
    name: "list_team_leaders",
    title: "Team leaders",
    readOnly: true,
    description: "Every team leader with their team, contact details and how many of their agents registered and paid, and the team leaders who said they are not joining.",
    inputSchema: { type: "object", properties: { search: { type: "string", description: "Part of a name, email or team." } }, additionalProperties: false },
    run: async (args) => {
      const search = text(args, "search")?.toLowerCase()
      const [teamLeaders, data, declines] = await Promise.all([
        leaders(),
        loadDashboardData(),
        createSupabaseAdmin().from("team_leader_declines").select(TL_DECLINE_COLUMNS).order("declined_at", { ascending: false }),
      ])
      if (declines.error) throw declines.error
      const matches = (values: (string | null)[]) => !search || values.some((value) => value?.toLowerCase().includes(search))
      return {
        team_leaders: teamLeaders
          .filter((leader) => matches([leader.name, leader.email, leader.team]))
          .map(({ guest_code, ...leader }) => {
            const rows = data.registrations.filter((row) => row.team_leader_id === leader.id)
            return { ...leader, registrations: rows.length, people: people(rows), paid: rows.filter(isPaid).length, not_paid: rows.filter((row) => !isPaid(row)).length, amount: money(rows) }
          }),
        not_joining: (declines.data ?? []).filter((row) => matches([row.name, row.email, row.team])),
      }
    },
  },
  {
    name: "list_remittances",
    title: "Remittances",
    readOnly: true,
    description: "The payments team leaders sent to the admin, newest first: who sent it, for how many agents, the amount, method, reference number and whether the admin has checked it (submitted, verified or rejected). Includes totals by status.",
    inputSchema: { type: "object", properties: { status: { type: "string", enum: ["submitted", "verified", "rejected"] }, team_leader: { type: "string", description: "Part of the team leader's name." } }, additionalProperties: false },
    run: async (args) => {
      const status = oneOf(args, "status", ["submitted", "verified", "rejected"] as const)
      const leader = text(args, "team_leader")?.toLowerCase()
      const all = (await loadDashboardData()).remittances
      const rows = all.filter((row) => (!status || row.status === status) && (!leader || row.team_leader_name.toLowerCase().includes(leader)))
      const total = (list: typeof rows) => Math.round(list.reduce((sum, row) => sum + row.amount, 0) * 100) / 100
      return {
        currency: "PHP",
        totals: (["submitted", "verified", "rejected"] as const).map((key) => ({ status: key, remittances: rows.filter((row) => row.status === key).length, amount: total(rows.filter((row) => row.status === key)) })),
        remittances: rows,
      }
    },
  },
  {
    name: "list_sponsors",
    title: "Sponsors",
    readOnly: true,
    description: "The sponsors of ARES 2027: category (co_presentor, major or minor), developer name, logo and the contact person's email and number.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({ sponsors: await listSponsors() }),
  },
  {
    name: "list_cancellations",
    title: "Cancelled registrations",
    readOnly: true,
    description: "Registrations the admin cancelled, newest first: who was cancelled (the whole registration or one person of a couple), why, the refund due and whether it was given back.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const rows = await listCancellations()
      const due = rows.filter((row) => row.refund_due > 0)
      return {
        total: rows.length,
        refunds: { due: due.length, given_back: due.filter((row) => row.refunded_at).length, still_to_give_back: Math.round(due.filter((row) => !row.refunded_at).reduce((sum, row) => sum + row.refund_due, 0) * 100) / 100, currency: "PHP" },
        cancellations: rows,
      }
    },
  },
  {
    name: "get_email_log",
    title: "Email log",
    readOnly: true,
    description: `Every email the site sent, newest first, and whether each was sent, seen (opened) and its button pressed. Kinds: invitation, registered (payment received), removed, reminder, report, password, custom (written by the admin or by you). "counts" cover every email; "emails" holds at most "limit" rows.`,
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Part of the email address or subject." },
        kind: { type: "string" },
        status: { type: "string", enum: ["seen", "not_seen", "not_sent"] },
        limit: { type: "integer", description: "How many rows, 1 to 200. Default 50." },
      },
      additionalProperties: false,
    },
    run: async (args) => {
      const search = text(args, "search")?.toLowerCase()
      const kind = text(args, "kind")
      const status = oneOf(args, "status", ["seen", "not_seen", "not_sent"] as const)
      const limit = Math.max(1, whole(args, "limit", 50, 200))
      const log = await loadEmailLog()
      const seen = (row: (typeof log.rows)[number]) => Boolean(row.opened_at || row.clicked_at)
      const rows = log.rows.filter(
        (row) =>
          (!search || row.email.includes(search) || row.subject.toLowerCase().includes(search)) &&
          (!kind || row.kind === kind) &&
          (!status || (status === "not_sent" ? Boolean(row.error) : !row.error && (status === "seen") === seen(row))),
      )
      return { counts: { all: log.total, not_sent: log.failed, seen: log.seen, pressed_the_button: log.clicked }, total_matching: rows.length, emails: rows.slice(0, limit) }
    },
  },
  {
    name: "send_email",
    title: "Send an email",
    readOnly: false,
    description:
      'Sends a real email from the ARES 2027 site address, in the ARES 2027 design, to any address (the person does not need to be registered). Each address gets its own copy and does not see the others. It cannot be taken back, so show the admin the recipients, subject and message and get their go-ahead before calling this. "message" is plain text: leave an empty line between paragraphs; web addresses become links; do not add a sign-off, the email already ends with "Thank you, the ARES 2027 Team". Up to 20 addresses a call. The email appears in the email log as kind "custom".',
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "array", items: { type: "string" }, description: "The email addresses." },
        subject: { type: "string" },
        message: { type: "string" },
        signed_by: {
          type: "string",
          enum: SIGNERS.map((signer) => signer.id),
          description: `Who signs the email at the bottom: ${SIGNERS.map((signer) => `"${signer.id}" (${signer.label}${signer.role ? `, ${signer.role}` : ""})`).join(", ")}. "team" when left out.`,
        },
        attachments: {
          type: "array",
          description: "Optional files, at most 5 and 4 MB together.",
          items: {
            type: "object",
            properties: { filename: { type: "string" }, content_base64: { type: "string", description: "The file's bytes in base64." }, content_type: { type: "string" } },
            required: ["filename", "content_base64"],
            additionalProperties: false,
          },
        },
      },
      required: ["to", "subject", "message"],
      additionalProperties: false,
    },
    run: async (args) => {
      const to = parseRecipients(Array.isArray(args.to) ? args.to.filter((item) => typeof item === "string").join(",") : (text(args, "to") ?? ""))
      const subject = (text(args, "subject") ?? "").replace(/\s+/g, " ")
      const message = text(args, "message") ?? ""
      const signedBy = text(args, "signed_by") || "team"
      if (!isSignerId(signedBy)) throw new ToolInputError(`"signed_by" must be one of: ${SIGNERS.map((signer) => signer.id).join(", ")}.`)
      const given = Array.isArray(args.attachments) ? (args.attachments as Args[]) : []
      const attachments = given.map((item) => {
        const filename = typeof item?.filename === "string" ? item.filename.replace(/[\\/\r\n]/g, "_").slice(0, 150) : ""
        const encoded = typeof item?.content_base64 === "string" ? item.content_base64.replace(/\s+/g, "") : ""
        if (!filename || !encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new ToolInputError("Each attachment needs a filename and its content in base64.")
        return { filename, content: Buffer.from(encoded, "base64"), contentType: typeof item.content_type === "string" && item.content_type ? item.content_type : undefined }
      })
      const problem = customEmailProblem(to, subject, message, attachments.map((file) => ({ name: file.filename, size: file.content.length })))
      if (problem) throw new ToolInputError(problem)
      const result = await sendCustomEmail(to, subject, message, attachments, signedBy)
      return { sent_to: result.sent, not_sent: result.failed, signed_by: signedBy, attachments: attachments.map((file) => file.filename) }
    },
  },
  {
    name: "send_confirmation_email",
    title: "Send the confirmation email",
    readOnly: false,
    description:
      'Sends (or sends again) the "Congratulations, you are registered" email to one registrant. Only works when their payment was received by the admin (payment status "verified"). It is a real email, so get the admin\'s go-ahead first.',
    inputSchema: { type: "object", properties: { registration_id: { type: "integer" } }, required: ["registration_id"], additionalProperties: false },
    run: async (args) => {
      if (args.registration_id === undefined || args.registration_id === null) throw new ToolInputError('"registration_id" is needed.')
      const id = whole(args, "registration_id", 0, Number.MAX_SAFE_INTEGER)
      const result = await sendConfirmationEmailTo(id)
      if (result === "not_found") throw new ToolInputError("There is no registration with that id.")
      if (result === "not_paid") throw new ToolInputError("This payment has not been received by the admin yet, so the confirmation email cannot be sent.")
      return { sent: true, registration_id: id, at: result.at }
    },
  },
]

export const MCP_INSTRUCTIONS =
  "The admin's view of ARES 2027 (Asian Real Estate Summit 2027) registration. Read tools cover registrations, payments, team leaders, remittances, sponsors, cancellations and the email log; for totals use get_summary or count_registrations, which add up every record. Money is in Philippine pesos (PHP) and days are Philippine days (Asia/Manila). The two send tools send real email from the site's address: show the admin exactly what will be sent and to whom, and send only after they agree. Nothing here can change or remove a registration or a payment."
