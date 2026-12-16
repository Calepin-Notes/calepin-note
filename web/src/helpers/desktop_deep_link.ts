/**
 * Desktop app, links to a note (SPEC §8.10, issue #108): the system hands
 * `calepin://note/<id>` to the native side, which checks it
 * (desktop/src-tauri/src/deep_link.rs), keeps the note id for the main
 * window and emits this event. The SPA then takes the id with the command
 * below: on start too, since the link may have launched the app before the
 * SPA listened, or reached it on the sign-in page.
 */
export const DEEP_LINK_NOTE_EVENT = 'deep-link:open-note'

/** Command that hands over (once) the note id of the last link. */
export const TAKE_DEEP_LINK_NOTE_COMMAND = 'take_deep_link_note'

/** Longest note id accepted (ids are UUIDs, 36 characters), as on the native side. */
const MAX_ID_LENGTH = 64
const noteIdPattern = /^[A-Za-z0-9-]+$/

/**
 * The note id the native side handed over, or `null` for nothing or
 * anything that cannot be one of the app's ids (checked again here: the id
 * becomes the open note, never a URL).
 */
export function deepLinkNoteId(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_ID_LENGTH) return null
  return noteIdPattern.test(value) ? value : null
}

/** Takes the note id waiting on the native side, if any. */
export type TakeDeepLinkNote = () => Promise<unknown>

/**
 * Takes the waiting note id and hands it to `open` when it is a valid one.
 * A failure (no native side, refused) opens nothing.
 */
export async function takeDeepLinkNote(take: TakeDeepLinkNote, open: (noteId: string) => void): Promise<void> {
  const id = deepLinkNoteId(await take().catch(() => null))
  if (id) open(id)
}
