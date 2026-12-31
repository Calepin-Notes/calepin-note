<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Sparkles } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { useWhatsNewStore } from '@/stores/whats_new'
import CornerNotice from '@/components/app/CornerNotice.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/** After an update (SPEC §8.9): says so in a corner of the notes screen. */
const { t } = useI18n()
const whatsNew = useWhatsNewStore()

const title = computed(() =>
  whatsNew.announced
    ? t('whatsNew.notice.updated', { name: brand.name, version: whatsNew.announced.version })
    : null
)
</script>

<template>
  <CornerNotice
    :title="title"
    :icon="Sparkles"
    :dismiss-label="t('whatsNew.notice.dismiss')"
    data-testid="whats-new-notice"
    @dismiss="whatsNew.markSeen()"
  >
    <BaseButton variant="secondary" @click="whatsNew.show()">{{ t('whatsNew.notice.show') }}</BaseButton>
  </CornerNotice>
</template>
