import { BlockList, isIP } from 'node:net'

/**
 * IPv4 ranges that never belong to a public host (IANA special-purpose
 * registry): the server must not open a connection to them on behalf of a
 * user.
 */
const nonPublicIpv4Ranges: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata services
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay anycast (deprecated)
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, limited broadcast
]

/**
 * IPv6 is handled the other way round: only global unicast (`2000::/3`) is
 * public, minus the ranges below. Loopback, unspecified, unique-local,
 * link-local, multicast, IPv4-mapped and NAT64 addresses all sit outside
 * `2000::/3`. Ranges that embed an IPv4 address (6to4, Teredo) are refused
 * whole instead of trusting the embedded address.
 */
const globalUnicastIpv6Range = ['2000::', 3] as const

const nonPublicIpv6Ranges: ReadonlyArray<readonly [string, number]> = [
  ['2001::', 23], // IETF protocol assignments: Teredo, ORCHID, benchmarking…
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4
  ['3fff::', 20], // documentation
]

function buildList(ranges: ReadonlyArray<readonly [string, number]>, family: 'ipv4' | 'ipv6') {
  const list = new BlockList()
  // BlockList has no bulk constructor: subnets are added one by one.
  for (const [network, prefix] of ranges) {
    list.addSubnet(network, prefix, family)
  }
  return list
}

const nonPublicIpv4 = buildList(nonPublicIpv4Ranges, 'ipv4')
const nonPublicIpv6 = buildList(nonPublicIpv6Ranges, 'ipv6')
const globalUnicastIpv6 = buildList([globalUnicastIpv6Range], 'ipv6')

const ipv4MappedPattern = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i

/**
 * Whether a literal IP address belongs to a host of the public internet.
 * Anything else answers `false`: loopback, private, link-local, CGNAT,
 * multicast, reserved and documentation ranges, IPv4-mapped IPv6 (whatever
 * the embedded address), scoped IPv6 and strings that are not an IP address.
 */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) {
    return !nonPublicIpv4.check(address, 'ipv4')
  }
  if (family !== 6 || address.includes('%') || ipv4MappedPattern.test(address)) {
    return false
  }
  return globalUnicastIpv6.check(address, 'ipv6') && !nonPublicIpv6.check(address, 'ipv6')
}

/**
 * The same addresses, IPv4 before IPv6, the order within a family kept: a
 * server without an IPv6 route then reaches a dual-stack host at its first
 * attempt.
 */
export function ipv4First(addresses: readonly string[]): string[] {
  return [
    ...addresses.filter((address) => isIP(address) === 4),
    ...addresses.filter((address) => isIP(address) !== 4),
  ]
}
