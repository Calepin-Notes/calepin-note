import { test } from '@japa/runner'
import { isAllowedMcpOrigin, toHeaders } from '#helpers/mcp_request'

test.group('helpers / mcp_request', () => {
  test('lets requests without an Origin through (MCP clients)', ({ assert }) => {
    assert.isTrue(isAllowedMcpOrigin(undefined, 'notes.example.test'))
    assert.isTrue(isAllowedMcpOrigin('', 'notes.example.test'))
  })

  test('accepts a page of the same site', ({ assert }) => {
    assert.isTrue(isAllowedMcpOrigin('https://notes.example.test', 'notes.example.test'))
  })

  test('refuses another site and malformed origins', ({ assert }) => {
    assert.isFalse(isAllowedMcpOrigin('https://evil.example', 'notes.example.test'))
    assert.isFalse(isAllowedMcpOrigin('null', 'notes.example.test'))
    assert.isFalse(isAllowedMcpOrigin('https://notes.example.test', undefined))
  })

  test('converts Node headers, joining repeated ones', ({ assert }) => {
    const headers = toHeaders({
      accept: ['application/json', 'text/event-stream'],
      skipped: undefined,
      host: 'a',
    })

    assert.equal(headers.get('accept'), 'application/json, text/event-stream')
    assert.equal(headers.get('host'), 'a')
    assert.isNull(headers.get('skipped'))
  })
})
