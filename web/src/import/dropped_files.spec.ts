import { expect, test } from 'vitest'
import { fakeFileDrop, fileTransfer, type FakeTree } from '@/test/file_drag'
import { readDroppedItems, readNativeItems } from './dropped_files'

const file = (name: string) => new File(['Text'], name)

async function dropped(tree: Record<string, FakeTree>) {
  const items = await readDroppedItems(fileTransfer(tree))
  return items.map((item) =>
    'reason' in item ? `${item.path}: ${item.reason}` : `${item.path}${item.stripRoot ? ' (root out)' : ''}`
  )
}

test('reads a folder down to its last sub-folder, its own name set aside like the folder picker', async () => {
  const read = await dropped({
    Vault: { 'a.md': file('a.md'), Work: { Deep: { 'b.md': file('b.md') } }, Empty: {} },
  })

  expect(read).toEqual(['Vault/a.md (root out)', 'Vault/Work/Deep/b.md (root out)'])
})

test('keeps the folder names when several items are dropped', async () => {
  const read = await dropped({ Work: { 'a.md': file('a.md') }, 'loose.md': file('loose.md') })

  expect(read).toEqual(['Work/a.md', 'loose.md'])
})

test('reads every file of a folder larger than one group of entries', async () => {
  const names = Array.from({ length: 250 }, (_, index) => `${index}.md`)

  const read = await dropped({ Big: Object.fromEntries(names.map((name) => [name, file(name)])) })

  expect(read).toHaveLength(250)
})

test('never opens hidden folders', async () => {
  const read = await dropped({ Vault: { '.git': { 'HEAD.md': file('HEAD.md') }, 'a.md': file('a.md') } })

  expect(read).toEqual(['Vault/a.md (root out)'])
})

test('lists a file that cannot be read and goes on', async () => {
  const read = await dropped({ Vault: { 'gone.md': new Error('gone'), 'a.md': file('a.md') } })

  expect(read).toEqual(['Vault/gone.md: unreadable', 'Vault/a.md (root out)'])
})

test('takes the file itself where the browser gives no entry, and leaves text out', async () => {
  const transfer = {
    items: [
      { kind: 'string', webkitGetAsEntry: () => null, getAsFile: () => null },
      { kind: 'file', webkitGetAsEntry: () => null, getAsFile: () => file('a.md') },
    ],
  } as unknown as DataTransfer

  const items = await readDroppedItems(transfer)

  expect(items).toMatchObject([{ path: 'a.md', stripRoot: false }])
})

test('reads the transfer during the event, before the browser empties it', async () => {
  const transfer = fileTransfer({ 'a.md': file('a.md'), 'b.md': file('b.md') })

  const reading = readDroppedItems(transfer)
  Object.assign(transfer, { items: [] })

  expect(await reading).toHaveLength(2)
})

test('lists the files of the native side, the name of a folder dropped alone set aside', async () => {
  const native = fakeFileDrop({
    'Vault/a.md': 'Text',
    'Vault/link.md': { kind: 'unreadable' },
    'Vault/.DS_Store': 'x',
  })

  const items = await readNativeItems(native)

  expect(items).toMatchObject([
    { path: 'Vault/a.md', stripRoot: true, file: { size: 4, lastModified: 1000 } },
    { path: 'Vault/link.md', reason: 'unreadable' },
  ])
  expect(native.take).toHaveBeenCalledWith({ intoFolders: true })
})

test('keeps the folder names of the native side when several items are dropped', async () => {
  const items = await readNativeItems(fakeFileDrop({ 'Work/a.md': 'a', 'b.md': 'b' }))

  expect(items).toMatchObject([
    { path: 'Work/a.md', stripRoot: false },
    { path: 'b.md', stripRoot: false },
  ])
})

test('reads a file of the native side only when it is needed', async () => {
  const native = fakeFileDrop({ 'a.md': 'Text' })
  const [item] = await readNativeItems(native)

  expect(native.read).not.toHaveBeenCalled()
  const bytes = item && 'file' in item ? await item.file.arrayBuffer() : null
  expect(new TextDecoder().decode(bytes ?? undefined)).toBe('Text')
})
