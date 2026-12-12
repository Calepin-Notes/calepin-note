<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { legalPages, legalPath } from '@/legal/documents'

/**
 * Links to the three legal pages (SPEC §9), under the sign-in and sign-up
 * forms, on the legal pages themselves and in the settings.
 */
interface Props {
  align?: 'center' | 'start'
}

const props = withDefaults(defineProps<Props>(), { align: 'center' })
const { t } = useI18n()
</script>

<template>
  <nav :aria-label="t('legal.links')" data-testid="legal-links">
    <ul
      class="flex flex-wrap items-center gap-x-4 gap-y-1"
      :class="props.align === 'center' ? 'justify-center text-xs' : 'justify-start text-sm'"
    >
      <li v-for="page in legalPages" :key="page">
        <RouterLink
          :to="legalPath(page)"
          class="inline-flex items-center py-1 text-cocoa-soft underline underline-offset-2 hover:text-cocoa pointer-coarse:min-h-11"
        >
          {{ t(`legal.pages.${page}`) }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
