<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { useScreen } from '@/composables/useScreen'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import StartupColumns from './StartupColumns.vue'

/**
 * What the app shows before its first page (issue #325): the columns of the
 * notes screen when that is where it goes, else the logo. Never anything of
 * the account: nobody has said yet who is there. When that page could not
 * load, says so and offers to reload.
 */
interface Props {
  /** The notes screen comes next. */
  columns?: boolean
  /** The first page could not load. */
  failed?: boolean
}

const props = withDefaults(defineProps<Props>(), { columns: false, failed: false })
const { t } = useI18n()
const { isPhone } = useScreen()

function reload(): void {
  window.location.reload()
}
</script>

<template>
  <div class="flex h-dvh flex-col p-safe-edge" data-testid="startup-screen">
    <template v-if="props.columns && !props.failed">
      <div v-if="isPhone" class="flex items-center border-b border-line bg-page py-1 pr-1 pl-3">
        <!-- As high as the buttons of the header that replaces it, tile or not. -->
        <span class="flex h-11 items-center"><BrandLogo compact /></span>
      </div>
      <StartupColumns />
    </template>
    <main v-else class="m-auto flex flex-col items-center gap-3 px-3">
      <h1 class="sr-only">{{ brand.name }}</h1>
      <BrandLogo />
      <template v-if="props.failed">
        <BaseAlert tone="error">{{ t('app.startup.failed') }}</BaseAlert>
        <BaseButton @click="reload">{{ t('app.startup.reload') }}</BaseButton>
      </template>
      <p v-else role="status" class="text-ink-soft">{{ t('common.loading') }}</p>
    </main>
  </div>
</template>
