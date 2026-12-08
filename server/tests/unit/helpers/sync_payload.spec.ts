import { test } from '@japa/runner'
import {
  definedEntries,
  hasContentChange,
  missingFields,
  unexpectedNulls,
  toModelAttributes,
  unknownFields,
} from '#helpers/sync_payload'

test.group('helpers / sync_payload', () => {
  test('lists fields outside the entity and the common sync fields', ({ assert }) => {
    const data = {
      id: 'x',
      user_id: 'u',
      revision: 1,
      sync_seq: 2,
      name: 'n',
      owner: 'me',
      extra: 1,
    }

    assert.deepEqual(unknownFields(data, ['name']), ['owner', 'extra'])
    assert.deepEqual(unknownFields({ name: 'n', deleted_at: null }, ['name']), [])
  })

  test('lists required fields that are absent', ({ assert }) => {
    assert.deepEqual(missingFields({ name: 'n', color: undefined }, ['name', 'color', 'x']), [
      'color',
      'x',
    ])
    assert.deepEqual(missingFields({ parent_id: null }, ['parent_id']), [])
  })

  test('lists nulls sent for fields that cannot be null', ({ assert }) => {
    const data = {
      title: null,
      trashed_at: null,
      created_at: null,
      user_id: null,
      deleted_at: null,
    }

    assert.deepEqual(
      unexpectedNulls(data, { fields: ['title', 'trashed_at'], nullable: ['trashed_at'] }),
      ['title', 'created_at']
    )
  })

  test('drops undefined entries only', ({ assert }) => {
    assert.deepEqual(definedEntries({ a: 1, b: undefined, c: null, d: '' }), {
      a: 1,
      c: null,
      d: '',
    })
  })

  test('maps snake_case payload keys to model attributes', ({ assert }) => {
    assert.deepEqual(toModelAttributes({ notebook_id: 'n', is_default: true, title: 't' }), {
      notebookId: 'n',
      isDefault: true,
      title: 't',
    })
  })

  test('a note content change is a new note or a dirty title or body', ({ assert }) => {
    assert.isTrue(hasContentChange({ isNew: true, dirtyAttributes: [] }))
    assert.isTrue(hasContentChange({ isNew: false, dirtyAttributes: ['body', 'revision'] }))
    assert.isTrue(hasContentChange({ isNew: false, dirtyAttributes: ['title'] }))
    assert.isFalse(hasContentChange({ isNew: false, dirtyAttributes: ['pinned', 'status'] }))
  })
})
