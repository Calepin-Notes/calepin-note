import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import type { LanguageSupport } from '@codemirror/language'
import { Subscript, Superscript } from '@lezer/markdown'

/**
 * GitHub Markdown in the editor (tables, task lists, strikethrough,
 * autolinks) plus subscript and superscript; code blocks are highlighted in
 * their own language, loaded on demand.
 */
export function markdownSupport(): LanguageSupport {
  return markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [Subscript, Superscript] })
}
