import { expect, test } from 'vitest'
import { buildNoteTag, buildTag } from './entities'
import { planDuplicateTag } from './sync_tags'

const now = '2026-12-08T00:00:00.000Z'
const later = '2026-12-08T01:00:00.000Z'
const ctx = (id: string) => ({ userId: 'u', id, now })
const local = buildTag(ctx('local'), 'Work', 'mint')
const existing = { ...buildTag(ctx('server'), 'work', 'rose'), revision: 2 }

test('moves the links of the local tag to the existing tag and deletes the local tag', () => {
  const link = buildNoteTag(ctx('l1'), 'n1', 'local')
  const other = buildNoteTag(ctx('l2'), 'n2', 'another')

  const plan = planDuplicateTag({ local, existing, links: [link, other], now: later })

  expect(plan.tag).toMatchObject({ id: 'local', deleted_at: later })
  expect(plan.links).toEqual([{ ...link, tag_id: 'server', updated_at: later }])
})

test('deletes a link when the note already has the existing tag', () => {
  const link = buildNoteTag(ctx('l1'), 'n1', 'local')
  const kept = buildNoteTag(ctx('l2'), 'n1', 'server')

  const plan = planDuplicateTag({ local, existing, links: [link, kept], now: later })

  expect(plan.links).toEqual([{ ...link, deleted_at: later, updated_at: later }])
})

test('plans only the tag deletion when it has no links', () => {
  expect(planDuplicateTag({ local, existing, links: [], now: later }).links).toEqual([])
})
