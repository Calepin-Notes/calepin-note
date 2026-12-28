<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Folder, Hash, Heading, ListChecks, Puzzle, Search, Terminal } from 'lucide-vue-next'
import { isComposingKey } from '@/helpers/keyboard'
import { parsePaletteQuery, searchPalette, type PaletteItem, type PaletteKind } from '@/helpers/palette'
import { useActiveOption } from '@/composables/useActiveOption'
import { useCommandPalette } from '@/composables/useCommandPalette'
import { useModalDialog } from '@/composables/useModalDialog'
import { usePaletteStore } from '@/stores/palette'
import BaseFuzzyText from '@/components/base/BaseFuzzyText.vue'
import BaseKbd from '@/components/base/BaseKbd.vue'

/**
 * Command palette (Ctrl/Cmd+K, SPEC §8.5): fuzzy search over commands,
 * notebooks, tags, and the headings and tasks of the open note. A modal
 * dialog (focus trapped by the browser) holding a combobox and its list.
 */
const { t } = useI18n()
const palette = usePaletteStore()
const { items, choose } = useCommandPalette()
const id = useId()
const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const query = ref('')

const results = computed(() => searchPalette(items.value, query.value))
const searched = computed(() => parsePaletteQuery(query.value).text)
const { active, onArrow } = useActiveOption(results, { keyOf: (item) => item.key, resetOn: query })

const icons: Record<PaletteKind, Component> = {
  command: Terminal,
  notebook: Folder,
  tag: Hash,
  heading: Heading,
  task: ListChecks,
  plugin: Puzzle,
}

/** What an item is: its kind, or for a plugin's item the name of its source. */
function kindOf(item: PaletteItem): string {
  return item.source?.name ?? t(`commands.palette.kinds.${item.kind}`)
}

/**
 * Modal dialog following the store (asked for before the shell was on
 * screen: shown as soon as it is); the focus goes back where it was.
 */
useModalDialog(dialog, {
  isOpen: () => palette.open,
  onClosed: () => palette.close(),
  onShown: async () => {
    query.value = palette.initialQuery
    await nextTick()
    input.value?.focus()
  },
})
// Never left open without a dialog to show it (Ctrl/Cmd+K would do nothing).
onBeforeUnmount(() => palette.close())

function onKeydown(event: KeyboardEvent): void {
  if (isComposingKey(event) || onArrow(event)) return
  const item = results.value[active.value]
  if (event.key !== 'Enter' || !item) return
  event.preventDefault()
  void choose(item)
}

/** Keeps the highlighted option in view while moving with the arrows. */
watch(active, async (index) => {
  await nextTick()
  document.getElementById(`${id}-option-${index}`)?.scrollIntoView?.({ block: 'nearest' })
})
</script>

<template>
  <dialog
    ref="dialog"
    :aria-label="t('commands.palette.title')"
    class="mx-auto mt-16 w-11/12 max-w-2xl rounded-card border border-outline bg-cream p-3 text-cocoa backdrop:bg-scrim/30"
    data-testid="command-palette"
    @click.self="palette.close()"
  >
    <div v-if="palette.open" class="flex flex-col gap-2">
      <div
        class="flex items-center gap-2 rounded-control border border-outline bg-white px-3 outline-offset-1 outline-coral-deep has-[input:focus-visible]:outline-2"
      >
        <Search class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
        <input
          ref="input"
          v-model="query"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          aria-expanded="true"
          :aria-label="t('commands.palette.search')"
          :aria-controls="`${id}-list`"
          :aria-activedescendant="results.length > 0 ? `${id}-option-${active}` : undefined"
          :placeholder="t('commands.palette.placeholder')"
          class="min-h-7 pointer-coarse:min-h-11 w-full bg-transparent text-ui pointer-coarse:text-base outline-none"
          @keydown="onKeydown"
        />
      </div>
      <ul
        :id="`${id}-list`"
        role="listbox"
        :aria-label="t('commands.palette.results')"
        class="max-h-96 overflow-y-auto"
      >
        <li
          v-for="(item, index) in results"
          :id="`${id}-option-${index}`"
          :key="item.key"
          role="option"
          :aria-selected="index === active"
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-3 rounded-tile px-3 text-sm -outline-offset-2 aria-selected:bg-butter aria-selected:outline-2 aria-selected:outline-coral-deep hover:bg-butter"
          @click="void choose(item)"
          @mousemove="active = index"
        >
          <component :is="icons[item.kind]" class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
          <BaseFuzzyText
            :text="item.label"
            :query="searched"
            class="min-w-0 flex-1 truncate"
            :class="{ 'line-through': item.done }"
          />
          <span class="font-mono text-xs text-cocoa-soft">{{ kindOf(item) }}</span>
          <BaseKbd v-if="item.bindings?.[0]" :binding="item.bindings[0]" />
        </li>
      </ul>
      <p v-if="results.length === 0" class="px-3 py-2 text-sm text-cocoa-soft">{{ t('common.noMatch') }}</p>
      <p class="px-1 font-mono text-xs text-cocoa-soft">{{ t('commands.palette.hint') }}</p>
    </div>
  </dialog>
</template>
