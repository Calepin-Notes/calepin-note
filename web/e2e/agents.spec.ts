import { expect, test, type Page } from '@playwright/test'
import { signUp } from './session'
import { openSettingsTab } from './settings'
import { expectPushed } from './synced'

/**
 * AI agents (SPEC §8.7, §10): a token created in the settings, used by a
 * real MCP call (Streamable HTTP, JSON-RPC) through the dev server proxy's
 * backend, and what the user then sees.
 */
const apiOrigin = process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333'

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sidebar' })
const noteList = (page: Page) => page.getByTestId('note-list')

/** JSON-RPC message of an MCP answer (plain JSON or one SSE event). */
function rpcMessage(text: string): { result?: { content: Array<{ text: string }>; isError?: boolean } } {
  const data = text.trim().startsWith('{') ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? '{}')
  return JSON.parse(data)
}

/** Calls an MCP tool as an agent would, with the bearer token. */
async function callTool(secret: string, name: string, args: Record<string, unknown>) {
  const response = await fetch(`${apiOrigin}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2025-06-18',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  })
  return { status: response.status, message: rpcMessage(await response.text()) }
}

/** Creates a token in the settings and returns its secret, shown once. */
async function createToken(page: Page, name: string): Promise<string> {
  await openSettingsTab(page, 'AI and agents')
  const section = page.getByTestId('agents-section')
  await expect(section).toContainText('No token yet')
  await section.getByRole('button', { name: 'New token' }).click()
  const dialog = page.getByRole('dialog', { name: 'New agent token' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  const values = dialog.getByTestId('copyable-value')
  const secret = (await values.first().textContent())?.trim() ?? ''
  expect(secret).toMatch(/^cpn_/)
  await expect(values.nth(1)).toContainText(`claude mcp add --transport http`)
  await expect(values.nth(1)).toContainText(`Authorization: Bearer ${secret}`)
  // Codex reads the same token from an environment variable.
  await dialog.getByText('Codex', { exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Codex' })).toBeChecked()
  await expect(values.nth(1)).toContainText(`MCP_TOKEN="${secret}"`)
  await expect(values.nth(1)).toContainText('codex mcp add')
  // The other agents get a JSON configuration with the same address and token.
  await dialog.getByText('Other agents', { exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Other agents' })).toBeChecked()
  await expect(dialog.getByText('JSON configuration')).toBeVisible()
  await expect(values.nth(1)).toContainText('"mcpServers"')
  await expect(values.nth(1)).toContainText(`"Authorization": "Bearer ${secret}"`)
  await dialog.getByText('Claude Code', { exact: true }).click()
  await expect(values.nth(1)).toContainText(`claude mcp add --transport http`)
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(section.getByTestId('token-row')).toContainText(name)
  return secret
}

test('an agent writes a note: it shows up unread with its activity, then is read', async ({ page }) => {
  await signUp(page, 'agents')
  const secret = await createToken(page, 'e2e agent')
  await page.getByRole('link', { name: 'Back to notes' }).click()
  // The default notebook, created on this device, must be on the server.
  await expectPushed(page)

  const created = await callTool(secret, 'create_note', { title: 'Agent plan', body: '# Steps' })
  expect(created.status).toBe(200)
  expect(created.message.result?.isError, created.message.result?.content[0]?.text).toBeFalsy()

  // The SSE signal pulls at once; the 30 s periodic pull is the fallback.
  const item = noteList(page).getByTestId('note-item').filter({ hasText: 'Agent plan' })
  await expect(item).toBeVisible({ timeout: 35_000 })
  await expect(item.getByTestId('note-agent-unread')).toHaveText('Written by an agent')
  await expect(sidebar(page).getByTestId('agent-activity')).toContainText('e2e agent wrote Agent plan')
  await expect(sidebar(page).getByTestId('agent-list')).toContainText('e2e agent')

  await item.getByRole('button', { name: /Agent plan/ }).click()
  await expect(item.getByTestId('note-agent-unread')).toBeHidden()
  await expectPushed(page)

  await page.reload()
  const reloaded = noteList(page).getByTestId('note-item').filter({ hasText: 'Agent plan' })
  await expect(reloaded).toBeVisible()
  await expect(reloaded.getByTestId('note-agent-unread')).toBeHidden()
  await expect(sidebar(page).getByTestId('agent-activity')).toContainText('e2e agent wrote Agent plan')
})

test('the rule of a project names its notebook; an agent files a note there and finds it again', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signUp(page, 'agents-rules')
  await sidebar(page).getByRole('button', { name: 'New notebook' }).click()
  const dialog = page.getByRole('dialog', { name: 'New notebook' })
  await dialog.getByLabel('Name').fill('My website')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
  // The notebook must be on the server before an agent names it.
  await expect(page.getByTestId('notebook-tree').getByText('My website')).toBeVisible()
  await expectPushed(page)
  const secret = await createToken(page, 'context agent')

  // The rule to paste into CLAUDE.md / AGENTS.md, for the notebook picked, with its id.
  const rules = page.getByTestId('agent-rules-section')
  const notebook = rules.getByLabel('Notebook of the project')
  const rule = rules.getByTestId('copyable-value')
  await expect(rule).toContainText('- Notebook of this project: "Inbox", id')
  await notebook.selectOption({ label: 'My website' })
  await expect(rule).toContainText('- Notebook of this project: "My website", id')
  const notebookId = await notebook.inputValue()
  expect(notebookId).toMatch(/^[0-9a-f-]{36}$/)
  await expect(rule).toContainText(`\`${notebookId}\``)
  await rules.getByRole('button', { name: 'Copy: Rule for the agent' }).click()
  await expect(page.getByTestId('copy-notice')).toHaveText('Rule copied')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('## Project notes in')
  expect(copied).not.toContain(secret)
  await expect(rules.getByRole('link', { name: 'Read the guide' })).toHaveAttribute(
    'href',
    '/help#guide-context'
  )

  // The same rule in French.
  await rules.getByLabel('Language of the rule').selectOption({ label: 'Français' })
  await expect(rule).toContainText('- Carnet de ce projet : "My website", identifiant')

  // Full reload: the notebooks come from the local database, the choice is remembered.
  await page.reload()
  await expect(notebook.locator('option')).toHaveText(['Inbox', 'My website'])
  await expect(notebook).toHaveValue(notebookId)
  await expect(rule).toContainText(`- Carnet de ce projet : "My website", identifiant \`${notebookId}\``)

  // What the rule asks of the agent works with that id: file a decision, find it again.
  const created = await callTool(secret, 'create_note', {
    title: 'Decision: hosting',
    body: 'Static hosting, no server.',
    notebook: notebookId,
    tags: ['decision'],
  })
  expect(created.message.result?.isError, created.message.result?.content[0]?.text).toBeFalsy()
  const found = await callTool(secret, 'search_notes', {
    query: 'hosting',
    notebook: notebookId,
    tag: 'decision',
  })
  expect(found.message.result?.content[0]?.text).toContain('Decision: hosting')
  const elsewhere = await callTool(secret, 'search_notes', { query: 'hosting', notebook: 'Inbox' })
  expect(elsewhere.message.result?.content[0]?.text).not.toContain('Decision: hosting')
})

test('copies the id of a note for an agent', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signUp(page, 'agents-copy')
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await page.getByTestId('note-panel').getByRole('textbox', { name: 'Title' }).fill('Share me')

  await page.getByTestId('note-panel').getByRole('button', { name: 'Note actions' }).click()
  await page.getByRole('menuitem', { name: 'Copy ID' }).click()

  await expect(page.getByTestId('copy-notice')).toHaveText('ID copied')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/^[0-9a-f-]{36}$/)
})

test('a revoked token stops working at once', async ({ page }) => {
  await signUp(page, 'agents-revoke')
  const secret = await createToken(page, 'short-lived')
  expect((await callTool(secret, 'list_tags', {})).status).toBe(200)

  const section = page.getByTestId('agents-section')
  await section.getByRole('button', { name: 'Revoke short-lived' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click()
  await expect(section).toContainText('No token yet')
  await page.reload()
  await expect(page.getByTestId('agents-section')).toContainText('No token yet')

  expect((await callTool(secret, 'list_tags', {})).status).toBe(401)
})

test('the access of the agents is cut, survives a reload, then works again with the same token', async ({
  page,
}) => {
  await signUp(page, 'agents-switch')
  const secret = await createToken(page, 'switch agent')
  const access = page.getByRole('checkbox', { name: 'Let AI agents access my notes (MCP)' })
  await expect(access).toBeChecked()
  expect((await callTool(secret, 'list_notebooks', {})).status).toBe(200)

  await access.click()
  await expect(page.getByTestId('mcp-access-off')).toBeVisible()
  await expect(access).not.toBeChecked()
  expect((await callTool(secret, 'list_notebooks', {})).status).toBe(403)

  await page.reload()
  await expect(access).not.toBeChecked()
  await expect(page.getByTestId('agents-section').getByTestId('token-row')).toContainText('switch agent')
  await page.getByRole('link', { name: 'Back to notes' }).click()
  const notice = sidebar(page).getByTestId('agent-access-off')
  await expect(notice).toContainText('MCP access is off')
  await expect(sidebar(page).getByTestId('agent-list')).toContainText('switch agent')

  await notice.getByRole('link', { name: 'Open the settings' }).click()
  await access.click()
  await expect(page.getByTestId('mcp-access-off')).toBeHidden()
  expect((await callTool(secret, 'list_notebooks', {})).status).toBe(200)
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await expect(sidebar(page).getByTestId('agent-count')).toHaveText('1 agent connected')
})
