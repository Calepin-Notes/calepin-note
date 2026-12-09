import { test } from '@japa/runner'
import { recordedAction } from '#helpers/agent_calls'

test.group('helpers / agent_calls', () => {
  test('keeps the action of a call that wrote or did not say', ({ assert }) => {
    assert.equal(recordedAction('trash', true), 'trash')
    assert.equal(recordedAction('write', undefined), 'write')
  })

  test('records a writing call that changed nothing as a read', ({ assert }) => {
    assert.equal(recordedAction('trash', false), 'read')
  })
})
