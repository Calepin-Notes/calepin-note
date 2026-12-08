/**
 * Text transformations behind the editor's line commands (SPEC §8.2):
 * join, sort and change case. The editor applies them to the selected
 * lines or text.
 */

/**
 * Joins lines with a single space, dropping the indentation and the list or
 * quote markers of the lines after the first.
 */
export function joinLines(lines: readonly string[]): string {
  const [first = '', ...rest] = lines
  const tail = rest
    .map((line) => line.trim().replace(/^(?:>\s*)+|^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, ''))
    .filter((line) => line !== '')
  return [first.trimEnd(), ...tail].join(' ')
}

/** Sorts lines alphabetically in the given locale, ignoring case. */
export function sortLines(lines: readonly string[], locale: string): string[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  return [...lines].sort((a, b) => collator.compare(a, b))
}

export type TextCase = 'upper' | 'lower' | 'title'

/** Changes the case of a text in the given locale. */
export function changeCase(text: string, textCase: TextCase, locale: string): string {
  const converters: Record<TextCase, (value: string) => string> = {
    upper: (value) => value.toLocaleUpperCase(locale),
    lower: (value) => value.toLocaleLowerCase(locale),
    title: (value) =>
      value
        .toLocaleLowerCase(locale)
        .replace(/(^|[\s([{"'«-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale)),
  }
  return converters[textCase](text)
}

/**
 * Next case in the cycle lower → upper → title → lower, from the current
 * text: one shortcut steps through them.
 */
export function nextCase(text: string, locale: string): TextCase {
  if (text === changeCase(text, 'lower', locale)) return 'upper'
  if (text === changeCase(text, 'upper', locale)) return 'title'
  return 'lower'
}
