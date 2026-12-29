<script setup lang="ts">
import { computed } from 'vue'
import { hasLogoTile } from '@calepin/shared/brand'
import { sidebarFitsLogo } from '@/helpers/layout'
import { useTheme } from '@/composables/useTheme'
import { useLayoutStore } from '@/stores/layout'
import AccountMenu from '@/components/app/AccountMenu.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'

/**
 * Top of the sidebar on a computer or a tablet (issue #310): the logo (its
 * symbol alone in a narrow sidebar) and the account menu.
 */
const layout = useLayoutStore()
const { theme } = useTheme()
const compact = computed(() => !sidebarFitsLogo(layout.columns.sidebar.width, hasLogoTile(theme.value)))
</script>

<template>
  <div class="mb-2 flex shrink-0 items-center justify-between" data-testid="sidebar-header">
    <BrandLogo small :compact="compact" />
    <AccountMenu align="left" />
  </div>
</template>
