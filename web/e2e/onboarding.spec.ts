import { expect, test, type Browser, type Page } from '@playwright/test'
import { violations } from './axe'
import { waitForMailLink } from './mailpit'
import { signIn, signUp, skipOnboarding } from './session'

/**
 * First-launch assistant (SPEC §8.6, §8.9): the wizard opened once on the
 * first entry of a verified account after the theme step, the starter
 * content it creates, the agent step with a real MCP call, the short tour,
 * and the Help page that opens both again.
 */
const apiOrigin = process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333'

const wizard = (page: Page) => page.getByTestId('onboarding-wizard')
const tour = (page: Page) => page.getByTestId('app-tour')
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const tree = (page: Page) => page.getByTestId('notebook-tree')
const heading = (page: Page, name: string) => wizard(page).getByRole('heading', { name })
const next = (page: Page) => wizard(page).getByRole('button', { name: 'Next', exact: true })

/**
 * A fresh account that confirmed its address and went through the theme
 * step: it lands on the notes, where the assistant opens.
 */
async function enterAsNewAccount(page: Page, prefix: string): Promise<string> {
  const email = await signUp(page, prefix)
  await page.goto(await waitForMailLink(email, '/verify-email'))
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible()
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL('/welcome')
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.ok()
  )
  await page.getByTestId('welcome-step').getByRole('button', { name: 'Next' }).click()
  await recorded
  await expect(page).toHaveURL('/')
  await expect(heading(page, 'Welcome to Calepin Notes')).toBeVisible()
  return email
}

/** Calls an MCP tool as an agent would, with the bearer token of the command. */
async function callTool(secret: string, name: string): Promise<number> {
  const response = await fetch(`${apiOrigin}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2025-06-18',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } }),
  })
  await response.text()
  return response.status
}

/** The same account on another device: a new browser context, empty storage. */
async function onAnotherDevice(browser: Browser, email: string, check: (page: Page) => Promise<void>) {
  const context = await browser.newContext()
  const other = await context.newPage()
  await signIn(other, email, { goto: true })
  await expect(tree(other).getByText('Inbox')).toBeVisible()
  await check(other)
  await context.close()
}

/** Shows the subnotebooks of a notebook (folded at first). */
async function expand(page: Page, name: string): Promise<void> {
  await expect(tree(page).getByText(name, { exact: true })).toBeVisible()
  const button = tree(page).getByRole('button', { name: `Expand ${name}` })
  if (await button.isVisible()) await button.click()
}

/** From the structures step to the end of the assistant, without the example note nor the tour. */
async function finishFromStructures(page: Page): Promise<void> {
  for (const name of ['Connect your AI agent', 'Plan with your agent']) {
    await next(page).click()
    await expect(heading(page, name)).toBeVisible()
  }
  await wizard(page)
    .getByRole('checkbox', { name: /Add the example note/ })
    .uncheck()
  await next(page).click()
  await wizard(page).getByRole('button', { name: 'Start the tour' }).click()
  await expect(wizard(page)).toBeHidden()
  await tour(page).getByRole('button', { name: 'Skip tour' }).click()
}

/** A note made from the "Bug report" template goes to the notebook of the product structure. */
async function expectBugReportFiledInBugs(page: Page): Promise<void> {
  await page.goto('/')
  await expect(tree(page).getByText('Inbox')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Alt+t')
  const picker = page.getByRole('dialog')
  await picker.getByRole('combobox').fill('Bug report')
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await expand(page, 'Product')
  await tree(page).getByText('Bugs', { exact: true }).click()
  await expect(page.getByTestId('note-list').getByRole('button', { name: /Bug:/ })).toBeVisible()
}

async function expectNoAssistant(page: Page): Promise<void> {
  await expect(tree(page).getByText('Inbox')).toBeVisible()
  await expect(wizard(page)).toBeHidden()
  await expect(tour(page)).toBeHidden()
}

test('a new account goes through the assistant: structures, agent, example, then the tour', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  const email = await enterAsNewAccount(page, 'onboarding-full')

  // Step 1, welcome: the wizard is a modal dialog with its progress.
  await expect(wizard(page).getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 1 of 5')
  expect(await violations(page)).toEqual([])
  await next(page).click()

  // Step 2, starting structures: several can be picked; the project one is named.
  await expect(heading(page, 'Pick a starting structure')).toBeVisible()
  const product = page.getByTestId('structure-product')
  const project = page.getByTestId('structure-agent-project')
  await expect(product.getByTestId('structure-notebooks')).toContainText('Product › Features')
  await expect(product.getByTestId('structure-tags')).toContainText('#bug')
  await product.getByRole('checkbox', { name: 'Product development' }).check()
  await project.getByRole('checkbox', { name: 'Project with an AI agent' }).check()
  await project.getByLabel('Notebook name').fill('Blog')
  await expect(project.getByTestId('structure-notebooks')).toHaveText('Blog, Blog › Design, Blog › Pages')
  expect(await violations(page)).toEqual([])
  await next(page).click()

  // Step 3, the agent: one token, its command ready to paste.
  await expect(heading(page, 'Connect your AI agent')).toBeVisible()
  await wizard(page).getByRole('button', { name: 'Set up your AI agent' }).click()
  const command = wizard(page).getByTestId('copyable-value')
  await expect(command).toContainText('claude mcp add --transport http')
  const secret = /Bearer (cpn_[^"\s]+)/.exec((await command.textContent()) ?? '')?.[1] ?? ''
  expect(secret).toMatch(/^cpn_/)
  await expect(wizard(page).getByRole('button', { name: 'Copy: Claude Code command' })).toBeVisible()
  await wizard(page).getByText('Codex', { exact: true }).click()
  await expect(command).toContainText(`MCP_TOKEN="${secret}"`)
  await expect(wizard(page).getByTestId('agent-connection')).toHaveText(
    'Waiting for the first call of your agent…'
  )
  // The next thing to do with an agent: a notebook per project, and its rule.
  await expect(wizard(page).getByTestId('agent-rules-hint')).toContainText('Settings › AI and agents')
  await expect(
    wizard(page).getByTestId('agent-rules-hint').getByRole('link', { name: 'Read the guide' })
  ).toHaveAttribute('href', '/help#guide-context')
  expect(await violations(page)).toEqual([])

  // Back and forth: the same token, never a second one.
  await wizard(page).getByRole('button', { name: 'Back' }).click()
  await expect(heading(page, 'Pick a starting structure')).toBeVisible()
  await expect(product.getByRole('checkbox', { name: 'Product development' })).toBeChecked()
  await next(page).click()
  await expect(command).toContainText(secret)
  await expect(wizard(page).getByRole('button', { name: 'Set up your AI agent' })).toBeHidden()

  // The first call made with that token shows the agent as connected.
  expect(await callTool(secret, 'list_notebooks')).toBe(200)
  await expect(wizard(page).getByTestId('agent-connection')).toHaveText('Your agent is connected.', {
    timeout: 45_000,
  })
  await next(page).click()

  // Step 4, the example of working together, with its guide.
  await expect(heading(page, 'Plan with your agent')).toBeVisible()
  await expect(wizard(page).getByRole('checkbox', { name: /Add the example note/ })).toBeChecked()
  await expect(wizard(page).getByRole('link', { name: 'Read the guide' })).toHaveAttribute(
    'href',
    '/help#guide'
  )
  expect(await violations(page)).toEqual([])
  await next(page).click()

  // Step 5 leads into the tour; nothing was created before.
  await expect(heading(page, 'A short tour')).toBeVisible()
  await expect(wizard(page).getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 5 of 5')
  // "Next" left with its step: the main button has the focus, the keyboard goes on.
  await expect(wizard(page).getByRole('button', { name: 'Start the tour' })).toBeFocused()
  expect(await violations(page)).toEqual([])
  await wizard(page).getByRole('button', { name: 'Start the tour' }).click()
  await expect(wizard(page)).toBeHidden()

  // The tour: eight steps, next and back, the focus inside the popover.
  await expect(tour(page).getByRole('heading', { name: 'New note' })).toBeVisible()
  await expect(tour(page)).toContainText('1 of 8')
  await expect(tour(page).getByRole('button', { name: 'Next' })).toBeFocused()
  await expect(tour(page).getByTestId('popover-highlight')).toBeVisible()
  expect(await violations(page)).toEqual([])
  await tour(page).getByRole('button', { name: 'Next' }).click()
  await expect(tour(page).getByRole('heading', { name: 'New notebook' })).toBeVisible()
  await tour(page).getByRole('button', { name: 'Back' }).click()
  await expect(tour(page).getByRole('heading', { name: 'New note' })).toBeVisible()
  const titles = ['New notebook', 'Search', 'Statuses', 'Tags', 'Sync', 'AI agents', 'Settings']
  for (const title of titles) {
    await page.keyboard.press('Enter')
    await expect(tour(page).getByRole('heading', { name: title })).toBeVisible()
  }
  await expect(tour(page)).toContainText('8 of 8')
  await tour(page).getByRole('button', { name: 'Done' }).click()
  await expect(tour(page)).toBeHidden()

  // The starter content is there, and reaches the server.
  await expand(page, 'Product')
  await expect(tree(page).getByText('Features')).toBeVisible()
  await expect(tree(page).getByText('Blog')).toBeVisible()
  await expect(page.getByTestId('sync-state')).toHaveText('Synced', { timeout: 30_000 })

  // A full reload: everything comes from the local database, and no assistant.
  await page.reload()
  await expectNoAssistant(page)
  await expand(page, 'Product')
  await expand(page, 'Blog')
  for (const name of [
    'Product',
    'Features',
    'Bugs',
    'Decisions',
    'Release notes',
    'Blog',
    'Design',
    'Pages',
  ]) {
    await expect(tree(page).getByText(name, { exact: true })).toBeVisible()
  }
  for (const tag of ['feature', 'bug', 'decision', 'agent', 'brief', 'plan']) {
    await expect(sidebar(page).getByRole('button', { name: new RegExp(`^${tag}\\b`) })).toBeVisible()
  }
  await tree(page).getByText('Inbox').click()
  await page
    .getByTestId('note-list')
    .getByRole('button', { name: /Plan with your agent/ })
    .click()
  await expect(page.getByTestId('note-panel')).toContainText('Ask for a plan, in a note')
  await sidebar(page).getByRole('link', { name: 'Templates' }).click()
  const templates = page.getByTestId('templates-settings').getByTestId('template-row')
  await expect(templates).toHaveCount(6)
  for (const title of ['Bug report', 'Feature spec', 'Decision record (ADR)', 'Implementation plan']) {
    await expect(templates.filter({ hasText: title })).toHaveCount(1)
  }
  await expect(templates.filter({ hasText: 'Task for an agent' })).toHaveCount(1)
  // One token only, the one of the assistant, in the AI tab of the settings.
  await page
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: 'AI and agents' })
    .click()
  await expect(page.getByTestId('agents-section').getByTestId('token-row')).toHaveCount(1)
  await expect(page.getByTestId('agents-section').getByTestId('token-row')).toContainText('My first agent')

  // A second sign-in, on another device: the content, not the assistant.
  await onAnotherDevice(browser, email, async (other) => {
    await expect(tree(other).getByText('Product')).toBeVisible({ timeout: 20_000 })
    await expectNoAssistant(other)
    await expand(other, 'Product')
    await expect(tree(other).getByText('Features')).toHaveCount(1)
    await expect(tree(other).getByText('Blog')).toHaveCount(1)
  })
})

test('a structure and a gallery theme bring their templates, marked "Added" in the gallery', async ({
  page,
}) => {
  await enterAsNewAccount(page, 'onboarding-themes')
  await next(page).click()
  await page.getByTestId('structure-product').getByRole('checkbox').check()
  const themes = page.getByRole('group', { name: 'More templates, by theme' })
  await themes.getByRole('checkbox', { name: 'Software development' }).check()
  await themes.getByRole('checkbox', { name: 'Everyday life' }).check()
  expect(await violations(page)).toEqual([])
  await finishFromStructures(page)

  // A full reload: the templates come from the local database.
  await page.reload()
  await expectNoAssistant(page)
  await sidebar(page).getByRole('link', { name: 'Templates' }).click()
  const rows = page.getByTestId('templates-settings').getByTestId('template-row')
  // Three from the structure; the themes add "Code review" and four more, no second "Bug report".
  await expect(rows).toHaveCount(8)
  await expect(rows.filter({ hasText: 'Bug report' })).toHaveCount(1)
  const entry = (title: string) =>
    page.getByTestId('gallery-entry').filter({ has: page.getByText(title, { exact: true }) })
  for (const title of ['Bug report', 'Decision record (ADR)', 'Code review', 'Recipe']) {
    await expect(entry(title).getByTestId('gallery-added')).toHaveText('Added')
  }
  await expect(entry('Reading note').getByTestId('gallery-added')).toHaveCount(0)

  // The template of the structure files its notes in the structure's notebook.
  await expectBugReportFiledInBugs(page)
})

test('a structure picked after a gallery theme files its templates, without a second copy', async ({
  page,
}) => {
  await enterAsNewAccount(page, 'onboarding-theme-first')
  await next(page).click()
  await page
    .getByRole('group', { name: 'More templates, by theme' })
    .getByRole('checkbox', { name: 'Software development' })
    .check()
  await finishFromStructures(page)
  await page.reload()
  await expectNoAssistant(page)

  await sidebar(page).getByRole('link', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Relaunch the first-launch assistant' }).click()
  await next(page).click()
  await page.getByTestId('structure-product').getByRole('checkbox').check()
  await finishFromStructures(page)

  await page.reload()
  await expectNoAssistant(page)
  await sidebar(page).getByRole('link', { name: 'Templates' }).click()
  const rows = page.getByTestId('templates-settings').getByTestId('template-row')
  await expect(rows).toHaveCount(4)
  await expect(rows.filter({ hasText: 'Bug report' })).toHaveCount(1)
  await expectBugReportFiledInBugs(page)
})

test('"Skip setup" creates nothing and the assistant never comes back', async ({ page, browser }) => {
  const email = await enterAsNewAccount(page, 'onboarding-skip')
  await next(page).click()
  await page.getByTestId('structure-journal').getByRole('checkbox').check()

  await skipOnboarding(page)

  await expect(tour(page)).toBeHidden()
  await expect(tree(page).getByRole('treeitem')).toHaveCount(1)
  await page.reload()
  await expectNoAssistant(page)
  await expect(tree(page).getByRole('treeitem')).toHaveCount(1)
  await sidebar(page).getByRole('link', { name: 'Templates' }).click()
  await expect(page.getByTestId('templates-settings')).toContainText('No template yet.')

  await onAnotherDevice(browser, email, expectNoAssistant)
})

test('Escape closes the assistant without an answer: it is back at the next load', async ({ page }) => {
  await enterAsNewAccount(page, 'onboarding-escape')
  await expect(next(page)).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(wizard(page)).toBeHidden()
  await page.reload()

  await expect(heading(page, 'Welcome to Calepin Notes')).toBeVisible()
})

test('the Help page relaunches the assistant and restarts the tour; the tour can be skipped', async ({
  page,
}) => {
  await enterAsNewAccount(page, 'onboarding-help')
  await skipOnboarding(page)

  // Help, in the footer of the sidebar.
  await sidebar(page).getByRole('link', { name: 'Help' }).click()
  await expect(page).toHaveURL('/help')
  await expect(page.getByRole('heading', { name: 'Help', level: 1 })).toBeVisible()
  await expect(page.locator('#guide').getByTestId('help-guide')).toContainText('Connect your agent')
  // The second guide: one notebook per project, shared by every agent.
  const context = page.locator('#guide-context')
  await expect(
    context.getByRole('heading', { name: 'One place for the context of your projects', level: 2 })
  ).toBeVisible()
  await expect(context.getByTestId('help-guide').getByRole('table')).toContainText('Session handoff')
  // Its link lands on it, below the first guide.
  await page.goto('/help#guide-context')
  await expect(
    context.getByRole('heading', { name: 'One place for the context of your projects', level: 2 })
  ).toBeInViewport()
  expect(await violations(page)).toEqual([])

  // Relaunching opens the wizard again and changes nothing by itself.
  await page.getByRole('button', { name: 'Relaunch the first-launch assistant' }).click()
  await expect(page).toHaveURL('/')
  await expect(heading(page, 'Welcome to Calepin Notes')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(wizard(page)).toBeHidden()
  await page.reload()
  await expectNoAssistant(page)

  // Restarting the tour, skipped with its button.
  await sidebar(page).getByRole('link', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Restart the tour' }).click()
  await expect(page).toHaveURL('/')
  await expect(tour(page).getByRole('heading', { name: 'New note' })).toBeVisible()
  await tour(page).getByRole('button', { name: 'Skip tour' }).click()
  await expect(tour(page)).toBeHidden()

  // From the command palette, skipped with Escape: the focus leaves the popover.
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await expect(async () => {
    if (!(await palette.isVisible())) await page.keyboard.press('ControlOrMeta+k')
    await expect(palette.getByRole('combobox')).toBeFocused({ timeout: 1_000 })
  }).toPass()
  await palette.getByRole('combobox').fill('>restart the tour')
  await expect(palette.getByRole('option').first()).toContainText('Restart the tour')
  await page.keyboard.press('Enter')
  await expect(tour(page).getByRole('heading', { name: 'New note' })).toBeVisible()
  await expect(tour(page).getByRole('button', { name: 'Next' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(tour(page)).toBeHidden()
  await expect(tour(page).getByRole('button', { name: 'Next' })).toHaveCount(0)

  // And the assistant, from the palette too.
  await expect(async () => {
    if (!(await palette.isVisible())) await page.keyboard.press('ControlOrMeta+k')
    await expect(palette.getByRole('combobox')).toBeFocused({ timeout: 1_000 })
  }).toPass()
  await palette.getByRole('combobox').fill('>relaunch the first-launch')
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Welcome to Calepin Notes')).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the assistant fits the screen and the tour changes column to reach each control', async ({
    page,
  }) => {
    await enterAsNewAccount(page, 'onboarding-phone')
    expect(await violations(page)).toEqual([])
    const box = await wizard(page).boundingBox()
    expect(box?.width).toBeLessThanOrEqual(390)

    await next(page).tap()
    await page.getByTestId('structure-learning').getByRole('checkbox').check()
    expect(await violations(page)).toEqual([])
    await next(page).tap()
    await next(page).tap()
    await next(page).tap()
    await wizard(page).getByRole('button', { name: 'Start the tour' }).tap()

    // The shorter list: the sidebar first, then the note list.
    await expect(tour(page).getByRole('heading', { name: 'New notebook' })).toBeVisible()
    await expect(tour(page)).toContainText('1 of 5')
    await expect(page.getByTestId('sidebar-column')).toBeVisible()
    expect(await violations(page)).toEqual([])
    await tour(page).getByRole('button', { name: 'Next' }).tap()
    await expect(tour(page).getByRole('heading', { name: 'Tags' })).toBeVisible()
    await tour(page).getByRole('button', { name: 'Next' }).tap()
    await expect(tour(page).getByRole('heading', { name: 'AI agents' })).toBeVisible()
    await tour(page).getByRole('button', { name: 'Next' }).tap()
    await expect(tour(page).getByRole('heading', { name: 'New note' })).toBeVisible()
    await expect(page.getByTestId('list-column')).toBeVisible()
    await expect(page.getByTestId('sidebar-column')).toBeHidden()
    await tour(page).getByRole('button', { name: 'Back' }).tap()
    await expect(tour(page).getByRole('heading', { name: 'AI agents' })).toBeVisible()
    await expect(page.getByTestId('sidebar-column')).toBeVisible()
    await tour(page).getByRole('button', { name: 'Next' }).tap()
    await tour(page).getByRole('button', { name: 'Next' }).tap()
    await expect(tour(page).getByRole('heading', { name: 'Search' })).toBeVisible()
    await expect(tour(page)).toContainText('5 of 5')
    await tour(page).getByRole('button', { name: 'Done' }).tap()
    await expect(tour(page)).toBeHidden()

    // The content chosen is there after a reload, without the assistant.
    await page.goto('/')
    await expect(tree(page).getByText('Learning')).toBeVisible()
    await expect(wizard(page)).toBeHidden()
  })
})
