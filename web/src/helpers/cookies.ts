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
