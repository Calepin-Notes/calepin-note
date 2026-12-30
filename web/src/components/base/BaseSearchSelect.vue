<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { isComposingKey } from '@/helpers/keyboard'
import { useActiveOption } from '@/composables/useActiveOption'
import { useAnchoredPanel } from '@/composables/useAnchoredPanel'
import type { SelectOption } from './BaseSelect.vue'
import BaseFuzzyText from './BaseFuzzyText.vue'

/**
 * A select whose list is filtered by fuzzy search (notebook menus, SPEC
 * §8.5). The button opens a panel with a search field (combobox) above
 * the matching options: arrows move, Enter picks, Escape closes and gives
 * the focus back to the button. The panel is drawn above everything, so a
 * dialog holding the field does not cut it.
 */
interface Props {
  label: string
  options: readonly SelectOption[]
  hideLabel?: boolean
  placeholder?: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { hideLabel: false, placeholder: '', disabled: false })
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const id = useId()
const open = ref(false)
const query = ref('')
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const { position, show: showPanel, place } = useAnchoredPanel(trigger, panel, open)

const matches = computed(() => fuzzyFilter(props.options, query.value, (option) => option.label))
const { active, onArrow } = useActiveOption(matches, { keyOf: (option) => option.value, resetOn: query })
const current = computed(
  () => props.options.find((option) => option.value === model.value)?.label ?? props.placeholder
)

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

function close(restoreFocus = false) {
  open.value = false
  document.removeEventListener('pointerdown', onDocumentPointer)
  if (restoreFocus) trigger.value?.focus()
}

async function show() {
  if (open.value || props.disabled) return close()
  query.value = ''
  open.value = true
  document.addEventListener('pointerdown', onDocumentPointer)
  await showPanel()
  input.value?.focus()
}

function choose(option: SelectOption | undefined) {
  if (!option) return
  close(true)
  model.value = option.value
}

function onKeydown(event: KeyboardEvent) {
  if (isComposingKey(event) || onArrow(event)) return
  if (event.key === 'Enter') {
    event.preventDefault()
    choose(matches.value[active.value])
  }
}

/** Escape closes an open list only: closed, it is left to a surrounding dialog. */
function onEscape(event: KeyboardEvent) {
  if (!open.value) return
  event.stopPropagation()
  event.preventDefault()
  close(true)
}

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !root.value?.contains(next)) close()
}

/** Filtering changes the height of a list placed above its button. */
watch(matches, place, { flush: 'post' })
onBeforeUnmount(() => close())
</script>

<template>
  <div
    ref="root"
    class="relative flex min-w-0 flex-col gap-1"
    @keydown.escape="onEscape"
    @focusout="onFocusOut"
  >
    <span
      :id="`${id}-label`"
      class="text-xs font-semibold text-ink-soft"
      :class="{ 'sr-only': props.hideLabel }"
      >{{ props.label }}</span
    >
    <button
      :id="id"
      ref="trigger"
      type="button"
      :disabled="props.disabled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-labelledby="`${id}-label ${id}`"
      class="flex min-h-7 pointer-coarse:min-h-11 min-w-0 items-center justify-between gap-2 rounded-control border border-control bg-surface px-2.5 text-left text-sm max-md:pointer-coarse:text-base text-ink disabled:cursor-not-allowed disabled:opacity-60"
      @click="show"
    >
      <span class="truncate" :class="{ 'text-ink-soft': !model }">{{ current }}</span>
      <ChevronDown class="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
    </button>
    <div
      v-if="open"
      ref="panel"
      popover="manual"
      class="fixed inset-auto m-0 flex min-w-56 flex-col gap-1 rounded-control border border-line bg-surface p-1 text-ink shadow-float"
      :style="{ top: `${position.top}px`, left: `${position.left}px`, width: `${position.width}px` }"
    >
      <input
        ref="input"
        v-model="query"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        aria-expanded="true"
        :aria-label="t('common.filterOptions', { label: props.label })"
        :aria-controls="`${id}-list`"
        :aria-activedescendant="matches.length > 0 ? `${id}-option-${active}` : undefined"
        :placeholder="t('common.filterPlaceholder')"
        class="min-h-7 pointer-coarse:min-h-11 w-full rounded-tile border border-control px-2.5 text-sm"
        @keydown="onKeydown"
      />
      <ul :id="`${id}-list`" role="listbox" :aria-label="props.label" class="max-h-64 overflow-y-auto">
        <li
          v-for="(option, index) in matches"
          :id="`${id}-option-${index}`"
          :key="option.value"
          role="option"
          :aria-selected="index === active"
          :aria-current="option.value === model ? 'true' : undefined"
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center rounded-tile px-2 text-sm text-ink -outline-offset-2 aria-selected:bg-surface-muted aria-selected:outline-2 aria-selected:outline-accent-strong aria-[current=true]:font-semibold hover:bg-hover"
          @mousedown.prevent="choose(option)"
        >
          <BaseFuzzyText :text="option.label" :query="query" />
        </li>
      </ul>
      <p v-if="matches.length === 0" class="px-3 py-2 text-sm text-ink-soft">{{ t('common.noMatch') }}</p>
    </div>
  </div>
</template>
