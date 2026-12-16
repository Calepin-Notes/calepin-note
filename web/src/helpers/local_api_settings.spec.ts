import { expect, test } from 'vitest'
import {
  defaultLocalApiPort,
  defaultLocalApiSettings,
  isLocalApiPort,
  localApiAddress,
  localApiExample,
  parseLocalApiPort,
  parseLocalApiSettings,
} from './local_api_settings'

test('the server is off by default', () => {
  expect(defaultLocalApiSettings).toEqual({ enabled: false, port: defaultLocalApiPort })
})

test('accepts unprivileged ports only', () => {
  expect(isLocalApiPort(1024)).toBe(true)
  expect(isLocalApiPort(65535)).toBe(true)
  expect(isLocalApiPort(80)).toBe(false)
  expect(isLocalApiPort(65536)).toBe(false)
  expect(isLocalApiPort(4000.5)).toBe(false)
  expect(isLocalApiPort('4000')).toBe(false)
})

test('parses a typed port', () => {
  expect(parseLocalApiPort(' 4000 ')).toBe(4000)
})

test('refuses a typed value that is not a port', () => {
  expect(parseLocalApiPort('')).toBeNull()
  expect(parseLocalApiPort('80')).toBeNull()
  expect(parseLocalApiPort('4e3')).toBeNull()
  expect(parseLocalApiPort('-4000')).toBeNull()
  expect(parseLocalApiPort('123456')).toBeNull()
})

test('reads stored settings', () => {
  expect(parseLocalApiSettings('{"enabled":true,"port":5000}')).toEqual({ enabled: true, port: 5000 })
})

test('falls back to the defaults for missing or broken settings', () => {
  expect(parseLocalApiSettings(null)).toEqual(defaultLocalApiSettings)
  expect(parseLocalApiSettings('not json')).toEqual(defaultLocalApiSettings)
  expect(parseLocalApiSettings('{"enabled":"yes","port":22}')).toEqual(defaultLocalApiSettings)
})

test('gives the loopback address of the server', () => {
  expect(localApiAddress(4000)).toBe('http://127.0.0.1:4000')
})

test('gives a first request with the token', () => {
  expect(localApiExample(4000, 'abc')).toBe(
    'curl -H "Authorization: Bearer abc" http://127.0.0.1:4000/v1/notes'
  )
})
