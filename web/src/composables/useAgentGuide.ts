import { computed, ref, watch } from 'vue'
import { useEditorLabels } from './useEditorLabels'
import { useAppLocale } from './useAppLocale'
import { renderMarkdown } from '@/markdown/renderer'
import { loadAgentGuide, splitGuideTitle } from '@/onboarding/guides'

export type GuideState = 'loading' | 'ready' | 'failed'

/**
 * The guide "Plan with your agent" as the Help page shows it: its title
 * and its text rendered (and sanitized) like a note preview, in the
 * interface language, loaded again when the language changes.
 */
export function useAgentGuide() {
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
      const markdown = await loadAgentGuide(asked)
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
