<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand, hasLogoTile } from '@calepin/shared/brand'
import { sidebarFitsLogo } from '@/helpers/layout'
import { startupPane } from '@/helpers/startup'
import { useColumnWidths } from '@/composables/useColumnWidths'
import { useScreen } from '@/composables/useScreen'
import { useTheme } from '@/composables/useTheme'
import { useLayoutStore } from '@/stores/layout'
import BrandLogo from '@/components/base/BrandLogo.vue'

/**
 * The columns of the notes screen before the notes of the device are read
 * (issue #325): at their place and width, with nothing of the account. A
 * phone shows one column at a time, under its own header.
 */
const { t } = useI18n()
const layout = useLayoutStore()
const { isPhone } = useScreen()
const { columnWidth } = useColumnWidths()
const { theme } = useTheme()
const compact = computed(() => !sidebarFitsLogo(columnWidth('sidebar'), hasLogoTile(theme.value)))
const pane = startupPane(window.location.search)
const showsSidebar = computed(() => (isPhone.value ? pane === 'sidebar' : !layout.isCollapsed('sidebar')))
const showsList = computed(() => (isPhone.value ? pane === 'list' : !layout.isCollapsed('list')))
const width = (column: 'sidebar' | 'list') => ({ '--width': `${columnWidth(column)}px` })
</script>

<template>
  <main class="flex min-h-0 flex-1" data-testid="startup-columns">
    <h1 class="sr-only">{{ brand.name }}</h1>
    <p role="status" class="sr-only">{{ t('common.loading') }}</p>
    <div
      v-if="showsSidebar"
      class="border-line bg-surface-muted px-2 py-2 max-md:flex-1 md:w-(--width) md:shrink-0 md:border-r"
      :style="width('sidebar')"
      data-testid="startup-column"
    >
      <BrandLogo v-if="!isPhone" small :compact="compact" />
      <div class="mt-4 flex flex-col gap-3 px-2" aria-hidden="true">
        <span v-for="row in 6" :key="row" class="h-3 rounded-full bg-hover odd:w-2/3 even:w-1/2" />
      </div>
    </div>
    <div
      v-if="showsList"
      class="border-line bg-panel px-3 py-4 max-md:flex-1 md:w-(--width) md:shrink-0 md:border-r"
      :style="width('list')"
      data-testid="startup-column"
    >
      <div class="flex flex-col gap-6" aria-hidden="true">
        <div v-for="row in 5" :key="row" class="flex flex-col gap-2">
          <span class="h-3 w-2/3 rounded-full bg-hover" />
          <span class="h-3 w-1/2 rounded-full bg-hover" />
        </div>
      </div>
    </div>
    <div class="flex-1 bg-surface max-md:hidden" />
  </main>
</template>
