import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { tokensApi } from '@/api/tokens'
import { accountUser, signInAccount } from '@/test/account'
import { testPlugins } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { onboardingRouter } from '@/test/onboarding'
import { useAgentsStore } from '@/stores/agents'
import { useLibraryStore } from '@/stores/library'
import { useOnboardingStore } from '@/stores/onboarding'
import StepAgent from './StepAgent.vue'

vi.mock('@/api/realtime', () => ({ connectRealtime: vi.fn(() => ({ close: vi.fn() })) }))

const created = {
  token: {
    id: 7,
    name: 'My first agent',
    ability: 'read_write' as const,
    created_at: '',
    last_used_at: null,
  },
  secret: 'cpn_secret',
}
const mounted: VueWrapper[] = []

beforeEach(async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([])
  await startTestLibrary()
})
afterEach(async () => {
  mounted.splice(0).map((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await useLibraryStore().stop()
})

async function mountStep() {
  const wrapper = mount(StepAgent, { global: { plugins: [...testPlugins(), await onboardingRouter()] } })
  mounted.push(wrapper)
  return wrapper
}

const setUp = (wrapper: VueWrapper) => wrapper.get('[data-testid="agent-set-up"]')

test('explains the MCP server, with a link to the guide', async () => {
  const wrapper = await mountStep()

  expect(wrapper.text()).toContain('Calepin Notes has an MCP server')
  expect(wrapper.get('[data-testid="guide-link"]').text()).toBe('Learn more')
  expect(setUp(wrapper).text()).toBe('Set up your AI agent')
})

test('creates the token and shows the ready-to-paste command, with a copy button', async () => {
  const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const wrapper = await mountStep()

  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(create).toHaveBeenCalledWith({ name: 'My first agent', ability: 'read_write' })
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toBe(
    `claude mcp add --transport http calepin-notes ${window.location.origin}/mcp --header "Authorization: Bearer cpn_secret"`
  )
  expect(wrapper.find('button[aria-label="Copy: Claude Code command"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="agent-set-up"]').exists()).toBe(false)
  expect(wrapper.get('[data-testid="agent-connection"]').text()).toBe(
    'Waiting for the first call of your agent…'
  )
})

test('offers the Codex commands too, with the same token', async () => {
  vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const wrapper = await mountStep()
  await setUp(wrapper).trigger('click')
  await flushPromises()

  await wrapper.get('[data-testid="connect-target"] input[value="codex"]').setValue()

  expect(wrapper.get('[data-testid="copyable-value"]').text()).toContain(
    'export CALEPIN_NOTES_MCP_TOKEN="cpn_secret"'
  )
  expect(wrapper.text()).toContain('The token is shown this one time only')
})

test('desktop: the command points at the server, not at the app window', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const wrapper = await mountStep()

  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(wrapper.get('[data-testid="copyable-value"]').text()).toContain('https://notes.example.test/mcp')
})

test('coming back to the step shows the same token, without creating another', async () => {
  const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const first = await mountStep()
  await setUp(first).trigger('click')
  await flushPromises()
  first.unmount()

  const again = await mountStep()

  expect(again.get('[data-testid="copyable-value"]').text()).toContain('cpn_secret')
  expect(create).toHaveBeenCalledOnce()
})

test('once the token is there, points to the rule that gives each project its notebook', async () => {
  vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const wrapper = await mountStep()
  expect(wrapper.find('[data-testid="agent-rules-hint"]').exists()).toBe(false)

  await setUp(wrapper).trigger('click')
  await flushPromises()

  const hint = wrapper.get('[data-testid="agent-rules-hint"]')
  expect(hint.text()).toContain('Settings › AI and agents')
  expect(hint.get('a').text()).toBe('Read the guide')
  expect(hint.get('a').attributes('href')).toBe('/help#guide-context')
})

test('says the agent is connected at its first call', async () => {
  vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  const wrapper = await mountStep()
  await setUp(wrapper).trigger('click')
  await flushPromises()

  useAgentsStore().receive({
    type: 'agent_activity',
    action: 'read',
    note_id: null,
    token_name: 'My first agent',
  })
  await flushPromises()

  const status = wrapper.get('[data-testid="agent-connection"]')
  expect(status.text()).toBe('Your agent is connected.')
  expect(status.attributes('role')).toBe('status')
})

test('offline, the step is unavailable instead of failing, and comes back with the network', async () => {
  const create = vi.spyOn(tokensApi, 'create')
  const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const wrapper = await mountStep()

  expect(wrapper.get('[data-testid="agent-offline"]').text()).toContain('needs a connection')
  expect(wrapper.find('[data-testid="agent-set-up"]').exists()).toBe(false)
  expect(create).not.toHaveBeenCalled()

  onLine.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await flushPromises()

  expect(setUp(wrapper).text()).toBe('Set up your AI agent')
})

test('a failed creation shows an error and can be tried again', async () => {
  const create = vi.spyOn(tokensApi, 'create').mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const wrapper = await mountStep()

  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('could not be created')
  expect(setUp(wrapper).text()).toBe('Try again')

  create.mockResolvedValue(created)
  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(wrapper.find('[data-testid="agent-ready"]').exists()).toBe(true)
})

test('a token of that name already on the account points to the settings', async () => {
  vi.spyOn(tokensApi, 'create').mockRejectedValue(new ApiError(409, 'E_TOKEN_NAME_TAKEN'))
  const wrapper = await mountStep()

  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(wrapper.get('[data-testid="agent-exists"]').text()).toContain('“My first agent” already exists')
  expect(useOnboardingStore().agentToken).toBeNull()
})

// Regression (issue #142): a relaunch in another language created a second token.
test('a token of an earlier run in another language is found, under its own name', async () => {
  vi.mocked(tokensApi.list).mockResolvedValue([{ ...created.token, name: 'Mon premier agent' }])
  const create = vi.spyOn(tokensApi, 'create')
  const wrapper = await mountStep()

  await setUp(wrapper).trigger('click')
  await flushPromises()

  expect(wrapper.get('[data-testid="agent-exists"]').text()).toContain('“Mon premier agent” already exists')
  expect(create).not.toHaveBeenCalled()
})

test('with the access of the agents cut, only the switch is left; back on, the token is still there', async () => {
  vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
  await signInAccount()
  vi.spyOn(accountApi, 'update').mockImplementation((input) =>
    Promise.resolve({ ...accountUser, mcpEnabled: input.mcpEnabled === true })
  )
  const wrapper = await mountStep()
  await setUp(wrapper).trigger('click')
  await flushPromises()
  const access = wrapper.get('[data-testid="mcp-access"] input')

  await access.setValue(false)
  await flushPromises()
  expect(wrapper.find('[data-testid="agent-ready"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="agent-set-up"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="mcp-access-off"]').exists()).toBe(true)

  await access.setValue(true)
  await flushPromises()
  expect(wrapper.get('[data-testid="copyable-value"]').text()).toContain('Bearer cpn_secret')
})
