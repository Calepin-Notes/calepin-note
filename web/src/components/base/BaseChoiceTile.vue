<script setup lang="ts" generic="T extends string">
/**
 * One choice of a group shown by a picture (theme, notebook icon), over a
 * native radio input out of sight: arrow keys move the choice. Goes
 * into a `fieldset` whose legend names the group. `chosen` tells the
 * content of the slot what to add besides the frame (check mark, caption).
 */
interface Props {
  /** Shared by the tiles of the group. */
  name: string
  value: T
  /** Name of the choice when the content has no text. */
  label?: string
  /** `card`: framed, as wide as its column. `icon`: a square the size of a control. */
  size?: 'card' | 'icon'
}

const props = withDefaults(defineProps<Props>(), { label: undefined, size: 'card' })
const model = defineModel<string>({ required: true })

/** Chosen: the `selected` background and an ink frame. The accent frame looked like an invalid field. */
const sizes = {
  card: 'min-w-0 flex-col overflow-hidden rounded-card border-control bg-surface hover:border-ink-soft has-checked:border-ink has-checked:ring-1 has-checked:ring-ink has-focus-visible:outline-offset-2',
  icon: 'size-7 pointer-coarse:size-11 items-center justify-center rounded-tile border-transparent hover:bg-hover has-checked:border-ink has-checked:bg-selected',
} as const

/** An icon has no text to click: its input covers it. Over a card, it would hide the text from the pointer. */
const inputs = { card: 'sr-only', icon: 'absolute inset-0 cursor-pointer opacity-0' } as const
</script>

<template>
  <label
    class="relative flex cursor-pointer border transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent-strong"
    :class="sizes[props.size]"
  >
    <input
      type="radio"
      :class="inputs[props.size]"
      :name="props.name"
      :value="props.value"
      :checked="model === props.value"
      :aria-label="props.label"
      @change="model = props.value"
    />
    <slot :chosen="model === props.value" />
  </label>
</template>
