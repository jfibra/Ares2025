import { NextResponse } from "next/server"
import { isValidMcpToken } from "@/lib/mcp-access"
import { MCP_INSTRUCTIONS, MCP_TOOLS, ToolInputError } from "@/lib/mcp-tools"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

// The MCP server the admin connects their Claude to (Model Context Protocol, "streamable HTTP",
// answered as plain JSON with no session). The secret in the address is the key: the admin makes
// it, replaces it or turns it off on the dashboard's "Claude" page. See lib/mcp-tools for what it offers.

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"]

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> }

const result = (id: Rpc["id"], value: unknown) => ({ jsonrpc: "2.0", id, result: value })
const failure = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } })

/** The answer to one message; null for a notification, which gets none. */
async function answer(message: Rpc) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0" || typeof message.method !== "string") return failure(message?.id, -32600, "Invalid request.")
  const { id, method, params } = message
  if (id === undefined || id === null) return null

  if (method === "initialize") {
    const asked = params?.protocolVersion
    return result(id, {
      protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "ares-2027-admin", title: "ARES 2027 Admin", version: "1.0.0" },
      instructions: MCP_INSTRUCTIONS,
    })
  }
  if (method === "ping") return result(id, {})
  if (method === "tools/list") {
    return result(id, {
      tools: MCP_TOOLS.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: { title: tool.title, readOnlyHint: tool.readOnly, destructiveHint: false, openWorldHint: !tool.readOnly },
      })),
    })
  }
  if (method === "tools/call") {
    const tool = MCP_TOOLS.find((item) => item.name === params?.name)
    if (!tool) return failure(id, -32602, `Unknown tool: ${String(params?.name)}`)
    const args = params?.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {}
    try {
      return result(id, { content: [{ type: "text", text: JSON.stringify(await tool.run(args)) }], isError: false })
    } catch (error) {
      if (!(error instanceof ToolInputError)) console.error(`MCP tool ${tool.name} failed:`, error)
      const reason = error instanceof ToolInputError ? error.message : `Something went wrong on the ARES site while running ${tool.name}. Try again in a moment.`
      return result(id, { content: [{ type: "text", text: reason }], isError: true })
    }
  }
  return failure(id, -32601, `Method not found: ${method}`)
}

export async function POST(request: Request, { params }: { params: { token: string } }) {
  // Not found, rather than "not allowed": a wrong or switched-off link says nothing about itself.
  if (!(await isValidMcpToken(params.token).catch(() => false))) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const body = await request.json().catch(() => undefined)
  if (body === undefined) return NextResponse.json(failure(null, -32700, "The request is not valid JSON."), { status: 400 })

  const messages: Rpc[] = Array.isArray(body) ? body : [body]
  const answers = (await Promise.all(messages.map(answer))).filter(Boolean)
  // Only notifications: accepted, nothing to say.
  if (answers.length === 0) return new NextResponse(null, { status: 202 })
  return NextResponse.json(Array.isArray(body) ? answers : answers[0], { headers: { "Cache-Control": "no-store" } })
}

// No stream is offered to listen on, and there is no session to end.
const notOffered = () => new NextResponse(null, { status: 405, headers: { Allow: "POST" } })
export const GET = notOffered
export const DELETE = notOffered
