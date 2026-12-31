<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CommandInfo } from '@/commands/types'
import { commandLabel } from '@/helpers/command_label'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseKbd from '@/components/base/BaseKbd.vue'
import ShortcutRecorder from './ShortcutRecorder.vue'

/**
 * One command of the shortcut list: its bindings, and buttons to change,
 * disable or reset them (SPEC §8.9).
 */
interface Props {
  command: CommandInfo & { customized: boolean }
  /** Why a binding cannot be saved (forbidden key, conflict), or `null`. */
  problemOf: (binding: string) => string | null
  /** Why the default shortcut cannot be restored (conflict), or `null`. */
  resetProblem: string | null
  /** What a binding takes from a plugin, or `null`: it can be saved all the same. */
  warningOf: (binding: string) => string | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ save: [binding: string]; disable: []; reset: [] }>()
const { t } = useI18n()
const recording = ref(false)
/** A restore was refused: its reason shows for as long as it holds. */
const resetRefused = ref(false)
const warnings = computed(() =>
  props.command.bindings.map(props.warningOf).filter((warning) => warning !== null)
)
const label = computed(() => commandLabel(props.command, t))

function save(binding: string): void {
  recording.value = false
  emit('save', binding)
}

function reset(): void {
  resetRefused.value = props.resetProblem !== null
  if (!resetRefused.value) emit('reset')
}

watch(
  () => [props.resetProblem, props.command.customized],
  ([problem, customized]) => {
    if (problem === null || !customized) resetRefused.value = false
  }
)
</script>

<template>
  <li class="flex flex-col gap-2 border-t border-line py-2 first:border-t-0" :data-command="props.command.id">
    <div class="flex flex-wrap items-center gap-2">
      <span class="min-w-0 flex-1 text-sm text-ink">{{ label }}</span>
      <span v-if="props.command.customized" class="font-mono text-xs text-ink-soft">{{
        t('shortcuts.customized')
      }}</span>
      <span class="flex flex-wrap gap-2" data-testid="shortcut-bindings">
        <BaseKbd v-for="binding in props.command.bindings" :key="binding" :binding="binding" />
        <span v-if="props.command.bindings.length === 0" class="text-sm text-ink-soft">{{
          t('shortcuts.none')
        }}</span>
      </span>
    </div>
    <ShortcutRecorder
      v-if="recording"
      :problem-of="props.problemOf"
      :warning-of="props.warningOf"
      @save="save"
      @cancel="recording = false"
    />
    <div v-else class="flex flex-wrap gap-2">
      <BaseButton
        variant="secondary"
        :aria-label="t('shortcuts.changeFor', { command: label })"
        @click="recording = true"
        >{{ t('shortcuts.change') }}</BaseButton
      >
      <BaseButton
        v-if="props.command.bindings.length > 0"
        variant="secondary"
        :aria-label="t('shortcuts.disableFor', { command: label })"
        @click="emit('disable')"
        >{{ t('shortcuts.disable') }}</BaseButton
      >
      <BaseButton
        v-if="props.command.customized"
        variant="secondary"
        :aria-label="t('shortcuts.resetFor', { command: label })"
        @click="reset"
        >{{ t('shortcuts.reset') }}</BaseButton
      >
    </div>
    <BaseAlert v-if="warnings.length > 0 && !recording">{{ warnings.join(' ') }}</BaseAlert>
    <BaseAlert v-if="resetRefused && !recording" tone="error">{{ props.resetProblem }}</BaseAlert>
  </li>
</template>
