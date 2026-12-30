import type { AgentAction, AgentActivity, RealtimeMessage } from '@calepin/shared'

/** An agent that called the server, with its last call. */
export interface KnownAgent {
  name: string
  lastSeenAt: string
}

/** Agents (token names) of the activity kept on the device, latest call first. */
export function knownAgents(activity: readonly AgentActivity[]): KnownAgent[] {
  return [...Map.groupBy(activity, (row) => row.token_name)]
    .map(([name, rows]) => ({
      name,
      lastSeenAt:
        rows
          .map((row) => row.created_at)
          .toSorted()
          .at(-1) ?? '',
    }))
    .toSorted((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
}

/**
 * Agents that called a tool in the last `windowMs`: those shown as
 * connected in the sidebar.
 */
export function connectedAgents(agents: readonly KnownAgent[], now: number, windowMs: number): KnownAgent[] {
  return agents.filter((agent) => Date.parse(agent.lastSeenAt) >= now - windowMs)
}

/** One line of the activity panel. */
export interface ActivityEntry {
  id: string
  tokenName: string
  action: AgentAction
  noteId: string | null
  /** Title of the note, `null` for a call on no note or a note not (or no longer) here. */
  noteTitle: string | null
  createdAt: string
}

/**
 * The latest calls on a note, newest first: reads of lists and searches
 * (no note) are left out of the panel, which shows what happened to notes.
 */
export function activityEntries(
  activity: readonly AgentActivity[],
  titles: ReadonlyMap<string, string>,
  limit: number
): ActivityEntry[] {
  return activity
    .filter((row) => row.note_id !== null)
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      tokenName: row.token_name,
      action: row.action,
      noteId: row.note_id,
      noteTitle: row.note_id === null ? null : (titles.get(row.note_id) ?? null),
      createdAt: row.created_at,
    }))
}

/**
 * Notes to make blink for activity rows just received: those not seen
 * before and recent enough (a device opening after a while does not blink
 * for old calls).
 */
export function notesToBlink(
  rows: readonly AgentActivity[],
  seen: ReadonlySet<string>,
  now: number,
  durationMs: number
): string[] {
  return rows
    .filter(
      (row) => !seen.has(row.id) && row.note_id !== null && Date.parse(row.created_at) >= now - durationMs
    )
    .map((row) => row.note_id as string)
}

/** Notes still blinking at `now`, given when each blink ends. */
export function blinkingNotes(ends: ReadonlyMap<string, number>, now: number): Set<string> {
  return new Set([...ends].filter(([, end]) => end > now).map(([noteId]) => noteId))
}

/** Whether a signal was caused by this tab, which already has what it announces. */
export function isOwnSignal(message: RealtimeMessage, ownClientId: string): boolean {
  return message.type !== 'agent_activity' && message.origin === ownClientId
}

/**
 * Whether a real-time signal should make this tab pull: every signal but
 * the `changed` its own push caused (`origin` is its sync client id), the
 * cycle of that push pulling right after it anyway.
 */
export function pullsOnSignal(message: RealtimeMessage, ownClientId: string): boolean {
  return message.type !== 'account_changed' && !isOwnSignal(message, ownClientId)
}

/** An MCP token as the first-launch assistant remembers the one it created. */
export interface TokenRef {
  id: number
  name: string
}

/**
 * Whether an agent already called the server with a token: a pulled
 * activity row of that token, or a live `agent_activity` signal under its
 * name (the row then follows with the next pull).
 */
export function tokenWasUsed(
  activity: readonly AgentActivity[],
  token: TokenRef,
  signalledNames: ReadonlySet<string>
): boolean {
  return signalledNames.has(token.name) || activity.some((row) => row.token_id === token.id)
}
