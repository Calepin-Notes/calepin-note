import { ref } from 'vue'
import { desktopFileDrop, type DesktopFileDrop } from '@/helpers/desktop_file_drop'
import { carriesFiles, dropsHiddenFiles, mayHideFiles } from '@/helpers/file_drag'
import { readDroppedItems, readNativeItems, type DroppedItem } from '@/import/dropped_files'

export interface ImportDropOptions {
  /** Whether an import runs: nothing is taken meanwhile. */
  busy: () => boolean
  take: (items: Promise<DroppedItem[]>) => void
  /** Reads the files the browser hides (the desktop app on Linux). */
  native?: DesktopFileDrop | null
}

/** Drop zone of the import: files and folders of the computer (SPEC §8.8). */
export function useImportDrop({ busy, take, native = desktopFileDrop() }: ImportDropOptions) {
  /** Files are held over the zone. */
  const over = ref(false)

  function onDragOver(event: DragEvent): void {
    if (busy() || !(carriesFiles(event) || (native && mayHideFiles(event)))) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    over.value = true
  }

  /** Also fired when moving onto a button of the zone: still inside. */
  function onDragLeave(event: DragEvent): void {
    const zone = event.currentTarget as HTMLElement
    if (!zone.contains(event.relatedTarget as Node | null)) over.value = false
  }

  /** The files of a drop, `null` when it has none. */
  function itemsOf(event: DragEvent): Promise<DroppedItem[]> | null {
    if (event.dataTransfer && carriesFiles(event)) return readDroppedItems(event.dataTransfer)
    return native && dropsHiddenFiles(event) ? readNativeItems(native) : null
  }

  function onDrop(event: DragEvent): void {
    over.value = false
    if (busy()) return
    const items = itemsOf(event)
    if (!items) return
    event.preventDefault()
    take(items)
  }

  return { over, onDragOver, onDragLeave, onDrop }
}
