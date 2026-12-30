import { vi } from 'vitest'
import type { DesktopFileDrop, NativeEntry } from '@/helpers/desktop_file_drop'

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

/** A drop as WebKitGTK shows it: a list of addresses, given empty when they are files. */
export function hiddenFileTransfer(address = ''): DataTransfer {
  return {
    types: ['text/uri-list', 'text/html'],
    dropEffect: 'none',
    files: [],
    items: [],
    getData: (type: string) => (type === 'text/uri-list' ? address : ''),
  } as unknown as DataTransfer
}

/** Native side of a drop: each path with its content, or what the listing says of it. */
export function fakeFileDrop(tree: Record<string, string | Error | { kind: 'folder' | 'unreadable' }>) {
  const paths = Object.keys(tree)
  const roots = [...new Set(paths.map((path) => path.split('/')[0]))]
  const entries = Object.entries(tree).map(([path, value], id): NativeEntry => {
    const item = roots.indexOf(path.split('/')[0])
    if (value instanceof Error) return { item, path, kind: 'file', id, size: 1, modified: 0 }
    if (typeof value !== 'string') return { item, path, ...value }
    return { item, path, kind: 'file', id, size: value.length, modified: 1000 }
  })
  return {
    take: vi.fn<DesktopFileDrop['take']>(async () => entries),
    read: vi.fn<DesktopFileDrop['read']>(async (id) => {
      const value = tree[paths[id] ?? '']
      if (typeof value !== 'string') throw value
      return new TextEncoder().encode(value).buffer
    }),
  }
}
