import { ref } from 'vue'
import { carriesFiles } from '@/helpers/file_drag'
import { readDroppedItems, type DroppedItem } from '@/import/dropped_files'

export interface ImportDropOptions {
  /** Whether an import runs: nothing is taken meanwhile. */
  busy: () => boolean
  take: (items: Promise<DroppedItem[]>) => void
}

/** Drop zone of the import: files and folders of the computer (SPEC §8.8). */
export function useImportDrop({ busy, take }: ImportDropOptions) {
  /** Files are held over the zone. */
  const over = ref(false)

  function onDragOver(event: DragEvent): void {
    if (busy() || !carriesFiles(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    over.value = true
  }

  /** Also fired when moving onto a button of the zone: still inside. */
  function onDragLeave(event: DragEvent): void {
    const zone = event.currentTarget as HTMLElement
    if (!zone.contains(event.relatedTarget as Node | null)) over.value = false
  }

  function onDrop(event: DragEvent): void {
    over.value = false
    if (busy() || !carriesFiles(event) || !event.dataTransfer) return
    event.preventDefault()
    take(readDroppedItems(event.dataTransfer))
  }

  return { over, onDragOver, onDragLeave, onDrop }
}
