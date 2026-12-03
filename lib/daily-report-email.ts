import { ALMOST_HOURS, REPORT_DAYS, reportTiles, timeLeftLabel, type DailyStats } from "@/lib/daily-report"
import { EMAIL_FONT, aresEmail, emailButton, emailHeading, emailParagraph, escapeHtml } from "@/lib/email-layout"
import { SITE_URL } from "@/lib/mailer"

// Server only. The daily report as an email: the same numbers as the Daily report on the dashboard.

const cell = `font-family:${EMAIL_FONT};font-size:15px;line-height:1.45;color:#4a3a2a;`
const TONE = {
  plain: { bg: "#ffffff", border: "#e3d3a8", number: "#2a1458" },
  good: { bg: "#f0fdf4", border: "#bbf7d0", number: "#166534" },
  warn: { bg: "#fef2f2", border: "#fecaca", number: "#991b1b" },
}

/**
 * `scope` "team": a team leader's own agents. "all": every registration, for the admin.
 * `name` greets the reader; `team` names whose agents these are.
 */
export function dailyReportEmail({ stats, scope, name, team }: { stats: DailyStats; scope: "team" | "all"; name?: string | null; team?: string | null }) {
  const tiles = reportTiles(stats, scope)
  const whose = scope === "team" ? (team ? `${team}` : "your team") : "all teams"
  const dashboardUrl = `${SITE_URL}/${scope === "team" ? "tl" : "admin"}`
  const dashboardLabel = scope === "team" ? "Open my team leader dashboard" : "Open the admin dashboard"
  const subject = `ARES 2027 daily report: ${stats.today.toLocaleString("en-PH")} registered today, ${stats.total.toLocaleString("en-PH")} in all`
  const followUp = stats.almost.slice(0, 10)

  const text = [
    `ARES 2027 daily report, ${stats.day}`,
    `For ${whose}`,
    "",
    ...tiles.map((tile) => `${tile.label}: ${tile.value} (${tile.note})`),
    ...(followUp.length
      ? ["", `Follow up first (${ALMOST_HOURS} hours or less left to pay):`, ...followUp.map((r) => `- ${r.name}${scope === "all" ? `, ${r.team}` : ""}: ${timeLeftLabel(r.left)}`)]
      : []),
    ...(stats.almost.length > followUp.length ? [`And ${stats.almost.length - followUp.length} more.`] : []),
    "",
    `The last ${REPORT_DAYS} days (registered / paid / not paid):`,
    ...stats.days.map((day) => `${day.label}${day.isToday ? " (today)" : ""}: ${day.registered} / ${day.paid} / ${day.registered - day.paid}`),
    "",
    `${dashboardLabel}: ${dashboardUrl}`,
  ].join("\n")

  const tileRows = tiles
    .map((tile) => {
      const tone = TONE[tile.tone]
      return `
  <tr><td style="padding:0 0 10px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${tone.bg}" style="background-color:${tone.bg};border:1px solid ${tone.border};border-radius:12px;">
      <tr>
        <td style="padding:14px 18px;${cell}">
          <span style="font-size:13px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#5c4a2a;">${escapeHtml(tile.label)}</span><br>
          <span style="font-size:14px;color:#6b5a3a;">${escapeHtml(tile.note)}</span>
        </td>
        <td align="right" width="110" style="padding:14px 18px;font-family:${EMAIL_FONT};font-size:34px;font-weight:bold;line-height:1;color:${tone.number};white-space:nowrap;">${escapeHtml(tile.value)}</td>
      </tr>
    </table>
  </td></tr>`
    })
    .join("")

  const followUpBox = followUp.length
    ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fef2f2" style="margin:6px 0 22px;background-color:#fef2f2;border:1px solid #fecaca;border-radius:12px;">
  <tr><td style="padding:16px 18px 8px;font-family:${EMAIL_FONT};font-size:15px;font-weight:bold;color:#7f1d1d;">Follow up with ${followUp.length === 1 ? "this agent" : "these agents"} first</td></tr>
  ${followUp
    .map(
      (r) => `<tr><td style="padding:6px 18px;${cell}border-top:1px solid #fee2e2;">
    <strong style="color:#2a1458;">${escapeHtml(r.name)}</strong>${scope === "all" ? ` · ${escapeHtml(r.team)}` : ""}<br>
    <span style="font-weight:bold;color:#991b1b;">${escapeHtml(timeLeftLabel(r.left))}</span>
  </td></tr>`,
    )
    .join("")}
  ${stats.almost.length > followUp.length ? `<tr><td style="padding:8px 18px;${cell}border-top:1px solid #fee2e2;">And ${stats.almost.length - followUp.length} more. See the Pending list for everyone.</td></tr>` : ""}
  <tr><td style="height:8px;line-height:8px;font-size:0;">&nbsp;</td></tr>
</table>`
    : ""

  const head = `padding:8px 10px;font-family:${EMAIL_FONT};font-size:12px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:#7a6a4a;border-bottom:1px solid #e3d3a8;`
  const dayRows = stats.days
    .map((day) => {
      const bg = day.isToday ? "#fdf8ea" : "#ffffff"
      const td = `padding:9px 10px;${cell}border-bottom:1px solid #f1e6c8;background-color:${bg};`
      return `<tr>
    <td style="${td}font-weight:bold;color:#2a1458;white-space:nowrap;">${escapeHtml(day.label)}${day.isToday ? " (today)" : ""}</td>
    <td align="right" style="${td}font-weight:bold;color:#2a1458;">${day.registered}</td>
    <td align="right" style="${td}">${day.paid}</td>
    <td align="right" style="${td}">${day.registered - day.paid}</td>
  </tr>`
    })
    .join("")

  const html = aresEmail({
    thai: "",
    title: "Daily Report",
    preview: `${stats.today} registered today, ${stats.total} in all, ${stats.paid} paid, ${stats.unpaid} not paid yet.`,
    body: [
      emailParagraph(`${name ? `Hi ${escapeHtml(name)},` : "Hello,"}`),
      emailParagraph(
        `Here is the ARES 2027 registration report for <strong style="color:#2a1458;">${escapeHtml(whose)}</strong> on <strong style="color:#2a1458;">${escapeHtml(stats.day)}</strong>.`,
      ),
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 12px;">${tileRows}</table>`,
      followUpBox,
      // The one button, right under the numbers, where the reader decides to act.
      emailButton(dashboardLabel, dashboardUrl),
      emailParagraph(
        scope === "team"
          ? "On your dashboard you can check each receipt, confirm payments and follow up with agents who have not paid."
          : "On the dashboard you can see every team, confirm payments and check remittances.",
      ),
      emailHeading(`The last ${REPORT_DAYS} days`),
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;border-collapse:collapse;">
  <tr><td style="${head}">Day</td><td align="right" style="${head}">Registered</td><td align="right" style="${head}">Paid</td><td align="right" style="${head}">Not paid</td></tr>
  ${dayRows}
</table>`,
      `<p style="margin:0 0 6px;font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:#7a6a4a;">Paid and Not paid show where the people who registered that day stand now. Days are counted by Philippine time.</p>`,
    ].join(""),
  })
  return { subject, text, html }
}
