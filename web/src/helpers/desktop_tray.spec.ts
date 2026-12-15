import { nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'
import type { AppCommand } from '@/commands/types'
import {
  followLocaleInTray,
  onTrayNewNote,
  runTrayNewNote,
  TRAY_NEW_NOTE_EVENT,
  type NativeListen,
} from './desktop_tray'

function command(id: string, run = vi.fn()): AppCommand {
  return { id, label: `commands.${id}`, context: 'app', bindings: [], run }
}

/** A native event source the test fires by hand. */
function fakeListen() {
  const handlers = new Map<string, () => void>()
  const unlisten = vi.fn()
  let resolveSubscription: () => void = () => undefined
  const subscribed = new Promise<void>((resolve) => (resolveSubscription = resolve))
  const listen: NativeListen = async (event, handler) => {
    await subscribed
    handlers.set(event, handler)
    return unlisten
  }
  return {
    listen,
    unlisten,
    subscribe: async () => {
      resolveSubscription()
      await subscribed
      await Promise.resolve()
    },
    fire: (event: string) => handlers.get(event)?.(),
  }
}

test('sends the current locale to the tray at once', () => {
  const setTrayLocale = vi.fn().mockResolvedValue(undefined)

  followLocaleInTray(ref('fr'), setTrayLocale)

  expect(setTrayLocale).toHaveBeenCalledWith('fr')
})

test('sends the new locale when the SPA changes language', async () => {
  const locale = ref('en')
  const setTrayLocale = vi.fn().mockResolvedValue(undefined)
  followLocaleInTray(locale, setTrayLocale)

  locale.value = 'fr'
  await nextTick()

  expect(setTrayLocale).toHaveBeenLastCalledWith('fr')
  expect(setTrayLocale).toHaveBeenCalledTimes(2)
})

test('survives a tray that cannot be translated', async () => {
  const setTrayLocale = vi.fn().mockRejectedValue(new Error('no tray'))

  expect(() => followLocaleInTray(ref('en'), setTrayLocale)).not.toThrow()
  await Promise.resolve()
})

test('stops following the locale once stopped', async () => {
  const locale = ref('en')
  const setTrayLocale = vi.fn().mockResolvedValue(undefined)
  const stop = followLocaleInTray(locale, setTrayLocale)

  stop()
  locale.value = 'fr'
  await nextTick()

  expect(setTrayLocale).toHaveBeenCalledTimes(1)
})

test('runs the new note command when it can run', () => {
  const newNote = command('note.new')

  const ran = runTrayNewNote([command('palette.open'), newNote], () => true)

  expect(ran).toBe(true)
  expect(newNote.run).toHaveBeenCalledOnce()
})

test('leaves the new note command alone when it cannot run now', () => {
  const newNote = command('note.new')

  const ran = runTrayNewNote([newNote], () => false)

  expect(ran).toBe(false)
  expect(newNote.run).not.toHaveBeenCalled()
})

test('does nothing without a new note command', () => {
  expect(runTrayNewNote([command('palette.open')], () => true)).toBe(false)
})

test('calls the handler on each new note event of the tray', async () => {
  const native = fakeListen()
  const handler = vi.fn()
  onTrayNewNote(native.listen, handler)
  await native.subscribe()

  native.fire(TRAY_NEW_NOTE_EVENT)
  native.fire(TRAY_NEW_NOTE_EVENT)

  expect(handler).toHaveBeenCalledTimes(2)
})

test('unsubscribes when stopped', async () => {
  const native = fakeListen()
  const stop = onTrayNewNote(native.listen, vi.fn())
  await native.subscribe()

  stop()

  expect(native.unlisten).toHaveBeenCalledOnce()
})

test('unsubscribes once in place when stopped before the subscription', async () => {
  const native = fakeListen()
  const stop = onTrayNewNote(native.listen, vi.fn())

  stop()
  await native.subscribe()

  expect(native.unlisten).toHaveBeenCalledOnce()
})

test('survives a native side that cannot be listened to', async () => {
  const listen: NativeListen = () => Promise.reject(new Error('no IPC'))

  const stop = onTrayNewNote(listen, vi.fn())
  await Promise.resolve()

  expect(() => stop()).not.toThrow()
})
