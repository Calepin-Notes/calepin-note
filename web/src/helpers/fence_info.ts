/**
 * Info string of a fenced code block: the language, then an optional file
 * name shown in the block's header (SPEC §8.3). Accepted forms:
 * "ts", "ts:src/app.ts", "ts title=app.ts", `ts title="my app.ts"`.
 */
export interface FenceInfo {
  lang: string
  title: string | null
}

const titleAttribute = /\btitle=(?:"([^"]*)"|'([^']*)'|(\S+))/

export function parseFenceInfo(info: string): FenceInfo {
  const trimmed = info.trim()
  const [first = '', ...rest] = trimmed.split(/\s+/)
  const colon = first.indexOf(':')
  if (colon > 0) return { lang: first.slice(0, colon).toLowerCase(), title: first.slice(colon + 1) || null }
  const attribute = titleAttribute.exec(rest.join(' '))
  const title = attribute ? (attribute[1] ?? attribute[2] ?? attribute[3] ?? null) : null
  return { lang: first.toLowerCase(), title: title || null }
}
