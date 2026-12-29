import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Router } from 'vue-router'
import { dialogButton, testPlugins } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { stubScreen } from '@/test/media'
import { onboardingRouter } from '@/test/onboarding'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useLibraryStore } from '@/stores/library'
import { useTourStore } from '@/stores/tour'
import AppTour from './AppTour.vue'

let wrapper: VueWrapper
let router: Router

/** The controls of the notes screen, as their anchors. */
function addAnchors(): void {
  const names = ['new-note', 'new-notebook', 'search', 'statuses', 'tags', 'sync', 'settings']
  document.body.insertAdjacentHTML(
    'beforeend',
    names.map((name) => `<button data-tour="${name}" class="anchor">${name}</button>`).join('')
  )
}

async function mountTour(width = 1280) {
  stubScreen(width)
  router = await onboardingRouter()
  wrapper = mount(AppTour, { global: { plugins: [...testPlugins(), router] }, attachTo: document.body })
}

beforeEach(async () => {
  await startTestLibrary()
  addAnchors()
})
afterEach(async () => {
  wrapper.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  await useLibraryStore().stop()
})

const click = async (text: string) => {
  await dialogButton(wrapper, text).trigger('click')
  await flushPromises()
}
const title = () => wrapper.get('dialog h2').text()
const counter = () => wrapper.get('[data-testid="popover-counter"]').text()

test('shows nothing until the tour starts', async () => {
  await mountTour()

  expect(wrapper.find('dialog h2').exists()).toBe(false)
})

test('starts on "New note" with its text, its counter and its buttons', async () => {
  await mountTour()

  useTourStore().start()
  await flushPromises()

  expect(title()).toBe('New note')
  expect(counter()).toBe('1 of 8')
  expect(wrapper.get('dialog').attributes('data-step')).toBe('newNote')
  expect(wrapper.get('dialog').text()).toContain('Creates an empty note in the notebook shown.')
  expect(wrapper.findAll('dialog button').map((button) => button.text())).toEqual(['Skip tour', 'Next'])
  expect(wrapper.get('[data-testid="tour-next"]').attributes('autofocus')).toBeDefined()
})

test('walks the eight steps in order; the last one says "Done" and ends the tour', async () => {
  await mountTour()
  useTourStore().start()
  await flushPromises()
  const seen = [title()]

  for (let step = 1; step < 8; step++) {
    await click('Next')
    seen.push(title())
  }

  expect(seen).toEqual([
    'New note',
    'New notebook',
    'Search',
    'Statuses',
    'Tags',
    'Sync',
    'AI agents',
    'Settings',
  ])
  expect(counter()).toBe('8 of 8')
  await click('Done')
  expect(useTourStore().active).toBe(false)
  expect(wrapper.find('dialog h2').exists()).toBe(false)
})

test('"Back" returns to the previous step', async () => {
  await mountTour()
  useTourStore().start()
  await flushPromises()
  await click('Next')

  await click('Back')

  expect(title()).toBe('New note')
  expect(wrapper.findAll('dialog button').map((button) => button.text())).not.toContain('Back')
})

test('"Skip tour" and Escape both end the tour', async () => {
  await mountTour()
  const tour = useTourStore()
  tour.start()
  await flushPromises()

  await click('Skip tour')
  expect(tour.active).toBe(false)

  tour.start()
  await flushPromises()
  await wrapper.get('dialog').trigger('close')

  expect(tour.active).toBe(false)
})

test('the AI agents step points to the Settings link', async () => {
  await mountTour()
  const settings = document.querySelector<HTMLElement>('[data-tour="settings"]')
  const scroll = vi.fn()
  if (settings) settings.scrollIntoView = scroll
  const tour = useTourStore()
  tour.start()
  tour.index = 6
  await flushPromises()

  expect(title()).toBe('AI agents')
  expect(wrapper.get('dialog').text()).toContain('Settings › AI agents')
  expect(scroll).toHaveBeenCalled()
})

test('shows the sidebar and the list again when they were folded away', async () => {
  await mountTour()
  const layout = useLayoutStore()
  layout.toggle('sidebar')
  layout.toggle('list')
  useEditorStore().focusMode = true

  useTourStore().start()
  await flushPromises()

  expect(layout.columns.sidebar.collapsed).toBe(false)
  expect(layout.columns.list.collapsed).toBe(false)
  expect(useEditorStore().focusMode).toBe(false)
})

test('a step whose control is missing is still shown, centered', async () => {
  document.body.innerHTML = ''
  await mountTour()

  useTourStore().start()
  await flushPromises()

  expect(title()).toBe('New note')
  expect(wrapper.get('dialog').attributes('data-placement')).toBe('center')
})

test('a phone gets the shorter tour and changes column to reach each control', async () => {
  await mountTour(390)

  useTourStore().start()
  await flushPromises()
  expect(title()).toBe('New notebook')
  expect(counter()).toBe('1 of 5')
  expect(router.currentRoute.value.query.pane).toBeUndefined()

  await click('Next')
  await click('Next')
  expect(title()).toBe('AI agents')
  await click('Next')

  expect(title()).toBe('New note')
  expect(router.currentRoute.value.query.pane).toBe('list')

  await click('Back')

  expect(title()).toBe('AI agents')
  expect(router.currentRoute.value.query.pane).toBeUndefined()
})

test('"Back" to the first step gives the focus to "Next" instead of losing it', async () => {
  await mountTour()
  useTourStore().start()
  await flushPromises()
  await click('Next')
  dialogButton(wrapper, 'Back').element.focus()

  await click('Back')

  expect(document.activeElement).toBe(dialogButton(wrapper, 'Next').element)
})
