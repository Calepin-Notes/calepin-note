import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useTagsStore } from '@/stores/tags'

/**
 * Heading of the note list for the current view.
 */
export function useViewTitle() {
  const { t } = useI18n()
  const navigation = useNavigationStore()
  const notebooks = useNotebooksStore()
  const tags = useTagsStore()

  return computed(() => {
    const view = navigation.view
    if (view.kind === 'notebook') return notebooks.byId.get(view.id)?.name ?? ''
    if (view.kind === 'tag') return `#${tags.byId.get(view.id)?.name ?? ''}`
    if (view.kind === 'status') return t(`notes.status.${view.status}`)
    return view.kind === 'trash' ? t('notes.sidebar.trash') : t('notes.sidebar.allNotes')
  })
}
