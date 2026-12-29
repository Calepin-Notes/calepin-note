<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppLocale } from '@/composables/useAppLocale'
import { filterGallery } from '@/helpers/template_gallery'
import { templateCatalog, type CatalogTheme } from '@/templates_catalog/catalog'
import { useOnboardingStore } from '@/stores/onboarding'
import BaseChoiceCard from '@/components/base/BaseChoiceCard.vue'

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
    <legend class="text-ui font-semibold text-ink">{{ t('onboarding.structures.themes') }}</legend>
    <p :id="`${uid}-hint`" class="text-sm text-ink-soft">{{ t('onboarding.structures.themesHint') }}</p>
    <div class="grid gap-2 sm:grid-cols-2">
      <BaseChoiceCard
        v-for="{ theme, entries } in groups"
        :key="theme"
        :model-value="onboarding.selectedThemes.includes(theme)"
        :title="themeLabel(theme)"
        :description="entries.map((entry) => entry.title).join(', ')"
        @update:model-value="onboarding.toggleTheme(theme)"
      />
    </div>
  </fieldset>
</template>
