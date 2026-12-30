/** A folder or file as a drop gives it; a folder read by groups of 100, like Chromium. */
export type FakeTree = File | Error | { [name: string]: FakeTree }

export function fakeEntry(tree: FakeTree, fullPath: string): FileSystemEntry {
  const isFile = tree instanceof File || tree instanceof Error
  const base = { isFile, isDirectory: !isFile, fullPath, name: fullPath.split('/').at(-1) ?? '' }
  if (tree instanceof File || tree instanceof Error) {
    return {
      ...base,
      file: (resolve: (file: File) => void, reject: (error: Error) => void) =>
        tree instanceof Error ? reject(tree) : resolve(tree),
    } as unknown as FileSystemEntry
  }
  return {
    ...base,
    createReader: () => {
      const left = Object.entries(tree).map(([name, child]) => fakeEntry(child, `${fullPath}/${name}`))
      return { readEntries: (resolve: (group: FileSystemEntry[]) => void) => resolve(left.splice(0, 100)) }
    },
  } as unknown as FileSystemEntry
}

/** Transfer of a drag of files: each top-level name is one dropped item. */
export function fileTransfer(tree: Record<string, FakeTree>): DataTransfer {
  return {
    types: ['Files'],
    dropEffect: 'none',
    items: Object.entries(tree).map(([name, child]) => ({
      kind: 'file',
      webkitGetAsEntry: () => fakeEntry(child, `/${name}`),
    })),
  } as unknown as DataTransfer
}

/** A real, cancelable event: the test DOM has no `dataTransfer` to pass to `DragEvent`. */
export function dragEvent(type: string, transfer: DataTransfer | null): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true })
  return Object.assign(event, { dataTransfer: transfer, relatedTarget: null }) as unknown as DragEvent
}
