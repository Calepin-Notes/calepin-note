import type { AgentAction } from '@calepin/shared'

/**
 * The action recorded for an MCP call: a writing tool that changed
 * nothing (`wrote` false) only looked at the note.
 */
export function recordedAction(action: AgentAction, wrote: boolean | undefined): AgentAction {
  return wrote === false ? 'read' : action
}
