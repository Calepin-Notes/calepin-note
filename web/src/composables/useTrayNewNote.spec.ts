import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AppCommand } from '@/commands/types'
import { TRAY_NEW_NOTE_EVENT, type NativeListen } from '@/helpers/desktop_tray'
import { useTrayNewNote } from './useTrayNewNote'

const newNote: AppCommand = {
  id: 'note.new',
  label: 'commands.note.new',
  context: 'app',
  bindings: [],
  run: vi.fn(),
}
let enabled = true

vi.mock('./useCommands', () => ({
  useCommands: () => ({ app: { value: [newNote] }, isEnabled: () => enabled }),
}))

beforeEach(() => {
  enabled = true
  vi.mocked(newNote.run).mockClear()
})

function fakeListen() {
  const handlers = new Map<string, () => void>()
  const unlisten = vi.fn()
  const listen: NativeListen = async (event, handler) => {
    handlers.set(event, handler)
    return unlisten
  }
  return { listen, unlisten, fire: (event: string) => handlers.get(event)?.() }
}

function mountWith(listen: NativeListen | null) {
  return mount(
    defineComponent({
      setup() {
        useTrayNewNote(listen)
        return () => h('div')
      },
    })
  )
}

test('creates a note when the tray asks for one', async () => {
  const native = fakeListen()
  mountWith(native.listen)
  await Promise.resolve()

  native.fire(TRAY_NEW_NOTE_EVENT)

  expect(newNote.run).toHaveBeenCalledOnce()
})

test('creates nothing when no note can be created in the current view', async () => {
  enabled = false
  const native = fakeListen()
  mountWith(native.listen)
  await Promise.resolve()

  native.fire(TRAY_NEW_NOTE_EVENT)

  expect(newNote.run).not.toHaveBeenCalled()
})

test('stops listening when the notes screen goes away', async () => {
  const native = fakeListen()
  const wrapper = mountWith(native.listen)
  await Promise.resolve()

  wrapper.unmount()

  expect(native.unlisten).toHaveBeenCalledOnce()
})

test('does nothing in the web app', () => {
  expect(() => mountWith(null).unmount()).not.toThrow()
})
