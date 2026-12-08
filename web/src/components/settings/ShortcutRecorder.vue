<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { chordFromEvent } from '@/helpers/key_bindings'
import { formatBinding, isApplePlatform } from '@/helpers/key_display'
import { recordChord } from '@/helpers/key_sequences'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Records a new binding (SPEC §8.9): the keys pressed in the field, one
 * chord or a sequence of two. Escape cancels, Tab leaves the field; a
 * binding already used elsewhere is named and cannot be saved.
 */
interface Props {
  /** Message naming the command already using a binding, or `null`. */
  conflictOf: (binding: string) => string | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ save: [binding: string]; cancel: [] }>()
const { t } = useI18n()
const id = useId()
const field = ref<HTMLInputElement | null>(null)
const chords = ref<string[]>([])
let lastAt = 0
const apple = isApplePlatform(navigator)

const binding = computed(() => chords.value.join(' '))
const display = computed(() => (binding.value ? formatBinding(binding.value, apple).join(' ') : ''))
const conflict = computed(() => (binding.value ? props.conflictOf(binding.value) : null))

/** Captures the keys (DOM event handling, hence kept here). */
function onKeydown(event: KeyboardEvent): void {
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
  if (event.key === 'Tab' && plain) return
  event.preventDefault()
  if (event.key === 'Escape' && plain) return emit('cancel')
  const chord = chordFromEvent(event)
  if (!chord) return
  chords.value = recordChord(chords.value, chord, event.timeStamp - lastAt)
  lastAt = event.timeStamp
}

onMounted(() => field.value?.focus())
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="shortcut-recorder">
    <label :for="id" class="text-sm font-semibold">{{ t('shortcuts.record.label') }}</label>
    <input
      :id="id"
      ref="field"
      :value="display"
      readonly
      :placeholder="t('shortcuts.record.placeholder')"
      :aria-describedby="`${id}-help`"
      :aria-invalid="conflict ? 'true' : undefined"
      class="min-h-11 w-full rounded-control border-2 border-outline bg-white px-3 font-mono text-sm text-cocoa outline-none focus:border-coral aria-[invalid=true]:border-coral-deep"
      @keydown="onKeydown"
    />
    <p
      :id="`${id}-help`"
      class="text-sm"
      :class="conflict ? 'text-coral-deep' : 'text-cocoa-soft'"
      role="status"
    >
      {{ conflict ?? t('shortcuts.record.help') }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton :disabled="!binding || conflict !== null" @click="emit('save', binding)">{{
        t('shortcuts.record.save')
      }}</BaseButton>
      <BaseButton variant="secondary" @click="emit('cancel')">{{ t('shortcuts.record.cancel') }}</BaseButton>
    </div>
  </div>
</template>
