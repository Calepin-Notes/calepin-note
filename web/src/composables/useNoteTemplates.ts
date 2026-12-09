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
import { useTemplatesStore } from '@/stores/templates'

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
  function render(template: Template): RenderedTemplate {
    const appLocale = isLocale(locale.value) ? locale.value : defaultLocale
    return renderTemplate(template.body, { now: new Date(), locale: appLocale })
  }

  /**
   * Uses a template from the picker: fills the empty note it was opened
   * for, or creates a note in the current view's notebook (unless the
   * template names another one in the workspace); then opens the note and
   * closes the picker. When the empty note got content meanwhile, it is
   * left as it is and a new note is created instead, so nothing is lost.
   * Returns the note id, or `null` when nothing was written.
   */
  async function applyTemplate(templateId: string): Promise<string | null> {
    const template = templates.byId.get(templateId)
    if (!template) return null
    const rendered = render(template)
    const targetId = templates.pickerNoteId
    // The empty note's draft is saved first: only a really empty note is filled.
    await library.flushPending()
    const noteId = targetId ? await fillTarget(targetId, rendered) : await createFrom(rendered)
    if (noteId) navigation.openNoteId = noteId
    templates.closePicker()
    return noteId
  }

  async function fillTarget(noteId: string, rendered: RenderedTemplate): Promise<string | null> {
    if (await templates.fillNote(noteId, rendered, navigation.workspaceScope)) return noteId
    return createFrom(rendered)
  }

  async function createFrom(rendered: RenderedTemplate): Promise<string | null> {
    // From the trash or the conflicts (no new note there): the default notebook.
    const fallback = navigation.newNoteNotebook ?? navigation.restoreNotebook
    if (!fallback) return null
    return (await templates.createNote(rendered, fallback, navigation.workspaceScope)).id
  }

  /**
   * New template holding the note's body, named after the note. The open
   * draft is saved first, so the template carries the last edits.
   */
  async function saveNoteAsTemplate(noteId: string): Promise<Template | null> {
    await library.flushPending()
    return templates.createFromNote(noteId, t('notes.list.untitled'))
  }

  return { render, applyTemplate, saveNoteAsTemplate }
}
