import { defineAsyncComponent } from 'vue'
import { loadWithRetry } from '@/helpers/load_with_retry'
import { loadMath } from '@/markdown/math'

/**
 * The heaviest parts of the notes screen, loaded when first shown (#27):
 * CodeMirror with its languages, and the preview with KaTeX. Each is its
 * own chunk, far below the 2 MiB precache limit, and precached by the
 * service worker like every chunk (SPEC §7): offline, they load from the
 * cache. A failed loading is tried again. Refs on them reach the loaded
 * component (`defineExpose`).
 */
export const LazyNoteEditor = defineAsyncComponent(() =>
  loadWithRetry(() => import('@/components/editor/NoteEditor.vue')).then((module) => module.default)
)

/** The preview renders math at once: KaTeX is loaded with it. */
export const LazyNotePreview = defineAsyncComponent(async () => {
  const [preview] = await Promise.all([
    loadWithRetry(() => import('@/components/preview/NotePreview.vue')),
    loadMath(),
  ])
  return preview.default
})

/**
 * The QR code of the two-factor enrolment (settings): the `qrcode` package
 * is only needed there, the day the user turns it on.
 */
export const LazyTwoFactorQrCode = defineAsyncComponent(() =>
  loadWithRetry(() => import('@/components/settings/security/TwoFactorQrCode.vue'))
)

/** The body of a shared note on its public page: the same renderer, KaTeX loaded with it. */
export const LazySharedNoteBody = defineAsyncComponent(async () => {
  const [body] = await Promise.all([
    loadWithRetry(() => import('@/components/share/SharedNoteBody.vue')),
    loadMath(),
  ])
  return body.default
})
