<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useShortcutSettings } from '@/composables/useShortcutSettings'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import SettingsSection from './SettingsSection.vue'
import ShortcutRow from './ShortcutRow.vue'

/**
 * Keyboard shortcuts (SPEC §8.9): every command by context, searchable,
 * each one changeable, disabled or reset. Kept on this device.
 */
const { t } = useI18n()
const route = useRoute()
const { filter, groups, problemMessage, resetProblem, save, disable, reset, resetAll } = useShortcutSettings()
const root = ref<HTMLElement | null>(null)

/** Opened from the palette or the `?` key: brought into view. */
onMounted(() => {
  if (route?.hash === '#shortcuts') root.value?.scrollIntoView?.({ block: 'start' })
})
</script>

<template>
  <div id="shortcuts" ref="root" class="scroll-mt-4" data-testid="shortcuts-section">
    <SettingsSection :title="t('shortcuts.title')" :description="t('shortcuts.description')">
      <div class="flex flex-wrap items-end gap-3">
        <BaseTextField v-model="filter" class="min-w-0 flex-1" :label="t('shortcuts.filter')" />
        <BaseButton variant="secondary" @click="resetAll">{{ t('shortcuts.resetAll') }}</BaseButton>
      </div>
      <p v-if="groups.length === 0" class="text-sm text-cocoa-soft">{{ t('common.noMatch') }}</p>
      <section v-for="group in groups" :key="group.context" :aria-labelledby="`shortcuts-${group.context}`">
        <h3 :id="`shortcuts-${group.context}`" class="text-sm font-semibold text-cocoa">
          {{ t(`shortcuts.contexts.${group.context}`) }}
        </h3>
        <p class="text-sm text-cocoa-soft">{{ t(`shortcuts.contextHelp.${group.context}`) }}</p>
        <ul class="mt-2">
          <ShortcutRow
            v-for="command in group.commands"
            :key="command.id"
            :command="command"
            :problem-of="(binding) => problemMessage(command, binding)"
            :reset-problem="resetProblem(command.id)"
            @save="save(command.id, $event)"
            @disable="disable(command.id)"
            @reset="reset(command.id)"
          />
        </ul>
      </section>
    </SettingsSection>
  </div>
</template>
