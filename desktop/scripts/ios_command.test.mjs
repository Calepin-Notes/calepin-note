import assert from 'node:assert/strict'
import { test } from 'node:test'
import { USAGE, iosCommand } from './ios_command.mjs'

test('runs the app with its own pages on the named device', () => {
  assert.deepEqual(iosCommand('run', ['iPhone 16e'], 'darwin'), {
    dev: false,
    args: ['ios', 'run', '--no-watch', 'iPhone 16e'],
  })
})

test('takes the pages from the dev server in development only', () => {
  assert.equal(iosCommand('dev', [], 'darwin').dev, true)
  assert.equal(iosCommand('open', [], 'darwin').dev, false)
  assert.ok(iosCommand('open', [], 'darwin').args.includes('--open'))
})

test('refuses an unknown or missing action', () => {
  assert.deepEqual(iosCommand(undefined, [], 'darwin'), { error: USAGE })
  assert.deepEqual(iosCommand('toString', [], 'darwin'), { error: USAGE })
})

test('says that another system than macOS cannot build it', () => {
  assert.match(iosCommand('run', [], 'linux').error, /Mac/)
})
