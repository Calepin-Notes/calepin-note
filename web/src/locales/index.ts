import type { Locale } from '@calepin/shared'
import frCommon from './fr/common.json'
import frAuth from './fr/auth.json'
import frApp from './fr/app.json'
import frDesign from './fr/design.json'
import frNotes from './fr/notes.json'
import frEditor from './fr/editor.json'
import frSync from './fr/sync.json'
import frExport from './fr/export.json'
import frImport from './fr/import.json'
import frPwa from './fr/pwa.json'
import frSettings from './fr/settings.json'
import frCommands from './fr/commands.json'
import frShortcuts from './fr/shortcuts.json'
import frTemplates from './fr/templates.json'
import frTheme from './fr/theme.json'
import frStats from './fr/stats.json'
import frAssistant from './fr/assistant.json'
import frOnboarding from './fr/onboarding.json'
import frTour from './fr/tour.json'
import frHelp from './fr/help.json'
import frShare from './fr/share.json'
import frLegal from './fr/legal.json'
import frAccountDeletion from './fr/account_deletion.json'
import frDesktop from './fr/desktop.json'
import frPresentation from './fr/presentation.json'
import frPlugins from './fr/plugins.json'
import frWhatsNew from './fr/whats_new.json'
import enCommon from './en/common.json'
import enAuth from './en/auth.json'
import enApp from './en/app.json'
import enDesign from './en/design.json'
import enNotes from './en/notes.json'
import enEditor from './en/editor.json'
import enSync from './en/sync.json'
import enExport from './en/export.json'
import enImport from './en/import.json'
import enPwa from './en/pwa.json'
import enSettings from './en/settings.json'
import enCommands from './en/commands.json'
import enShortcuts from './en/shortcuts.json'
import enTemplates from './en/templates.json'
import enTheme from './en/theme.json'
import enStats from './en/stats.json'
import enAssistant from './en/assistant.json'
import enOnboarding from './en/onboarding.json'
import enTour from './en/tour.json'
import enHelp from './en/help.json'
import enShare from './en/share.json'
import enLegal from './en/legal.json'
import enAccountDeletion from './en/account_deletion.json'
import enDesktop from './en/desktop.json'
import enPresentation from './en/presentation.json'
import enPlugins from './en/plugins.json'
import enWhatsNew from './en/whats_new.json'

/**
 * One file per domain and per language, each wrapped in its domain key (so
 * the ESLint i18n plugin can resolve full keys). Both languages must expose exactly
 * the same keys (checked by locales.spec.ts).
 */
export const messages = {
  fr: {
    ...frCommon,
    ...frAuth,
    ...frApp,
    ...frDesign,
    ...frNotes,
    ...frEditor,
    ...frSync,
    ...frExport,
    ...frImport,
    ...frPwa,
    ...frSettings,
    ...frCommands,
    ...frShortcuts,
    ...frTemplates,
    ...frTheme,
    ...frStats,
    ...frAssistant,
    ...frOnboarding,
    ...frTour,
    ...frHelp,
    ...frShare,
    ...frLegal,
    ...frAccountDeletion,
    ...frDesktop,
    ...frPresentation,
    ...frPlugins,
    ...frWhatsNew,
  },
  en: {
    ...enCommon,
    ...enAuth,
    ...enApp,
    ...enDesign,
    ...enNotes,
    ...enEditor,
    ...enSync,
    ...enExport,
    ...enImport,
    ...enPwa,
    ...enSettings,
    ...enCommands,
    ...enShortcuts,
    ...enTemplates,
    ...enTheme,
    ...enStats,
    ...enAssistant,
    ...enOnboarding,
    ...enTour,
    ...enHelp,
    ...enShare,
    ...enLegal,
    ...enAccountDeletion,
    ...enDesktop,
    ...enPresentation,
    ...enPlugins,
    ...enWhatsNew,
  },
} satisfies Record<Locale, Record<string, unknown>>

export type MessageSchema = (typeof messages)['en']
