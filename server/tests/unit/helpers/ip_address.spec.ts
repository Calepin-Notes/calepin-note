import { test } from '@japa/runner'
import { ipv4First, isPublicAddress } from '#helpers/ip_address'

const publicAddresses = [
  '1.1.1.1',
  '8.8.8.8',
  '93.184.216.34',
  '100.63.255.255',
  '100.128.0.0',
  '126.255.255.255',
  '128.0.0.1',
  '169.253.255.255',
  '169.255.0.0',
  '172.15.255.255',
  '172.32.0.0',
  '192.0.1.1',
  '192.167.255.255',
  '192.169.0.0',
  '198.17.255.255',
  '198.20.0.0',
  '223.255.255.255',
  '2606:4700:4700::1111',
  '2a00:1450:4007:80e::200e',
  '2001:4860:4860::8888',
]

const nonPublicAddresses = [
  // "this network" and unspecified
  '0.0.0.0',
  '0.1.2.3',
  '::',
  // loopback
  '127.0.0.1',
  '127.255.255.254',
  '::1',
  // private
  '10.0.0.1',
  '10.255.255.255',
  '172.16.0.1',
  '172.31.255.255',
  '192.168.0.1',
  '192.168.255.255',
  // the production compose network (docker/docker-compose.prod.yml): the app, Caddy, PostgreSQL
  '172.30.0.2',
  'fd5c:a1e9:0:1::2',
  // link-local, cloud metadata
  '169.254.0.1',
  '169.254.169.254',
  'fe80::1',
  'febf::1',
  // carrier-grade NAT
  '100.64.0.1',
  '100.127.255.255',
  // IETF assignments, 6to4 relay, benchmarking
  '192.0.0.1',
  '192.88.99.1',
  '198.18.0.1',
  '198.19.255.255',
  // documentation
  '192.0.2.1',
  '198.51.100.1',
  '203.0.113.1',
  '2001:db8::1',
  '3fff::1',
  // multicast, reserved, broadcast
  '224.0.0.1',
  '239.255.255.255',
  '240.0.0.1',
  '255.255.255.255',
  'ff02::1',
  // unique-local and site-local
  'fc00::1',
  'fd12:3456:789a::1',
  'fec0::1',
  // IPv4 embedded in IPv6: mapped, compatible, NAT64, 6to4, Teredo
  '::ffff:127.0.0.1',
  '::ffff:7f00:1',
  '::ffff:8.8.8.8',
  '::FFFF:10.0.0.1',
  '::127.0.0.1',
  '64:ff9b::7f00:1',
  '2002:7f00:1::1',
  '2001:0:4136:e378:8000:63bf:3fff:fdd2',
  // other special IPv6
  '100::1',
  '2001:10::1',
  // scoped
  'fe80::1%eth0',
  '2606:4700:4700::1111%eth0',
]

const notAddresses = [
  '',
  'localhost',
  'example.com',
  '1.2.3',
  '256.1.1.1',
  '2130706433',
  '0x7f.0.0.1',
  '127.1',
  '[::1]',
  '8.8.8.8:80',
  ' 8.8.8.8',
]

test.group('helpers / ip_address', () => {
  test('accepts {$self} as a public address')
    .with(publicAddresses)
    .run(({ assert }, address) => {
      assert.isTrue(isPublicAddress(address))
    })

  test('refuses {$self}, which is not public')
    .with(nonPublicAddresses)
    .run(({ assert }, address) => {
      assert.isFalse(isPublicAddress(address))
    })

  test('refuses "{$self}", which is not an IP address')
    .with(notAddresses)
    .run(({ assert }, value) => {
      assert.isFalse(isPublicAddress(value))
    })

  test('orders IPv4 addresses before IPv6 ones, keeping the order of each family', ({ assert }) => {
    const addresses = ['2001:db8::1', '203.0.113.7', '2001:db8::2', '203.0.113.8']

    assert.deepEqual(ipv4First(addresses), [
      '203.0.113.7',
      '203.0.113.8',
      '2001:db8::1',
      '2001:db8::2',
    ])
    assert.deepEqual(addresses[0], '2001:db8::1')
  })

  test('keeps a single family and an empty list as they are', ({ assert }) => {
    assert.deepEqual(ipv4First(['2001:db8::2', '2001:db8::1']), ['2001:db8::2', '2001:db8::1'])
    assert.deepEqual(ipv4First(['203.0.113.8']), ['203.0.113.8'])
    assert.deepEqual(ipv4First([]), [])
  })
})
