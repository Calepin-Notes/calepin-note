import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator } from '@playwright/test'
import { nativeCalls, playNativeSide } from './desktop_app'
import { expectImageShown } from './image'
import { signUp } from './session'
import { openSettingsTab } from './settings'

const photo = fileURLToPath(new URL('./fixtures/import/photo.png', import.meta.url))

/** The app picks this path on Linux only: the same user agent whatever the computer. */
test.use({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)' })

/** Drops files the way WebKitGTK shows them: a list of addresses, given empty (issue #468). */
async function dropHiddenFiles(target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded()
  await target.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    const dataTransfer = new DataTransfer()
    dataTransfer.setData('text/uri-list', '')
    const at = { clientX: x + width / 2, clientY: y + height / 2 }
    for (const type of ['dragenter', 'dragover', 'drop']) {
      element.dispatchEvent(
        new DragEvent(type, { ...at, dataTransfer, bubbles: true, cancelable: true, composed: true })
      )
    }
  })
}

test('on Linux, an image dropped on the editor is read by the native side and kept after a reload', async ({
  page,
}) => {
  await playNativeSide(page, {
    take_dropped_files: [{ item: 0, path: 'photo.png', kind: 'file', id: 1, size: 100, modified: 0 }],
    read_dropped_file: { base64: (await readFile(photo)).toString('base64') },
  })
  await signUp(page, 'desktop-drop-image')
  const panel = page.getByTestId('note-panel')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel.getByRole('textbox', { name: 'Title' }).fill('Dropped photo')

  const content = panel.getByRole('textbox', { name: 'Content' })
  await dropHiddenFiles(content)

  await expect(content).toContainText('![photo](attachment:')
  await expect(panel).toHaveAttribute('data-saved', 'true')
  expect(await nativeCalls(page, 'take_dropped_files')).toEqual([{ intoFolders: false }])
  expect(await nativeCalls(page, 'read_dropped_file')).toEqual([{ id: 1 }])

  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Dropped photo' }).click()
  await panel.getByRole('button', { name: 'Preview only' }).click()
  await expectImageShown(panel.getByTestId('note-preview').locator('img[data-attachment-id]'))
})

test('on Linux, a folder dropped on the import becomes notes, kept after a reload', async ({ page }) => {
  await playNativeSide(page, {
    take_dropped_files: [
      { item: 0, path: 'Vault/Trip.md', kind: 'file', id: 1, size: 12, modified: 0 },
      { item: 0, path: 'Vault/link.md', kind: 'unreadable' },
    ],
    read_dropped_file: { base64: Buffer.from('Pack the bag').toString('base64') },
  })
  await signUp(page, 'desktop-drop-import')
  await openSettingsTab(page, 'Notes')

  await dropHiddenFiles(page.getByTestId('import-drop-zone'))

  await expect(page.getByTestId('import-report-notes')).toHaveText('1 note imported')
  await page.getByTestId('import-report-skipped').click()
  await expect(page.getByTestId('import-report')).toContainText('Vault/link.md')

  await page.goto('/')
  await page.reload()
  await page.getByTestId('note-list').getByRole('button', { name: 'Trip' }).click()
  await expect(page.getByTestId('note-panel')).toContainText('Pack the bag')
})
