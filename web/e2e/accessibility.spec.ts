import { expect, test, type Page } from '@playwright/test'
import { themeFamilies, themeOf, type ThemeFamily } from '@calepin/shared/brand'
import { waitForMailLink } from './mailpit'
import { violations } from './axe'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * Accessibility (SPEC §11, phase 8): automated axe checks (WCAG 2.0 A/AA
 * and 2.1 AA) on the main screens in both themes, and keyboard-only
 * journeys (skip link, notebook tree, reordering, dialogs).
 */
const families = themeFamilies

/**
 * One account per color theme for the file (registration is rate limited):
 * the theme belongs to the account, which picks it once in the settings and
 * brings it to every later sign-in.
 */
const emails = new Map<ThemeFamily, string>()
let email: string

test.beforeAll(async ({ browser }) => {
  // One sign-up (and a theme pick) per family, one after the other: the default 30 s of a
  // hook are too few for all of them while the other workers load the machine.
  test.setTimeout(families.length * 20_000)
  for (const family of families) {
    const page = await browser.newPage()
    emails.set(family, await signUp(page, `a11y-${family}`))
    if (family !== 'calepin') {
      await openSettingsTab(page, 'Appearance')
      const recorded = page.waitForResponse(
        (response) => response.url().endsWith('/api/account') && response.ok()
      )
      await page.getByTestId(`theme-card-${family}`).click()
      await recorded
    }
    await page.close()
  }
})

const sidebar = (page: Page) => page.getByTestId('sidebar-column')
const tree = (page: Page) => page.getByRole('tree', { name: 'Notebooks' })
const treeItem = (page: Page, name: string) =>
  tree(page).getByRole('treeitem', { name: new RegExp(`^${name}\\b`) })
const panel = (page: Page) => page.getByTestId('note-panel')

/** A note with a heading, a task, code, a link, a table and a diagram, shown side by side. */
async function openRichNote(page: Page): Promise<void> {
  // A new device gets its default notebook from the first pull; until then there
  // is nowhere to put a note and "New note" does nothing.
  await expect(treeItem(page, 'Inbox')).toBeVisible()
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Checked')
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText(
    '# Heading\n\n- [ ] task\n\nSome `code` and a [link](https://example.test).\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```mermaid\ngraph TD\n  A --> B\n```\n'
  )
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.keyboard.press('ControlOrMeta+p')
  await expect(panel(page).locator('.markdown-preview h1')).toBeVisible()
}

async function createNotebook(page: Page, name: string): Promise<void> {
  await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

// Outside the theme cases below, the tests share the Calepin account.
test.beforeEach(() => {
  email = emails.get('calepin') ?? ''
})

const themeCases = families.flatMap((family) =>
  (['light', 'dark'] as const).map((scheme) => ({ family, scheme }))
)

for (const { family, scheme } of themeCases) {
  test.describe(`${family} ${scheme} theme`, () => {
    test.use({ colorScheme: scheme })
    test.beforeEach(async ({ page }) => {
      // Signed out, the device shows its last color theme (localStorage), set before
      // the app starts; signed in, the account of this family has the same one.
      await page.addInitScript((chosen) => {
        localStorage.setItem('appearance.palette', JSON.stringify(chosen))
      }, family)
      email = emails.get(family) ?? ''
    })

    test('login, register and legal pages have no violation', async ({ page }) => {
      await page.goto('/login')
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
      expect(await violations(page)).toEqual([])
      await page.goto('/register')
      await expect(page.getByRole('button', { name: 'Create my account' })).toBeVisible()
      expect(await violations(page)).toEqual([])
      await page.goto('/legal/privacy')
      await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('home with an open note, a menu, the palette and a dialog have no violation', async ({ page }) => {
      await signIn(page, email, { goto: true })
      await openRichNote(page)
      expect(await violations(page)).toEqual([])

      await sidebar(page).getByRole('button', { name: 'Actions for Inbox' }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      expect(await violations(page)).toEqual([])
      await page.keyboard.press('Escape')

      await page.keyboard.press('ControlOrMeta+k')
      await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible()
      expect(await violations(page)).toEqual([])
      await page.keyboard.press('Escape')

      await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
      await expect(page.getByRole('dialog', { name: 'New notebook' })).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    // The settings hold the theme picker, which draws every theme inside the one shown.
    test('settings page has no violation', async ({ page }) => {
      await signIn(page, email, { goto: true })
      await expect(page.locator('html')).toHaveAttribute('data-theme', themeOf(family, scheme))
      await openSettingsTab(page, 'Appearance')
      await expect(page.getByTestId('appearance-section')).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    // The activity grid shades its cells from the theme tokens: checked in every theme.
    test('stats page has no violation', async ({ page }) => {
      await signIn(page, email, { goto: true })
      await page
        .getByRole('navigation', { name: 'Sidebar' })
        .getByRole('link', { name: 'Statistics' })
        .click()
      await expect(page.getByRole('grid', { name: /^Activity per day/ })).toBeVisible()
      await expect(page.getByTestId('stats-notice')).toContainText('Tasks checked updated')
      expect(await violations(page)).toEqual([])
    })

    // The other themes only change colors, and unit tests check every theme's contrasts
    // (shared/src/brand.spec.ts): the other screens run in the default family only.
    if (family === 'calepin') {
      test.describe('phone', () => {
        test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

        test('each step of the home stack has no violation', async ({ page }) => {
          await signIn(page, email, { goto: true })
          expect(await violations(page)).toEqual([])
          await tree(page).getByText('Inbox').tap()
          await expect(page.getByTestId('list-column')).toBeVisible()
          expect(await violations(page)).toEqual([])
          await page.getByRole('button', { name: 'New note', exact: true }).tap()
          await expect(page.getByTestId('editor-column')).toBeVisible()
          expect(await violations(page)).toEqual([])
        })
      })
    }
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`theme step, ${scheme}`, () => {
    test.use({ colorScheme: scheme })

    test('the theme step of the first entry has no violation', async ({ page }) => {
      const fresh = await signUp(page, 'a11y-welcome')
      await page.goto(await waitForMailLink(fresh, '/verify-email'))
      await page.getByRole('link', { name: 'Continue' }).click()
      await expect(page.getByRole('heading', { name: 'Make it yours' })).toBeVisible()
      expect(await violations(page)).toEqual([])

      await page.getByText('Solarized', { exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', `solarized-${scheme}`)
      expect(await violations(page)).toEqual([])
    })
  })
}

test('the skip link is the first stop and jumps past the header and the sidebar', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await page.reload()
  await expect(tree(page)).toBeVisible()

  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.getByTestId('editor-column')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').locator(':focus')).toHaveCount(1)
})

/** Text of the level-1 headings of the screen, without those a note's own text renders. */
const screenTitles = (page: Page) =>
  page
    .getByRole('heading', { level: 1 })
    .and(page.locator(':not(.markdown-preview *)'))
    .allTextContents()
    .then((titles) => titles.map((title) => title.trim()))

test('the notes screen has one main region, the note, and one title that follows it', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByRole('main', { name: 'Note' })).toBeVisible()
  expect(await screenTitles(page)).toEqual(['Calepin Notes'])
  await expect(page.getByRole('region', { name: 'Note list' })).toBeVisible()

  await openRichNote(page)
  expect(await screenTitles(page)).toEqual(['Checked'])
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Renamed')
  await expect.poll(() => screenTitles(page)).toEqual(['Renamed'])
})

test('a note window and a presentation have a main region, a title and no violation', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(treeItem(page, 'Inbox')).toBeVisible()
  await page.goto('/note-window')
  await expect(page).toHaveURL(/\/note-window\/[0-9a-f-]+$/)
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Kick-off')
  await panel(page).getByRole('textbox', { name: 'Content' }).click()
  await page.keyboard.insertText('## Agenda\n\nBudget\n')
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  expect(await screenTitles(page)).toEqual(['Kick-off'])
  expect(await violations(page)).toEqual([])

  await page.goto(page.url().replace('/note-window/', '/present/'))
  await expect(page.getByTestId('presentation-slide')).toBeVisible()
  expect(await screenTitles(page)).toEqual(['Presentation of Kick-off'])
  expect(await violations(page)).toEqual([])

  await page.goto('/present/00000000-0000-7000-8000-000000000000')
  await expect(page.getByRole('main')).toContainText('This note no longer exists.')
  expect(await violations(page)).toEqual([])
})

test('the live regions of the notes screen are silent at rest, but the e-mail banner', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await openRichNote(page)

  const texts = await page
    .locator('[role="status"], [role="alert"], [aria-live]:not([aria-live="off"])')
    .evaluateAll((regions) => regions.map((region) => region.textContent?.trim()))

  expect(texts.length).toBeGreaterThan(1)
  // The banner keeps its region: it says whether the link was sent again.
  expect(texts.filter(Boolean)).toEqual([expect.stringContaining('Confirm your email address')])
})

test('reorders notebooks from the keyboard alone, and the order survives a reload', async ({ page }) => {
  await signIn(page, email, { goto: true })
  const [first, second] = [`Alpha${Date.now()}`, `Beta${Date.now()}`]
  await createNotebook(page, first)
  await createNotebook(page, second)
  const names = () =>
    tree(page)
      .getByRole('treeitem')
      .evaluateAll((items) => items.map((item) => item.dataset.treeId))

  await sidebar(page).getByRole('button', { name: 'New notebook' }).focus()
  await page.keyboard.press('Tab')
  await expect(tree(page).getByRole('treeitem').and(page.locator(':focus'))).toHaveCount(1)
  await page.keyboard.press('End')
  await expect(treeItem(page, second)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(treeItem(page, first)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  const before = await names()

  await page.keyboard.press('Alt+ArrowUp')

  await expect(page.getByTestId('notebook-tree-status')).toHaveText(
    new RegExp(`^${second} moved to position`)
  )
  await expect(treeItem(page, second)).toBeFocused()
  const after = await names()
  expect(after.indexOf(before.at(-1))).toBe(before.length - 2)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('list-title')).toHaveText(second)

  await page.reload()
  await expect(treeItem(page, second)).toBeVisible()
  await expect.poll(names).toEqual(after)
})

test('a workspace root keeps its place among the notebooks its view hides', async ({ page }) => {
  await signIn(page, email, { goto: true })
  const name = `Gamma${Date.now()}`
  await createNotebook(page, name)
  const names = () =>
    tree(page)
      .getByRole('treeitem')
      .evaluateAll((items) => items.map((item) => item.dataset.treeId))
  await expect(treeItem(page, name)).toBeVisible()
  const before = await names()
  await sidebar(page)
    .getByRole('button', { name: `Actions for ${name}` })
    .click()
  await page.getByRole('menuitem', { name: 'Open as workspace' }).click()
  await expect(page.getByTestId('workspace-banner')).toContainText(name)
  await treeItem(page, name).focus()

  await page.keyboard.press('Alt+ArrowUp')
  await page.keyboard.press('Alt+ArrowDown')

  await expect(page.getByTestId('notebook-tree-status')).toHaveText('')
  await sidebar(page).getByRole('button', { name: 'Leave workspace' }).click()
  await expect(treeItem(page, 'Inbox')).toBeVisible()
  expect(await names()).toEqual(before)
  await page.reload()
  await expect(treeItem(page, name)).toBeVisible()
  await expect.poll(names).toEqual(before)
})

test('a dialog opened from a notebook menu traps nothing behind it and gives the focus back', async ({
  page,
}) => {
  await signIn(page, email, { goto: true })
  await treeItem(page, 'Inbox').focus()

  await page.keyboard.press('Shift+F10')
  await expect(page.getByRole('menuitem', { name: 'New subnotebook' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Edit notebook' })
  await expect(dialog.getByLabel('Name')).toBeFocused()
  for (let step = 0; step < 12; step += 1) await page.keyboard.press('Tab')
  expect(await dialog.locator(':focus').count()).toBe(1)

  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  await expect(sidebar(page).getByRole('button', { name: 'Actions for Inbox' })).toBeFocused()
})

test('the palette closes on Escape and gives the focus back', async ({ page }) => {
  await signIn(page, email, { goto: true })
  const trigger = page.getByRole('button', { name: 'New note', exact: true })
  // Disabled, and so without the focus, until the notebooks are read from the device.
  await expect(trigger).toBeEnabled()
  await trigger.focus()

  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByRole('combobox', { name: /^Search commands/ })).toBeFocused()
  await page.keyboard.press('Escape')

  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('a dialog opened from the palette gives the focus back to where it was before the palette', async ({
  page,
}) => {
  await signIn(page, email, { goto: true })
  const trigger = page.getByRole('button', { name: 'New note', exact: true })
  // Disabled, and so without the focus, until the notebooks are read from the device.
  await expect(trigger).toBeEnabled()
  await trigger.focus()

  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('combobox', { name: /^Search commands/ }).fill('>from template')
  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog', { name: 'Choose a template' })
  await expect(picker).toBeVisible()
  await page.keyboard.press('Escape')

  await expect(picker).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('every settings tab has no violation and is reached from the keyboard', async ({ page }) => {
  await signIn(page, email, { goto: true })
  await openSettingsTab(page, 'Account')
  const tabs = page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link')

  for (const name of await tabs.allTextContents()) {
    const link = tabs.filter({ hasText: name.trim() })
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(link).toHaveAttribute('aria-current', 'page')
    expect(await violations(page)).toEqual([])
  }
})
