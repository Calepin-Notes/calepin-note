import { expect, test } from 'vitest'
import { brand } from './brand.js'
import {
  isTokenAbility,
  mcpConnectCommand,
  mcpPath,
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

test('names the user channel after the user id', () => {
  expect(userChannel('0190a4b2-0000-7000-8000-000000000001')).toBe(
    'users/0190a4b2-0000-7000-8000-000000000001'
  )
})
