import { yamlQuote } from '@calepin/shared'

/**
 * Reference of the template syntax shown in the settings (the rules live
 * in `@calepin/shared`'s `note_template.ts`). Tokens are syntax, never
 * translated; their descriptions are.
 */
export const templateFrontMatterKeys = ['title', 'tags', 'notebook', 'status'] as const

export const templatePlaceholders = [
  { key: 'date', token: '{{date}}' },
  { key: 'time', token: '{{time}}' },
  { key: 'datetime', token: '{{datetime}}' },
  { key: 'pattern', token: '{{date:YYYY-MM-DD}}' },
  { key: 'title', token: '{{title}}' },
  { key: 'escaped', token: '\\{{date}}' },
] as const

export const agentBlockSyntax = '<!-- agent: … -->'

/** Translated words of the example template. */
export interface TemplateExampleWords {
  title: string
  tag: string
  notebook: string
  agent: string
  heading: string
}

/**
 * A complete template using every feature, in the user's language.
 */
export function templateExample(words: TemplateExampleWords): string {
  return [
    '---',
    `title: ${yamlQuote(`${words.title} {{date}}`)}`,
    `tags: [${yamlQuote(words.tag)}]`,
    `notebook: [${yamlQuote(words.notebook)}]`,
    'status: active',
    '---',
    '',
    `<!-- agent: ${words.agent} -->`,
    '# {{title}}',
    '',
    `## ${words.heading}`,
    '',
    '- ',
  ].join('\n')
}
