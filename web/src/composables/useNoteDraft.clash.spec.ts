// First: installs fake-indexeddb before Dexie loads.
import { startLibraryWithInbox } from '@/test/components'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { Note } from '@calepin/shared'
import { useLocalDatabase } from '@/db/session'
import { buildNoteTag, buildTag } from '@/helpers/entities'
import { i18n } from '@/i18n'
import { eventually } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import { useNotesStore } from '@/stores/notes'
import { useNoteDraft } from './useNoteDraft'

/**
 * A pull replacing the open note while its draft has unsaved edits on the
 * same (or adjacent) lines: nothing is lost (SPEC §6), the draft becomes a
 * conflict copy. End-to-end through the notes store and Dexie.
 */
let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  i18n.global.locale.value = 'en'
  scope = effectScope()
})
afterEach(async () => {
  scope.stop()
  await useLibraryStore().stop()
})

async function openDraft() {
  const inbox = await startLibraryWithInbox()
  const notes = useNotesStore()
  const created = await notes.create(inbox, { title: 'Plan' })
  await notes.update(created.id, { body: 'one\ntwo\nthree' })
  const db = useLocalDatabase()
  const tag = buildTag(useLibraryStore().newContext(), 'work', 'mint')
  await db.tags.put(tag)
  await db.note_tags.put(buildNoteTag(useLibraryStore().newContext(), created.id, tag.id))
  const stored = (await db.notes.get(created.id)) as Note
  const open = ref<Note | null>({ ...stored, revision: 1 })
  await db.notes.put({ ...stored, revision: 1 })
  const draft = scope.run(() =>
    useNoteDraft(open, notes.saveDraft, { delay: 60_000, keepCopy: notes.keepDraftCopy })
  )
  if (!draft) throw new Error('no draft')
  return { db, open, draft, id: created.id, tagId: tag.id }
}

/** The server version arrives by a pull: stored and shown with a new revision. */
async function pull(context: Awaited<ReturnType<typeof openDraft>>, body: string) {
  const current = context.open.value as Note
  const server: Note = { ...current, body, revision: 2 }
  await context.db.notes.put(server)
  context.open.value = server
  await nextTick()
}

test('an unsaved edit on a line the server changed is kept as a conflict copy', async () => {
  const context = await openDraft()
  context.draft.edit({ body: 'one\nmine\nthree' })

  await pull(context, 'one\ntheirs\nthree')

  expect(context.draft.body.value).toBe('one\ntheirs\nthree')
  await eventually(async () => expect(await context.db.conflicts.count()).toBe(1))
  const [conflict] = await context.db.conflicts.toArray()
  expect(conflict?.entity_id).toBe(context.id)
  const copy = await context.db.notes.get(conflict?.copy_id ?? '')
  expect(copy).toMatchObject({ body: 'one\nmine\nthree', revision: 0 })
  expect(copy?.title).toMatch(/^Plan \(conflict on \d{2}\/\d{2}\/\d{4}\)$/)
  const links = await context.db.note_tags
    .where('note_id')
    .equals(copy?.id ?? '')
    .toArray()
  expect(links.map((link) => link.tag_id)).toEqual([context.tagId])
  expect(
    await context.db.outbox
      .where('[entity+id]')
      .equals(['notes', copy?.id ?? ''])
      .count()
  ).toBe(1)
  expect((await context.db.notes.get(context.id))?.body).toBe('one\ntheirs\nthree')
})

test('an unsaved edit on a line next to the server change is kept as a copy too', async () => {
  const context = await openDraft()
  context.draft.edit({ body: 'one\nmine\nthree' })

  await pull(context, 'one\ntwo\nTHREE')

  await eventually(async () => expect(await context.db.conflicts.count()).toBe(1))
  const [conflict] = await context.db.conflicts.toArray()
  expect((await context.db.notes.get(conflict?.copy_id ?? ''))?.body).toBe('one\nmine\nthree')
})

test('edits that merge cleanly make no copy', async () => {
  const context = await openDraft()
  context.draft.edit({ body: 'ONE\ntwo\nthree' })
  const db = context.db

  await pull(context, 'one\ntwo\nthree\nfour')

  expect(context.draft.body.value).toBe('ONE\ntwo\nthree\nfour')
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(await db.conflicts.count()).toBe(0)
})
