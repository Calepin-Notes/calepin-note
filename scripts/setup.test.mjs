import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  nodeVersionSatisfies,
  parseGeneratedKey,
  readAppKey,
  requiredNodeMajor,
  writeAppKey,
} from './setup.mjs'

test('requiredNodeMajor reads the major from an engines range', () => {
  assert.equal(requiredNodeMajor('>=24'), 24)
  assert.equal(requiredNodeMajor('>=24.1.0'), 24)
})

test('requiredNodeMajor accepts any version when the range is missing', () => {
  assert.equal(requiredNodeMajor(undefined), 0)
})

test('nodeVersionSatisfies accepts the required major and newer ones', () => {
  assert.equal(nodeVersionSatisfies('v24.0.0', 24), true)
  assert.equal(nodeVersionSatisfies('26.3.1', 24), true)
})

test('nodeVersionSatisfies rejects an older major', () => {
  assert.equal(nodeVersionSatisfies('v22.23.5', 24), false)
})

test('nodeVersionSatisfies rejects an unreadable version', () => {
  assert.equal(nodeVersionSatisfies('unknown', 24), false)
})

test('readAppKey returns an empty string when the key is blank or absent', () => {
  assert.equal(readAppKey('PORT=3333\nAPP_KEY=\nHOST=localhost\n'), '')
  assert.equal(readAppKey('PORT=3333\n'), '')
})

test('readAppKey returns the value when the key is set', () => {
  assert.equal(readAppKey('PORT=3333\nAPP_KEY=abc123\n'), 'abc123')
})

test('readAppKey ignores keys that only end with APP_KEY', () => {
  assert.equal(readAppKey('OTHER_APP_KEY=nope\n'), '')
})

test('writeAppKey fills the blank key and keeps the other lines', () => {
  const content = '# App\nAPP_KEY=\nAPP_URL=http://localhost:5173\n'

  assert.equal(writeAppKey(content, 'k$1y'), '# App\nAPP_KEY=k$1y\nAPP_URL=http://localhost:5173\n')
})

test('writeAppKey appends the key when the line is missing', () => {
  assert.equal(writeAppKey('PORT=3333', 'key'), 'PORT=3333\nAPP_KEY=key\n')
  assert.equal(writeAppKey('', 'key'), 'APP_KEY=key\n')
})

test('parseGeneratedKey extracts the key from the ace output', () => {
  assert.equal(parseGeneratedKey('APP_KEY = s3cr3t-Key_value\n'), 's3cr3t-Key_value')
})

test('parseGeneratedKey returns an empty string for unexpected output', () => {
  assert.equal(parseGeneratedKey('command not found'), '')
})
