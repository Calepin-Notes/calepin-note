import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { violations } from './axe'
import { accountButton, signIn, signOut, signUp } from './session'

/**
 * Startup with a server slow to answer (issue #325): the app shows its
 * structure, then the notes of the device, without waiting for the network.
 * The same with the service worker is in startup_offline.spec.ts.
 */
const slowness = 6_000
/** Well below `slowness`: what shows by then did not wait for the server. */
const beforeServer = { timeout: 3_000 }

const noteList = (page: Page) => page.getByTestId('note-list')

/** Every answer of the API takes `slowness`; `answered` counts those that came. */
async function slowApi(context: BrowserContext): Promise<{ answered: () => number }> {
  let answered = 0
  await context.route('**/api/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, slowness))
    answered += 1
    // The page may be gone or signed out by then.
    await route.continue().catch(() => undefined)
  })
  return { answered: () => answered }
}

async function createNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' }).fill(title)
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByTestId('note-panel')).toHaveAttribute('data-saved', 'true')
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 20_000 })
}

test('shows the notes of the device before a slow server answers, and keeps them after', async ({ page }) => {
  const email = await signUp(page, 'startup')
  await createNote(page, 'Already on this device')
  const api = await slowApi(page.context())

  await page.reload()

  await expect(noteList(page).getByRole('button', { name: 'Already on this device' })).toBeVisible(
    beforeServer
  )
  await expect(accountButton(page, email)).toBeVisible()
  expect(api.answered()).toBe(0)
  await page.waitForResponse((response) => response.url().endsWith('/api/auth/me') && response.ok())
  await expect(noteList(page).getByRole('button', { name: 'Already on this device' })).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('leaves for the login page, notes hidden, once a slow server says the session is over', async ({
  page,
}) => {
  await signUp(page, 'startup')
  await createNote(page, 'Kept for later')
  await page.context().clearCookies()
  await slowApi(page.context())

  await page.reload()

  await expect(page).toHaveURL(/\/login\?redirect=/, { timeout: 15_000 })
  await expect(page.getByText('Kept for later')).toBeHidden()
  await expect(page.getByLabel('Email')).toBeVisible()
})

test('never shows the notes of a signed-out user nor of another account', async ({ page, browser }) => {
  const other = await browser.newPage()
  const otherEmail = await signUp(other, 'startup')
  await other.close()
  await signUp(page, 'startup')
  await createNote(page, 'Private note')
  await signOut(page)
  await slowApi(page.context())

  await page.goto('/')
  await expect(page.getByTestId('startup-screen')).toBeVisible(beforeServer)
  await expect(page.getByText('Private note')).toHaveCount(0)
  await expect(page).toHaveURL(/\/login/, { timeout: 15_000 })
  await expect(page.getByText('Private note')).toHaveCount(0)

  await page.context().unrouteAll({ behavior: 'ignoreErrors' })
  await signIn(page, otherEmail)
  await slowApi(page.context())
  await page.reload()
  await expect(accountButton(page, otherEmail)).toBeVisible(beforeServer)
  await expect(page.getByTestId('list-column')).toBeVisible()
  await expect(page.getByText('Private note')).toHaveCount(0)
})

test('shows the structure of the page while the first files load', async ({ page }) => {
  await signUp(page, 'startup')
  // The notes screen itself is slow to come: only the entry of the app is there.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\/assets\/HomePage-.*\.js$/, async (route) => {
    await held
    await route.continue()
  })

  await page.reload({ waitUntil: 'commit' })

  const startup = page.getByTestId('startup-screen')
  await expect(startup.getByRole('img', { name: 'Calepin Notes' })).toBeVisible()
  await expect(startup.getByTestId('startup-column')).toHaveCount(2)
  await expect(page.getByRole('main')).toHaveCount(1)
  expect(await violations(page)).toEqual([])
  release()
  await expect(page.getByTestId('list-column')).toBeVisible()
  await expect(startup).toHaveCount(0)
})

/** Refuses the file of the notes screen: the first `times` requests, or every one. */
async function refuseNotesScreen(page: Page, times = Infinity): Promise<{ asked: () => number }> {
  let asked = 0
  await page.route(/\/assets\/AppShell-.*\.js$/, async (route) => {
    asked += 1
    await (asked <= times ? route.abort('aborted') : route.continue())
  })
  return { asked: () => asked }
}

test('opens the notes although the loading of their screen was interrupted', async ({ page }) => {
  await signUp(page, 'startup')
  await createNote(page, 'Still there')
  const file = await refuseNotesScreen(page, 1)

  await page.reload()

  await expect(noteList(page).getByRole('button', { name: 'Still there' })).toBeVisible()
  expect(file.asked()).toBeGreaterThan(1)
})

test('offers to reload when the first page cannot load, and opens after it', async ({ page }) => {
  await signUp(page, 'startup')
  await createNote(page, 'Still there')
  await refuseNotesScreen(page)

  await page.reload()

  const startup = page.getByTestId('startup-screen')
  await expect(startup.getByRole('alert')).toContainText('The app could not load')
  await expect(startup.getByText('Loading…')).toHaveCount(0)
  await expect(page.getByRole('main')).toHaveCount(1)
  expect(await violations(page)).toEqual([])

  await page.unroute(/\/assets\/AppShell-.*\.js$/)
  await startup.getByRole('button', { name: 'Reload' }).click()
  await expect(noteList(page).getByRole('button', { name: 'Still there' })).toBeVisible()
})
