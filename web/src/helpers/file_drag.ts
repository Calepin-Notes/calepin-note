/** Whether a drag carries files of the computer, not something of the app or text. */
export function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.isContentEditable
}

/**
 * Files dropped where nothing takes them: without this, the browser (and
 * the window of the desktop app) leaves the app to show the file. Places
 * that take files answer the event first; the note editor does it on the
 * drop only, so the drag over it is left alone. Returns what removes it.
 */
export function guardFileDrops(target: Window): () => void {
  const onDragOver = (event: DragEvent) => {
    if (event.defaultPrevented || !carriesFiles(event) || isEditable(event.target)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
  }
  const onDrop = (event: DragEvent) => {
    if (carriesFiles(event)) event.preventDefault()
  }
  target.addEventListener('dragover', onDragOver)
  target.addEventListener('drop', onDrop)
  return () => {
    target.removeEventListener('dragover', onDragOver)
    target.removeEventListener('drop', onDrop)
  }
}
