<script setup lang="ts">
import { ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink } from 'lucide-vue-next'
import { useNoteShare } from '@/composables/useNoteShare'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import CopyableValue from '@/components/settings/agents/CopyableValue.vue'

/**
 * Public link of a note (SPEC §8.8): creates it, shows it with its copy
 * button, opens the public page, revokes it after a confirmation. Creating
 * and revoking need the server: offline they are shown as unavailable, and
 * nothing is queued.
 */
interface Props {
  noteId: string
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { share, url, path, online, busy, problem, create, revoke, reset } = useNoteShare(
  toRef(props, 'noteId')
)
/** The second step of « Revoke link ». */
const confirming = ref(false)

watch(open, () => {
  confirming.value = false
  reset()
})

async function confirmRevoke(): Promise<void> {
  await revoke()
  confirming.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('share.dialog.title')">
    <div class="flex flex-col gap-3" data-testid="share-dialog" :data-shared="share ? 'true' : 'false'">
      <p class="text-sm text-cocoa-soft">{{ t('share.dialog.explanation') }}</p>
      <CopyableValue v-if="url" :label="t('share.dialog.link')" :value="url" kind="link" />
      <BaseAlert v-if="confirming">{{ t('share.dialog.revokeConfirm') }}</BaseAlert>
      <BaseAlert v-if="!online" data-testid="share-offline">{{ t('share.dialog.offline') }}</BaseAlert>
      <BaseAlert v-else-if="problem" tone="error">{{ t(`share.dialog.problems.${problem}`) }}</BaseAlert>
    </div>
    <template #actions>
      <template v-if="confirming">
        <BaseButton variant="secondary" :disabled="busy" @click="confirming = false">{{
          t('share.dialog.cancel')
        }}</BaseButton>
        <BaseButton :loading="busy" :disabled="!online" @click="confirmRevoke">{{
          t('share.dialog.confirmRevoke')
        }}</BaseButton>
      </template>
      <template v-else-if="share && path">
        <BaseButton variant="secondary" :disabled="!online" @click="confirming = true">{{
          t('share.dialog.revoke')
        }}</BaseButton>
        <!-- Opens the public page in a new tab: a real navigation, outside the signed-in app. -->
        <BaseButton variant="secondary" :to="path" target="_blank" rel="noopener">
          <ExternalLink class="size-4" aria-hidden="true" />
          {{ t('share.dialog.open') }}
        </BaseButton>
        <BaseButton @click="open = false">{{ t('share.dialog.close') }}</BaseButton>
      </template>
      <template v-else>
        <BaseButton variant="secondary" @click="open = false">{{ t('share.dialog.close') }}</BaseButton>
        <BaseButton :loading="busy" :disabled="!online" @click="create">{{
          t('share.dialog.create')
        }}</BaseButton>
      </template>
    </template>
  </BaseDialog>
</template>
