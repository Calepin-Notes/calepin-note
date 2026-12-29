<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import 'katex/dist/katex.min.css'
import { parseNoteLink } from '@/helpers/note_links'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { usePreviewDiagrams } from '@/composables/usePreviewDiagrams'
import { usePreviewHtml } from '@/composables/usePreviewHtml'
import { usePreviewImages } from '@/composables/usePreviewImages'
import { useEditorStore } from '@/stores/editor'
import { usePluginRegistryStore } from '@/stores/plugin_registry'

/**
 * One slide of the presentation mode (SPEC §8.10): its Markdown rendered as
 * in the preview (highlighted code, math, diagrams, attachment images), in
 * large type. Read only: tasks cannot be checked. A note link asks the page
 * to open its note; an in-page link (`#…`) does nothing, its target may be
 * on another slide. Web links leave through the app's usual handling.
 */
interface Props {
  source: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ openNote: [id: string] }>()
const { t } = useI18n()
const { previewLabels } = useEditorLabels()
const editor = useEditorStore()
const plugins = usePluginRegistryStore()
const root = ref<HTMLElement | null>(null)
const diagramFullscreen = ref(false)
const { html } = usePreviewHtml(toRef(props, 'source'), previewLabels, {
  delay: 0,
  paused: diagramFullscreen,
  githubSnippets: computed(() => editor.preferences.githubSnippets),
  plugins: computed(() => plugins.markdown),
})
const diagrams = usePreviewDiagrams(root, html, diagramFullscreen)
usePreviewImages(
  root,
  html,
  computed(() => t('editor.preview.imageUnavailable'))
)

/** Delegated clicks: diagram buttons (zoom, full screen), task boxes, note and in-page links. */
function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement
  const button = target.closest<HTMLElement>('[data-action]')
  if (button?.dataset.action) diagrams.onAction(button.dataset.action, button)
  if (target.closest('input')) return event.preventDefault()
  const href = target.closest('a')?.getAttribute('href') ?? ''
  if (href.startsWith('#')) return event.preventDefault()
  const link = parseNoteLink(href)
  if (!link) return
  event.preventDefault()
  emit('openNote', link.noteId)
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify -->
  <div
    ref="root"
    class="markdown-preview presentation-slide"
    data-testid="presentation-slide"
    @click="onClick"
    @keydown="diagrams.onKeydown"
    @wheel="diagrams.onWheel"
    @pointerdown="diagrams.onPointerDown"
    v-html="html"
  ></div>
  <!-- eslint-enable vue/no-v-html -->
</template>
