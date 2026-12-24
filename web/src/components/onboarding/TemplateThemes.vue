<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppLocale } from '@/composables/useAppLocale'
import { filterGallery } from '@/helpers/template_gallery'
import { templateCatalog, type CatalogTheme } from '@/templates_catalog/catalog'
import { useOnboardingStore } from '@/stores/onboarding'

/**
 * Themes of the template gallery offered by the first-launch assistant
 * (SPEC §8.6): each one checked adds its templates to the user's, besides
 * the starting structures and in no notebook of their own.
 */
const { t } = useI18n()
const locale = useAppLocale()
const onboarding = useOnboardingStore()
const uid = useId()

const themeLabel = (theme: CatalogTheme) => t(`templates.gallery.themes.${theme}`)
const groups = computed(() =>
  filterGallery(templateCatalog[locale.value], { query: '', theme: null, themeLabel })
)
</script>

<template>
  <fieldset
    class="flex min-w-0 flex-col gap-2"
    :aria-describedby="`${uid}-hint`"
    data-testid="onboarding-template-themes"
  >
    <legend class="text-ui font-semibold text-cocoa">{{ t('onboarding.structures.themes') }}</legend>
    <p :id="`${uid}-hint`" class="text-sm text-cocoa-soft">{{ t('onboarding.structures.themesHint') }}</p>
    <div class="grid gap-2 sm:grid-cols-2">
      <label
        v-for="{ theme, entries } in groups"
        :key="theme"
        class="flex cursor-pointer items-start gap-3 rounded-card border bg-white p-3 pointer-coarse:min-h-11"
        :class="onboarding.selectedThemes.includes(theme) ? 'border-coral-deep' : 'border-outline'"
      >
        <input
          type="checkbox"
          :checked="onboarding.selectedThemes.includes(theme)"
          :aria-labelledby="`${uid}-${theme}`"
          :aria-describedby="`${uid}-${theme}-templates`"
          class="mt-1 size-4 shrink-0 cursor-pointer accent-coral-deep"
          @change="onboarding.toggleTheme(theme)"
        />
        <span class="flex min-w-0 flex-col">
          <span :id="`${uid}-${theme}`" class="text-ui font-semibold text-cocoa">{{
            themeLabel(theme)
          }}</span>
          <span :id="`${uid}-${theme}-templates`" class="text-sm text-cocoa-soft">
            {{ entries.map((entry) => entry.title).join(', ') }}
          </span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
