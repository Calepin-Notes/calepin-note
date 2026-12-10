import { expect, test } from 'vitest'
import { brand } from './brand.js'
import {
  isTokenAbility,
  mcpConnectCommand,
  mcpConnectConfig,
  mcpConnectSnippets,
  mcpConnectTargets,
  mcpPath,
  mcpServerUrl,
  tokenAbilities,
  userChannel,
} from './agents.js'

test('isTokenAbility accepts the token abilities only', () => {
  expect(tokenAbilities.every((ability) => isTokenAbility(ability))).toBe(true)
  expect(isTokenAbility('admin')).toBe(false)
  expect(isTokenAbility(undefined)).toBe(false)
})

test('builds the Claude Code connection command with the token header', () => {
  const command = mcpConnectCommand({ origin: 'https://notes.example.test/', secret: 'cpn_abc' })

  expect(command).toBe(
    `claude mcp add --transport http ${brand.slug} https://notes.example.test${mcpPath} --header "Authorization: Bearer cpn_abc"`
  )
})

test('builds the MCP address without a doubled slash', () => {
  expect(mcpServerUrl('https://notes.example.test//')).toBe(`https://notes.example.test${mcpPath}`)
  expect(mcpServerUrl('http://localhost:3333')).toBe(`http://localhost:3333${mcpPath}`)
})

test('builds a JSON configuration with the server address and the token header', () => {
  const config = mcpConnectConfig({ origin: 'https://notes.example.test/', secret: 'cpn_abc' })

  expect(JSON.parse(config)).toEqual({
    mcpServers: {
      [brand.slug]: {
        type: 'http',
        url: `https://notes.example.test${mcpPath}`,
        headers: { Authorization: 'Bearer cpn_abc' },
      },
    },
  })
  expect(config).toContain('\n  ')
})

test('offers one snippet per connection target', () => {
  const input = { origin: 'https://notes.example.test', secret: 'cpn_abc' }

  const snippets = mcpConnectSnippets(input)

  expect(Object.keys(snippets)).toEqual([...mcpConnectTargets])
  expect(snippets.claude_code).toBe(mcpConnectCommand(input))
  expect(snippets.json).toBe(mcpConnectConfig(input))
})

test('names the user channel after the user id', () => {
  expect(userChannel('0190a4b2-0000-7000-8000-000000000001')).toBe(
    'users/0190a4b2-0000-7000-8000-000000000001'
  )
})
