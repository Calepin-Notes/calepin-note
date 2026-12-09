import env from '#start/env'
import transmit from '@adonisjs/transmit/services/main'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { mcpPath, type RealtimeMessage, type TokenAbility } from '@calepin/shared'
import User from '#models/user'

/**
 * A real MCP token of `user`, with its secret.
 */
export async function createAgentToken(
  user: User,
  options: { ability?: TokenAbility; name?: string } = {}
): Promise<{ id: number; secret: string }> {
  const token = await User.accessTokens.create(user, [options.ability ?? 'read_write'], {
    name: options.name ?? 'claude-code',
  })
  return { id: Number(token.identifier), secret: token.value!.release() }
}

/** URL of the MCP endpoint of the test HTTP server. */
export function mcpUrl(): URL {
  return new URL(mcpPath, `http://${env.get('HOST')}:${env.get('PORT')}`)
}

/**
 * An MCP client connected to the test server with a bearer token, as an
 * agent would be (Streamable HTTP).
 */
export async function connectAgent(secret: string): Promise<Client> {
  const client = new Client({ name: 'test-agent', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(mcpUrl(), {
    requestInit: { headers: { Authorization: `Bearer ${secret}` } },
  })
  await client.connect(transport)
  return client
}

interface ToolResult {
  content?: unknown
  isError?: boolean
}

/** JSON data of a tool result (its single text block). */
export function toolData<T = Record<string, any>>(result: ToolResult): T {
  const [block] = (result.content ?? []) as Array<{ type: string; text?: string }>
  if (!block || block.type !== 'text' || block.text === undefined) {
    throw new Error('Tool result without a text block')
  }
  return JSON.parse(block.text) as T
}

/** Calls a tool and returns its JSON data and error flag. */
export async function callTool<T = Record<string, any>>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ data: T; isError: boolean }> {
  const result = (await client.callTool({ name, arguments: args })) as ToolResult
  return { data: toolData<T>(result), isError: result.isError === true }
}

/**
 * Collects the real-time messages broadcast until `stop()` resolves. The
 * broadcast events are emitted asynchronously: `stop()` lets the pending
 * ones arrive first.
 */
export function captureBroadcasts(): {
  messages: Array<{ channel: string; payload: RealtimeMessage }>
  stop: () => Promise<void>
} {
  const messages: Array<{ channel: string; payload: RealtimeMessage }> = []
  const unsubscribe = transmit.on('broadcast', (event) => {
    messages.push({ channel: event.channel, payload: event.payload as RealtimeMessage })
  })
  const stop = async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
    unsubscribe()
  }
  return { messages, stop }
}
