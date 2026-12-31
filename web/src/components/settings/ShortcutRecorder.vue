<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleAlert, Info } from 'lucide-vue-next'
import { chordFromEvent } from '@/helpers/key_bindings'
import { formatBinding, isApplePlatform } from '@/helpers/key_display'
import { useKeyNames } from '@/composables/useKeyNames'
import { isComposingKey } from '@/helpers/keyboard'
import { recordChord } from '@/helpers/key_sequences'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Records a new binding (SPEC §8.9): the keys pressed in the field, one
 * chord or a sequence of two. Escape cancels, Tab leaves the field; a
 * binding the command may not use (a bare navigation key, a key that types
 * in the editor) or already used elsewhere is explained and cannot be saved.
 */
interface Props {
  /** Why a binding cannot be saved (forbidden key, conflict), or `null`. */
  problemOf: (binding: string) => string | null
  /** What a binding takes from a plugin, or `null`: it can be saved all the same. */
  warningOf: (binding: string) => string | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ save: [binding: string]; cancel: [] }>()
const { t } = useI18n()
const { spoken } = useKeyNames()
const id = useId()
const field = ref<HTMLInputElement | null>(null)
const chords = ref<string[]>([])
let lastAt = 0
const apple = isApplePlatform(navigator)

const binding = computed(() => chords.value.join(' '))
const display = computed(() => (binding.value ? formatBinding(binding.value, apple).join(' ') : ''))
const problem = computed(() => (binding.value ? props.problemOf(binding.value) : null))
const warning = computed(() => (binding.value ? props.warningOf(binding.value) : null))

/**
 * Captures the keys (DOM event handling, hence kept here). A held key
 * repeats its keydown and an input method sends its own while composing:
 * neither is a new chord.
 */
function onKeydown(event: KeyboardEvent): void {
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
  if ((event.key === 'Tab' && plain) || isComposingKey(event)) return
  event.preventDefault()
  if (event.repeat) return
  if (event.key === 'Escape' && plain) return emit('cancel')
  const chord = chordFromEvent(event, apple)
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
      :aria-invalid="problem ? 'true' : undefined"
      class="min-h-7 pointer-coarse:min-h-11 w-full rounded-control border border-control bg-surface px-3 font-mono text-sm text-ink aria-[invalid=true]:border-danger"
      @keydown="onKeydown"
    />
    <p
      :id="`${id}-help`"
      class="flex items-start gap-1 text-sm"
      :class="problem ? 'text-danger' : warning ? 'text-ink' : 'text-ink-soft'"
      role="status"
    >
      <CircleAlert v-if="problem" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <Info v-else-if="warning" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span v-if="binding" class="sr-only">{{ spoken(binding) }}</span>
      <span class="min-w-0">{{ problem ?? warning ?? t('shortcuts.record.help') }}</span>
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton :disabled="!binding || problem !== null" @click="emit('save', binding)">{{
        t('shortcuts.record.save')
      }}</BaseButton>
      <BaseButton variant="secondary" @click="emit('cancel')">{{ t('shortcuts.record.cancel') }}</BaseButton>
    </div>
  </div>
</template>
