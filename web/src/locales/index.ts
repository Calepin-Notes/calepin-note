import type { Locale } from '@calepin/shared'
import frCommon from './fr/common.json'
import frAuth from './fr/auth.json'
import frApp from './fr/app.json'
import frDesign from './fr/design.json'
import frNotes from './fr/notes.json'
import frEditor from './fr/editor.json'
import frSync from './fr/sync.json'
import enCommon from './en/common.json'
import enAuth from './en/auth.json'
import enApp from './en/app.json'
import enDesign from './en/design.json'
import enNotes from './en/notes.json'
import enEditor from './en/editor.json'
import enSync from './en/sync.json'

/**
 * One file per domain and per language, each wrapped in its domain key (so
 * the ESLint i18n plugin can resolve full keys). Both languages must expose exactly
 * the same keys (checked by locales.spec.ts).
 */
export const messages = {
  fr: { ...frCommon, ...frAuth, ...frApp, ...frDesign, ...frNotes, ...frEditor, ...frSync },
  en: { ...enCommon, ...enAuth, ...enApp, ...enDesign, ...enNotes, ...enEditor, ...enSync },
} satisfies Record<Locale, Record<string, unknown>>

export type MessageSchema = (typeof messages)['en']
