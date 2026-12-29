<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import {
  appearanceOf,
  themeAppearances,
  themeFamilies,
  themeOf,
  type ThemeFamily,
  type ThemeName,
} from '@calepin/shared/brand'
import { themePreferences, type ThemePreference } from '@/helpers/theme'
import { useTheme } from '@/composables/useTheme'
import ThemePreview from './ThemePreview.vue'

/**
 * Visual theme picker (SPEC §8.9), shared by the first-entry step and the
 * settings: one card per color theme, then one per appearance (following
 * the system, light, dark), each with a miniature in its own colors. A
 * choice applies at once. Two native radio groups: arrow keys move the
 * choice, the legends name the groups, and the selected card has a check
 * mark besides its border.
 */
const { t } = useI18n()
const { family, preference, theme, setFamily, setPreference } = useTheme()
const familyGroup = useId()
const preferenceGroup = useId()

/** Color themes are shown in the appearance in use now. */
const shownAppearance = computed(() => appearanceOf(theme.value))

/** Following the system shows both halves; a forced appearance shows its own. */
function previewsOf(choice: ThemePreference): ThemeName[] {
  const appearances = choice === 'system' ? themeAppearances : [choice]
  return appearances.map((appearance) => themeOf(family.value, appearance))
}

/** Chosen: the `selected` background and a cocoa frame. The accent frame looked like an invalid field. */
const card =
  'relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-card border border-control bg-white transition-colors hover:border-cocoa-soft has-checked:border-cocoa has-checked:ring-1 has-checked:ring-cocoa has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-coral-deep'
const caption =
  'flex min-h-8 pointer-coarse:min-h-11 items-center justify-between gap-2 border-t border-outline px-2.5 text-ui font-semibold text-cocoa'
const legend = 'mb-1.5 text-xs font-semibold text-cocoa-soft'
const grid = 'grid grid-cols-2 gap-2 sm:grid-cols-3'
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="theme-picker">
    <fieldset class="min-w-0">
      <legend :class="legend">{{ t('theme.family') }}</legend>
      <div :class="grid">
        <label
          v-for="option in themeFamilies"
          :key="option"
          :class="card"
          :data-testid="`theme-card-${option}`"
        >
          <input
            type="radio"
            class="sr-only"
            :name="familyGroup"
            :value="option"
            :checked="family === option"
            @change="setFamily(option as ThemeFamily)"
          />
          <ThemePreview :theme="themeOf(option, shownAppearance)" />
          <span :class="[caption, { 'bg-selected': family === option }]">
            {{ t(`theme.families.${option}`) }}
            <Check v-if="family === option" class="size-4 shrink-0" aria-hidden="true" />
          </span>
        </label>
      </div>
    </fieldset>
    <fieldset class="min-w-0">
      <legend :class="legend">{{ t('theme.mode') }}</legend>
      <div :class="grid">
        <label
          v-for="option in themePreferences"
          :key="option"
          :class="card"
          :data-testid="`theme-mode-${option}`"
        >
          <input
            type="radio"
            class="sr-only"
            :name="preferenceGroup"
            :value="option"
            :checked="preference === option"
            @change="setPreference(option)"
          />
          <span class="grid grid-flow-col auto-cols-fr">
            <ThemePreview v-for="shown in previewsOf(option)" :key="shown" :theme="shown" />
          </span>
          <span :class="[caption, { 'bg-selected': preference === option }]">
            {{ t(`theme.modes.${option}`) }}
            <Check v-if="preference === option" class="size-4 shrink-0" aria-hidden="true" />
          </span>
        </label>
      </div>
    </fieldset>
  </div>
</template>
