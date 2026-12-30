import { expect, test, type Browser, type Page } from '@playwright/test'
import { violations } from './axe'
import { waitForMailLink } from './mailpit'
import { signIn, signUp, skipOnboarding } from './session'
import { expectPushed, pendingChanges } from './synced'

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
  await expect(wizard(page).getByRole('status')).toHaveText('Step 1 of 5')
  expect(await violations(page)).toEqual([])
  await next(page).click()

  // Step 2, starting structures: several can be picked; the project one is named.
  // The focus goes to the title of the new step, which is read.
  await expect(heading(page, 'Pick a starting structure')).toBeFocused()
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
  await expect(wizard(page).getByRole('status')).toHaveText('Step 5 of 5')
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
  // The wizard opened by itself, no control to go back to: the main content has the focus.
  await expect(page.getByRole('main')).toBeFocused()

  // The starter content is there, and reaches the server.
  await expand(page, 'Product')
  await expect(tree(page).getByText('Features')).toBeVisible()
  await expect(tree(page).getByText('Blog')).toBeVisible()
  await expectPushed(page, { timeout: 30_000 })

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

/** Switches the interface to French: closes the assistant, which is back at the next load. */
async function reopenInFrench(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(wizard(page)).toBeHidden()
  await page.getByRole('button', { name: /^Account:/ }).click()
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.ok()
  )
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await recorded
  await page.reload()
  await expect(heading(page, 'Bienvenue dans Calepin Notes')).toBeVisible()
}

/** Goes through the assistant with the product structure and the example, without the tour. */
async function finishWithProduct(page: Page, labels: { next: string; finish: string }): Promise<void> {
  const step = wizard(page).getByRole('button', { name: labels.next, exact: true })
  await step.click()
  await page.getByTestId('structure-product').getByRole('checkbox').check()
  await step.click()
  await step.click()
  await step.click()
  await wizard(page).getByRole('button', { name: labels.finish }).click()
  await expect(wizard(page)).toBeHidden()
}

const english = { next: 'Next', finish: 'Finish without the tour' }
const french = { next: 'Suivant', finish: 'Terminer sans la visite' }

/** Every notebook of the tree, all of them unfolded. */
async function expectNotebooks(page: Page, names: string[]): Promise<void> {
  const items = tree(page).getByRole('treeitem')
  const folded = tree(page).locator('[role="treeitem"][aria-expanded="false"]')
  await expect(items.first()).toBeVisible()
  await expect(async () => {
    if ((await folded.count()) > 0) {
      await folded.first().focus()
      await page.keyboard.press('ArrowRight')
    }
    await expect(items).toHaveCount(names.length, { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  for (const name of names) await expect(tree(page).getByText(name, { exact: true })).toBeVisible()
}

const productTree = ['Inbox', 'Product', 'Features', 'Bugs', 'Decisions', 'Release notes']

test('in French, the assistant creates French content; finishing again in English adds nothing', async ({
  page,
}) => {
  await enterAsNewAccount(page, 'onboarding-french')
  await reopenInFrench(page)
  expect(await violations(page)).toEqual([])

  await finishWithProduct(page, french)

  const frenchTree = ['Inbox', 'Produit', 'Fonctionnalités', 'Bugs', 'Décisions', 'Notes de version']
  await expectNotebooks(page, frenchTree)
  await page.getByRole('button', { name: /^Compte/ }).click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await page.keyboard.press('Escape')
  await sidebar(page).getByRole('link', { name: 'Help' }).click()
  await page.getByRole('button', { name: 'Relaunch the first-launch assistant' }).click()
  // Still picked: the choices last as long as the page.
  await finishWithProduct(page, english)

  await expectNotebooks(page, frenchTree)
  await page.reload()
  await expectNoAssistant(page)
  await expectNotebooks(page, frenchTree)
  await expect(page.getByTestId('note-list').getByRole('listitem')).toHaveCount(1)
})

test('offline, the agent step says so, lets go on, and comes back with the network', async ({
  page,
  context,
}) => {
  await enterAsNewAccount(page, 'onboarding-offline')
  await next(page).click()
  await next(page).click()
  const setUp = wizard(page).getByRole('button', { name: 'Set up your AI agent' })
  await expect(setUp).toBeVisible()

  await context.setOffline(true)

  await expect(wizard(page).getByTestId('agent-offline')).toBeVisible()
  await expect(setUp).toBeHidden()
  await next(page).click()
  await expect(heading(page, 'Plan with your agent')).toBeFocused()
  await wizard(page).getByRole('button', { name: 'Back' }).click()
  await context.setOffline(false)
  await setUp.click()
  await expect(wizard(page).getByTestId('agent-ready')).toBeVisible()
})

test('the agent step has the switch that cuts the access of the agents', async ({ page }) => {
  await enterAsNewAccount(page, 'onboarding-switch')
  await next(page).click()
  await next(page).click()
  const setUp = wizard(page).getByRole('button', { name: 'Set up your AI agent' })
  const access = wizard(page).getByRole('checkbox', { name: 'Let AI agents access my notes (MCP)' })
  await expect(access).toBeChecked()

  await access.click()
  await expect(wizard(page).getByTestId('mcp-access-off')).toBeVisible()
  await expect(setUp).toBeHidden()

  await access.click()
  await expect(setUp).toBeVisible()
})

test('two devices finishing offline, in two languages, end with one set of notebooks', async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(90_000)
  const email = await enterAsNewAccount(page, 'onboarding-two')
  const otherContext = await browser.newContext()
  const other = await otherContext.newPage()
  await signIn(other, email, { goto: true })
  await expect(heading(other, 'Welcome to Calepin Notes')).toBeVisible()
  await reopenInFrench(other)
  await expectPushed(page)
  await context.setOffline(true)
  await otherContext.setOffline(true)

  await finishWithProduct(page, english)
  await finishWithProduct(other, french)
  await expectNotebooks(page, productTree)

  // The language of the account is French since: a reconnected device follows it.
  await context.setOffline(false)
  await expect.poll(() => pendingChanges(page), { timeout: 30_000 }).toBe(0)
  await otherContext.setOffline(false)
  await expect.poll(() => pendingChanges(other), { timeout: 30_000 }).toBe(0)

  // The last one to sync names the set; both devices show the same.
  const frenchTree = ['Inbox', 'Produit', 'Fonctionnalités', 'Bugs', 'Décisions', 'Notes de version']
  await other.reload()
  await expectNotebooks(other, frenchTree)
  await page.reload()
  await expect(tree(page).getByText('Produit', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expectNotebooks(page, frenchTree)
  await otherContext.close()
})

test('on a tablet, the tour points at every control, inside the screen', async ({ page, browser }) => {
  const email = await enterAsNewAccount(page, 'onboarding-tablet')
  const tablet = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true })
  const screen = await tablet.newPage()
  await signIn(screen, email, { goto: true })
  await expect(heading(screen, 'Welcome to Calepin Notes')).toBeVisible()
  // Folded at first on a tablet: the tour unfolds it.
  await expect(screen.getByTestId('sidebar-column')).toBeHidden()
  for (let step = 0; step < 4; step++) await next(screen).tap()
  await wizard(screen).getByRole('button', { name: 'Start the tour' }).tap()

  const titles = ['New note', 'New notebook', 'Search', 'Statuses', 'Tags', 'Sync', 'AI agents', 'Settings']
  for (const [index, title] of titles.entries()) {
    await expect(tour(screen).getByRole('heading', { name: title })).toBeVisible()
    await expect(tour(screen)).toContainText(`${index + 1} of ${titles.length}`)
    await expect(tour(screen).getByTestId('popover-highlight')).toBeInViewport()
    await expect(tour(screen).getByTestId('tour-next')).toBeInViewport({ ratio: 1 })
    await tour(screen).getByTestId('tour-next').tap()
  }

  await expect(tour(screen)).toBeHidden()
  await tablet.close()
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
