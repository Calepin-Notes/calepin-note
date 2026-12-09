import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { NoteRevisionSummary } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import RevisionList from './RevisionList.vue'

function revision(
  id: string,
  author: string,
  kind: 'user' | 'token' = author === 'user' ? 'user' : 'token'
): NoteRevisionSummary {
  return {
    id,
    note_id: 'n',
    revision: Number(id),
    title: '',
    body_length: 0,
    author,
    author_kind: kind,
    created_at: '2026-12-08T10:00:00.000Z',
  }
}

function mountList(revisions: NoteRevisionSummary[], selectedId: string | null = null) {
  return mount(RevisionList, { props: { revisions, selectedId }, global: { plugins: [testI18n()] } })
}

test('lists revisions with their number, date and author', () => {
  const wrapper = mountList([revision('2', 'Agent token'), revision('1', 'user')])

  const items = wrapper.findAll('li')
  expect(items).toHaveLength(2)
  expect(items[0]?.text()).toContain('Revision 2')
  expect(items[0]?.text()).toContain('by agent Agent token')
  expect(items[1]?.text()).toContain('by you')
  expect(items[1]?.get('time').attributes('datetime')).toBe('2026-12-08T10:00:00.000Z')
})

test('shows a token named « user » as an agent, not as you', () => {
  const wrapper = mountList([revision('1', 'user', 'token')])

  expect(wrapper.text()).toContain('by agent user')
  expect(wrapper.text()).not.toContain('by you')
})

test('marks the selected revision', () => {
  const wrapper = mountList([revision('2', 'user'), revision('1', 'user')], '1')

  expect(wrapper.findAll('button').map((button) => button.attributes('aria-pressed'))).toEqual([
    'false',
    'true',
  ])
})

test('emits the selected revision', async () => {
  const wrapper = mountList([revision('2', 'user')])

  await wrapper.get('button').trigger('click')

  expect(wrapper.emitted('select')).toEqual([['2']])
})

test('renders an empty list without revisions', () => {
  expect(mountList([]).findAll('li')).toHaveLength(0)
})
