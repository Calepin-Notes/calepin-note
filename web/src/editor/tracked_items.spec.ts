import { expect, test } from 'vitest'
import { EditorState, MapMode, StateField, type TransactionSpec } from '@codemirror/state'
import { trackItems } from './tracked_items'

interface Mark {
  id: number
  pos: number
  note?: string
}

/** Marks follow the text; one whose place is deleted is dropped. */
function setup(doc = 'one two') {
  const marks = trackItems<Mark>((mark, { changes }) => {
    const pos = changes.mapPos(mark.pos, 1, MapMode.TrackDel)
    return pos === null ? null : { ...mark, pos }
  })
  const field = StateField.define<readonly Mark[]>({ create: () => [], update: marks.update })
  let state = EditorState.create({ doc, extensions: field })
  return {
    marks,
    read: () => state.field(field),
    send: (spec: TransactionSpec) => (state = state.update(spec).state).field(field),
  }
}

test('an item follows the edits made around it', () => {
  const { marks, send } = setup()
  send({ effects: marks.add.of({ id: 1, pos: 4 }) })

  expect(send({ changes: { from: 0, insert: 'zero ' } })).toEqual([{ id: 1, pos: 9 }])
  expect(send({ changes: { from: 12, insert: '!' } })).toEqual([{ id: 1, pos: 9 }])
})

test('an item the change turned into something else is no longer tracked', () => {
  const { marks, send } = setup()
  send({ effects: [marks.add.of({ id: 1, pos: 1 }), marks.add.of({ id: 2, pos: 4 })] })

  expect(send({ changes: { from: 0, to: 3 } })).toEqual([{ id: 2, pos: 1 }])
})

test('an item added with a change is placed in the text after it', () => {
  const { marks, send } = setup()

  expect(send({ changes: { from: 0, insert: 'zero ' }, effects: marks.add.of({ id: 1, pos: 5 }) })).toEqual([
    { id: 1, pos: 5 },
  ])
})

test('patches and removes one item by its id', () => {
  const { marks, send } = setup()
  send({ effects: [marks.add.of({ id: 1, pos: 0 }), marks.add.of({ id: 2, pos: 4 })] })

  expect(send({ effects: marks.patch.of({ id: 2, note: 'b' }) })).toEqual([
    { id: 1, pos: 0 },
    { id: 2, pos: 4, note: 'b' },
  ])
  expect(send({ effects: marks.remove.of(1) })).toEqual([{ id: 2, pos: 4, note: 'b' }])
  expect(send({ effects: marks.remove.of(9) })).toHaveLength(1)
})

test('keeps the same list when nothing concerns it', () => {
  const { marks, read, send } = setup()
  const empty = read()
  expect(send({ changes: { from: 0, insert: 'x' } })).toBe(empty)

  const added = send({ effects: marks.add.of({ id: 1, pos: 0 }) })
  expect(send({ selection: { anchor: 2 } })).toBe(added)
})

test('gives each item an id of its own', () => {
  const { marks } = setup()
  expect(marks.nextId()).not.toBe(marks.nextId())
})
