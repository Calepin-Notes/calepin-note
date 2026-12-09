/**
 * Whether a request to `/mcp` may proceed given its `Origin` header. MCP
 * clients (CLI agents, servers) send none; a browser always does: only a
 * page of this very site may call the endpoint, so that a page elsewhere
 * cannot drive it with a token it got hold of (SPEC §10, MCP transport
 * security).
 */
export function isAllowedMcpOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (origin === undefined || origin === '') return true
  if (host === undefined) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/**
 * Header lines of a Node request as `Headers`, for the web-standard MCP
 * handler. Repeated headers are joined as HTTP allows.
 */
export function toHeaders(raw: Record<string, string | string[] | undefined>): Headers {
  return new Headers(
    Object.entries(raw).flatMap(([key, value]): [string, string][] =>
      value === undefined ? [] : [[key, Array.isArray(value) ? value.join(', ') : value]]
    )
  )
}
