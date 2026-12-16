import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import { eventually } from '@/test/library'
import { startLibraryWithInbox } from '@/test/components'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import type { FullScreen } from '@/helpers/full_screen'
import PresentationPage from './PresentationPage.vue'

const screen = vi.hoisted(() => ({ on: false, set: vi.fn() }))
vi.mock('@/helpers/full_screen', () => ({
  fullScreen: (): FullScreen => ({
    isOn: async () => screen.on,
    set: async (on: boolean) => {
      screen.set(on)
      screen.on = on
    },
  }),
}))

let wrapper: VueWrapper | null = null
let router: ReturnType<typeof createRouter>
let inbox = ''

beforeEach(async () => {
  setActivePinia(createPinia())
  inbox = await startLibraryWithInbox()
  screen.on = false
  screen.set.mockClear()
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  await useLibraryStore().stop()
})

async function noteWith(body: string, title = 'Talk'): Promise<string> {
  const note = await useNotesStore().create(inbox)
  await useNotesStore().update(note.id, { title, body })
  return note.id
}

async function mountAt(path: string): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/present/:id', name: 'present', component: PresentationPage },
      { path: '/', name: 'home', component: { render: () => null } },
    ],
  })
  await router.push(path)
  wrapper = mount(
    { template: '<RouterView />' },
    { global: { plugins: [testI18n(), router] }, attachTo: document.body }
  )
  return wrapper
}

const slideText = (page: VueWrapper) => page.find('[data-testid="presentation-slide"]').text()
const counter = (page: VueWrapper) => page.find('[data-testid="presentation-counter"]').text()

function press(key: string, modifiers: KeyboardEventInit = {}): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...modifiers }))
}

test('shows the first slide of the note with its position', async () => {
  const id = await noteWith('# Intro\nhello\n## Plan\nsteps')

  const page = await mountAt(`/present/${id}`)

  await eventually(() => expect(slideText(page)).toContain('hello'))
  expect(slideText(page)).not.toContain('steps')
  expect(counter(page)).toBe('1 / 2')
  expect(page.text()).toContain('Talk')
})

test('moves through the slides with the keyboard and keeps the slide in the route', async () => {
  const id = await noteWith('# One\n# Two\n# Three')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 3'))

  press('ArrowRight')
  await eventually(() => expect(counter(page)).toBe('2 / 3'))
  press('End')
  await eventually(() => expect(counter(page)).toBe('3 / 3'))
  press('ArrowLeft')

  await eventually(() => expect(counter(page)).toBe('2 / 3'))
  expect(router.currentRoute.value.query.slide).toBe('2')
  expect(slideText(page)).toBe('Two')
})

test('ignores arrow keys held with a modifier', async () => {
  const id = await noteWith('# One\n# Two')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 2'))

  press('ArrowRight', { metaKey: true })
  await Promise.resolve()

  expect(router.currentRoute.value.query.slide).toBeUndefined()
})

test('opens on the slide of the route, kept within the slides', async () => {
  const id = await noteWith('# One\n# Two')

  const page = await mountAt(`/present/${id}?slide=9`)

  await eventually(() => expect(counter(page)).toBe('2 / 2'))
})

test('moves with the previous and next buttons, disabled at the ends', async () => {
  const id = await noteWith('# One\n# Two')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 2'))
  const previous = page.get('button[aria-label="Previous slide"]')
  expect(previous.attributes('disabled')).toBeDefined()

  await page.get('button[aria-label="Next slide"]').trigger('click')

  await eventually(() => expect(counter(page)).toBe('2 / 2'))
  expect(page.get('button[aria-label="Next slide"]').attributes('disabled')).toBeDefined()
})

test('follows edits of the note made elsewhere', async () => {
  const id = await noteWith('# One')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 1'))

  await useNotesStore().update(id, { body: '# One\n# Two' })

  await eventually(() => expect(counter(page)).toBe('1 / 2'))
})

test('goes back to the note with Escape', async () => {
  const id = await noteWith('# One')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 1'))

  press('Escape')

  await eventually(() => expect(router.currentRoute.value.name).toBe('home'))
  expect(useNavigationStore().openNoteId).toBe(id)
})

test('goes full screen while presenting and leaves it afterwards', async () => {
  const id = await noteWith('# One')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(screen.set).toHaveBeenCalledWith(true))

  page.unmount()
  wrapper = null

  await eventually(() => expect(screen.set).toHaveBeenLastCalledWith(false))
})

test('stays full screen afterwards when the window already was', async () => {
  screen.on = true
  const id = await noteWith('# One')
  const page = await mountAt(`/present/${id}`)
  await eventually(() => expect(counter(page)).toBe('1 / 1'))

  page.unmount()
  wrapper = null
  await Promise.resolve()

  expect(screen.set).not.toHaveBeenCalled()
})

test('says so when the note is empty', async () => {
  const id = await noteWith('  ')

  const page = await mountAt(`/present/${id}`)

  await eventually(() => expect(page.text()).toContain('This note is empty'))
  expect(page.find('[data-testid="presentation-slide"]').exists()).toBe(false)
})

test('says so when the note does not exist, with a way back', async () => {
  const page = await mountAt('/present/00000000-0000-4000-8000-000000000000')

  await eventually(() => expect(page.text()).toContain('This note no longer exists.'))
  await page.get('button').trigger('click')

  await eventually(() => expect(router.currentRoute.value.name).toBe('home'))
})
