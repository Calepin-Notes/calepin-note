import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

/**
 * Phone and tablet layouts (SPEC §8.1): one column at a time on a phone,
 * with real history entries and the edit bar above the keyboard; three
 * columns on a tablet, the sidebar folded at first.
 */
let email: string

/**
 * One account for the file (registration is rate limited), signed up on a
 * desktop-sized page (the runner would otherwise apply the group's device).
 */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    isMobile: false,
    hasTouch: false,
  })
  email = await signUp(page, 'mobile')
  await page.close()
})

const sidebar = (page: Page) => page.getByTestId('sidebar-column')
const list = (page: Page) => page.getByTestId('list-column')
const editorColumn = (page: Page) => page.getByTestId('editor-column')
const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const editBar = (page: Page) => page.getByTestId('keyboard-edit-bar')

/** No horizontal page scroll. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('goes down the stack, back with the browser, edits from the edit bar and keeps the note', async ({
    page,
  }) => {
    await signIn(page, email, { goto: true })
    await expect(sidebar(page)).toBeVisible()
    await expect(list(page)).toBeHidden()

    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await expect(page).toHaveURL(/pane=list/)
    await expect(list(page)).toBeVisible()
    await expect(sidebar(page)).toBeHidden()

    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await expect(page).toHaveURL(/pane=editor/)
    await expect(list(page)).toBeHidden()
    await panel(page).getByRole('textbox', { name: 'Title' }).fill('Pocket')
    await expect(editBar(page)).toBeHidden()
    await content(page).tap()
    await expect(editBar(page)).toBeVisible()

    await page.keyboard.insertText('make this bold')
    await page.keyboard.press('Shift+Home')
    await editBar(page).getByRole('button', { name: 'Bold' }).tap()
    await expect(content(page)).toHaveText('**make this bold**')
    await expect(content(page)).toBeFocused()

    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('marked')
    await page.keyboard.press('Shift+Home')
    await editBar(page).getByRole('button', { name: 'Highlight' }).tap()
    await expect(content(page)).toContainText('<mark>marked</mark>')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')

    await page.goBack()
    await expect(list(page)).toBeVisible()
    await expect(page.getByTestId('note-list').getByRole('button', { name: 'Pocket' })).toBeVisible()
    await page.goBack()
    await expect(sidebar(page)).toBeVisible()
    await expect(list(page)).toBeHidden()

    await page.reload()
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByTestId('note-list').getByRole('button', { name: 'Pocket' }).tap()
    await expect(content(page)).toContainText('**make this bold**')
    await expect(content(page)).toContainText('<mark>marked</mark>')
  })

  test('the back buttons of the headers go down the stack, leaving distraction-free mode', async ({
    page,
  }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await expect(editorColumn(page)).toBeVisible()
    await panel(page)
      .getByRole('button', { name: /^Note actions/ })
      .tap()
    await page.getByRole('menuitem', { name: 'Distraction-free mode' }).tap()
    await expect(page.getByRole('banner')).toBeHidden()

    await page.getByRole('button', { name: 'Back to notes' }).tap()
    await expect(list(page)).toBeVisible()
    await expect(page.getByRole('banner')).toBeVisible()
    await page.getByRole('button', { name: 'Back to notebooks' }).tap()
    await expect(sidebar(page)).toBeVisible()
    await expect(page).not.toHaveURL(/pane=/)
    await expect(page.getByRole('button', { name: `Account: ${email}` })).toBeVisible()
  })

  test('choosing a heading in the palette from the list goes to the editor', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await panel(page).getByRole('textbox', { name: 'Title' }).fill('Sections')
    await content(page).tap()
    await page.keyboard.insertText('intro\n\n## Wrap-up')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await page.getByRole('button', { name: 'Back to notes' }).tap()
    await expect(list(page)).toBeVisible()

    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox', { name: /^Search commands/ }).fill('@wrap')
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/pane=editor/)
    await expect(editorColumn(page)).toBeVisible()
    await expect(content(page)).toContainText('## Wrap-up')
  })

  test('going back to the previous note from the list goes to the editor', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    for (const title of ['History one', 'History two']) {
      await page.getByRole('button', { name: 'New note', exact: true }).tap()
      await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
      await expect(panel(page)).toHaveAttribute('data-saved', 'true')
      await page.getByRole('button', { name: 'Back to notes' }).tap()
      await expect(list(page)).toBeVisible()
    }

    await page.keyboard.press('ControlOrMeta+[')

    await expect(page).toHaveURL(/pane=editor/)
    await expect(editorColumn(page)).toBeVisible()
    await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue('History one')
    await page.goto('/')
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await expect(page.getByTestId('note-list').getByRole('button', { name: 'History one' })).toBeVisible()
    await expect(page.getByTestId('note-list').getByRole('button', { name: 'History two' })).toBeVisible()
  })
})

test.describe('phone header', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  const accountButton = (page: Page) => page.getByRole('button', { name: `Account: ${email}` })
  const emailBanner = (page: Page) => page.getByText('Confirm your email', { exact: true })

  test('holds in one row, with the first notebook in view under the e-mail banner', async ({ page }) => {
    await signIn(page, email, { goto: true })

    expect(await heightOf(page, page.getByRole('banner'))).toBeLessThanOrEqual(56)
    await expect(emailBanner(page)).toBeVisible()
    const inbox = await page.getByTestId('notebook-tree').getByText('Inbox').boundingBox()
    expect(inbox?.y).toBeLessThan(844 / 2)
  })

  test('hides the e-mail banner until the app is opened again', async ({ page }) => {
    await signIn(page, email, { goto: true })

    await page.getByRole('button', { name: 'Hide this message' }).tap()
    await expect(emailBanner(page)).toBeHidden()
    await page.reload()

    await expect(emailBanner(page)).toBeVisible()
  })

  test('shows the sync status and signs out from the account menu', async ({ page }) => {
    await signIn(page, email, { goto: true })

    await page.getByRole('button', { name: /^Sync status/ }).tap()
    await expect(page.getByTestId('sync-indicator')).toContainText('Last synced:')
    await expectNoSidewaysScroll(page)
    await accountButton(page).tap()
    await expect(page.getByTestId('sync-indicator')).toBeHidden()
    await page.getByRole('menuitem', { name: 'Sign out' }).tap()
    await page
      .getByRole('dialog', { name: 'Sign out' })
      .getByRole('button', { name: /^Sign out$/ })
      .tap()

    await expect(page).toHaveURL(/\/login/)
  })

  test('creates a note from the notebooks with the floating button and keeps it', async ({ page }) => {
    await signIn(page, email, { goto: true })

    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await expect(page).toHaveURL(/pane=editor/)
    await panel(page).getByRole('textbox', { name: 'Title' }).fill('From the notebooks')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')

    await page.goto('/')
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await expect(
      page.getByTestId('note-list').getByRole('button', { name: 'From the notebooks' })
    ).toBeVisible()
  })

  test('selects several notes and moves them to the trash', async ({ page }) => {
    await signIn(page, email, { goto: true })
    const stamp = Date.now()
    const row = (title: string) =>
      page.getByTestId('note-list').getByRole('button', { name: `${title} ${stamp}` })
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    for (const title of ['Keep', 'Drop one', 'Drop two']) {
      await page.getByRole('button', { name: 'New note', exact: true }).tap()
      await panel(page).getByRole('textbox', { name: 'Title' }).fill(`${title} ${stamp}`)
      await expect(panel(page)).toHaveAttribute('data-saved', 'true')
      await page.getByRole('button', { name: 'Back to notes' }).tap()
    }
    await expect(list(page).getByRole('checkbox')).toHaveCount(0)

    await page.getByRole('button', { name: 'Select notes' }).tap()
    await expect(page.getByRole('button', { name: 'New note', exact: true })).toBeHidden()
    await row('Drop one').tap()
    await row('Drop two').tap()
    await expect(page.getByTestId('bulk-bar')).toContainText('2 selected')
    await expectNoSidewaysScroll(page)
    await page.getByTestId('bulk-bar').getByRole('button', { name: 'Move to trash' }).tap()
    await expect(row('Drop one')).toBeHidden()
    await page.getByRole('button', { name: 'Done' }).tap()
    await expect(list(page).getByRole('checkbox')).toHaveCount(0)

    await page.goto('/')
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await expect(row('Keep')).toBeVisible()
    await expect(row('Drop one')).toBeHidden()
    await expect(row('Drop two')).toBeHidden()
  })
})

test.describe('narrow phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })

  test('keeps the editor buttons in one row and its menu on screen', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    expect(await heightOf(page, page.getByTestId('editor-header'))).toBeLessThanOrEqual(48)

    await panel(page)
      .getByRole('button', { name: /^Note actions/ })
      .tap()

    const menu = await panel(page).getByRole('menu').boundingBox()
    if (!menu) throw new Error('no menu')
    expect(menu.x).toBeGreaterThanOrEqual(0)
    expect(menu.x + menu.width).toBeLessThanOrEqual(360)
    expect(menu.y + menu.height).toBeLessThanOrEqual(740)
    await page.getByRole('menuitem', { name: 'Display options' }).tap()
    await expect(page.getByRole('dialog', { name: 'Display options' })).toBeVisible()
  })

  test('changes the status in the details, which stay open after a reload', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await panel(page).getByRole('textbox', { name: 'Title' }).fill('With details')
    await expect(panel(page).getByLabel('Status')).toBeHidden()

    await panel(page)
      .getByRole('button', { name: /^Details/ })
      .tap()
    await panel(page).getByLabel('Status').selectOption({ label: 'Active' })
    await expect(page.getByTestId('note-details-summary')).toHaveText('Inbox · Active')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')

    await page.goto('/')
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByTestId('note-list').getByRole('button', { name: 'With details' }).tap()
    await expect(panel(page).getByLabel('Status')).toHaveValue('active')
  })

  test('has no field small enough for Safari to zoom into', async ({ page }) => {
    await signIn(page, email, { goto: true })
    const smallest = () =>
      page.evaluate(() =>
        Math.min(
          ...[...document.querySelectorAll('input:not([type=checkbox]), select, textarea, .cm-content')].map(
            (field) => Number.parseFloat(getComputedStyle(field).fontSize)
          )
        )
      )
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    expect(await smallest()).toBeGreaterThanOrEqual(16)

    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await panel(page)
      .getByRole('button', { name: /^Details/ })
      .tap()
    await expect(content(page)).toBeVisible()
    expect(await smallest()).toBeGreaterThanOrEqual(16)
  })

  test('fades the side of the edit bar that hides buttons', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await content(page).tap()
    const toolbar = editBar(page).getByRole('toolbar', { name: 'Editing' })
    await expect(toolbar).toHaveClass(/mask-r-from/)
    await expect(toolbar).not.toHaveClass(/mask-l-from/)

    await toolbar.evaluate((element) => element.scrollTo({ left: element.scrollWidth }))

    await expect(toolbar).toHaveClass(/mask-l-from/)
    await expect(toolbar).not.toHaveClass(/mask-r-from/)
  })

  test('never scrolls the page sideways', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await expectNoSidewaysScroll(page)
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await content(page).tap()
    await expect(editBar(page)).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('formats a selected word as inline code from the edit bar and keeps it', async ({ page }) => {
    await signIn(page, email, { goto: true })
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByRole('button', { name: 'New note', exact: true }).tap()
    await panel(page).getByRole('textbox', { name: 'Title' }).fill('Snippet')
    await content(page).tap()
    await page.keyboard.insertText('run npm')
    await page.keyboard.press('Shift+ArrowLeft')
    await page.keyboard.press('Shift+ArrowLeft')
    await page.keyboard.press('Shift+ArrowLeft')

    await editBar(page).getByRole('button', { name: 'Code', exact: true }).tap()

    await expect(content(page)).toHaveText('run `npm`')
    await expect(content(page)).toBeFocused()
    await expectNoSidewaysScroll(page)
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    // A full reload on the first step: the note comes back from the local database.
    await page.goto('/')
    await page.getByTestId('notebook-tree').getByText('Inbox').tap()
    await page.getByTestId('note-list').getByRole('button', { name: 'Snippet' }).tap()
    await expect(content(page)).toHaveText('run `npm`')
  })
})

test.describe('tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

  test('shows three columns with the sidebar folded at first, then remembers it unfolded', async ({
    page,
  }) => {
    await signIn(page, email, { goto: true })
    await expect(list(page)).toBeVisible()
    await expect(editorColumn(page)).toBeVisible()
    await expect(sidebar(page)).toBeHidden()

    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(sidebar(page)).toBeVisible()
    await page.reload()

    await expect(sidebar(page)).toBeVisible()
  })
})

/** Height of an element on screen, in CSS pixels. */
async function heightOf(page: Page, locator: ReturnType<Page['locator']>): Promise<number> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element is not visible')
  return box.height
}

test.describe('density on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('keeps 44px targets for the sidebar rows and the buttons', async ({ page }) => {
    await signIn(page, email, { goto: true })
    const inbox = page.getByTestId('notebook-tree').getByText('Inbox')
    await expect(inbox).toBeVisible()

    expect(
      await heightOf(page, page.getByTestId('notebook-tree').locator('[data-tree-row]').first())
    ).toBeGreaterThanOrEqual(44)
    await inbox.tap()
    expect(
      await heightOf(page, page.getByRole('button', { name: 'New note', exact: true }))
    ).toBeGreaterThanOrEqual(44)
  })
})

test.describe('density with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false })

  test('shows compact sidebar rows', async ({ page }) => {
    await signIn(page, email, { goto: true })
    const row = page.getByTestId('notebook-tree').locator('[data-tree-row]').first()
    await expect(row).toBeVisible()

    expect(await heightOf(page, row)).toBeLessThanOrEqual(32)
  })
})
