import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import RevisionDiff from './RevisionDiff.vue'

function mountDiff(revision: { title: string; body: string }, current: { title: string; body: string }) {
  return mount(RevisionDiff, { props: { revision, current }, global: { plugins: [testI18n()] } })
}

test('marks removed and added lines with a marker and a hidden label', () => {
  const wrapper = mountDiff({ title: 'T', body: 'keep\nold' }, { title: 'T', body: 'keep\nnew' })

  const lines = wrapper.findAll('li')
  expect(lines.map((line) => line.attributes('data-kind'))).toEqual(['same', 'removed', 'added'])
  expect(lines[1]?.text()).toBe('−Removed lineold')
  expect(lines[2]?.text()).toBe('+Added linenew')
  expect(lines[1]?.get('.sr-only').text()).toBe('Removed line')
})

test('says when the revision matches the note', () => {
  const wrapper = mountDiff({ title: 'T', body: 'same' }, { title: 'T', body: 'same' })

  expect(wrapper.text()).toContain('This revision is the same as the current note.')
})

test('shows the title of the revision when it differs', () => {
  const wrapper = mountDiff({ title: 'Old', body: '' }, { title: 'New', body: '' })

  expect(wrapper.get('[data-testid="revision-title"]').text()).toBe('Revision title: Old')
  expect(wrapper.text()).not.toContain('This revision is the same')
})

test('renders no line list for two empty bodies', () => {
  const wrapper = mountDiff({ title: '', body: '' }, { title: '', body: '' })

  expect(wrapper.find('ol').exists()).toBe(false)
})
