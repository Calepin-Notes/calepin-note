<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnchorScroll } from '@/composables/useAnchorScroll'
import { useShortcutSettings } from '@/composables/useShortcutSettings'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BaseSection from '@/components/base/BaseSection.vue'
import ShortcutRow from './ShortcutRow.vue'

/**
 * Keyboard shortcuts (SPEC §8.9): every command by context, searchable,
 * each one changeable, disabled or reset. Kept on this device.
 */
const { t } = useI18n()
const { filter, groups, problemMessage, resetProblem, pluginWarning, save, disable, reset, resetAll } =
  useShortcutSettings()
const root = ref<HTMLElement | null>(null)

/** Opened from a link naming the section: brought into view. */
useAnchorScroll('shortcuts', root)
</script>

<template>
  <div id="shortcuts" ref="root" class="scroll-mt-4" data-testid="shortcuts-section">
    <BaseSection :title="t('shortcuts.title')" :description="t('shortcuts.description')">
      <div class="flex flex-wrap items-end gap-3">
        <BaseTextField v-model="filter" class="min-w-0 flex-1" :label="t('shortcuts.filter')" />
        <BaseButton variant="secondary" @click="resetAll">{{ t('shortcuts.resetAll') }}</BaseButton>
      </div>
      <p v-if="groups.length === 0" class="text-sm text-ink-soft">{{ t('common.noMatch') }}</p>
      <section v-for="group in groups" :key="group.context" :aria-labelledby="`shortcuts-${group.context}`">
        <h3 :id="`shortcuts-${group.context}`" class="text-title-group text-ink">
          {{ t(`shortcuts.contexts.${group.context}`) }}
        </h3>
        <p class="text-sm text-ink-soft">{{ t(`shortcuts.contextHelp.${group.context}`) }}</p>
        <ul class="mt-2">
          <ShortcutRow
            v-for="command in group.commands"
            :key="command.id"
            :command="command"
            :problem-of="(binding) => problemMessage(command, binding)"
            :reset-problem="resetProblem(command)"
            :warning-of="(binding) => pluginWarning(command, binding)"
            @save="save(command.id, $event)"
            @disable="disable(command.id)"
            @reset="reset(command.id)"
          />
        </ul>
      </section>
    </BaseSection>
  </div>
</template>
