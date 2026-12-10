import { afterEach, expect, test, vi } from 'vitest'
import { mountWithStores } from '@/test/components'
import * as script from '@/import/apple_notes_script'
import AppleNotesGuide from './AppleNotesGuide.vue'

afterEach(() => vi.restoreAllMocks())

const mountGuide = (open = true) => mountWithStores(AppleNotesGuide, { open })

test('shows nothing while closed', () => {
  const wrapper = mountGuide(false)

  expect(wrapper.find('[data-testid="apple-notes-guide"]').exists()).toBe(false)
})

test('lists the three steps with the command to run', () => {
  const wrapper = mountGuide()

  expect(wrapper.findAll('h3').map((step) => step.text())).toEqual([
    '1. Download the script',
    '2. Run it in Terminal',
    '3. Import the exported folder',
  ])
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toBe(script.appleNotesCommand)
})

test('downloads the script', async () => {
  const download = vi.spyOn(script, 'downloadAppleNotesScript').mockResolvedValue()
  const wrapper = mountGuide()

  await wrapper.get('[data-testid="apple-notes-download"]').trigger('click')

  expect(download).toHaveBeenCalledOnce()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

test('says when the script could not be downloaded', async () => {
  vi.spyOn(script, 'downloadAppleNotesScript').mockRejectedValue(new Error('offline'))
  const wrapper = mountGuide()

  await wrapper.get('[data-testid="apple-notes-download"]').trigger('click')
  await vi.waitFor(() =>
    expect(wrapper.get('[role="alert"]').text()).toBe('The script could not be downloaded.')
  )
})

test('closes and asks for the exported folder at the last step', async () => {
  const wrapper = mountGuide()

  await wrapper.get('[data-testid="apple-notes-pick"]').trigger('click')

  expect(wrapper.emitted('pickFolder')).toHaveLength(1)
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})
