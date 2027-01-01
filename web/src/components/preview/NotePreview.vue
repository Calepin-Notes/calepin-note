<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'
import 'katex/dist/katex.min.css'
import { matchesShortcut } from '@/helpers/keyboard'
import type { ListKind, ListTarget } from '@/helpers/list_conversion'
import { decodeFragment, parseNoteLink, type NoteLink } from '@/helpers/note_links'
import { blockIndexForLine, lineAtScroll } from '@/helpers/source_lines'
import { anchorElement, copyCodeBlock } from '@/helpers/preview_dom'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { usePreviewDiagrams } from '@/composables/usePreviewDiagrams'
import { usePreviewHtml } from '@/composables/usePreviewHtml'
import { usePreviewImages } from '@/composables/usePreviewImages'
import { usePreviewSearch } from '@/composables/usePreviewSearch'
import { listKindAt } from '@/markdown/lists'
import { useEditorStore } from '@/stores/editor'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import ImageViewer from './ImageViewer.vue'
import ListConvertMenu from './ListConvertMenu.vue'
import PreviewSearch from './PreviewSearch.vue'

/**
 * Rendered note (SPEC §8.3): highlighted code with copy buttons, diagrams,
 * math, find in the preview; tasks can be checked and note links opened.
 */
interface Props {
  source: string
  /** Id of the note when its source is being edited. */
  noteId?: string
  readOnly?: boolean
  /** Terms of the note list's search, marked in the preview. */
  highlightTerms?: readonly string[]
}

const props = withDefaults(defineProps<Props>(), {
  noteId: undefined,
  readOnly: false,
  highlightTerms: () => [],
})
const emit = defineEmits<{
  toggleTask: [line: number]
  convertList: [line: number, target: ListTarget]
  openLink: [link: NoteLink]
  scroll: [line: number]
  deleteImage: [id: string]
}>()
const { t } = useI18n()
const { previewLabels } = useEditorLabels()
const root = ref<HTMLElement | null>(null)
const scroller = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const editor = useEditorStore()
const plugins = usePluginRegistryStore()
/** Lists can be converted where the note can be changed only. */
const labels = computed(() =>
  props.readOnly || !props.noteId
    ? previewLabels.value
    : { ...previewLabels.value, convertList: t('editor.preview.convertList') }
)
const { html } = usePreviewHtml(toRef(props, 'source'), labels, {
  editedNote: toRef(props, 'noteId'),
  paused: fullscreen,
  githubSnippets: computed(() => editor.preferences.githubSnippets),
  plugins: computed(() => plugins.markdown),
})
const diagrams = usePreviewDiagrams(root, html, fullscreen)
const search = usePreviewSearch(root, html, toRef(props, 'highlightTerms'))
const images = usePreviewImages(
  root,
  html,
  computed(() => t('editor.preview.imageUnavailable'))
)
const isEmpty = computed(() => props.source.trim() === '')

function copyCode(button: HTMLElement): void {
  void copyCodeBlock(button, t('editor.preview.copied'))
}

/** The open conversion menu: the button it hangs from, and the list it is about. */
const listMenu = shallowRef<{ anchor: HTMLElement; line: number; kind: ListKind | null } | null>(null)
/** Line of the list just converted, whose button had the focus. */
let convertedLine: number | null = null

/** A render replaces the buttons: the menu goes, and the focus is given back to the converted list. */
function onRendered(): void {
  listMenu.value = null
  const line = convertedLine
  convertedLine = null
  if (line === null || (document.activeElement ?? document.body) !== document.body) return
  const list = root.value?.querySelector(`.convertible-list > [data-source-line="${line}"]`)
  const button = list?.parentElement?.querySelector<HTMLElement>('[data-action="convert-list"]')
  // Plain text has no button any more.
  const target = button ?? scroller.value
  target?.focus({ preventScroll: true })
}
watch(html, onRendered, { flush: 'post' })

function onListButton(anchor: HTMLElement): void {
  const list = anchor.closest('.convertible-list')?.querySelector<HTMLElement>('[data-source-line]')
  const line = Number(list?.dataset.sourceLine)
  if (props.readOnly || !(line > 0)) return
  const isOpen = listMenu.value?.anchor === anchor
  listMenu.value = isOpen ? null : { anchor, line, kind: listKindAt(props.source, line - 1) }
}

function onConvert(target: ListTarget): void {
  const menu = listMenu.value
  if (!menu) return
  menu.anchor.focus({ preventScroll: true })
  listMenu.value = null
  if (target === menu.kind) return
  convertedLine = menu.line
  emit('convertList', menu.line, target)
}

function onTask(input: HTMLInputElement, event: Event): void {
  event.preventDefault()
  const line = Number(input.closest('[data-source-line]')?.getAttribute('data-source-line'))
  if (!props.readOnly && line > 0) emit('toggleTask', line)
}

/** In-page links (`#heading`, footnotes): ids carry the sanitizer's prefix. */
function onAnchor(fragment: string, event: Event): void {
  event.preventDefault()
  scrollToHeading(decodeFragment(fragment))
}

/** Delegated clicks on what the renderer wrote into the HTML. */
function onClick(event: MouseEvent): void {
  const target = event.target as HTMLElement
  const button = target.closest<HTMLElement>('[data-action]')
  if (button?.dataset.action === 'copy-code') return copyCode(button)
  if (button?.dataset.action === 'convert-list') return onListButton(button)
  if (button?.dataset.action && diagrams.onAction(button.dataset.action, button)) return
  if (target instanceof HTMLInputElement && target.classList.contains('task-list-item-checkbox'))
    return onTask(target, event)
  const href = target.closest('a')?.getAttribute('href') ?? ''
  if (href.startsWith('#')) return onAnchor(href.slice(1), event)
  const link = parseNoteLink(href)
  if (!link) return
  event.preventDefault()
  emit('openLink', link)
}

/** Closes the viewer and lets it leave the DOM before the file (and its object URL) is deleted. */
async function onDeleteImage(id: string): Promise<void> {
  images.close()
  await nextTick()
  emit('deleteImage', id)
}

function onKeydown(event: KeyboardEvent): void {
  if (images.onKeydown(event) || diagrams.onKeydown(event)) return
  if (!matchesShortcut(event, { key: 'f', mod: true })) return
  event.preventDefault()
  search.open.value = true
}

/** Scrolls so that the block holding a source line (1-based) is at the top. */
function scrollToLine(line: number, smooth = false): void {
  const blocks = [...(root.value?.querySelectorAll<HTMLElement>('[data-source-line]') ?? [])]
  const block =
    blocks[
      blockIndexForLine(
        blocks.map((element) => Number(element.dataset.sourceLine)),
        line
      )
    ]
  if (!block || !scroller.value) return
  const top =
    block.getBoundingClientRect().top - scroller.value.getBoundingClientRect().top + scroller.value.scrollTop
  scroller.value.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
}

/** Source line at the top of the view, for the note outline (reads the live layout). */
function topLine(): number {
  const box = scroller.value
  if (!box) return 1
  const offset = box.getBoundingClientRect().top - box.scrollTop
  const blocks = [...(root.value?.querySelectorAll<HTMLElement>('[data-source-line]') ?? [])].map(
    (element) => ({
      line: Number(element.dataset.sourceLine),
      top: element.getBoundingClientRect().top - offset,
    })
  )
  return lineAtScroll(blocks, box.scrollTop)
}

function scrollToHeading(slug: string): void {
  anchorElement(root.value, slug)?.scrollIntoView({ block: 'start' })
}

defineExpose({ scrollToLine, scrollToHeading, topLine, openSearch: () => (search.open.value = true) })
</script>

<template>
  <section
    :aria-label="t('editor.preview.label')"
    class="relative flex min-h-0 flex-1 flex-col"
    data-testid="note-preview"
    @keydown="onKeydown"
  >
    <div class="absolute top-0 right-0 z-10 flex items-center gap-1">
      <PreviewSearch
        v-if="search.open.value"
        v-model="search.query.value"
        :count="search.count.value"
        :current="search.current.value"
        @next="search.next"
        @previous="search.previous"
        @close="search.close"
      />
      <BaseIconButton v-else :label="t('editor.preview.search')" @click="search.open.value = true">
        <Search class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <div
      ref="scroller"
      class="preview-scroller min-h-0 flex-1 overflow-y-auto pl-(--reading-inset)"
      tabindex="0"
      @scroll.passive="emit('scroll', topLine())"
    >
      <p v-if="isEmpty" class="pt-3 text-sm text-ink-soft">
        {{ t('editor.preview.empty') }}
      </p>
      <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify -->
      <div
        v-else
        ref="root"
        class="markdown-preview"
        @click="onClick"
        @dblclick="images.onDoubleClick"
        @wheel="diagrams.onWheel"
        @pointerdown="diagrams.onPointerDown"
        v-html="html"
      ></div>
      <!-- eslint-enable vue/no-v-html -->
    </div>
    <ListConvertMenu
      v-if="listMenu"
      :key="listMenu.line"
      :anchor="listMenu.anchor"
      :kind="listMenu.kind"
      @select="onConvert"
      @close="listMenu = null"
    />
    <ImageViewer
      :images="images.viewer.value?.images ?? []"
      :index="images.viewer.value?.index ?? null"
      :read-only="props.readOnly"
      @close="images.close"
      @move="images.move"
      @delete="onDeleteImage"
    />
  </section>
</template>
