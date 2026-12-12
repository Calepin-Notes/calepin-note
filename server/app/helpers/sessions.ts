/**
 * Ids of the sessions to close when signing out "everywhere else": every
 * session of the account except the one making the request.
 */
export function otherSessionIds(
  sessions: ReadonlyArray<{ id: string }>,
  currentId: string
): string[] {
  return sessions.map((session) => session.id).filter((id) => id !== currentId)
}
