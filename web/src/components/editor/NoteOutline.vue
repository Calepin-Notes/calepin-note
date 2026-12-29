<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ListTree } from 'lucide-vue-next'
import { currentHeadingIndex, outlineDepths } from '@/helpers/outline'
import { useRovingFocus } from '@/composables/useRovingFocus'
import { noteHeadings } from '@/markdown/headings'
import { useEditorStore } from '@/stores/editor'
import BasePopover from '@/components/base/BasePopover.vue'

/**
 * Outline of the open note (SPEC §8.1, §8.5): its headings, indented by
 * level; choosing one jumps to it in the editor and the preview, and the
 * section holding the cursor (or the top of the view) is marked.
 */
interface Props {
  /** Note the body belongs to: a chosen heading is revealed in it. */
  noteId: string
  body: string
  /** Keys that open the outline, shown in its tooltip. */
  binding?: string | undefined
}

const props = withDefaults(defineProps<Props>(), { binding: undefined })
const { t } = useI18n()
const editor = useEditorStore()
const popover = ref<InstanceType<typeof BasePopover> | null>(null)
const list = ref<HTMLElement | null>(null)
/** Up, Down, Home and End move between the headings. */
const onArrows = useRovingFocus(list, 'button', 'vertical', 'stop')

const headings = computed(() => noteHeadings(props.body))
const depths = computed(() => outlineDepths(headings.value))
const current = computed(() => currentHeadingIndex(headings.value, editor.activeLine))
const indents = ['pl-3', 'pl-6', 'pl-9', 'pl-12', 'pl-15', 'pl-18']

watch(
  () => editor.outlineRequest,
  () => void popover.value?.show()
)
</script>

<template>
  <BasePopover ref="popover" :label="t('editor.outline.label')" :binding="props.binding">
    <template #icon><ListTree class="size-4" aria-hidden="true" /></template>
    <p v-if="headings.length === 0" class="text-sm text-ink-soft">{{ t('editor.outline.empty') }}</p>
    <nav
      v-else
      ref="list"
      :aria-label="t('editor.outline.label')"
      class="-mx-2 max-h-96 overflow-y-auto"
      data-testid="note-outline"
      @keydown="onArrows"
    >
      <ul class="flex flex-col">
        <li v-for="(heading, index) in headings" :key="`${heading.line}-${heading.slug}`">
          <button
            type="button"
            class="flex min-h-7 pointer-coarse:min-h-11 w-full items-center rounded-tile pr-3 text-left text-sm text-ink hover:bg-hover aria-[current=location]:bg-selected aria-[current=location]:font-semibold"
            :class="indents[Math.min(depths[index] ?? 0, indents.length - 1)]"
            :aria-current="index === current ? 'location' : undefined"
            @click="editor.revealLine(props.noteId, heading.line)"
          >
            <span class="truncate">{{ heading.text || t('editor.outline.untitled') }}</span>
          </button>
        </li>
      </ul>
    </nav>
  </BasePopover>
</template>
