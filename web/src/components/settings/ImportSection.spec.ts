import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { dragEvent, fileTransfer } from '@/test/file_drag'
import { eventually } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import * as files from '@/helpers/import_files'
import * as platform from '@/helpers/key_display'
import { useImportsStore } from '@/stores/imports'
import { useNotebooksStore } from '@/stores/notebooks'
import ImportSection from './ImportSection.vue'

beforeEach(startLibraryWithInbox)
afterEach(async () => {
  vi.restoreAllMocks()
  await cleanUpLibraryTest()
})

async function pick(
  wrapper: ReturnType<typeof mountWithStores>,
  testId: string,
  picked: File[]
): Promise<void> {
  const input = wrapper.get(`[data-testid="${testId}"]`)
  Object.defineProperty(input.element, 'files', { value: picked, configurable: true })
  await input.trigger('change')
}

test('offers the top level and every notebook as a target', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  await useNotebooksStore().create({ name: 'Projects', parentId: work.id })

  const wrapper = mountWithStores(ImportSection)

  await eventually(() =>
    expect(wrapper.findAll('option').map((option) => option.text())).toEqual([
      'Top level (new notebooks)',
      'Inbox',
      'Work',
      'Work / Projects',
    ])
  )
  expect(wrapper.get('h2').text()).toBe('Import')
})

test('imports the picked files and shows the report', async () => {
  const wrapper = mountWithStores(ImportSection)

  await pick(wrapper, 'import-files-input', [new File(['# Trip\n\nPack'], 'trip.md')])

  await eventually(() =>
    expect(wrapper.get('[data-testid="import-report-notes"]').text()).toBe('1 note imported')
  )
  expect((await useLocalDatabase().notes.toArray()).map((note) => note.title)).toEqual(['Trip'])
})

test('imports into the chosen notebook', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  const wrapper = mountWithStores(ImportSection)
  await eventually(() => expect(wrapper.findAll('option')).toHaveLength(3))

  await wrapper.get('select').setValue(work.id)
  await pick(wrapper, 'import-files-input', [new File(['Text'], 'memo.md')])

  await eventually(() => expect(useImportsStore().report?.notes).toBe(1))
  expect((await useLocalDatabase().notes.toArray())[0]?.notebook_id).toBe(work.id)
})

test('re-attaches the images of files picked again, without importing notes', async () => {
  const wrapper = mountWithStores(ImportSection)
  await pick(wrapper, 'import-files-input', [new File(['![](map.png)'], 'trip.md')])
  await eventually(() => expect(useImportsStore().report?.notes).toBe(1))

  await pick(wrapper, 'import-reattach-input', [new File(['![](map.png)'], 'trip.md')])

  await eventually(() => expect(useImportsStore().report?.kind).toBe('reattach'))
  expect(wrapper.get('[data-testid="import-reattach"]').text()).toBe('Re-attach images')
  expect(wrapper.get('[data-testid="import-report-image-failures"]').text()).toBe('1 image not imported')
  expect(await useLocalDatabase().notes.count()).toBe(1)
})

test('picks a folder to re-attach images where the browser can, else files', () => {
  const picker = vi.spyOn(files, 'supportsFolderPicker').mockReturnValue(true)
  const withFolders = mountWithStores(ImportSection).get('[data-testid="import-reattach-input"]')
  picker.mockReturnValue(false)
  const withFiles = mountWithStores(ImportSection).get('[data-testid="import-reattach-input"]')

  expect(withFolders.attributes('webkitdirectory')).toBeDefined()
  expect(withFolders.attributes('accept')).toBeUndefined()
  expect(withFiles.attributes('webkitdirectory')).toBeUndefined()
  expect(withFiles.attributes('accept')).toBe(files.importAccept)
})

test('shows the images attached so far in the progress', async () => {
  const imports = useImportsStore()
  const wrapper = mountWithStores(ImportSection)

  imports.begin()
  imports.expect(10, [])
  imports.recordImages({ attached: 2, failures: [] })
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[data-testid="import-progress"]').text()).toBe('0 of 10, 2 images')
  expect(wrapper.get('[data-testid="import-reattach"]').attributes('disabled')).toBeDefined()
})

test('hides the folder button when the browser cannot pick a folder', () => {
  vi.spyOn(files, 'supportsFolderPicker').mockReturnValue(false)

  const wrapper = mountWithStores(ImportSection)

  expect(wrapper.find('[data-testid="import-folder"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="import-files"]').exists()).toBe(true)
})

test('offers the folder picker when the browser has one', () => {
  vi.spyOn(files, 'supportsFolderPicker').mockReturnValue(true)

  const wrapper = mountWithStores(ImportSection)

  expect(wrapper.get('[data-testid="import-folder"]').text()).toBe('Choose a folder')
  expect(wrapper.get('[data-testid="import-folder-input"]').attributes('webkitdirectory')).toBeDefined()
})

test('shows progress and disables the controls while importing', async () => {
  const imports = useImportsStore()
  const wrapper = mountWithStores(ImportSection)

  imports.begin()
  imports.expect(10, [])
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[data-testid="import-files"]').attributes('disabled')).toBeDefined()
  expect(wrapper.get('[data-testid="import-files"]').text()).toBe('Importing…')
  expect(wrapper.get('[data-testid="import-progress"]').text()).toBe('0 of 10')
  expect(wrapper.get('select').attributes('disabled')).toBeDefined()
})

test('hides the Apple Notes guide away from a Mac', () => {
  vi.spyOn(platform, 'isMacComputer').mockReturnValue(false)

  const wrapper = mountWithStores(ImportSection)

  expect(wrapper.find('[data-testid="import-apple-notes"]').exists()).toBe(false)
})

test('opens the Apple Notes guide on a Mac and picks the exported folder from it', async () => {
  vi.spyOn(platform, 'isMacComputer').mockReturnValue(true)
  vi.spyOn(files, 'supportsFolderPicker').mockReturnValue(true)
  const wrapper = mountWithStores(ImportSection)
  const folderInput = wrapper.get<HTMLInputElement>('[data-testid="import-folder-input"]')
  const clicked = vi.spyOn(folderInput.element, 'click').mockImplementation(() => undefined)

  await wrapper.get('[data-testid="import-apple-notes"]').trigger('click')
  expect(wrapper.get('[data-testid="apple-notes-guide"]').text()).toContain('osascript -l JavaScript')
  await wrapper.get('[data-testid="apple-notes-pick"]').trigger('click')

  expect(clicked).toHaveBeenCalledOnce()
  expect(wrapper.find('[data-testid="apple-notes-guide"]').exists()).toBe(false)
})

test('imports a dropped folder like one picked, with the same report', async () => {
  const wrapper = mountWithStores(ImportSection)
  const tree = {
    Vault: { Work: { 'memo.md': new File(['Text'], 'memo.md') }, 'data.csv': new File(['1'], 'data.csv') },
  }

  wrapper.get('[data-testid="import-drop-zone"]').element.dispatchEvent(dragEvent('drop', fileTransfer(tree)))

  await eventually(() =>
    expect(wrapper.get('[data-testid="import-report-notes"]').text()).toBe('1 note imported')
  )
  expect(useImportsStore().report?.skipped).toEqual([{ path: 'Vault/data.csv', reason: 'unsupported' }])
  const names = (await useLocalDatabase().notebooks.toArray()).map((notebook) => notebook.name)
  expect(names).toContain('Work')
  expect(names).not.toContain('Vault')
})

test('says that files can be dropped, and when to let go', async () => {
  const wrapper = mountWithStores(ImportSection)
  const zone = wrapper.get('[data-testid="import-drop-zone"]')
  expect(zone.text()).toContain('Or drop files, folders or a .zip archive here.')

  zone.element.dispatchEvent(dragEvent('dragover', fileTransfer({})))
  await nextTick()

  expect(zone.text()).toContain('Drop to import.')
})
