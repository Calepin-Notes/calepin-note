import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import type { AccessTokenSummary } from '@calepin/shared'
import { tokensApi } from '@/api/tokens'
import { ApiError } from '@/api/errors'
import { accountUser, signInAccount } from '@/test/account'
import { dialogButton, mountWithStores } from '@/test/components'
import AgentsSection from './AgentsSection.vue'

const token = (id: number, overrides: Partial<AccessTokenSummary> = {}): AccessTokenSummary => ({
  id,
  name: `agent ${id}`,
  ability: 'read_write',
  created_at: '2026-12-01T10:00:00.000Z',
  last_used_at: null,
  ...overrides,
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})
afterEach(() => vi.unstubAllGlobals())

async function mountSection() {
  const wrapper = mountWithStores(AgentsSection)
  await flushPromises()
  return wrapper
}

test('says when no agent can reach the notes', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])

  const wrapper = await mountSection()

  expect(wrapper.text()).toContain('No token yet')
})

test('lists the tokens with their access and last use', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([
    token(2, { name: 'laptop', ability: 'read', last_used_at: '2026-12-08T09:00:00.000Z' }),
    token(1, { name: 'server' }),
  ])

  const wrapper = await mountSection()

  const rows = wrapper.findAll('[data-testid="token-row"]').map((row) => row.text())
  expect(rows[0]).toContain('laptop')
  expect(rows[0]).toContain('Read only')
  expect(rows[0]).toContain('last used')
  expect(rows[1]).toContain('Read and write')
  expect(rows[1]).toContain('never used')
})

test('shows a load failure with a retry', async () => {
  const list = vi.spyOn(tokensApi, 'list').mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  list.mockResolvedValueOnce([token(1)])
  const wrapper = await mountSection()
  expect(wrapper.text()).toContain('cannot be loaded')

  const retry = wrapper.findAll('button').find((button) => button.text() === 'Try again')
  await retry?.trigger('click')
  await flushPromises()

  expect(wrapper.findAll('[data-testid="token-row"]')).toHaveLength(1)
})

test('creates a token and shows its secret and the Claude Code command once', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  const create = vi
    .spyOn(tokensApi, 'create')
    .mockResolvedValue({ token: token(3, { name: 'cli' }), secret: 'cpn_secret' })
  const wrapper = await mountSection()

  const open = wrapper.findAll('button').find((button) => button.text() === 'New token')
  await open?.trigger('click')
  await wrapper.get('dialog input').setValue('  cli ')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  expect(create).toHaveBeenCalledWith({ name: 'cli', ability: 'read_write' })
  const values = wrapper.findAll('[data-testid="copyable-value"]').map((value) => value.text())
  expect(values[0]).toBe('cpn_secret')
  expect(values[1]).toContain('claude mcp add --transport http')
  expect(values[1]).toContain('Authorization: Bearer cpn_secret')
  expect(wrapper.findAll('[data-testid="token-row"]')).toHaveLength(1)

  await dialogButton(wrapper, 'Done').trigger('click')
  await open?.trigger('click')
  expect(wrapper.text()).not.toContain('cpn_secret')
})

test('switches between the Claude Code command and the JSON configuration', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(3, { name: 'cli' }), secret: 'cpn_secret' })
  const wrapper = await mountSection()
  const open = wrapper.findAll('button').find((button) => button.text() === 'New token')
  await open?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  await wrapper.get('[data-testid="connect-target"] input[value="json"]').setValue()

  const snippet = wrapper.findAll('[data-testid="copyable-value"]')[1]?.text() ?? ''
  expect(JSON.parse(snippet).mcpServers['calepin-notes']).toEqual({
    type: 'http',
    url: `${window.location.origin}/mcp`,
    headers: { Authorization: 'Bearer cpn_secret' },
  })
  expect(wrapper.get('[data-testid="token-created"]').text()).toContain('JSON configuration')
  expect(wrapper.get('[data-testid="connect-hint"]').text()).toContain('configuration file')
})

test('shows the Codex commands with the new token', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(3, { name: 'cli' }), secret: 'cpn_secret' })
  const wrapper = await mountSection()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'New token')
    ?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  await wrapper.get('[data-testid="connect-target"] input[value="codex"]').setValue()

  const snippet = wrapper.findAll('[data-testid="copyable-value"]')[1]?.text() ?? ''
  expect(snippet).toContain('export CALEPIN_NOTES_MCP_TOKEN="cpn_secret"')
  expect(snippet).toContain('codex mcp add calepin-notes --url')
})

test('points the agent at the server, not at the app, in the desktop app', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(3, { name: 'cli' }), secret: 'cpn_secret' })
  const wrapper = await mountSection()
  const open = wrapper.findAll('button').find((button) => button.text() === 'New token')
  await open?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  await wrapper.get('[data-testid="connect-target"] input[value="json"]').setValue()

  const snippet = wrapper.findAll('[data-testid="copyable-value"]')[1]?.text() ?? ''
  expect(JSON.parse(snippet).mcpServers['calepin-notes'].url).toBe('https://notes.example.test/mcp')
  vi.unstubAllEnvs()
})

test('offers the Claude Code command again on the next token', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(3, { name: 'cli' }), secret: 'cpn_secret' })
  const wrapper = await mountSection()
  const open = wrapper.findAll('button').find((button) => button.text() === 'New token')
  await open?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()
  await wrapper.get('[data-testid="connect-target"] input[value="json"]').setValue()

  await dialogButton(wrapper, 'Done').trigger('click')
  await open?.trigger('click')
  await wrapper.get('dialog input').setValue('other')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  expect(wrapper.findAll('[data-testid="copyable-value"]')[1]?.text()).toContain('claude mcp add')
})

test('shows why a creation was refused', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1, { name: 'cli' })])
  vi.spyOn(tokensApi, 'create').mockRejectedValue(new ApiError(409, 'E_TOKEN_NAME_TAKEN'))
  const wrapper = await mountSection()

  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'New token')
    ?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('You already have a token with this name.')
})

test('revokes a token after confirmation', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1, { name: 'old agent' })])
  const revoke = vi.spyOn(tokensApi, 'revoke').mockResolvedValue()
  const wrapper = await mountSection()

  await wrapper.get('button[aria-label="Revoke old agent"]').trigger('click')
  await dialogButton(wrapper, 'Revoke').trigger('click')
  await flushPromises()

  expect(revoke).toHaveBeenCalledWith(1)
  expect(wrapper.findAll('[data-testid="token-row"]')).toHaveLength(0)
})

test('copies the secret', async () => {
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(3), secret: 'cpn_secret' })
  const wrapper = await mountSection()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'New token')
    ?.trigger('click')
  await wrapper.get('dialog input').setValue('cli')
  await dialogButton(wrapper, 'Create').trigger('click')
  await flushPromises()

  await wrapper.get('button[aria-label="Copy: Token"]').trigger('click')

  expect(writeText).toHaveBeenCalledWith('cpn_secret')
})

test('has the switch of the access above the tokens, which stay listed when it is off', async () => {
  await signInAccount({ ...accountUser, mcpEnabled: false })
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1)])

  const wrapper = await mountSection()

  expect(wrapper.get<HTMLInputElement>('[data-testid="mcp-access"] input').element.checked).toBe(false)
  expect(wrapper.find('[data-testid="mcp-access-off"]').exists()).toBe(true)
  expect(wrapper.findAll('[data-testid="token-row"]')).toHaveLength(1)
})
