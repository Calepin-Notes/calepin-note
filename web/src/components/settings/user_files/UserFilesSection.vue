<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { userFileStateLabel, type UserFileName, type UserFileState } from '@/helpers/user_files'
import { useUserFilesStore } from '@/stores/user_files'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import SettingsSection from '../SettingsSection.vue'

/**
 * « Fichiers personnalisés » (SPEC §8.10, issue #209, desktop app only):
 * turns the user's `init.js` and `styles.css` on or off, with the warning
 * `init.js` calls for, shows their folder and what became of each file at
 * startup. Hidden where there is no native side (web).
 */
const { t } = useI18n()
const userFiles = useUserFilesStore()
const openFailed = ref(false)

const files: { name: UserFileName; state: () => UserFileState }[] = [
  { name: 'styles.css', state: () => userFiles.styles },
  { name: 'init.js', state: () => userFiles.init },
]

function stateText(state: UserFileState): string {
  const { key, params } = userFileStateLabel(state)
  return t(`settings.userFiles.state.${key}`, params)
}

async function openDir() {
  openFailed.value = false
  try {
    await userFiles.openDir()
  } catch {
    openFailed.value = true
  }
}

// A reload, not a navigation: the files are only read when the app starts.
function reload() {
  window.location.reload()
}
</script>

<template>
  <SettingsSection
    v-if="userFiles.available"
    :title="t('settings.userFiles.title')"
    :description="t('settings.userFiles.description')"
  >
    <div class="flex flex-col gap-3" data-testid="user-files-section">
      <BaseAlert>{{ t('settings.userFiles.warning') }}</BaseAlert>
      <BaseToggle
        v-model="userFiles.enabled"
        :label="t('settings.userFiles.enable')"
        :hint="t('settings.userFiles.enableHint')"
      />
      <div v-if="userFiles.reloadNeeded" class="flex flex-wrap items-center gap-2">
        <p class="text-sm text-cocoa" role="status">{{ t('settings.userFiles.reloadNeeded') }}</p>
        <BaseButton variant="secondary" @click="reload">{{ t('settings.userFiles.reload') }}</BaseButton>
      </div>
      <div v-if="userFiles.dir" class="flex flex-col gap-1">
        <p class="text-sm font-semibold text-cocoa">{{ t('settings.userFiles.folder') }}</p>
        <code class="text-sm break-all text-cocoa-soft" data-testid="user-files-dir">{{
          userFiles.dir
        }}</code>
      </div>
      <div>
        <BaseButton variant="secondary" @click="openDir">{{ t('settings.userFiles.openFolder') }}</BaseButton>
      </div>
      <BaseAlert v-if="openFailed" tone="error">{{ t('settings.userFiles.openFailed') }}</BaseAlert>
      <div v-if="!userFiles.reloadNeeded && userFiles.enabled" class="flex flex-col gap-1">
        <p class="text-sm font-semibold text-cocoa">{{ t('settings.userFiles.files') }}</p>
        <ul class="flex flex-col gap-1 text-sm text-cocoa-soft">
          <li
            v-for="file in files"
            :key="file.name"
            class="flex flex-wrap gap-2"
            :data-testid="`user-file-${file.name}`"
          >
            <code class="text-cocoa">{{ file.name }}</code>
            <span>{{ stateText(file.state()) }}</span>
          </li>
        </ul>
      </div>
      <p class="text-sm text-cocoa-soft">{{ t('settings.userFiles.wayOut') }}</p>
    </div>
  </SettingsSection>
</template>
