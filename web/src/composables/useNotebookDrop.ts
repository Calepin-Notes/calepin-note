import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  decodeDraggedIds,
  dragKindOf,
  dragTypes,
  encodeDraggedIds,
  externalDragType,
  notebookDragText,
} from '@/helpers/drag'
import { dropZone, planNotebookDrop, type DropZone } from '@/helpers/notebook_tree'
import { useNoteActions } from './useNoteActions'
import { useNotebooksStore } from '@/stores/notebooks'

/**
 * Drag-and-drop on a notebook row: notebooks are reordered or nested, notes
 * dropped on it move into it (SPEC §8.4). Dropped in another app, a
 * notebook gives its name and id as text (SPEC §8.10).
 */
export function useNotebookDrop(notebookId: () => string) {
  const notebooks = useNotebooksStore()
  const { moveNotes } = useNoteActions()
  const { t } = useI18n()
  const zone = ref<DropZone | null>(null)

  function onDragStart(event: DragEvent) {
    event.stopPropagation()
    const transfer = event.dataTransfer
    if (!transfer) return
    const id = notebookId()
    transfer.setData(dragTypes.notebook, encodeDraggedIds([id]))
    const notebook = notebooks.byId.get(id)
    if (notebook)
      transfer.setData(externalDragType, notebookDragText(notebook.name, id, t('notes.notebook.dragLabel')))
    // Moved in the tree, copied as text into another app.
    transfer.effectAllowed = 'copyMove'
  }

  function onDragOver(event: DragEvent) {
    const kind = dragKindOf([...(event.dataTransfer?.types ?? [])])
    if (!kind) return
    event.preventDefault()
    // A note drag also allows copying (as a link, into another app): here it moves.
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    const row = (event.currentTarget as HTMLElement).getBoundingClientRect()
    zone.value = kind === 'notes' ? 'inside' : dropZone(event.clientY - row.top, row.height)
  }

  function onDragLeave() {
    zone.value = null
  }

  async function onDrop(event: DragEvent) {
    const target = { id: notebookId(), zone: zone.value ?? 'inside' }
    zone.value = null
    const transfer = event.dataTransfer
    if (!transfer) return
    event.preventDefault()
    event.stopPropagation()
    const noteIds = decodeDraggedIds(transfer.getData(dragTypes.notes))
    if (noteIds.length > 0) return moveNotes(noteIds, target.id)
    const [draggedId] = decodeDraggedIds(transfer.getData(dragTypes.notebook))
    const placement = draggedId ? planNotebookDrop(notebooks.all, draggedId, target) : null
    if (draggedId && placement) await notebooks.move(draggedId, placement)
  }

  return { zone, onDragStart, onDragOver, onDragLeave, onDrop }
}
