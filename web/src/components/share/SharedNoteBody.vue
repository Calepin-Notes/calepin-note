<script setup lang="ts">
import { nextTick, onMounted, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import 'katex/dist/katex.min.css'
import { decodeFragment } from '@/helpers/note_links'
import { anchorElement, copyCodeBlock, makeSharedBodyStatic } from '@/helpers/preview_dom'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { usePreviewDiagrams } from '@/composables/usePreviewDiagrams'
import { usePreviewHtml } from '@/composables/usePreviewHtml'

/**
 * Body of a shared note on its public page (SPEC §8.8), read-only. The
 * Markdown comes from someone else's account and is shown on the app's
 * origin: it goes through the preview's own pipeline (`renderMarkdown`,
 * then DOMPurify in `sanitize.ts`), nothing else writes HTML here. No
 * account is involved: GitHub snippets are off (they need the session and
 * the local cache), attachment images load from the public route of the
 * link, tasks cannot be checked and links to other notes are plain text.
 */
interface Props {
  source: string
  slug: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const { previewLabels } = useEditorLabels()
const root = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const { html } = usePreviewHtml(toRef(props, 'source'), previewLabels, {
  paused: fullscreen,
  githubSnippets: ref(false),
})
const diagrams = usePreviewDiagrams(root, html, fullscreen)

/** After each render: the fresh HTML is made read-only for a visitor. */
async function makeStatic(): Promise<void> {
  await nextTick()
  if (root.value) makeSharedBodyStatic(root.value, props.slug)
}

watch(html, makeStatic, { flush: 'post' })
onMounted(makeStatic)

/** Delegated clicks on what the renderer wrote into the HTML. */
function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement
  // A task is never checked here, even before its box is disabled.
  if (target instanceof HTMLInputElement && target.type === 'checkbox') return event.preventDefault()
  const button = target.closest<HTMLElement>('[data-action]')
  if (button?.dataset.action === 'copy-code') return void copyCodeBlock(button, t('editor.preview.copied'))
  if (button?.dataset.action && diagrams.onAction(button.dataset.action, button)) return
  const href = target.closest('a')?.getAttribute('href') ?? ''
  if (!href.startsWith('#')) return
  // In-page links (headings, footnotes): ids carry the sanitizer's prefix.
  event.preventDefault()
  anchorElement(root.value, decodeFragment(href.slice(1)))?.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify (the preview's pipeline) -->
  <div
    ref="root"
    class="markdown-preview is-static"
    data-testid="shared-note-body"
    @click="onClick"
    @keydown="diagrams.onKeydown"
    @wheel="diagrams.onWheel"
    @pointerdown="diagrams.onPointerDown"
    v-html="html"
  ></div>
  <!-- eslint-enable vue/no-v-html -->
</template>
