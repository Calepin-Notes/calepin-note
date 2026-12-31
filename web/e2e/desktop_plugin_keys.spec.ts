import { expect, test, type Page } from '@playwright/test'
import { playNativeSide } from './desktop_app'
import { signUp } from './session'
import { openSettingsTab } from './settings'

/** Keys the extension of a plugin adds to the editor (issue #487). */
const manifest = {
  id: 'keys',
  name: 'Highlighter',
  version: '1.0.0',
  description: null,
  author: null,
  main: 'index.js',
  styles: null,
  minAppVersion: null,
}

/** Starts the desktop app with a plugin that writes "plugin" on `key`, in CodeMirror's notation. */
async function startWithPluginKey(page: Page, key: string): Promise<void> {
  const plugin = `export default function activate(api) {
    const run = (view) => {
      view.dispatch(view.state.replaceSelection('plugin'))
      return true
    }
    api.editor.registerExtension(api.codemirror.view.keymap.of([{ key: '${key}', run }]))
  }`
  await page.route('**/userfiles/plugins/keys/index.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: plugin })
  )
  await playNativeSide(page, { plugins_list: [{ state: 'on', manifest, fingerprint: 'abc' }] })
  await signUp(page, 'plugin-keys')
  // The plugins are read when the app starts.
  await page.reload()
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
}

const bold = (page: Page) => page.getByTestId('shortcuts-section').locator('[data-command="format.bold"]')

/** Writes "word" in a new note and selects it. */
async function selectWordInNewNote(page: Page) {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  const content = page.getByTestId('note-panel').getByRole('textbox', { name: 'Content' })
  await content.click()
  await page.keyboard.type('word')
  await page.keyboard.press('ControlOrMeta+a')
  return content
}

test('a shortcut that starts with the key of a plugin is announced, and wins over it', async ({ page }) => {
  await startWithPluginKey(page, 'Mod-Alt-h')
  await openSettingsTab(page, 'Shortcuts')
  await bold(page)
    .getByRole('button', { name: /^Change the shortcut/ })
    .click()
  await bold(page).getByLabel('New shortcut').press('ControlOrMeta+Alt+h')
  await bold(page).getByLabel('New shortcut').press('x')
  await expect(bold(page).getByRole('status')).toContainText('Conflict with the plugin “Highlighter”')
  await bold(page).getByRole('button', { name: 'Save' }).click()
  await expect(bold(page)).toContainText('Custom')
  await expect(bold(page).getByRole('status')).toContainText('your shortcut wins')

  await page.getByRole('link', { name: 'Back to notes' }).click()
  await page.reload()
  const content = await selectWordInNewNote(page)
  await page.keyboard.press('ControlOrMeta+i')
  await expect(content).toHaveText('*word*')
  await page.keyboard.press('ControlOrMeta+Alt+h')
  await page.keyboard.press('x')
  await expect(content).toHaveText('***word***')
})

test('a plugin sequence that starts with a shortcut leaves the editor working', async ({ page }) => {
  await startWithPluginKey(page, 'Mod-b x')
  const content = await selectWordInNewNote(page)

  await page.keyboard.press('ControlOrMeta+b')
  await expect(content).toHaveText('**word**')
  await page.keyboard.press('ControlOrMeta+b')
  await expect(content).toHaveText('word')

  await openSettingsTab(page, 'Shortcuts')
  await expect(bold(page).getByRole('status')).toContainText('Conflict with the plugin “Highlighter”')
})
