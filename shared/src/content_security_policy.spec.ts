import { expect, test } from 'vitest'
import { anthropicBaseUrl, openAiCompatibleBaseUrls } from './assistant_providers.js'
import {
  assistantProviderOrigins,
  contentSecurityPolicy,
  parseCspOrigins,
  serializeContentSecurityPolicy,
} from './content_security_policy.js'
import { githubRawOrigin } from './helpers/github_permalink.js'

test('lists the origin of every remote provider offered by name, once', () => {
  const origins = assistantProviderOrigins()

  expect(origins).toContain(anthropicBaseUrl)
  expect(origins).toContain('https://api.openai.com')
  expect(origins).toContain('https://generativelanguage.googleapis.com')
  expect(new Set(origins).size).toBe(origins.length)
  expect(origins.every((origin) => origin.startsWith('https://'))).toBe(true)
})

test('covers every OpenAI-compatible provider, remote or on the device', () => {
  const connect = contentSecurityPolicy()['connect-src']
  const allowed = (url: string) =>
    connect.some((source) => {
      const prefix = source.endsWith(':*') ? source.slice(0, -1) : `${source}/`
      return url.startsWith(prefix)
    })

  const blocked = Object.values(openAiCompatibleBaseUrls).filter((url) => !allowed(url))

  expect(blocked).toEqual([])
})

test('lets the app call itself, GitHub raw files and local models', () => {
  const connect = contentSecurityPolicy()['connect-src']

  expect(connect.slice(0, 2)).toEqual(["'self'", githubRawOrigin])
  expect(connect).toContain('http://localhost:*')
  expect(connect).toContain('http://127.0.0.1:*')
  expect(connect).not.toContain('https:')
})

test('adds the extra origins to connect-src only', () => {
  const policy = contentSecurityPolicy({
    connectExtra: ['https://llm.example.test'],
  })

  expect(policy['connect-src'].at(-1)).toBe('https://llm.example.test')
  expect(policy['img-src']).not.toContain('https://llm.example.test')
})

test('keeps scripts to the app itself and blocks framing and plugins', () => {
  const policy = contentSecurityPolicy()

  expect(policy['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"])
  expect(policy['frame-ancestors']).toEqual(["'none'"])
  expect(policy['object-src']).toEqual(["'none'"])
  expect(policy['default-src']).toEqual(["'self'"])
})

test('parses a comma-separated list of origins', () => {
  expect(parseCspOrigins(' https://LLM.example.test , http://10.0.0.2:8080,http://[::1]:8000')).toEqual([
    'https://llm.example.test',
    'http://10.0.0.2:8080',
    'http://[::1]:8000',
  ])
  expect(parseCspOrigins(undefined)).toEqual([])
  expect(parseCspOrigins('  ')).toEqual([])
})

test.each([
  'llm.example.test',
  'https://llm.example.test/v1',
  'https://llm.example.test/',
  'ftp://files.example.test',
  'https://user:secret@llm.example.test',
  "'unsafe-inline'",
  'https://*.example.test',
  'https://llm.example.test?x=1',
])('refuses %s as an origin', (entry) => {
  expect(() => parseCspOrigins(entry)).toThrow(/origin/)
})

test('writes the header as Shield does', () => {
  const header = serializeContentSecurityPolicy({
    'default-src': ["'self'"],
    'img-src': ["'self'", 'data:'],
  })

  expect(header).toBe("default-src 'self';img-src 'self' data:")
})
