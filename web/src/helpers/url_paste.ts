import { maxUrlTitleLength, maxUrlTitleUrlLength } from '@calepin/shared'

/**
 * Pure rules of the paste of a web address (SPEC §8.2): which pastes count,
 * how the title of the page (untrusted text) becomes a link label, and the
 * Markdown of each format on offer.
 */
export const linkFormats = ['titled', 'bare', 'autolink'] as const
export type LinkFormat = (typeof linkFormats)[number]

const singleWebUrl = /^https?:\/\/\S+$/i

/**
 * Whether the title of an address may be asked to the server. Never with a
 * query string (`?…`): such an address is often a one-time link (magic
 * sign-in, confirmation, unsubscribe) that the server would use up by
 * opening it. Any `?` counts, wherever it stands.
 */
export function allowsTitleLookup(url: string): boolean {
  return !url.includes('?')
}

/**
 * The address of a paste made of one http(s) URL and nothing else (spaces
 * around it aside); `null` for anything else or an address longer than the
 * server accepts: that paste is left as it is.
 */
export function pastedUrlOf(pasted: string): string | null {
  const url = pasted.trim()
  if (url.length > maxUrlTitleUrlLength || !singleWebUrl.test(url)) return null
  return URL.canParse(url) ? url : null
}

/**
 * Characters that would start markup (or an escape) inside a link label;
 * `|` would end the cell of a table the link stands in.
 */
const labelMarkup = /[\\[\]<`*$|]/g

/**
 * A page title as the label of a Markdown link: one line, trimmed, cut to
 * the contract's length, markup escaped. `null` when nothing is left.
 */
export function linkLabelFromTitle(title: string | null | undefined): string | null {
  const flat = (title ?? '').replace(/\s+/gu, ' ').trim()
  const cut = Array.from(flat).slice(0, maxUrlTitleLength).join('').trim()
  return cut === '' ? null : cut.replace(labelMarkup, '\\$&')
}

/**
 * A URL as the destination of an inline link: between angle brackets when
 * its parentheses could end the link early.
 */
export function linkDestination(url: string): string {
  return /[()<>]/.test(url) ? inAngleBrackets(url) : url
}

/** `<` and `>` of the URL itself, encoded, cannot close the brackets. */
function inAngleBrackets(url: string): string {
  return `<${url.replaceAll('<', '%3C').replaceAll('>', '%3E')}>`
}

export interface LinkText {
  format: LinkFormat
  url: string
  /** Escaped label (`linkLabelFromTitle`); without one, a titled link reads as the bare URL. */
  label?: string | null
}

const writers: Record<LinkFormat, (link: LinkText) => string> = {
  titled: ({ url, label }) => (label ? `[${label}](${linkDestination(url)})` : url),
  bare: ({ url }) => url,
  autolink: ({ url }) => inAngleBrackets(url),
}

/** Markdown of a pasted address in the given format. */
export function linkMarkdown(link: LinkText): string {
  return writers[link.format](link)
}

/**
 * Whether a character typed right against an address reads as part of it:
 * the address is then no longer the one that was pasted.
 */
export function continuesUrl(char: string): boolean {
  return /^[\p{L}\p{N}/#&=%_~+@-]/u.test(char)
}

const destinationPrefix = /(?:\]\(\s*<?|[<"'=]|^ {0,3}\[[^\]]*\]:\s*)$/

/**
 * Whether the text before the cursor (on its line) shows that a pasted
 * address is the destination of a link being written by hand (`[text](`,
 * `<`, `[ref]: `, an HTML attribute): the paste then stays plain.
 */
export function opensLinkDestination(before: string): boolean {
  return destinationPrefix.test(before)
}

const emptyLine = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s*)?$/

/**
 * Whether a line holds nothing but list or quote markers: an address pasted
 * there stands alone in its paragraph.
 */
export function standsAloneOnLine(line: string): boolean {
  return emptyLine.test(line)
}

const opensBeforeLink = /(?:^|[\s([«])$/u
const closesAfterLink = /^[.,;:!?)\]"'»]*(?:\s|$)/u
/** `[URL]: x` defines a reference: a title inside its brackets would break it. */
const closesDefinition = /^[^\s\]]*\]:/u

/**
 * Whether an address standing between `before` and `after` (the rest of its
 * line on each side) is still the one that was pasted, so that it may become
 * `[Title](url)`:
 *
 * - before it: the start of the line, a space or an opening `( [ «`, and
 *   nothing that makes it a link destination (`[text](`, a quote, `<`, as
 *   when pasting). Anything else is refused, `!` and `]` above all (an
 *   image, or a broken reference) and any character it may be glued to;
 * - after it: the end of the line, a space, or closing characters
 *   (`. , ; : ! ? ) ] " ' »`, one or several as in `(see URL).`) followed by
 *   a space or the end of the line. `?id=3`, `.html` or `](` go on with the
 *   address or with markup, and `]:` ends the label of a reference.
 */
export function standsAsPastedUrl(before: string, after: string): boolean {
  const closes = closesAfterLink.test(after) && !closesDefinition.test(after)
  return !opensLinkDestination(before) && opensBeforeLink.test(before) && closes
}
