<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusMainIfLost } from '@/helpers/skip_link'
import { useNoticesStore, type Notice } from '@/stores/notices'
import BaseNotice from '@/components/base/BaseNotice.vue'
import BaseNoticeButton from '@/components/base/BaseNoticeButton.vue'
import UpdateBanner from './UpdateBanner.vue'

/**
 * The one place of the app's floating messages (issue #303): bottom center
 * of every screen, above the phone's "New note" button. Errors come first,
 * each an alert of its own (announced as it appears, and nothing on the page
 * passes for an alert before); the polite region is always there, so that
 * screen readers announce what comes into it.
 */
interface Props {
  /** The startup screen is on. */
  starting?: boolean
}

const props = withDefaults(defineProps<Props>(), { starting: false })
const { t } = useI18n()
const store = useNoticesStore()

const groups = computed(() =>
  (['error', 'info'] as const).map((tone) => ({
    tone,
    notices: store.notices.filter((notice) => notice.tone === tone),
  }))
)

/** The button used leaves the page with its notice: the focus must not get lost. */
async function close(notice: Notice, run?: () => unknown): Promise<void> {
  store.dismiss(notice.key)
  await run?.()
  await nextTick()
  focusMainIfLost()
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center max-md:bottom-24"
    data-testid="notice-stack"
  >
    <UpdateBanner :starting="props.starting" />
    <div
      v-for="group in groups"
      :key="group.tone"
      :role="group.tone === 'info' ? 'status' : undefined"
      class="flex max-w-full flex-col items-center"
    >
      <BaseNotice
        v-for="notice in group.notices"
        :key="notice.id"
        :role="notice.tone === 'error' ? 'alert' : undefined"
        class="mt-2"
        :text="notice.text"
        :tone="notice.tone"
        :detail="notice.detail"
        :data-testid="`${notice.key}-notice`"
        @pointerover="store.hold(notice.key)"
        @pointerout="store.release(notice.key)"
        @focusin="store.hold(notice.key)"
        @focusout="store.release(notice.key)"
      >
        <template v-if="notice.action || notice.duration === null" #action>
          <BaseNoticeButton v-if="notice.action" @click="close(notice, notice.action.run)">
            {{ notice.action.label }}
          </BaseNoticeButton>
          <BaseNoticeButton v-if="notice.duration === null" @click="close(notice)">
            {{ t('app.notices.dismiss') }}
          </BaseNoticeButton>
        </template>
      </BaseNotice>
    </div>
  </div>
</template>
