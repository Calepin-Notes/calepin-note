import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { Language, LanguageSupport } from '@codemirror/language'
import { Subscript, Superscript } from '@lezer/markdown'
import { LongParagraphParser, longParagraphCuts } from './long_paragraph'

/**
 * GitHub Markdown in the editor (tables, task lists, strikethrough,
 * autolinks) plus subscript and superscript; code blocks are highlighted in
 * their own language, loaded on demand. Very long paragraphs are parsed in
 * parts (`long_paragraph.ts`).
 */
export function markdownSupport(): LanguageSupport {
  const { language, support } = markdown({
    base: markdownLanguage,
    codeLanguages: languages,
    extensions: [Subscript, Superscript, longParagraphCuts],
  })
  // Same language data, so what `markdown()` brings (keys, completions) still finds its language.
  const reusing = new Language(language.data, new LongParagraphParser(language.parser), [], language.name)
  return new LanguageSupport(reusing, support)
}
