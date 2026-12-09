import { test } from '@japa/runner'
import { entityFieldLimits } from '@calepin/shared'
import {
  appendToBody,
  changedNoteFields,
  defaultNotebook,
  fieldOverLimit,
  matchNotebook,
  noteExcerpt,
  tagLinkChanges,
  uniqueTagNames,
  walkNotebookPath,
} from '#helpers/agent_notes'

const work = { id: 'nb-1', name: 'Work', isDefault: false, position: 2 }
const inbox = { id: 'nb-2', name: 'Inbox', isDefault: true, position: 3 }
const otherWork = { id: 'nb-3', name: ' work ', isDefault: false, position: 1 }

test.group('helpers / agent_notes / matchNotebook', () => {
  test('finds a notebook by id', ({ assert }) => {
    assert.deepEqual(matchNotebook([work, inbox], 'nb-2'), { kind: 'found', notebook: inbox })
  })

  test('finds a notebook by name, ignoring case and spaces', ({ assert }) => {
    assert.deepEqual(matchNotebook([work, inbox], '  INBOX'), { kind: 'found', notebook: inbox })
  })

  test('reports a missing notebook', ({ assert }) => {
    assert.deepEqual(matchNotebook([work], 'Personal'), { kind: 'missing' })
  })

  test('reports an ambiguous name', ({ assert }) => {
    assert.deepEqual(matchNotebook([work, otherWork, inbox], 'Work'), {
      kind: 'ambiguous',
      candidates: [work, otherWork],
    })
  })
})

test.group('helpers / agent_notes / defaultNotebook', () => {
  test('prefers the default notebook', ({ assert }) => {
    assert.equal(defaultNotebook([work, inbox, otherWork]), inbox)
  })

  test('falls back to the first notebook by position', ({ assert }) => {
    assert.equal(defaultNotebook([work, otherWork]), otherWork)
  })

  test('returns null without notebooks', ({ assert }) => {
    assert.isNull(defaultNotebook([]))
  })
})

test.group('helpers / agent_notes / text', () => {
  test('keeps each tag name once, first spelling first', ({ assert }) => {
    assert.deepEqual(uniqueTagNames([' Idea', 'idea', '', 'Work ', 'IDEA']), ['Idea', 'Work'])
  })

  test('appends text on a new line', ({ assert }) => {
    assert.equal(appendToBody('Line', 'More'), 'Line\nMore')
    assert.equal(appendToBody('Line\n', 'More'), 'Line\nMore')
    assert.equal(appendToBody('', 'More'), 'More')
  })

  test('shortens an excerpt and collapses white space', ({ assert }) => {
    assert.equal(noteExcerpt('a\n\n b   c', 10), 'a b c')
    assert.equal(noteExcerpt('abcdef', 3), 'abc…')
    assert.equal(noteExcerpt('😀😀😀', 2), '😀😀…')
  })
})

test.group('helpers / agent_notes / tagLinkChanges', () => {
  test('lists the links to add and to remove', ({ assert }) => {
    const current = [
      { id: 'link-1', tagId: 'tag-a' },
      { id: 'link-2', tagId: 'tag-b' },
    ]

    assert.deepEqual(tagLinkChanges(current, ['tag-b', 'tag-c']), {
      add: ['tag-c'],
      remove: ['link-1'],
    })
  })

  test('changes nothing when the tags already match', ({ assert }) => {
    assert.deepEqual(tagLinkChanges([{ id: 'link-1', tagId: 'tag-a' }], ['tag-a']), {
      add: [],
      remove: [],
    })
  })
})

test.group('helpers / agent_notes / walkNotebookPath', () => {
  const top = { id: 'top', name: 'Work', parentId: null, position: 1 }
  const child = { id: 'child', name: 'Projects', parentId: 'top', position: 1 }

  test('finds an existing path', ({ assert }) => {
    assert.deepEqual(walkNotebookPath([top, child], ['work', ' Projects ']), {
      parent: child,
      missing: [],
    })
  })

  test('returns the deepest existing notebook and the missing names', ({ assert }) => {
    assert.deepEqual(walkNotebookPath([top, child], ['Work', 'Ideas', 'Later']), {
      parent: top,
      missing: ['Ideas', 'Later'],
    })
  })

  test('starts from the top level', ({ assert }) => {
    assert.deepEqual(walkNotebookPath([child], ['Projects']), {
      parent: null,
      missing: ['Projects'],
    })
  })

  test('ignores empty names', ({ assert }) => {
    assert.deepEqual(walkNotebookPath([top], ['', 'Work', '  ']), { parent: top, missing: [] })
  })
})

test.group('helpers / agent_notes / fieldOverLimit', () => {
  const tooLong = (limit: number) => 'x'.repeat(limit + 1)

  test('accepts fields at their limits and missing ones', ({ assert }) => {
    assert.isNull(
      fieldOverLimit({
        title: 'x'.repeat(entityFieldLimits.title),
        tags: ['x'.repeat(entityFieldLimits.tagName)],
        notebookPath: ['x'.repeat(entityFieldLimits.notebookName)],
        body: null,
      })
    )
    assert.isNull(fieldOverLimit({}))
  })

  test('reports the title over its limit', ({ assert }) => {
    assert.deepEqual(fieldOverLimit({ title: tooLong(entityFieldLimits.title) }), {
      field: 'title',
      limit: entityFieldLimits.title,
    })
  })

  test('reports the body over its limit', ({ assert }) => {
    assert.equal(fieldOverLimit({ body: tooLong(entityFieldLimits.body) })?.field, 'body')
  })

  test('reports a tag name over its limit', ({ assert }) => {
    assert.deepEqual(fieldOverLimit({ tags: ['ok', tooLong(entityFieldLimits.tagName)] }), {
      field: 'tags',
      limit: entityFieldLimits.tagName,
    })
  })

  test('reports a notebook name of the path over its limit', ({ assert }) => {
    assert.equal(
      fieldOverLimit({ notebookPath: ['Work', tooLong(entityFieldLimits.notebookName)] })?.field,
      'notebook'
    )
  })
})

test.group('helpers / agent_notes / changedNoteFields', () => {
  const current = { title: 'Plan', body: 'Text', status: 'todo' }

  test('keeps the fields whose value differs', ({ assert }) => {
    assert.deepEqual(changedNoteFields(current, { title: 'Plan', body: 'New', status: 'todo' }), {
      body: 'New',
    })
  })

  test('is empty when every value is the current one or absent', ({ assert }) => {
    assert.deepEqual(changedNoteFields(current, { title: 'Plan', body: undefined }), {})
    assert.deepEqual(changedNoteFields(current, {}), {})
  })
})
