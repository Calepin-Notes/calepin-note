/**
 * Reads one cookie value from a `document.cookie` string.
 */
export function readCookie(cookieString: string, name: string): string | null {
  const entry = cookieString
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null
}

/**
 * Reads one cookie from the `Set-Cookie` headers of a response (the last
 * one wins): its decoded value, `null` when the server clears it, and
 * `undefined` when no header sets it (or only with a malformed value).
 */
export function readSetCookie(setCookies: readonly string[], name: string): string | null | undefined {
  let found: string | null | undefined
  for (const header of setCookies) {
    const pair = (header.split(';', 1)[0] ?? '').trim()
    if (!pair.startsWith(`${name}=`)) continue
    let value: string
    try {
      value = decodeURIComponent(pair.slice(name.length + 1))
    } catch {
      // Not percent-encoded properly: unusable, as if it had not been sent.
      continue
    }
    found = value === '' ? null : value
  }
  return found
}

/** A comma that starts a new cookie (`, name=`), not one inside `Expires`. */
const SET_COOKIE_SEPARATOR = /,\s*(?=[^;,\s=]+=)/

/**
 * The `Set-Cookie` headers of a response, one entry per cookie. WebKit
 * before Safari 17 (still found on macOS 12 and 13) has no
 * `getSetCookie()`: there the headers come joined by `get()`, and are split
 * at each comma that starts a new cookie.
 */
export function setCookiesOf(headers: Headers): string[] {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie()
  const joined = headers.get('set-cookie')
  return joined ? joined.split(SET_COOKIE_SEPARATOR) : []
}
