import { afterEach, expect, test, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import type { Tag } from '@calepin/shared'
import type { NoteSummary } from '@/helpers/note_summary'
import type { HighlightTerms } from '@/helpers/note_search'
import { dragTypes, type DraggedNote } from '@/helpers/drag'
import { summaryFixture, tagFixture } from '@/test/components'
import { testI18n } from '@/test/i18n'
import NoteListItem from './NoteListItem.vue'

interface ItemProps {
  note?: NoteSummary
  tags?: readonly Tag[]
  path?: string | null
  active?: boolean
  checked?: boolean
  dragNotes?: readonly DraggedNote[]
  highlight?: HighlightTerms | null
  snippet?: string | null
  blinking?: boolean
  notSynced?: boolean
  shared?: boolean
  compact?: boolean
  selectable?: boolean
}

// Rows share one minute clock: a row left mounted would keep it running.
enableAutoUnmount(afterEach)

function mountItem(props: ItemProps = {}) {
  return mount(NoteListItem, {
    props: {
      note: summaryFixture({ title: 'Groceries' }),
      tags: [],
      path: null,
      active: false,
      checked: false,
      dragNotes: [{ id: 'note-1', title: 'Groceries' }],
      ...props,
    },
    global: { plugins: [testI18n()] },
  })
}

function titleButton(wrapper: ReturnType<typeof mountItem>) {
  return wrapper.get('button[data-note-open]')
}

test('shows the title', () => {
  const wrapper = mountItem()

  expect(titleButton(wrapper).text()).toBe('Groceries')
})

test('falls back to "Untitled" for a blank title', () => {
  const wrapper = mountItem({ note: summaryFixture({ title: '   ' }) })

  expect(titleButton(wrapper).text()).toBe('Untitled')
  expect(wrapper.get('input[type="checkbox"]').attributes('aria-label')).toBe('Select Untitled')
})

test('shows an excerpt of the body', () => {
  const wrapper = mountItem({ note: summaryFixture({ body: '# Heading\nmore' }) })

  expect(wrapper.find('p').text()).toBe('Heading')
})

test('shows no excerpt for an empty body', () => {
  const wrapper = mountItem({ note: summaryFixture({ body: '' }) })

  expect(wrapper.find('p').exists()).toBe(false)
})

test('tells a pinned note with a hidden icon and screen reader text', () => {
  const wrapper = mountItem({ note: summaryFixture({ title: 'Groceries', pinned: true }) })

  expect(titleButton(wrapper).get('svg').attributes('aria-hidden')).toBe('true')
  expect(titleButton(wrapper).get('.sr-only').text()).toBe('Pinned')
})

test('has no pin icon for an unpinned note', () => {
  const wrapper = mountItem()

  expect(titleButton(wrapper).find('svg').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Pinned')
})

test('shows its tags and status', () => {
  const wrapper = mountItem({
    note: summaryFixture({ status: 'active' }),
    tags: [tagFixture({ id: 't1', name: 'work' }), tagFixture({ id: 't2', name: 'home' })],
  })

  expect(wrapper.text()).toContain('#work')
  expect(wrapper.text()).toContain('#home')
  expect(wrapper.text()).toContain('Active')
})

test('marks the active note', () => {
  const wrapper = mountItem({ active: true })

  expect(titleButton(wrapper).attributes('aria-current')).toBe('true')
})

test('fills the active row with the selected token, as a flat row with a hairline', () => {
  const active = mountItem({ active: true })
  const inactive = mountItem()

  expect(active.get('li').classes()).toEqual(
    expect.arrayContaining(['bg-selected', 'border-b', 'border-line'])
  )
  expect(inactive.get('li').classes()).not.toContain('bg-selected')
})

test('shows the date and the pin in the secondary text color, selected or not', () => {
  const active = mountItem({ active: true, note: summaryFixture({ pinned: true }) })
  const inactive = mountItem({ note: summaryFixture({ pinned: true }) })

  for (const row of [active, inactive]) {
    expect(row.get('time').classes()).toEqual(['text-ink-soft'])
    expect(row.get('[data-note-open] svg').classes()).toContain('text-ink-soft')
    expect(row.html()).not.toContain('text-accent-strong')
  }
})

test('sets the active note apart without relying on colour', () => {
  const active = mountItem({ active: true })
  const inactive = mountItem()

  expect(titleButton(active).classes()).toContain('font-semibold')
  expect(titleButton(inactive).classes()).not.toContain('font-semibold')
})

test('stretches the open button over the card, the checkbox and path above it', () => {
  const wrapper = mountItem({ path: 'Work' })

  expect(wrapper.get('li').classes()).toContain('relative')
  expect(titleButton(wrapper).classes()).toEqual(
    expect.arrayContaining(['min-h-7', 'pointer-coarse:min-h-11', 'after:absolute', 'after:inset-0'])
  )
  expect(wrapper.get('label').classes()).toContain('z-10')
  expect(wrapper.get('button[aria-label="Show notebook Work"]').classes()).toContain('z-10')
})

test('emits open when the title is clicked', async () => {
  const wrapper = mountItem()

  await titleButton(wrapper).trigger('click')

  expect(wrapper.emitted('open')).toHaveLength(1)
})

test('emits toggleCheck when the checkbox changes', async () => {
  const wrapper = mountItem()

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(wrapper.emitted('toggleCheck')).toHaveLength(1)
})

test('hides the path button without a path', () => {
  const wrapper = mountItem()

  expect(wrapper.find('button[aria-label^="Show notebook"]').exists()).toBe(false)
})

test('emits openPath when the path is clicked', async () => {
  const wrapper = mountItem({ path: 'Work / Projects' })
  const pathButton = wrapper.get('button[aria-label="Show notebook Work / Projects"]')

  await pathButton.trigger('click')

  expect(pathButton.text()).toBe('Work / Projects')
  expect(wrapper.emitted('openPath')).toHaveLength(1)
})

function fakeTransfer() {
  const data = new Map<string, string>()
  return {
    data,
    effectAllowed: 'none',
    setData: vi.fn((type: string, value: string) => void data.set(type, value)),
  }
}

test('puts the dragged ids in the drag data', async () => {
  const wrapper = mountItem({
    dragNotes: [
      { id: 'a', title: 'A' },
      { id: 'b', title: 'B' },
    ],
  })
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer })

  expect(dataTransfer.data.get(dragTypes.notes)).toBe(JSON.stringify(['a', 'b']))
})

test('drops a Markdown link to the note in other apps', async () => {
  const wrapper = mountItem({ dragNotes: [{ id: 'note-1', title: 'Groceries' }] })
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer })

  expect(dataTransfer.data.get('text/plain')).toBe('[Groceries](calepin://note/note-1)')
})

test('drops one link per dragged note', async () => {
  const wrapper = mountItem({
    dragNotes: [
      { id: 'a', title: 'A' },
      { id: 'b', title: 'B' },
    ],
  })
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer })

  expect(dataTransfer.data.get('text/plain')).toBe('[A](calepin://note/a)\n[B](calepin://note/b)')
})

test("drops the notes' Markdown with Option/Alt held", async () => {
  const wrapper = mountItem({ dragNotes: [{ id: 'note-1', title: 'Session', body: 'Run the tests.' }] })
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer, altKey: true })

  expect(dataTransfer.data.get('text/plain')).toBe('# Session\n\nRun the tests.')
})

test('drops the link without Option/Alt even with the body read', async () => {
  const wrapper = mountItem({ dragNotes: [{ id: 'note-1', title: 'Session', body: 'Run the tests.' }] })
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer })

  expect(dataTransfer.data.get('text/plain')).toBe('[Session](calepin://note/note-1)')
})

test('asks for the dragged bodies when the pointer goes down', async () => {
  const wrapper = mountItem()

  await wrapper.get('li').trigger('pointerdown')

  expect(wrapper.emitted('prepareDrag')).toHaveLength(1)
})

test('allows moving in the app and copying into other apps', async () => {
  const wrapper = mountItem()
  const dataTransfer = fakeTransfer()

  await wrapper.get('li').trigger('dragstart', { dataTransfer })

  expect(dataTransfer.effectAllowed).toBe('copyMove')
})

test('shows no shared badge by default', () => {
  expect(mountItem().find('[data-testid="shared-badge"]').exists()).toBe(false)
})

test('shows the shared badge on a note with a public link', () => {
  expect(mountItem({ shared: true }).get('[data-testid="shared-badge"]').text()).toBe('Shared')
})

test('shows no conflict badge by default', () => {
  expect(mountItem().find('[data-testid="conflict-badge"]').exists()).toBe(false)
})

test('shows the conflict badge on a conflict copy', () => {
  const wrapper = mount(NoteListItem, {
    props: {
      note: summaryFixture(),
      tags: [],
      path: null,
      active: false,
      checked: false,
      dragNotes: [],
      conflict: true,
    },
    global: { plugins: [testI18n()] },
  })

  expect(wrapper.get('[data-testid="conflict-badge"]').text()).toBe('Conflict')
})

test('marks the search terms in the title', () => {
  const wrapper = mountItem({ highlight: { title: ['groc'], body: [] } })

  expect(titleButton(wrapper).get('mark').text()).toBe('Groc')
})

test('shows the search snippet instead of the excerpt, with its terms marked', () => {
  const wrapper = mountItem({
    note: summaryFixture({ body: '# Heading\nthe needle' }),
    snippet: 'the needle',
    highlight: { title: [], body: ['needle'] },
  })

  expect(wrapper.get('[data-testid="note-excerpt"]').text()).toBe('the needle')
  expect(wrapper.get('[data-testid="note-excerpt"] mark').text()).toBe('needle')
})

test('marks a note written by an agent with an icon and a label', () => {
  const wrapper = mountItem({ note: summaryFixture({ title: 'Plan', agent_unread: true }) })

  expect(wrapper.get('[data-testid="note-agent-unread"]').text()).toBe('Written by an agent')
})

test('has no agent mark once read', () => {
  const wrapper = mountItem({ note: summaryFixture({ agent_unread: false }) })

  expect(wrapper.find('[data-testid="note-agent-unread"]').exists()).toBe(false)
})

test('blinks while an agent works on the note', () => {
  const blinking = mountItem({ blinking: true })
  const still = mountItem()

  expect(blinking.get('li').classes()).toContain('agent-blink')
  expect(still.get('li').classes()).not.toContain('agent-blink')
})

test('shows a relative date, with the full date and time as a tooltip', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-15T10:05:00.000Z'))
  const wrapper = mountItem({ note: summaryFixture({ updated_at: '2026-01-15T10:00:00.000Z' }) })

  const time = wrapper.get('time')

  expect(time.text()).toBe('5 min. ago')
  expect(time.attributes('datetime')).toBe('2026-01-15T10:00:00.000Z')
  expect(time.attributes('title')).toContain('2026')
  wrapper.unmount()
  vi.useRealTimers()
})

test('refreshes the relative date as time passes', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-15T10:05:00.000Z'))
  const wrapper = mountItem({ note: summaryFixture({ updated_at: '2026-01-15T10:00:00.000Z' }) })

  await vi.advanceTimersByTimeAsync(60_000)

  expect(wrapper.get('time').text()).toBe('6 min. ago')
  wrapper.unmount()
  vi.useRealTimers()
})

test('compact: the date and the excerpt share a line, without a checkbox', () => {
  const wrapper = mountItem({
    note: summaryFixture({ title: 'Groceries', body: 'Bread' }),
    compact: true,
    selectable: false,
  })

  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
  const excerpt = wrapper.get('[data-testid="note-excerpt"]')
  expect(excerpt.text()).toBe('Bread')
  expect(excerpt.element.parentElement?.querySelector('time')).not.toBeNull()
  expect(titleButton(wrapper).attributes('aria-pressed')).toBeUndefined()
})

test('compact: the path is a text, so that every tap means the note', () => {
  const wrapper = mountItem({ compact: true, path: 'Work / Plans' })

  expect(wrapper.text()).toContain('Work / Plans')
  expect(wrapper.find('button[aria-label^="Show notebook"]').exists()).toBe(false)
})

test('compact: the tags and the status follow on their own line', () => {
  const wrapper = mountItem({
    compact: true,
    note: summaryFixture({ title: 'Groceries', status: 'active' }),
    tags: [tagFixture({ name: 'idea' })],
  })

  expect(wrapper.text()).toContain('Active')
  expect(wrapper.text()).toContain('idea')
})

test.each([false, true])('says the server refused the note (compact: %s)', (compact) => {
  const refused = mountItem({ notSynced: true, compact })
  const synced = mountItem({ compact })

  expect(refused.get('[data-testid="not-synced-badge"]').text()).toBe('Not synced')
  expect(synced.find('[data-testid="not-synced-badge"]').exists()).toBe(false)
})
