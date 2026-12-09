<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CommandInfo } from '@/commands/types'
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
  /** Why the defaults cannot be restored (another command took them), or `null`. */
  resetProblem?: string | null
}

const props = withDefaults(defineProps<Props>(), { resetProblem: null })
const emit = defineEmits<{ save: [binding: string]; disable: []; reset: [] }>()
const { t } = useI18n()
const id = useId()
const recording = ref(false)
const changeButton = ref<InstanceType<typeof BaseButton> | null>(null)

/** Closes the recorder, the focus back on Change (not lost on the page). */
async function stopRecording(): Promise<void> {
  recording.value = false
  await nextTick()
  const button = changeButton.value?.$el as HTMLElement | undefined
  button?.focus()
}

function save(binding: string): void {
  void stopRecording()
  emit('save', binding)
}
</script>

<template>
  <li
    class="flex flex-col gap-2 border-t-2 border-outline py-2 first:border-t-0"
    :data-command="props.command.id"
  >
    <div class="flex flex-wrap items-center gap-2">
      <span class="min-w-0 flex-1 text-sm text-cocoa">{{ t(props.command.label) }}</span>
      <span v-if="props.command.customized" class="font-mono text-xs text-cocoa-soft">{{
        t('shortcuts.customized')
      }}</span>
      <span class="flex flex-wrap gap-2" data-testid="shortcut-bindings">
        <BaseKbd v-for="binding in props.command.bindings" :key="binding" :binding="binding" />
        <span v-if="props.command.bindings.length === 0" class="text-sm text-cocoa-soft">{{
          t('shortcuts.none')
        }}</span>
      </span>
    </div>
    <ShortcutRecorder v-if="recording" :problem-of="props.problemOf" @save="save" @cancel="stopRecording" />
    <div v-else class="flex flex-wrap gap-2">
      <BaseButton
        ref="changeButton"
        variant="secondary"
        :aria-label="t('shortcuts.changeFor', { command: t(props.command.label) })"
        @click="recording = true"
        >{{ t('shortcuts.change') }}</BaseButton
      >
      <BaseButton
        v-if="props.command.bindings.length > 0"
        variant="secondary"
        :aria-label="t('shortcuts.disableFor', { command: t(props.command.label) })"
        @click="emit('disable')"
        >{{ t('shortcuts.disable') }}</BaseButton
      >
      <BaseButton
        v-if="props.command.customized"
        variant="secondary"
        :disabled="props.resetProblem !== null"
        :aria-label="t('shortcuts.resetFor', { command: t(props.command.label) })"
        :aria-describedby="props.resetProblem ? `${id}-reset` : undefined"
        @click="emit('reset')"
        >{{ t('shortcuts.reset') }}</BaseButton
      >
    </div>
    <p
      v-if="!recording && props.command.customized && props.resetProblem"
      :id="`${id}-reset`"
      class="text-sm text-cocoa-soft"
    >
      {{ props.resetProblem }}
    </p>
  </li>
</template>
