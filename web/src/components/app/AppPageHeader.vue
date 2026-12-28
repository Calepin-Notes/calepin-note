<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { useScreen } from '@/composables/useScreen'
import BaseButton from '@/components/base/BaseButton.vue'
import AccountMenu from './AccountMenu.vue'
import SyncIndicator from './SyncIndicator.vue'

/**
 * First row of a page without the sidebar (settings, help, statistics,
 * issue #310): back to the notes, the title and, except on a phone whose own
 * header holds them, the sync status and the account menu. It stays in view
 * while the page scrolls (not on a phone): the page gives it its room with
 * `md:scroll-pt-*`.
 */
interface Props {
  title: string
  backLabel: string
}

const props = defineProps<Props>()
const { isPhone } = useScreen()
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-3 md:sticky md:top-0 md:z-20 md:-mx-3 md:-mt-2 md:bg-cream md:px-3 md:py-2"
    data-testid="page-header"
  >
    <BaseButton variant="secondary" :to="{ name: 'home' }">
      <ArrowLeft class="size-4" aria-hidden="true" />
      {{ props.backLabel }}
    </BaseButton>
    <h1 class="font-display text-lg font-semibold text-cocoa">{{ props.title }}</h1>
    <div v-if="!isPhone" class="ml-auto flex items-center gap-2">
      <SyncIndicator />
      <AccountMenu />
    </div>
  </div>
</template>
