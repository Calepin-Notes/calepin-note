<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, CalendarDays, GraduationCap, Package } from 'lucide-vue-next'
import { entityFieldLimits } from '@calepin/shared'
import { useAppLocale } from '@/composables/useAppLocale'
import { fillStarterPack } from '@/helpers/starter_plan'
import {
  projectStructureId,
  starterContent,
  starterStructureIds,
  type StarterStructureId,
} from '@/onboarding/starter_content'
import { templateCatalog } from '@/templates_catalog/catalog'
import { useOnboardingStore } from '@/stores/onboarding'
import BaseTextField from '@/components/base/BaseTextField.vue'
import StructureCard from './StructureCard.vue'
import TemplateThemes from './TemplateThemes.vue'

/**
 * "Pick a starting structure" (SPEC §8.6): checkbox cards, several can be
 * picked, shown in the interface language with the names they will create,
 * then the themes of the template gallery.
 */
const { t } = useI18n()
const locale = useAppLocale()
const onboarding = useOnboardingStore()

const icons: Record<StarterStructureId, Component> = {
  product: Package,
  learning: GraduationCap,
  journal: CalendarDays,
  'agent-project': Bot,
}

const content = computed(() => starterContent[locale.value])
const structures = computed(() => {
  const tokens = {
    year: String(new Date().getFullYear()),
    project: onboarding.projectName.trim() || content.value.defaultProjectName,
  }
  const catalog = templateCatalog[locale.value]
  return starterStructureIds.map((id) => ({
    id,
    pack: fillStarterPack(content.value.packs[id], tokens, catalog),
  }))
})
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="onboarding-step-structures">
    <p class="text-ui">{{ t('onboarding.structures.intro') }}</p>
    <ul class="flex flex-col gap-2" :aria-label="t('onboarding.structures.list')">
      <li v-for="{ id, pack } in structures" :key="id">
        <StructureCard
          :pack="pack"
          :title="t(`onboarding.structures.items.${id}.title`)"
          :description="t(`onboarding.structures.items.${id}.description`)"
          :icon="icons[id]"
          :checked="onboarding.selected.includes(id)"
          @update:checked="onboarding.toggleStructure(id)"
        >
          <template v-if="id === projectStructureId" #field>
            <BaseTextField
              v-model="onboarding.projectName"
              :label="t('onboarding.structures.projectName')"
              :hint="t('onboarding.structures.projectNameHint', { name: content.defaultProjectName })"
              :maxlength="entityFieldLimits.notebookName"
            />
          </template>
        </StructureCard>
      </li>
    </ul>
    <TemplateThemes />
  </div>
</template>
