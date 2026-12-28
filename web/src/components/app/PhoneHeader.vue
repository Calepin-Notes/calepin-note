<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'
import { usePaletteStore } from '@/stores/palette'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import AccountMenu from './AccountMenu.vue'
import SyncStatusButton from './SyncStatusButton.vue'

/** App header of a phone (issue #56): one row, the same on every screen. */
interface Props {
  /** The command palette lives with the notes screen: no search elsewhere. */
  searchable: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()
const palette = usePaletteStore()
</script>

<template>
  <header class="relative flex items-center gap-1 border-b border-outline bg-cream py-1 pr-1 pl-3">
    <BrandLogo compact class="mr-auto" />
    <SyncStatusButton />
    <BaseIconButton v-if="props.searchable" :label="t('app.shell.search')" @click="palette.show()">
      <Search class="size-5" aria-hidden="true" />
    </BaseIconButton>
    <AccountMenu />
  </header>
</template>
