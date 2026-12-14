import { ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadLegalDocument, type LegalDocument, type LegalLoaders } from '@/legal/documents'

export type LegalDocumentState = 'loading' | 'ready' | 'notFound' | 'error'

/**
 * The Markdown of a legal page (SPEC §9) in the interface language, the
 * other language when it is missing, loaded again when the page or the
 * language changes. A file that fails to load (its chunk offline before
 * the service worker cached it) is an error the page can retry.
 */
export function useLegalDocument(page: Ref<string>, loaders?: LegalLoaders) {
  const { locale } = useI18n()
  const state = ref<LegalDocumentState>('loading')
  const document = shallowRef<LegalDocument | null>(null)
  let generation = 0

  async function load(): Promise<void> {
    generation += 1
    const current = generation
    state.value = 'loading'
    try {
      const loaded = await loadLegalDocument(page.value, locale.value, loaders)
      if (current !== generation) return
      document.value = loaded
      state.value = loaded ? 'ready' : 'notFound'
    } catch {
      if (current !== generation) return
      document.value = null
      state.value = 'error'
    }
  }

  watch([page, locale], () => void load(), { immediate: true })

  return { state, document, load }
}
