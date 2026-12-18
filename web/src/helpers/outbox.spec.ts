import { expect, test } from 'vitest'
import { buildMutation, entityKey, mutationData, outboxEntry, toOutboxEntryV2 } from './outbox'
import { buildNotebook, buildTemplate } from './entities'

const notebook = buildNotebook(
  { userId: 'u', id: 'b', now: '2026-12-08T00:00:00.000Z' },
  { name: 'A', parentId: null, position: 1 }
)

test('an alive record becomes an upsert with its known revision', () => {
  expect(buildMutation('notebooks', { ...notebook, revision: 3 }, 'm1')).toMatchObject({
    mutation_id: 'm1',
    entity: 'notebooks',
    op: 'upsert',
    id: 'b',
    base_revision: 3,
  })
})

test('a soft-deleted record becomes a delete', () => {
  expect(buildMutation('notebooks', { ...notebook, deleted_at: '2026-12-09T00:00:00.000Z' }, 'm2').op).toBe(
    'delete'
  )
})

test('mutation data leaves out identity and server-owned sync fields', () => {
  const data = mutationData({ ...notebook, revision: 4, sync_seq: 9 })

  expect(data).toEqual({
    name: 'A',
    parent_id: null,
    position: 1,
    icon: null,
    is_default: false,
    created_at: notebook.created_at,
    updated_at: notebook.updated_at,
    deleted_at: null,
  })
})

test('an outbox entry only references the entity', () => {
  expect(outboxEntry('notes', 'n1', 'm1')).toEqual({ entity: 'notes', id: 'n1', mutation_id: 'm1' })
})

test('entity keys are distinct across entities', () => {
  expect(entityKey('notes', 'x')).not.toBe(entityKey('tags', 'x'))
})

test('a v1 entry keeps only its reference to the entity', () => {
  const v1 = { seq: 3, ...buildMutation('notebooks', notebook, 'm1') }

  expect(toOutboxEntryV2(v1)).toEqual({ seq: 3, entity: 'notebooks', id: 'b', mutation_id: 'm1' })
})

test('a new template sends its gallery key only when it has one (older servers refuse the field)', () => {
  const context = { userId: 'u', id: 't1', now: '2026-12-18T10:00:00.000Z' }

  const own = mutationData(buildTemplate(context, { title: 'Daily' }))
  const copy = mutationData(buildTemplate(context, { title: 'Bug', catalogKey: 'bug-report' }))

  expect(own).not.toHaveProperty('catalog_key')
  expect(own).toHaveProperty('title', 'Daily')
  expect(copy).toHaveProperty('catalog_key', 'bug-report')
})

test('an update of a gallery copy leaves its key out, so an older server keeps the edit', () => {
  const context = { userId: 'u', id: 't1', now: '2026-12-18T10:00:00.000Z' }
  const copy = { ...buildTemplate(context, { title: 'Bug', catalogKey: 'bug-report' }), revision: 3 }

  const mutation = buildMutation('templates', copy, 'm2')

  expect(mutation.data).not.toHaveProperty('catalog_key')
  expect(mutation.data).toHaveProperty('title', 'Bug')
})

test('other null fields are still sent', () => {
  expect(mutationData(notebook)).toHaveProperty('parent_id', null)
})
