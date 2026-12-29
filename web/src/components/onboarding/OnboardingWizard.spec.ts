import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { useLocalDatabase } from '@/db/session'
import { dialogButton, testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { newAccount, onboardingRouter } from '@/test/onboarding'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import OnboardingWizard from './OnboardingWizard.vue'

vi.mock('@/api/realtime', () => ({ connectRealtime: vi.fn(() => ({ close: vi.fn() })) }))

let wrapper: VueWrapper

beforeEach(async () => {
  await startTestLibrary()
  vi.spyOn(authApi, 'me').mockResolvedValue(newAccount())
  vi.spyOn(accountApi, 'update').mockImplementation((input) =>
    Promise.resolve(newAccount({ onboardingCompleted: input.onboardingCompleted === true }))
  )
  await useAuthStore().load()
  await useNotebooksStore().ensureDefault('Inbox')
  wrapper = mount(OnboardingWizard, {
    global: { plugins: [...testPlugins(), await onboardingRouter()] },
    attachTo: document.body,
  })
})
afterEach(async () => {
  wrapper.unmount()
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

async function open() {
  useOnboardingStore().openIfNeeded()
  await flushPromises()
}

const click = async (text: string) => {
  await dialogButton(wrapper, text).trigger('click')
  await flushPromises()
}
const progress = () => wrapper.get('dialog [role="status"]').text()

test('renders nothing until it opens', () => {
  expect(wrapper.find('[data-testid="onboarding-step-welcome"]').exists()).toBe(false)
})

test('opens on the welcome step, named after the product, with its progress', async () => {
  await open()

  expect(wrapper.get('dialog h2').text()).toBe('Welcome to Calepin Notes')
  expect(progress()).toBe('Step 1 of 5')
  expect(wrapper.findAll('dialog button').map((button) => button.text())).toEqual(['Skip setup', 'Next'])
})

test('walks the five steps with "Next" and comes back with "Back"', async () => {
  await open()
  const titles = [
    'Pick a starting structure',
    'Connect your AI agent',
    'Plan with your agent',
    'A short tour',
  ]

  for (const title of titles) {
    await click('Next')
    expect(wrapper.get('dialog h2').text()).toBe(title)
  }
  expect(progress()).toBe('Step 5 of 5')
  expect(wrapper.findAll('dialog button').map((button) => button.text())).toEqual([
    'Skip setup',
    'Back',
    'Finish without the tour',
    'Start the tour',
  ])

  await click('Back')

  expect(wrapper.get('dialog h2').text()).toBe('Plan with your agent')
})

test('keeps the choices of a step when going back and forth', async () => {
  await open()
  await click('Next')
  await wrapper.get('[data-testid="structure-product"] input').setValue(true)

  await click('Next')
  await click('Back')

  const checkbox = wrapper.get('[data-testid="structure-product"] input').element as HTMLInputElement
  expect(checkbox.checked).toBe(true)
})

test('"Skip setup" closes it for good and creates nothing', async () => {
  await open()

  await click('Skip setup')

  expect(useOnboardingStore().open).toBe(false)
  expect(useAuthStore().user?.onboardingCompleted).toBe(true)
  expect(await useLocalDatabase().templates.count()).toBe(0)
})

test('Escape closes it without an answer', async () => {
  await open()

  await wrapper.get('dialog').trigger('close')

  expect(useOnboardingStore().open).toBe(false)
  expect(useAuthStore().user?.onboardingCompleted).toBe(false)
})

test('"Start the tour" creates the content chosen, in the interface language, then starts the tour', async () => {
  await open()
  await click('Next')
  await wrapper.get('[data-testid="structure-journal"] input').setValue(true)
  await click('Next')
  await click('Next')
  await click('Next')

  await click('Start the tour')

  await eventually(() => expect(useTourStore().active).toBe(true))
  expect(useOnboardingStore().open).toBe(false)
  expect(useAuthStore().user?.onboardingCompleted).toBe(true)
  const templates = (await useLocalDatabase().templates.toArray()).map((item) => item.title)
  expect(templates.toSorted()).toEqual(['Daily report', 'Implementation plan'])
})

test('"Finish without the tour" creates the content and starts no tour', async () => {
  await open()
  useOnboardingStore().stepIndex = 4
  await flushPromises()

  await click('Finish without the tour')

  await eventually(() => expect(useOnboardingStore().open).toBe(false))
  expect(useTourStore().active).toBe(false)
  expect(await useLocalDatabase().notes.count()).toBe(1)
})

test('a failed write is shown and the wizard stays open', async () => {
  await open()
  useOnboardingStore().stepIndex = 4
  vi.spyOn(useLibraryStore(), 'transact').mockRejectedValueOnce(new Error('quota'))
  await flushPromises()

  await click('Start the tour')

  await eventually(() => expect(useOnboardingStore().applyFailed).toBe(true))
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain('could not be created')
  expect(useOnboardingStore().open).toBe(true)
})

// Regression (issue #142): the focus stayed on "Next", and the new step was not read.
test('a new step takes the focus on its title, forward and back', async () => {
  await open()

  dialogButton(wrapper, 'Next').element.focus()
  await click('Next')
  expect(document.activeElement).toBe(wrapper.get('dialog h2').element)

  dialogButton(wrapper, 'Back').element.focus()
  await click('Back')
  expect(document.activeElement).toBe(wrapper.get('dialog h2').element)
  expect(document.activeElement?.textContent).toBe('Welcome to Calepin Notes')
})
