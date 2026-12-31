import { mount } from '@vue/test-utils'
import { Download } from 'lucide-vue-next'
import { expect, test } from 'vitest'
import { testPlugins } from '@/test/components'
import CornerNotice from './CornerNotice.vue'

const mountNotice = (title: string | null) =>
  mount(CornerNotice, {
    props: { title, icon: Download, dismissLabel: 'Close it' },
    slots: { default: '<button>Act</button>' },
    global: { plugins: testPlugins() },
  })

test('shows its title and its action in a live region', () => {
  const wrapper = mountNotice('Something new')

  expect(wrapper.attributes('role')).toBe('status')
  expect(wrapper.text()).toContain('Something new')
  expect(wrapper.text()).toContain('Act')
})

test('without a title, leaves the live region empty', () => {
  expect(mountNotice(null).text()).toBe('')
})

test('tells when it is closed', async () => {
  const wrapper = mountNotice('Something new')

  await wrapper.get('button[aria-label="Close it"]').trigger('click')

  expect(wrapper.emitted('dismiss')).toHaveLength(1)
})
