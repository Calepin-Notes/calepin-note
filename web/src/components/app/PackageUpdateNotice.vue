<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, ExternalLink } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { debDownloadUrl } from '@/helpers/desktop_update'
import { useAvailablePackage } from '@/composables/useAvailablePackage'
import { useDesktopUpdateStore } from '@/stores/desktop_update'
import CornerNotice from './CornerNotice.vue'

/**
 * Desktop app installed from the `.deb` (issue #284): a newer version is
 * out, with the link to its package. The card stays after the download, for
 * what is left to do. Empty everywhere else.
 */
const { t } = useI18n()
const update = useDesktopUpdateStore()
useAvailablePackage()

const title = computed(() =>
  update.announced ? t('desktop.update.available', { name: brand.name, version: update.announced }) : null
)
</script>

<template>
  <CornerNotice
    :title="title"
    :icon="Download"
    :dismiss-label="t('desktop.update.dismiss')"
    data-testid="package-update-notice"
    @dismiss="update.dismiss()"
  >
    <p>{{ t('desktop.update.explain', { name: brand.name }) }}</p>
    <!-- External link: the desktop app hands it to the system's browser (main.ts). -->
    <a
      :href="debDownloadUrl(brand)"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center gap-1 font-semibold text-accent-strong underline underline-offset-2 pointer-coarse:min-h-11"
    >
      {{ t('desktop.update.download') }}
      <ExternalLink class="size-3.5" aria-hidden="true" />
    </a>
  </CornerNotice>
</template>
