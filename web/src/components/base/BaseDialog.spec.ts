import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseDialog from './BaseDialog.vue'

test('renders its content only while open', async () => {
  const wrapper = mount(BaseDialog, {
    props: { title: 'Confirm', open: false },
    slots: { default: '<p>Body</p>', actions: '<button>OK</button>' },
  })
  expect(wrapper.text()).not.toContain('Body')

  await wrapper.setProps({ open: true })

  expect(wrapper.get('h2').text()).toBe('Confirm')
  expect(wrapper.text()).toContain('Body')
  expect(wrapper.get('dialog').attributes('aria-labelledby')).toBe(wrapper.get('h2').attributes('id'))
})

test('reports closing through the model', async () => {
  const wrapper = mount(BaseDialog, { props: { title: 'Confirm', open: true } })

  await wrapper.get('dialog').trigger('close')

  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('is wider with the wide size', () => {
  const narrow = mount(BaseDialog, { props: { title: 'A', open: false } })
  const wide = mount(BaseDialog, { props: { title: 'A', open: false, size: 'wide' } })

  expect(narrow.get('dialog').classes()).toContain('w-[min(32rem,calc(100vw-2rem))]')
  expect(wide.get('dialog').classes()).toContain('max-w-5xl')
})

test('has a medium size between the two', () => {
  const medium = mount(BaseDialog, { props: { title: 'A', open: false, size: 'medium' } })

  expect(medium.get('dialog').classes()).toContain('max-w-2xl')
})

test('cannot be dismissed while locked', async () => {
  const wrapper = mount(BaseDialog, { props: { title: 'Confirm', open: true, locked: true } })
  const cancel = new Event('cancel', { cancelable: true })

  wrapper.get('dialog').element.dispatchEvent(cancel)
  await wrapper.get('dialog').trigger('close')

  expect(cancel.defaultPrevented).toBe(true)
  expect(wrapper.emitted('update:open')).toBeUndefined()
})
