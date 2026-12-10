import { Resolver } from 'node:dns/promises'
import { isIP } from 'node:net'
import { isMissingRecordError } from '#helpers/network_errors'

/**
 * Resolves a host name to every address it points to, so that all of them
 * can be vetted before a connection is opened. Its own class so that tests
 * replace the system resolver.
 *
 * Queries the name servers of the system directly (`dns.promises.Resolver`,
 * c-ares) instead of `dns.lookup`: `getaddrinfo` runs on the libuv thread
 * pool and cannot be cancelled, so a few names whose server never answers
 * would hold every thread (file system, password hashing, the lookups of
 * PostgreSQL and SMTP). These queries are plain sockets on the event loop,
 * bounded by a timeout and cancelled with the fetch. `/etc/hosts` is not
 * read: only names of the public DNS resolve.
 */
export default class HostResolver {
  /** Milliseconds before a query is sent again (c-ares backs off from it). */
  protected readonly queryTimeoutMs: number = 1000

  /** Times each name server is asked before the query fails. */
  protected readonly queryTries: number = 2

  /**
   * Addresses of a host, IPv4 (A) then IPv6 (AAAA), CNAMEs followed. A
   * literal IP address answers itself. A family without a record is left
   * out, and a name without any address answers an empty list. Rejects
   * when a query fails otherwise (timeout, server failure): an incomplete
   * list must never pass for the whole of it.
   *
   * When `signal` aborts, the pending queries are cancelled and the
   * promise rejects: nothing stays in flight after the caller's deadline.
   */
  async resolve(hostname: string, signal?: AbortSignal): Promise<string[]> {
    if (isIP(hostname) !== 0) {
      return [hostname]
    }
    signal?.throwIfAborted()
    // One resolver per call: `cancel()` drops every query of its resolver.
    const resolver = this.createResolver()
    const cancel = () => resolver.cancel()
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      const families = await Promise.all([
        resolver.resolve4(hostname).catch(emptyWhenMissing),
        resolver.resolve6(hostname).catch(emptyWhenMissing),
      ])
      return families.flat()
    } finally {
      signal?.removeEventListener('abort', cancel)
      // A failed family leaves the other one pending: drop it as well.
      resolver.cancel()
    }
  }

  /** A resolver on the system's name servers. Tests point it elsewhere. */
  protected createResolver(): Resolver {
    return new Resolver({ timeout: this.queryTimeoutMs, tries: this.queryTries })
  }
}

/**
 * Orchestration step of `resolve` (the rule itself is the tested
 * `isMissingRecordError`): no record of one family is an empty answer.
 */
function emptyWhenMissing(error: unknown): string[] {
  if (isMissingRecordError(error)) {
    return []
  }
  throw error
}
