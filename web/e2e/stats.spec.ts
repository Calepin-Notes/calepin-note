import { expect, test, type Page, type Route } from '@playwright/test'
import { signUp } from './session'
import { expectPushed } from './synced'

/**
 * Activity statistics (SPEC §8.4): notes created are counted on the device,
 * tasks checked come from the server once and are then read from the local
 * cache, offline included.
 */
const taskChecks = '**/api/stats/task-checks*'
const panel = (page: Page) => page.getByTestId('note-panel')
const stat = (page: Page, name: string) => page.locator(`[data-stat="${name}"]`).getByTestId('stat-value')
const notice = (page: Page) => page.getByTestId('stats-notice')

async function createNote(page: Page, title: string, body = ''): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  if (body) {
    await panel(page).getByRole('textbox', { name: 'Content' }).click()
    await page.keyboard.insertText(body)
  }
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

async function openStats(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Statistics' }).click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()
}

/** Tasks checked in two entries: two today, one yesterday. */
function fakeChecks() {
  const now = new Date()
  // Noon of the local day before: yesterday whatever the time of the run.
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12)
  return {
    checks: [
      { id: '0190c0de-0000-7000-8000-00000000000a', at: yesterday.toISOString(), count: 1 },
      { id: '0190c0de-0000-7000-8000-00000000000b', at: now.toISOString(), count: 2 },
    ],
    next_since: now.toISOString(),
    has_more: false,
  }
}

test('shows notes created and tasks checked, then the same figures from the cache without the server', async ({
  page,
}) => {
  await signUp(page, 'stats')
  await createNote(page, 'Counted note')
  const answer = fakeChecks()
  const asked: (string | null)[] = []
  const fulfil = (route: Route) => {
    asked.push(new URL(route.request().url()).searchParams.get('since'))
    return route.fulfill({ json: answer })
  }
  await page.route(taskChecks, fulfil)

  await openStats(page)

  await expect(stat(page, 'notes')).toHaveText('1')
  await expect(stat(page, 'tasks')).toHaveText('3')
  await expect(stat(page, 'current-streak')).toHaveText('2 days')
  await expect(stat(page, 'longest-streak')).toHaveText('2 days')
  await expect(notice(page)).toContainText('Tasks checked updated')
  // First visit: the whole history, one call.
  expect(asked).toEqual([null])
  const heatmap = page.getByRole('grid', { name: /^Activity per day/ })
  await expect(heatmap.getByRole('gridcell', { name: /: 1 note created, 2 tasks checked$/ })).toHaveCount(1)
  await expect(heatmap.getByRole('gridcell', { name: /: no note created, 1 task checked$/ })).toHaveCount(1)

  // Second visit: only what changed since the stored cursor; entries sent again do not count twice.
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await openStats(page)
  await expect(notice(page)).toContainText('Tasks checked updated')
  expect(asked).toEqual([null, answer.next_since])
  await expect(stat(page, 'tasks')).toHaveText('3')

  // The server is out of reach: a full reload still shows everything, from Dexie.
  await page.unroute(taskChecks)
  await page.route(taskChecks, (route) => route.abort('internetdisconnected'))
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()
  await expect(stat(page, 'notes')).toHaveText('1')
  await expect(stat(page, 'tasks')).toHaveText('3')
  await expect(stat(page, 'current-streak')).toHaveText('2 days')
  await expect(notice(page)).toContainText('Offline. Tasks checked last updated')
})

/**
 * Two tasks checked today and one the same weekday a week before: ArrowLeft
 * reaches it whatever today's row (ArrowUp stops on the first weekday).
 */
function fakeChecksAWeekApart() {
  const now = new Date()
  const weekBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12)
  return {
    checks: [
      { id: '0190c0de-0000-7000-8000-00000000000c', at: weekBefore.toISOString(), count: 1 },
      { id: '0190c0de-0000-7000-8000-00000000000d', at: now.toISOString(), count: 2 },
    ],
    next_since: now.toISOString(),
    has_more: false,
  }
}

test('the heatmap is reached and read with the keyboard, and the switch narrows it to one series', async ({
  page,
}) => {
  await signUp(page, 'stats')
  await createNote(page, 'Counted note')
  await page.route(taskChecks, (route) => route.fulfill({ json: fakeChecksAWeekApart() }))
  await openStats(page)
  await expect(stat(page, 'tasks')).toHaveText('3')
  const heatmap = page.getByRole('grid', { name: /^Activity per day/ })
  const today = heatmap.getByRole('gridcell', { name: /: 1 note created, 2 tasks checked$/ })
  const detail = page.getByTestId('activity-heatmap-detail')

  await page.getByRole('radio', { name: 'Tasks' }).focus()
  await page.keyboard.press('Tab')

  await expect(today).toBeFocused()
  await expect(detail).toHaveText(/: 1 note created, 2 tasks checked$/)
  await expect(today).toHaveAttribute('data-level', '4')
  await page.keyboard.press('ArrowLeft')
  await expect(heatmap.getByRole('gridcell', { name: /: no note created, 1 task checked$/ })).toBeFocused()
  await expect(detail).toHaveText(/: no note created, 1 task checked$/)

  await page.getByText('Notes', { exact: true }).click()

  await expect(today).toHaveAttribute('data-level', '4')
  await expect(heatmap.locator('td[data-level="4"]')).toHaveCount(1)
  await expect(heatmap.locator('td[data-level="0"]').first()).toBeVisible()
})

test('a new account sees an empty grid, and the real server answers', async ({ page }) => {
  await signUp(page, 'stats')
  const answered = page.waitForResponse((response) => response.url().includes('/api/stats/task-checks'))

  await openStats(page)

  expect((await answered).status()).toBe(200)
  await expect(page.getByTestId('stats-empty')).toContainText('No activity yet')
  await expect(stat(page, 'notes')).toHaveText('0')
  await expect(stat(page, 'current-streak')).toHaveText('0 days')
  await expect(page.getByRole('grid', { name: /^Activity per day/ })).toBeVisible()
  await expect(notice(page)).toContainText('Tasks checked updated')
})

// Issue #127: no fake here, the count goes note → sync → server → page.
test('a task checked in a note is counted by the server, and a page left open follows the sync', async ({
  page,
  context,
}) => {
  await signUp(page, 'stats')
  await createNote(page, 'Groceries', '- [ ] Milk\n- [ ] Bread')
  await expectPushed(page)
  // Another window of the same browser, left on the statistics.
  const statistics = await context.newPage()
  await statistics.goto('/stats')
  await expect(notice(statistics)).toContainText('Tasks checked updated')
  await expect(stat(statistics, 'tasks')).toHaveText('0')

  await panel(page)
    .getByRole('button', { name: /^Preview only/ })
    .click()
  await panel(page).getByRole('checkbox').first().click()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await expectPushed(page)

  await expect(stat(statistics, 'tasks')).toHaveText('1', { timeout: 15_000 })
  await expect(stat(statistics, 'current-streak')).toHaveText('1 day')
  await openStats(page)
  await expect(stat(page, 'tasks')).toHaveText('1')
})

/** Checks one task of the open note, the clock of the device saying `daysAgo` days ago. */
async function checkTask(page: Page, index: number, daysAgo: number): Promise<void> {
  await page.clock.setSystemTime(Date.now() - daysAgo * 86_400_000)
  await panel(page).getByRole('checkbox').nth(index).click()
  await expect(panel(page).getByRole('checkbox').nth(index)).toBeChecked()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
}

// Issue #119: one push carries the work of several days.
test('tasks checked offline over several days count on their own day, and a restore counts nothing', async ({
  page,
  context,
}) => {
  await signUp(page, 'stats')
  await createNote(page, 'Travel', '- [ ] Tickets\n- [ ] Hotel\n- [ ] Bag')
  await expectPushed(page)
  await panel(page)
    .getByRole('button', { name: /^Preview only/ })
    .click()

  await context.setOffline(true)
  await checkTask(page, 0, 5)
  await checkTask(page, 1, 3)
  await page.clock.setSystemTime(Date.now())
  await context.setOffline(false)
  await expectPushed(page)

  await openStats(page)
  const heatmap = page.getByRole('grid', { name: /^Activity per day/ })
  const checkedDays = heatmap.getByRole('gridcell', { name: /: no note created, 1 task checked$/ })
  await expect(stat(page, 'tasks')).toHaveText('2')
  await expect(checkedDays).toHaveCount(2)
  await expect(heatmap.getByRole('gridcell', { name: /: 1 note created, no task checked$/ })).toHaveCount(1)

  // Back to the revision without any check, then forward again: the tasks come back checked.
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await panel(page).getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name: 'Revision history' }).click()
  const history = page.getByRole('dialog', { name: 'Revision history' })
  await history.getByTestId('revision-list').getByRole('button').last().click()
  await history.getByRole('button', { name: 'Restore this revision' }).click()
  await expect(history.getByTestId('history-notice')).toHaveText('Revision restored.')
  await history.getByRole('button', { name: 'Undo the restore' }).click()
  await expect(history.getByTestId('history-notice')).toHaveText('Restore undone.')
  await history.getByRole('button', { name: 'Close' }).click()
  await openStats(page)
  await expect(notice(page)).toContainText('Tasks checked updated')
  await expect(stat(page, 'tasks')).toHaveText('2')

  await page.reload()
  await expect(checkedDays).toHaveCount(2)
  await expect(stat(page, 'tasks')).toHaveText('2')
})

test('is opened from the command palette', async ({ page }) => {
  await signUp(page, 'stats')

  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('combobox', { name: /^Search commands/ }).fill('>activity statistics')
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the heatmap scrolls inside its box, latest weeks first, and the page does not scroll sideways', async ({
    page,
  }) => {
    await signUp(page, 'stats')
    await page.route(taskChecks, (route) => route.fulfill({ json: fakeChecks() }))

    await openStats(page)

    await expect(stat(page, 'tasks')).toHaveText('3')
    const scroller = page.getByTestId('activity-heatmap-scroller')
    const box = await scroller.evaluate((element) => ({
      left: element.scrollLeft,
      width: element.clientWidth,
      full: element.scrollWidth,
    }))
    expect(box.full).toBeGreaterThan(box.width)
    expect(Math.abs(box.left + box.width - box.full)).toBeLessThanOrEqual(1)
    await expect(page.getByRole('gridcell', { name: /: no note created, 2 tasks checked$/ })).toBeInViewport()
    const overflow = (element: Element) => element.scrollWidth - element.clientWidth
    expect(await page.evaluate(overflow, await page.evaluateHandle(() => document.documentElement))).toBe(0)
    expect(await page.getByTestId('stats-page').evaluate(overflow)).toBe(0)
  })

  test('a day is reached with a finger: tapped nearby, then stepped to with 44px buttons', async ({
    page,
  }) => {
    await signUp(page, 'stats')
    await page.route(taskChecks, (route) => route.fulfill({ json: fakeChecks() }))
    await openStats(page)
    const detail = page.getByTestId('activity-heatmap-detail')
    await expect(detail).toHaveText(/: no note created, 2 tasks checked$/)

    const previous = page.getByRole('button', { name: 'Previous day' })
    const next = page.getByRole('button', { name: 'Next day' })
    for (const button of [previous, next]) {
      const box = await button.boundingBox()
      expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
    }
    await expect(next).toBeDisabled()
    await previous.tap()

    await expect(detail).toHaveText(/: no note created, 1 task checked$/)
    await expect(page.locator('td[data-shown]')).toBeInViewport()
    await next.tap()
    await expect(detail).toHaveText(/: no note created, 2 tasks checked$/)
  })

  test('the chosen day stays whole in view, next to the weekday column too', async ({ page }) => {
    await signUp(page, 'stats')
    await page.route(taskChecks, (route) => route.fulfill({ json: fakeChecks() }))
    await openStats(page)
    /** Room between the chosen square and what hides it: the weekday column, the right edge. */
    const room = () =>
      page.getByTestId('activity-heatmap-scroller').evaluate((scroller) => {
        const cell = scroller.querySelector('td[data-shown]')?.getBoundingClientRect()
        const weekdays = scroller.querySelector('tbody th')?.getBoundingClientRect()
        if (!cell || !weekdays) return Number.NEGATIVE_INFINITY
        return Math.min(cell.left - weekdays.right, scroller.getBoundingClientRect().right - cell.right)
      })
    /** The outline of the chosen day goes 3px beyond its square. */
    const outline = 3
    expect(await room()).toBeGreaterThanOrEqual(outline)

    const previous = page.getByRole('button', { name: 'Previous day' })
    for (let week = 0; week < 25; week += 1) {
      for (let day = 0; day < 7; day += 1) await previous.tap()
      expect(await room()).toBeGreaterThanOrEqual(outline)
    }
  })
})
