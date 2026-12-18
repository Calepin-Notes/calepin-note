import { afterEach, beforeEach, expect, test } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTemplatesStore } from '@/stores/templates'
import NewNoteMenu from './NewNoteMenu.vue'

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(async () => {
  await startLibraryWithInbox()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
    ],
  })
  await router.push({ name: 'home' })
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  await cleanUpLibraryTest()
})

async function openMenu(): Promise<VueWrapper> {
  wrapper = mount(NewNoteMenu, { global: { plugins: [...testPlugins(), router] }, attachTo: document.body })
  await wrapper.get('button[aria-haspopup="menu"]').trigger('click')
  return wrapper
}

const itemLabels = (menu: VueWrapper) => menu.findAll('[role="menuitem"]').map((item) => item.text())
const item = (menu: VueWrapper, label: string) => {
  const found = menu.findAll('[role="menuitem"]').find((candidate) => candidate.text() === label)
  if (!found) throw new Error(`No menu item "${label}"`)
  return found
}

async function addTemplate(title: string, body: string): Promise<void> {
  const templates = useTemplatesStore()
  await templates.create(title, body)
  await eventually(() => expect(templates.all.map((template) => template.title)).toContain(title))
}

test('is a menu button named after what it does', async () => {
  const menu = await openMenu()

  const trigger = menu.get('button[aria-haspopup="menu"]')
  expect(trigger.attributes('aria-label')).toBe('Create from a template')
  expect(trigger.attributes('aria-expanded')).toBe('true')
})

test('lists the user templates, then the gallery', async () => {
  await addTemplate('Weekly', '# Week')
  await addTemplate('Daily', '# Day')

  const menu = await openMenu()

  expect(itemLabels(menu)).toEqual(['Daily', 'Weekly', 'From the gallery…'])
})

test('without the gallery, lists only the user templates', async () => {
  await addTemplate('Daily', '# Day')
  useTemplatesStore().showGallery = false

  const menu = await openMenu()

  expect(itemLabels(menu)).toEqual(['Daily'])
})

test('with neither templates nor gallery, leads to the templates settings', async () => {
  useTemplatesStore().showGallery = false
  const menu = await openMenu()

  await item(menu, 'Manage templates').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.fullPath).toBe('/settings/notes#templates')
})

test('a template creates the note from it and opens it', async () => {
  await addTemplate('Daily', '---\nstatus: on_hold\n---\n# Today')
  const menu = await openMenu()

  await item(menu, 'Daily').trigger('click')

  const navigation = useNavigationStore()
  await eventually(() => expect(navigation.openNoteId).not.toBeNull())
  await eventually(() =>
    expect(useNotesStore().byId.get(navigation.openNoteId ?? '')).toMatchObject({ status: 'on_hold' })
  )
  expect(useTemplatesStore().pickerOpen).toBe(false)
})

test('the gallery item opens the picker on the gallery', async () => {
  const menu = await openMenu()

  await item(menu, 'From the gallery…').trigger('click')

  const templates = useTemplatesStore()
  expect(templates.pickerOpen).toBe(true)
  expect(templates.pickerStartsOnGallery).toBe(true)
  expect(templates.pickerOffersBlank).toBe(false)
})
