<script setup lang="ts">
import { ref, toRef } from 'vue'
import { useRouter } from 'vue-router'
import { decodeFragment } from '@/helpers/note_links'
import { anchorElement } from '@/helpers/preview_dom'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { usePreviewHtml } from '@/composables/usePreviewHtml'

/**
 * Text of a legal page (SPEC §9): the Markdown goes through the preview's
 * own pipeline (`renderMarkdown`, then DOMPurify in `sanitize.ts`), as
 * notes do; nothing else writes HTML here. Links to the other legal pages
 * stay in the app, in-page links scroll to their heading.
 */
interface Props {
  source: string
}

const props = defineProps<Props>()
const router = useRouter()
const { previewLabels } = useEditorLabels()
const root = ref<HTMLElement | null>(null)
const { html } = usePreviewHtml(toRef(props, 'source'), previewLabels, { githubSnippets: ref(false) })

function onClick(event: MouseEvent): void {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return
  const href = (event.target as HTMLElement).closest('a')?.getAttribute('href') ?? ''
  if (href.startsWith('/legal/')) {
    event.preventDefault()
    void router.push(href)
  } else if (href.startsWith('#')) {
    event.preventDefault()
    anchorElement(root.value, decodeFragment(href.slice(1)))?.scrollIntoView({ block: 'start' })
  }
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify (the preview's pipeline) -->
  <div
    ref="root"
    class="markdown-preview is-static"
    data-testid="legal-document-body"
    @click="onClick"
    v-html="html"
  ></div>
  <!-- eslint-enable vue/no-v-html -->
</template>
