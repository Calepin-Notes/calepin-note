import { expect, test, type Page } from '@playwright/test'
import { signIn, signUp } from './session'

/**
 * The web app under its production Content-Security-Policy (issues #120,
 * #133): `vite preview` sets the policy AdonisJS sets in production, with
 * `CSP_CONNECT_EXTRA=https://llm.example.test` (playwright.config.ts).
 */
let email: string

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'csp')
  await page.close()
})

/** Every violation the page reports, kept on `window` from the first script on. */
async function recordViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { cspViolations: seen })
    document.addEventListener('securitypolicyviolation', (event) => {
      seen.push(`${event.effectiveDirective} ${event.blockedURI}`)
    })
  })
}

const violations = (page: Page) =>
  page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)

/** Whether a `fetch` from the page reaches the network (answered by `page.route`). */
const fetchReaches = (page: Page, url: string) =>
  page.evaluate(
    (target) =>
      fetch(target).then(
        () => true,
        () => false
      ),
    url
  )

const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const preview = (page: Page) => panel(page).getByTestId('note-preview')

test.beforeEach(async ({ page }) => {
  await recordViolations(page)
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

test('the app document is served with the policy', async ({ page }) => {
  const response = await page.goto('/')

  const policy = response?.headers()['content-security-policy'] ?? ''
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'")
  expect(policy).toContain("frame-ancestors 'none'")
  expect(policy).toContain('https://llm.example.test')
})

test('code, math, diagrams and a GitHub snippet render without any violation', async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: 'const a = 1\nconst b = 2\n',
    })
  )
  const sha = '0123456789abcdef0123456789abcdef01234567'

  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill('Under the policy')
  await content(page).click()
  await page.keyboard.insertText(
    '```ts\nconst answer = 42\n```\n\n$$\nE = mc^2\n$$\n\n```mermaid\ngraph TD\n  A --> B\n```\n\n' +
      `https://github.com/acme/tools/blob/${sha}/src/main.ts#L1-L2\n`
  )
  await page.keyboard.press('ControlOrMeta+e')

  await expect(preview(page).locator('.code-block code [class^="syntax-"]').first()).toBeVisible()
  await expect(preview(page).locator('.katex').first()).toBeVisible()
  await expect(preview(page).locator('.diagram-canvas svg')).toBeVisible()
  await expect(preview(page).locator('.github-snippet')).toContainText('const b = 2')
  expect(await violations(page)).toEqual([])
})

test('the AI providers are reachable, preset or allowed by the operator', async ({ page }) => {
  await page.route('https://api.anthropic.com/**', (route) =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
  )
  await page.route('https://llm.example.test/**', (route) =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
  )

  expect(await fetchReaches(page, 'https://api.anthropic.com/v1/models')).toBe(true)
  expect(await fetchReaches(page, 'https://llm.example.test/v1/models')).toBe(true)
  expect(await violations(page)).toEqual([])
})

test('a call to any other origin is blocked and reported', async ({ page }) => {
  let reached = false
  await page.route('https://elsewhere.example.test/**', (route) => {
    reached = true
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
  })

  const ok = await fetchReaches(page, 'https://elsewhere.example.test/collect')

  expect(ok).toBe(false)
  expect(reached).toBe(false)
  await expect.poll(() => violations(page)).toEqual(['connect-src https://elsewhere.example.test/collect'])
})
