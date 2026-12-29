import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Note } from '@calepin/shared'
import { noteIdParam } from '@/helpers/note_window'
import { fullScreen, type FullScreen } from '@/helpers/full_screen'
import { clampSlide, presentationAction, slideAfter } from '@/helpers/presentation'
import { splitSlides } from '@/markdown/slides'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'

/** The 0-based slide of the route's 1-based `?slide=` query. */
function slideQuery(value: unknown): number {
  const slide = Number(Array.isArray(value) ? value[0] : value)
  return Number.isInteger(slide) && slide > 0 ? slide - 1 : 0
}

/**
 * Presentation mode of the note in the route (SPEC §8.10): the note read
 * live from the local database and cut into slides at its headings, the
 * slide shown kept in the route (`?slide=`, so a reload stays on it), the
 * keyboard to move, Escape to go back to the note. The window goes full
 * screen while presenting, and back when it was not full screen before.
 * `scrollSlide` may take a key first, to scroll a slide taller than the
 * screen, and says so. `screen` replaces the native full screen in tests.
 */
export function usePresentation(
  scrollSlide: (event: KeyboardEvent) => boolean = () => false,
  screen: FullScreen = fullScreen()
) {
  const route = useRoute()
  const router = useRouter()
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  /** The note, `null` once read and gone; `undefined` while it is read. */
  const note = shallowRef<Note | null | undefined>(undefined)
  const noteId = computed(() => noteIdParam(route.params.id as string | string[] | undefined))
  const slides = computed(() => splitSlides(note.value?.body ?? ''))
  const index = computed(() => clampSlide(slideQuery(route.query.slide), slides.value.length))
  const slide = computed(() => slides.value[index.value] ?? '')
  let stopObserving: (() => void) | null = null
  /** Whether this presentation turned full screen on (and must turn it off). */
  let leaveFullScreen = false
  let unmounted = false

  watch(
    [noteId, () => library.ready],
    ([id, ready]) => {
      stopObserving?.()
      stopObserving = null
      note.value = undefined
      if (!id || !ready) return
      stopObserving = library.observeNote(id, (row) => {
        note.value = row && row.deleted_at === null ? row : null
      })
    },
    { immediate: true }
  )

  function show(target: number): void {
    if (target === index.value) return
    void router.replace({ query: { ...route.query, slide: String(target + 1) } })
  }

  /** Leaves the presentation for a note, opened in the main view. */
  async function openNote(id: string): Promise<void> {
    navigation.open(id)
    await router.push({ name: 'home' })
  }

  /** Back to the presented note; to the notes alone when it is gone. */
  async function exit(): Promise<void> {
    if (noteId.value && note.value) return openNote(noteId.value)
    await router.push({ name: 'home' })
  }

  function onKeydown(event: KeyboardEvent): void {
    const action = presentationAction(event)
    if (!action) return
    event.preventDefault()
    if (action === 'exit') return void exit()
    if (scrollSlide(event)) return
    show(slideAfter(action, index.value, slides.value.length))
  }

  /**
   * Turns full screen on, unless it already is. A presentation closed before
   * that settled (Escape at once) turns it off again.
   */
  async function enterFullScreen(): Promise<void> {
    if (await screen.isOn()) return
    if (unmounted) return
    await screen.set(true)
    leaveFullScreen = true
    if (unmounted) await screen.set(false)
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
    enterFullScreen().catch(() => undefined)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown)
    unmounted = true
    stopObserving?.()
    if (leaveFullScreen) screen.set(false).catch(() => undefined)
  })

  return {
    note,
    slides,
    index,
    slide,
    next: () => show(slideAfter('next', index.value, slides.value.length)),
    previous: () => show(slideAfter('previous', index.value, slides.value.length)),
    exit,
    openNote,
  }
}
