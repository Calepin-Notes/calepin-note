import type { ThemeRegistration } from 'shiki/core'
import type { CodeToken } from '@calepin/shared/brand'

/**
 * The one Shiki theme of the code blocks (issue #129). It holds no color: it
 * maps the scopes of the grammars onto the roles of `codeTokens`, written as
 * CSS classes that each color theme of the app paints with its own palette
 * (`--color-code-*`, styles/main.css). A block is therefore highlighted once,
 * and changing the theme renders nothing again.
 */
export type CodeRole = CodeToken | 'deleted' | 'inserted'

/** Order of the rules: at equal precision, a later one wins. */
const scopes: readonly (readonly [CodeRole | null, readonly string[]])[] = [
  ['comment', ['comment', 'punctuation.definition.comment', 'string.comment', 'markup.quote']],
  [
    'keyword',
    ['keyword', 'storage', 'storage.type', 'variable.language', 'punctuation.definition.list.begin.markdown'],
  ],
  [
    'constant',
    [
      'constant',
      'entity.name.constant',
      'variable.other.constant',
      'variable.other.enummember',
      'support.constant',
      'support.variable',
      'meta.module-reference',
      'markup.inline.raw',
      'string variable',
    ],
  ],
  [
    'string',
    ['string', 'punctuation.definition.string', 'source.regexp', 'string.regexp', 'string.other.link'],
  ],
  [
    'type',
    ['entity.name', 'entity.other.inherited-class', 'support.type', 'support.class', 'entity.name.tag'],
  ],
  [
    'function',
    [
      'entity.name.function',
      'support.function',
      'meta.diff.range',
      'markup.heading',
      'markup.heading entity.name',
    ],
  ],
  [
    'property',
    [
      'entity.other.attribute-name',
      'support.type.property-name',
      'meta.property-name',
      'variable.parameter',
      'variable.other.property',
      'variable.other.object.property',
      'variable.css',
      'variable.scss',
    ],
  ],
  // Plain text again, inside a colored scope.
  [
    null,
    ['storage.modifier.package', 'storage.modifier.import', 'storage.type.java', 'meta.template.expression'],
  ],
  [
    'deleted',
    [
      'markup.deleted',
      'meta.diff.header.from-file',
      'punctuation.definition.deleted',
      'invalid.broken',
      'invalid.deprecated',
      'invalid.illegal',
      'invalid.unimplemented',
      'message.error',
    ],
  ],
  ['inserted', ['markup.inserted', 'meta.diff.header.to-file', 'punctuation.definition.inserted']],
]

/** Shiki only knows colors: each role goes through it as one, never shown. */
const roles: readonly CodeRole[] = [
  'keyword',
  'string',
  'constant',
  'function',
  'type',
  'property',
  'comment',
  'deleted',
  'inserted',
]
const plain = '#000000'
const markOf = (role: CodeRole | null) =>
  role === null ? plain : `#0000${(roles.indexOf(role) + 1).toString(16).padStart(2, '0')}`
const roleByMark = new Map(roles.map((role) => [markOf(role), role]))

/** The role of a token colored by `codeTheme`, `null` for plain text. */
export function codeRole(color: string | undefined): CodeRole | null {
  return roleByMark.get(color?.toLowerCase() ?? '') ?? null
}

export const codeTheme: ThemeRegistration = {
  name: 'calepin-roles',
  type: 'light',
  colors: { 'editor.foreground': plain, 'editor.background': '#ffffff' },
  tokenColors: [
    ...scopes.map(([role, scope]) => ({ scope: [...scope], settings: { foreground: markOf(role) } })),
    { scope: ['markup.bold', 'markup.heading'], settings: { fontStyle: 'bold' } },
    { scope: ['markup.italic'], settings: { fontStyle: 'italic' } },
    { scope: ['markup.underline', 'string.other.link'], settings: { fontStyle: 'underline' } },
  ],
}
