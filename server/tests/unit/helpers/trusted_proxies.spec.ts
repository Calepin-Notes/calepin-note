import { test } from '@japa/runner'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig } from '@adonisjs/core/http'
import { RequestFactory } from '@adonisjs/core/factories/http'
import { defaultTrustedProxies, parseTrustedProxies } from '#helpers/trusted_proxies'

/** `request.ip()` for a connection from `peer` carrying `forwardedFor`. */
function clientIp(trusted: string[], peer: string, forwardedFor: string): string {
  const req = {
    headers: { 'x-forwarded-for': forwardedFor },
    socket: { remoteAddress: peer },
    connection: { remoteAddress: peer },
    method: 'GET',
    url: '/',
  } as unknown as IncomingMessage
  const request = new RequestFactory()
    .merge({ req, res: {} as ServerResponse, config: defineConfig({ trustProxy: trusted }) })
    .create()
  return request.ip()
}

test.group('trusted proxies', () => {
  test('trusts the machine and the private networks when the variable is unset', ({ assert }) => {
    assert.deepEqual(parseTrustedProxies(undefined), [...defaultTrustedProxies])
    assert.deepEqual(parseTrustedProxies(' , '), [...defaultTrustedProxies])
  })

  test('reads a comma-separated list of addresses and ranges', ({ assert }) => {
    assert.deepEqual(parseTrustedProxies(' 172.18.0.0/16 , 10.0.0.2,'), [
      '172.18.0.0/16',
      '10.0.0.2',
    ])
  })

  test('reads the client address forwarded by a trusted proxy', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies(undefined), '172.18.0.5', '203.0.113.7')

    assert.equal(ip, '203.0.113.7')
  })

  test('ignores the forwarded address sent by an untrusted peer', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies(undefined), '198.51.100.9', '203.0.113.7')

    assert.equal(ip, '198.51.100.9')
  })

  test('ignores a forwarded address when only another proxy is trusted', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies('10.0.0.2'), '172.18.0.5', '203.0.113.7')

    assert.equal(ip, '172.18.0.5')
  })
})
