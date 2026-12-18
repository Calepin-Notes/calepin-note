// Pure helpers of scripts/docker-smoke.mjs: the session of a browser, kept by
// hand from the `set-cookie` headers of the answers.

/** `name=value` pairs of `set-cookie` headers, the latest value of a name winning. */
export function cookiesFrom(setCookies, jar = new Map()) {
  const pairs = (setCookies ?? []).map((line) => line.split(';', 1)[0].trim())
  return new Map([
    ...jar,
    ...pairs.filter((pair) => pair.includes('=')).map((pair) => {
      const at = pair.indexOf('=')
      return [pair.slice(0, at), pair.slice(at + 1)]
    }),
  ])
}

/** The `cookie` request header of a jar. */
export function cookieHeader(jar) {
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
}

/**
 * The `X-XSRF-TOKEN` header the SPA sends back (Shield, `enableXsrfCookie`):
 * the cookie's value, URL-decoded as browsers' HTTP clients do.
 */
export function xsrfHeader(jar) {
  const token = jar.get('XSRF-TOKEN')
  return token === undefined ? undefined : decodeURIComponent(token)
}

/** Path of the first hashed script of the SPA document (`/assets/…js`). */
export function firstAssetPath(html) {
  return html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1] ?? null
}
