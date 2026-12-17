import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import type { DesktopWindows } from '@/helpers/desktop_window'
import { useCommands } from './useCommands'

/** The desktop build: native windows present, and a router to watch. */
const desktop = vi.hoisted(() => ({ push: vi.fn(), windows: {} as DesktopWindows }))
vi.mock('@/helpers/desktop_window', () => ({ desktopWindows: () => desktop.windows }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: desktop.push }) }))

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('saves the open draft, then shows the note as slides', async () => {
  const order: string[] = []
  vi.spyOn(useLibraryStore(), 'flushPending').mockImplementation(async () => void order.push('flush'))
  desktop.push.mockImplementation(async () => void order.push('push'))
  const { result } = withSetup(useCommands)
  const present = result.app.value.find((command) => command.id === 'note.present')
  useNavigationStore().openNoteId = 'note-1'

  await present?.run()

  expect(order).toEqual(['flush', 'push'])
  expect(desktop.push).toHaveBeenCalledWith({ name: 'present', params: { id: 'note-1' } })
})
