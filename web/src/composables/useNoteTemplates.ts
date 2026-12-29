import { useI18n } from 'vue-i18n'
import {
  defaultLocale,
  isLocale,
  renderTemplate,
  type RenderedTemplate,
  type Template,
} from '@calepin/shared'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNoticesStore } from '@/stores/notices'
import { useTemplatesStore } from '@/stores/templates'

/**
 * Outcome of using a template: the note written and opened, or why nothing
 * was written (`cancelled`: the account changed meanwhile).
 */
export type ApplyTemplateResult = { status: 'applied'; noteId: string } | { status: ApplyTemplateFailure }

export type ApplyTemplateFailure = 'templateMissing' | 'noNotebook' | 'cancelled'

/**
 * Message the picker shows when a template could not be used; `null` when
 * there is nothing to say (the account changed: the picker is closed).
 */
export const applyTemplateErrorKeys: Record<ApplyTemplateFailure, string | null> = {
  templateMissing: 'templates.picker.errors.failed',
  noNotebook: 'templates.picker.errors.noNotebook',
  cancelled: null,
}

/**
 * Template actions that depend on the app locale (dates in placeholders),
 * on the current view (notebook of a new note) or on translated text.
 */
export function useNoteTemplates() {
  const { t, locale } = useI18n()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const templates = useTemplatesStore()

  /** Note fields the template gives right now. */
  function render(template: Pick<Template, 'body'>): RenderedTemplate {
    const appLocale = isLocale(locale.value) ? locale.value : defaultLocale
    return renderTemplate(template.body, { now: new Date(), locale: appLocale })
  }

  /**
   * Uses a template from the picker: fills the empty note it was opened
   * for, or creates a note in the current view's notebook (unless the
   * template names another one in the workspace); then opens the note and
   * closes the picker. When the empty note got content meanwhile, it is
   * left as it is and a new note is created instead, so nothing is lost.
   * Nothing is written when the template is gone, when there is no notebook
   * to create the note in (the picker stays open) or when the account
   * changed while the draft was saved (the note belongs to the other one).
   */
  async function applyTemplate(templateId: string): Promise<ApplyTemplateResult> {
    const template = templates.byId.get(templateId)
    if (!template) return { status: 'templateMissing' }
    return applyRendered(render(template))
  }

  /**
   * Uses a gallery entry like a template (see `applyTemplate`), without
   * copying it into the user's templates.
   */
  function applyCatalogEntry(entry: Pick<Template, 'body'>): Promise<ApplyTemplateResult> {
    return applyRendered(render(entry))
  }

  async function applyRendered(rendered: RenderedTemplate): Promise<ApplyTemplateResult> {
    const targetId = templates.pickerNoteId
    const userId = library.userId
    const sameAccount = () => library.userId === userId
    // The empty note's draft is saved first: only a really empty note is filled.
    await library.flushPending()
    if (!sameAccount()) return { status: 'cancelled' }
    if (targetId && (await templates.fillNote(targetId, rendered, navigation.workspaceScope))) {
      return opened(targetId)
    }
    if (!sameAccount()) return { status: 'cancelled' }
    const noteId = await createFrom(rendered)
    return noteId ? opened(noteId) : { status: 'noNotebook' }
  }

  function opened(noteId: string): ApplyTemplateResult {
    navigation.open(noteId)
    templates.closePicker()
    return { status: 'applied', noteId }
  }

  async function createFrom(rendered: RenderedTemplate): Promise<string | null> {
    // From the trash or the conflicts (no new note there): the default notebook.
    const fallback = navigation.newNoteNotebook ?? navigation.restoreNotebook
    if (!fallback) return null
    return (await templates.createNote(rendered, fallback, navigation.workspaceScope)).id
  }

  /**
   * New template holding the note's body, named after the note. The open
   * draft is saved first, so the template carries the last edits. The note
   * stays on screen: a notice says that the template is there (issue #33).
   */
  async function saveNoteAsTemplate(noteId: string): Promise<Template | null> {
    await library.flushPending()
    const template = await templates.createFromNote(noteId, t('notes.list.untitled'))
    useNoticesStore().show(
      template
        ? { key: 'template', text: t('templates.saved', { title: template.title }) }
        : { key: 'template', text: t('templates.notSaved'), tone: 'error' }
    )
    return template
  }

  return { render, applyTemplate, applyCatalogEntry, saveNoteAsTemplate }
}
