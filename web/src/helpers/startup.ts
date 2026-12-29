import { parseQuery } from 'vue-router'
import { hasPendingLogout, readCachedUser } from '@/helpers/cached_user'
import { paneFromQuery } from '@/helpers/phone_stack'

/**
 * Whether the app is about to open the notes screen: its address, asked by
 * a user still signed in on this device (a logout made offline counts as
 * signed out). Tells which structure to show before the first page.
 */
export function opensOnNotes(pathname: string, storage: Storage): boolean {
  return pathname === '/' && !hasPendingLogout(storage) && readCachedUser(storage) !== null
}

/** The one column a phone opens on, from the query of the address: nothing is open yet, so never the note. */
export function startupPane(search: string): 'sidebar' | 'list' {
  return paneFromQuery(parseQuery(search)) === 'sidebar' ? 'sidebar' : 'list'
}
