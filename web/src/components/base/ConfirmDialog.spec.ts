import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ConfirmDialog from './ConfirmDialog.vue'

const props = { title: 'Delete?', body: 'Sure?', confirmLabel: 'Delete', cancelLabel: 'Cancel', open: true }

test('confirms and closes', async () => {
  const wrapper = mount(ConfirmDialog, { props })

  await wrapper
    .findAll('button')
    .find((b) => b.text() === 'Delete')
    ?.trigger('click')

  expect(wrapper.emitted('confirm')).toHaveLength(1)
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('cancels without confirming', async () => {
  const wrapper = mount(ConfirmDialog, { props })

  await wrapper
    .findAll('button')
    .find((b) => b.text() === 'Cancel')
    ?.trigger('click')

  expect(wrapper.emitted('confirm')).toBeUndefined()
})

test.each([
  [undefined, 'bg-accent-strong'],
  [true, 'bg-danger'],
])('with danger %s, confirms with a %s button', (danger, fill) => {
  const wrapper = mount(ConfirmDialog, { props: { ...props, danger } })

  const confirm = wrapper.findAll('button').find((b) => b.text() === 'Delete')

  expect(confirm?.classes()).toContain(fill)
})
