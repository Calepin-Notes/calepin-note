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
  test('trusts only the machine itself when the variable is unset', ({ assert }) => {
    assert.deepEqual(parseTrustedProxies(undefined), ['loopback'])
    assert.deepEqual(parseTrustedProxies(' , '), [...defaultTrustedProxies])
  })

  test('reads a comma-separated list of addresses and ranges', ({ assert }) => {
    assert.deepEqual(parseTrustedProxies(' 172.30.0.0/24 , 10.0.0.2,'), [
      '172.30.0.0/24',
      '10.0.0.2',
    ])
  })

  test('reads the client address forwarded by a local proxy by default', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies(undefined), '127.0.0.1', '203.0.113.7')

    assert.equal(ip, '203.0.113.7')
  })

  test('ignores the address forwarded by another private peer by default', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies(undefined), '172.30.0.5', '203.0.113.7')

    assert.equal(ip, '172.30.0.5')
  })

  test('reads the client address forwarded from the trusted Docker network', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies('172.30.0.0/24'), '172.30.0.5', '203.0.113.7')

    assert.equal(ip, '203.0.113.7')
  })

  test('ignores the forwarded address sent by a peer outside the trusted range', ({ assert }) => {
    const ip = clientIp(parseTrustedProxies('172.30.0.0/24'), '172.18.0.5', '203.0.113.7')

    assert.equal(ip, '172.18.0.5')
  })
})
