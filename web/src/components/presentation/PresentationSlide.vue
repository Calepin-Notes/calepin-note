<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import 'katex/dist/katex.min.css'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { usePreviewDiagrams } from '@/composables/usePreviewDiagrams'
import { usePreviewHtml } from '@/composables/usePreviewHtml'
import { usePreviewImages } from '@/composables/usePreviewImages'
import { useEditorStore } from '@/stores/editor'

/**
 * One slide of the presentation mode (SPEC §8.10): its Markdown rendered as
 * in the preview (highlighted code, math, diagrams, attachment images), in
 * large type. Read only: tasks and links are not acted on.
 */
interface Props {
  source: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const { previewLabels } = useEditorLabels()
const editor = useEditorStore()
const root = ref<HTMLElement | null>(null)
const diagramFullscreen = ref(false)
const { html } = usePreviewHtml(toRef(props, 'source'), previewLabels, {
  delay: 0,
  paused: diagramFullscreen,
  githubSnippets: computed(() => editor.preferences.githubSnippets),
})
const diagrams = usePreviewDiagrams(root, html, diagramFullscreen)
usePreviewImages(
  root,
  html,
  computed(() => t('editor.preview.imageUnavailable'))
)

/** Diagram buttons (zoom, full screen) work; nothing else on a slide reacts to clicks. */
function onClick(event: MouseEvent): void {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (button?.dataset.action) diagrams.onAction(button.dataset.action, button)
  if ((event.target as HTMLElement).closest('input')) event.preventDefault()
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify -->
  <div
    ref="root"
    class="markdown-preview presentation-slide"
    data-testid="presentation-slide"
    @click="onClick"
    @wheel="diagrams.onWheel"
    @pointerdown="diagrams.onPointerDown"
    v-html="html"
  ></div>
  <!-- eslint-enable vue/no-v-html -->
</template>
