import { computed, ref, watch } from 'vue'
import { useEditorLabels } from './useEditorLabels'
import { useAppLocale } from './useAppLocale'
import { renderMarkdown } from '@/markdown/renderer'
import { loadGuide, splitGuideTitle, type GuideId } from '@/onboarding/guides'

export type GuideState = 'loading' | 'ready' | 'failed'

/**
 * A guide as the Help page shows it ("Plan with your agent" by default):
 * its title and its text rendered (and sanitized) like a note preview, in
 * the interface language, loaded again when the language changes.
 */
export function useAgentGuide(id: GuideId = 'plan') {
  const locale = useAppLocale()
  const { previewLabels } = useEditorLabels()
  const source = ref('')
  const state = ref<GuideState>('loading')

  const parts = computed(() => splitGuideTitle(source.value))
  const title = computed(() => parts.value.title)
  const html = computed(() =>
    state.value === 'ready' ? renderMarkdown(parts.value.body, { labels: previewLabels.value }).html : ''
  )

  async function load(): Promise<void> {
    const asked = locale.value
    state.value = 'loading'
    try {
      const markdown = await loadGuide(id, asked)
      // A language chosen meanwhile has its own load under way.
      if (asked !== locale.value) return
      source.value = markdown
      state.value = 'ready'
    } catch {
      if (asked === locale.value) state.value = 'failed'
    }
  }

  watch(locale, load, { immediate: true })

  return { title, html, state, load }
}
