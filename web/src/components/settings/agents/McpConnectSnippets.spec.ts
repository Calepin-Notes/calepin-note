import { afterEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { testPlugins } from '@/test/components'
import McpConnectSnippets from './McpConnectSnippets.vue'

afterEach(() => vi.unstubAllEnvs())

function mountSnippets(secret = 'cpn_secret') {
  return mount(McpConnectSnippets, { props: { secret }, global: { plugins: testPlugins() } })
}

const snippet = (wrapper: ReturnType<typeof mountSnippets>) => wrapper.get('[data-testid="copyable-value"]').text()

test('offers Claude Code, Codex and the other agents, Claude Code first', () => {
  const wrapper = mountSnippets()

  const radios = wrapper.findAll('[data-testid="connect-target"] input')
  expect(radios.map((radio) => radio.attributes('value'))).toEqual(['claude_code', 'codex', 'json'])
  expect(snippet(wrapper)).toContain('claude mcp add --transport http')
})

test('shows the Codex commands with the token in an environment variable', async () => {
  const wrapper = mountSnippets()

  await wrapper.get('[data-testid="connect-target"] input[value="codex"]').setValue()

  expect(snippet(wrapper).split('\n')).toEqual([
    'export CALEPIN_NOTES_MCP_TOKEN="cpn_secret"',
    `codex mcp add calepin-notes --url ${window.location.origin}/mcp --bearer-token-env-var CALEPIN_NOTES_MCP_TOKEN`,
  ])
  expect(wrapper.text()).toContain('Codex commands')
  expect(wrapper.get('[data-testid="connect-hint"]').text()).toContain('shell profile')
  expect(wrapper.find('button[aria-label="Copy: Codex commands"]').exists()).toBe(true)
})

test('desktop: the Codex command points at the server, not at the app window', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  const wrapper = mountSnippets()

  await wrapper.get('[data-testid="connect-target"] input[value="codex"]').setValue()

  expect(snippet(wrapper)).toContain('--url https://notes.example.test/mcp ')
})

test('follows a new secret', async () => {
  const wrapper = mountSnippets('cpn_first')

  await wrapper.setProps({ secret: 'cpn_second' })

  expect(snippet(wrapper)).toContain('Bearer cpn_second')
})
