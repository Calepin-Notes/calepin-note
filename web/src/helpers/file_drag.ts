/** Whether a drag carries files of the computer, not something of the app or text. */
export function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false
}

/**
 * Whether a drag without files may hold some the browser hides: WebKitGTK
 * (the desktop app on Linux) only says there is a list of addresses, which
 * may be web links as well. Those are told apart on the drop.
 */
export function mayHideFiles(event: DragEvent): boolean {
  return !carriesFiles(event) && (event.dataTransfer?.types.includes('text/uri-list') ?? false)
}

/** Whether a drop holds files the browser hides: a list of addresses it gives empty. */
export function dropsHiddenFiles(event: DragEvent): boolean {
  return mayHideFiles(event) && event.dataTransfer?.getData('text/uri-list') === ''
}

/**
 * Whether the browser would leave the app to open what is dropped: files,
 * and links, the shape in which WebKitGTK (the desktop app on Linux) gives
 * the page a file of the computer.
 */
function opensOnDrop(event: DragEvent): boolean {
  return carriesFiles(event) || mayHideFiles(event)
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.isContentEditable
}

/** A link dropped where text is typed: its address is written there, nothing opens. */
function writesLink(event: DragEvent): boolean {
  const { target } = event
  const isField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
  const hasText = event.dataTransfer?.types.includes('text/plain') ?? false
  return !carriesFiles(event) && hasText && (isField || isEditable(target))
}

/**
 * Files and links dropped where nothing takes them: without this, the browser
 * (and the windows of the desktop app) leaves the app to show them. Places
 * that take files answer the event first; the note editor does it on the
 * drop only, so the drag over it is left alone. Returns what removes it.
 */
export function guardFileDrops(target: Window): () => void {
  const onDragOver = (event: DragEvent) => {
    if (event.defaultPrevented || !opensOnDrop(event)) return
    if (isEditable(event.target) || writesLink(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
  }
  const onDrop = (event: DragEvent) => {
    if (opensOnDrop(event) && !writesLink(event)) event.preventDefault()
  }
  target.addEventListener('dragover', onDragOver)
  target.addEventListener('drop', onDrop)
  return () => {
    target.removeEventListener('dragover', onDragOver)
    target.removeEventListener('drop', onDrop)
  }
}
