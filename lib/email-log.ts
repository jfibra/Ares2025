import { createSupabaseAdmin } from "@/lib/supabase-server"

// Server only. The record of every email the site sent, and whether it was seen.

export type EmailLogRow = {
  id: number
  kind: string
  email: string
  subject: string
  sent_at: string
  error: string | null
  opened_at: string | null
  last_opened_at: string | null
  open_count: number
  clicked_at: string | null
}
const COLUMNS = "id,kind,email,subject,sent_at,error,opened_at,last_opened_at,open_count,clicked_at"
const TOKEN = /^[A-Za-z0-9_-]{10,64}$/

/** The newest emails first. `total` and the counts cover every email, not only the ones returned. */
export async function loadEmailLog(limit = 2000) {
  const supabase = createSupabaseAdmin()
  const count = (filter?: (query: any) => any) => {
    const query = supabase.from("email_log").select("id", { count: "exact", head: true })
    return (filter ? filter(query) : query).then(({ count: n, error }: { count: number | null; error: unknown }) => {
      if (error) throw error
      return n ?? 0
    })
  }
  const [rows, total, failed, seen, clicked] = await Promise.all([
    supabase.from("email_log").select(COLUMNS).order("sent_at", { ascending: false }).order("id", { ascending: false }).limit(limit),
    count(),
    count((q) => q.not("error", "is", null)),
    count((q) => q.or("opened_at.not.is.null,clicked_at.not.is.null")),
    count((q) => q.not("clicked_at", "is", null)),
  ])
  if (rows.error) throw rows.error
  return { rows: (rows.data ?? []) as EmailLogRow[], total, failed, seen, clicked }
}

/** The email's image was loaded: it was opened. Quietly does nothing for an unknown token. */
export async function recordOpen(token: string) {
  if (!TOKEN.test(token)) return
  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase.from("email_log").select("id,opened_at,open_count").eq("token", token).maybeSingle()
  if (error || !data) return
  const now = new Date().toISOString()
  await supabase.from("email_log").update({ opened_at: data.opened_at ?? now, last_opened_at: now, open_count: (data.open_count ?? 0) + 1 }).eq("id", data.id)
}

/** A link in the email was pressed, so it was certainly seen. */
export async function recordClick(token: string) {
  if (!TOKEN.test(token)) return
  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase.from("email_log").select("id,opened_at,open_count,clicked_at").eq("token", token).maybeSingle()
  if (error || !data) return
  const now = new Date().toISOString()
  await supabase
    .from("email_log")
    .update({ clicked_at: data.clicked_at ?? now, opened_at: data.opened_at ?? now, last_opened_at: now, open_count: Math.max(data.open_count ?? 0, 1) })
    .eq("id", data.id)
}
