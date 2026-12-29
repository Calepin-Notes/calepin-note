<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusMainIfLost } from '@/helpers/skip_link'
import { useTrashStore } from '@/stores/trash'
import BaseNotice from '@/components/base/BaseNotice.vue'
import BaseNoticeButton from '@/components/base/BaseNoticeButton.vue'

/** After a move to the trash: how many notes went there, and Undo. */
const { t } = useI18n()
const trash = useTrashStore()
const text = computed(() => (trash.notice ? t('notes.trashNotice.moved', trash.notice.ids.length) : ''))

async function undo(): Promise<void> {
  await trash.undo()
  await nextTick()
  focusMainIfLost()
}
</script>

<template>
  <BaseNotice :text="text" level="high" data-testid="trash-notice">
    <template #action>
      <BaseNoticeButton
        @click="undo"
        @pointerenter="trash.holdNotice"
        @pointerleave="trash.releaseNotice"
        @focus="trash.holdNotice"
        @blur="trash.releaseNotice"
      >
        {{ t('notes.trashNotice.undo') }}
      </BaseNoticeButton>
    </template>
  </BaseNotice>
</template>
