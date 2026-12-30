import { expect, test, vi } from 'vitest'
import { noteFixture } from '@/test/components'
import {
  checkBindings,
  checkId,
  checkLabel,
  contribution,
  isPluginCommandId,
  pluginAppCommand,
  pluginCommand,
  pluginHeaderButton,
  pluginListItems,
  pluginListMaxItems,
  pluginNoticeMaxLength,
  pluginNote,
  pluginPaletteSource,
  pluginSidebarSection,
  upsertContribution,
  type PluginCall,
} from './plugin_contributions'

const owner = { id: 'p', name: 'P' }
const noop = () => undefined
const passthrough: PluginCall = (_owner, run) => run()

test('accepts lowercase ids with digits and dashes', () => {
  expect(checkId('insert-date-2', 'command')).toBe('insert-date-2')
})

test.each(['', 'Upper', 'with space', '-dash', 'a.b', 'x'.repeat(65), 3])('refuses the id %j', (id) => {
  expect(() => checkId(id, 'command')).toThrow(TypeError)
})

test('trims a label and cuts it to 80 characters', () => {
  expect(checkLabel('  Go  ', 'label')).toBe('Go')
  expect(checkLabel('a'.repeat(100), 'label')).toHaveLength(80)
})

test('refuses an empty label', () => {
  expect(() => checkLabel('  ', 'label')).toThrow(TypeError)
  expect(() => checkLabel(undefined, 'label')).toThrow(TypeError)
})

test('refuses the key of the editor toolbars, which the user could not choose either', () => {
  expect(() => checkBindings(['alt+f10 x'], 'command')).toThrow('alt+f10 x')
})

test('normalizes bindings and refuses one the app cannot read', () => {
  expect(checkBindings(['Mod+Shift+K', 'g  d'], 'command')).toEqual(['mod+shift+k', 'g d'])
  expect(checkBindings(undefined, 'command')).toEqual([])
  expect(() => checkBindings(['shift'], 'command')).toThrow(TypeError)
  expect(() => checkBindings('mod+k', 'command')).toThrow(TypeError)
})

test('copies a command, frozen, without the fields the app does not know', () => {
  const input = { id: 'go', label: 'Go', run: noop, extra: 1 }

  const command = pluginCommand(input)

  expect(command).toEqual({ id: 'go', label: 'Go', bindings: [], run: noop })
  expect(Object.isFrozen(command)).toBe(true)
  input.label = 'Changed'
  expect(command.label).toBe('Go')
})

test('refuses a command without run', () => {
  expect(() => pluginCommand({ id: 'go', label: 'Go' })).toThrow(/command\.run/)
  expect(() => pluginCommand(null)).toThrow(TypeError)
})

test('requires items and choose of a palette source and a sidebar section', () => {
  expect(() => pluginPaletteSource({ id: 's', name: 'S', items: noop })).toThrow(/choose/)
  expect(() => pluginSidebarSection({ id: 's', title: 'S', choose: noop })).toThrow(/items/)
})

test('gives a header button the puzzle icon unless it picks a known one', () => {
  expect(pluginHeaderButton({ id: 'b', label: 'B', run: noop }).icon).toBe('puzzle')
  expect(pluginHeaderButton({ id: 'b', label: 'B', icon: 'star', run: noop }).icon).toBe('star')
  expect(() => pluginHeaderButton({ id: 'b', label: 'B', icon: 'rocket', run: noop })).toThrow(/icon/)
})

test('keeps the listed items the app can show', () => {
  const items = pluginListItems([
    { id: 'a', label: ' A ' },
    { id: '', label: 'no id' },
    { id: 'b' },
    'c',
    { id: 'd', label: 'D', extra: true },
  ])

  expect(items).toEqual([
    { id: 'a', label: 'A' },
    { id: 'd', label: 'D' },
  ])
})

test('lists nothing from an answer that is not an array, and at most the limit', () => {
  const many = Array.from({ length: pluginListMaxItems + 5 }, (_, index) => ({ id: `${index}`, label: 'x' }))

  expect(pluginListItems(undefined)).toEqual([])
  expect(pluginListItems(many)).toHaveLength(pluginListMaxItems)
})

test('replaces a contribution registered again with the same id', () => {
  const first = contribution(owner, { id: 'a', label: 'first' })
  const second = contribution({ id: 'q', name: 'Q' }, { id: 'a', label: 'other plugin' })
  const again = contribution(owner, { id: 'a', label: 'again' })

  const list = upsertContribution(upsertContribution(upsertContribution([], first), second), again)

  expect(list.map((item) => [item.key, item.value.label])).toEqual([
    ['p.a', 'again'],
    ['q.a', 'other plugin'],
  ])
})

test('turns a plugin command into an app command with its own label', () => {
  const run = vi.fn()
  const item = contribution(owner, pluginCommand({ id: 'go', label: 'Go', bindings: ['mod+k'], run }))

  const command = pluginAppCommand(item, passthrough)
  command.run()

  expect(command).toMatchObject({ id: 'plugin.p.go', text: 'Go', context: 'app', bindings: ['mod+k'] })
  expect(command.enabled).toBeUndefined()
  expect(run).toHaveBeenCalled()
})

test('runs the callbacks of a plugin command through the guard', () => {
  const owners: unknown[] = []
  const call: PluginCall = (who) => {
    owners.push(who)
    return undefined
  }
  const item = contribution(owner, pluginCommand({ id: 'go', label: 'Go', run: noop, enabled: () => true }))

  const command = pluginAppCommand(item, call)

  expect(command.enabled?.()).toBe(false)
  expect(owners).toEqual([owner])
})

test('hands a plugin a frozen copy of the note, with the text being edited', () => {
  const note = noteFixture({ title: 'T', body: 'saved' })

  const copy = pluginNote(note, 'draft')

  expect(copy).toEqual({
    id: note.id,
    title: 'T',
    body: 'draft',
    notebookId: note.notebook_id,
    status: note.status,
    pinned: note.pinned,
  })
  expect(Object.isFrozen(copy)).toBe(true)
})

test('keeps only the first entry of an id listed twice', () => {
  const items = pluginListItems([
    { id: 'a', label: 'First' },
    { id: 'a', label: 'Again' },
    { id: 'b', label: 'B' },
  ])

  expect(items).toEqual([
    { id: 'a', label: 'First' },
    { id: 'b', label: 'B' },
  ])
})

test('refuses a binding the user could not choose for an app-wide command', () => {
  expect(() => checkBindings(['enter'], 'command')).toThrow(/needs Ctrl\/Cmd/)
  expect(() => checkBindings(['tab'], 'command')).toThrow(TypeError)
  expect(checkBindings(['g x'], 'command')).toEqual(['g x'])
})

test("tells a plugin command's id from the app's", () => {
  expect(isPluginCommandId('plugin.p.go')).toBe(true)
  expect(isPluginCommandId('palette.open')).toBe(false)
})

test('lets a notice be longer than a label', () => {
  expect(checkLabel('a'.repeat(300), 'notice', pluginNoticeMaxLength)).toHaveLength(pluginNoticeMaxLength)
})
