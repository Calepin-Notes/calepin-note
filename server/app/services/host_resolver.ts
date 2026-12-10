import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

/**
 * Resolves a host name to every address it points to, so that all of them
 * can be vetted before a connection is opened. Its own class so that tests
 * replace the system resolver.
 */
export default class HostResolver {
  /**
   * Addresses of a host (IPv4 and IPv6). A literal IP address answers
   * itself. Rejects when the name does not resolve.
   */
  async resolve(hostname: string): Promise<string[]> {
    if (isIP(hostname) !== 0) {
      return [hostname]
    }
    const records = await lookup(hostname, { all: true })
    return records.map((record) => record.address)
  }
}
