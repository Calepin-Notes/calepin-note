<script setup lang="ts">
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { LogOut } from 'lucide-vue-next'
import { deleteLocalDatabase } from '@/db/session'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useStorageStore } from '@/stores/storage'
import { useAssistantStore } from '@/stores/assistant'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useLocalSession } from '@/composables/useLocalSession'
import { useDeepLinkNote } from '@/composables/useDeepLinkNote'
import { useLocalApi } from '@/composables/useLocalApi'
import { useEditorStore } from '@/stores/editor'
import { signOutKey } from '@/composables/useSignOut'
import { useScreen } from '@/composables/useScreen'
import { useSyncPlacement } from '@/composables/useSyncPlacement'
import { paneFromQuery } from '@/helpers/phone_stack'
import { PRESENTATION_ROUTE } from '@/helpers/presentation'
import EmailVerificationBanner from '@/components/app/EmailVerificationBanner.vue'
import LibraryLoadError from '@/components/app/LibraryLoadError.vue'
import AttachmentNotice from '@/components/app/AttachmentNotice.vue'
import CopyNotice from '@/components/app/CopyNotice.vue'
import PluginNotice from '@/components/plugins/PluginNotice.vue'
import PhoneHeader from '@/components/app/PhoneHeader.vue'
import LogoutDialog from '@/components/app/LogoutDialog.vue'
import TrashNotice from '@/components/notes/TrashNotice.vue'
import SyncIndicator from '@/components/app/SyncIndicator.vue'
import SyncProblemAlert from '@/components/app/SyncProblemAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import WhatsNewDialog from '@/components/whats_new/WhatsNewDialog.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const library = useLibraryStore()
const assistant = useAssistantStore()
const storage = useStorageStore()
const { pending, errorKey, submit } = useFormSubmit()
const logoutOpen = ref(false)
const editor = useEditorStore()
/**
 * A presentation (SPEC §8.10) covers the whole window: what it covers leaves
 * the page, so that Tab never reaches a hidden control (sign out…).
 */
const presenting = computed(() => route.name === PRESENTATION_ROUTE)
/** Focus mode only hides the header on the notes screen, never on settings. */
const hidesHeader = computed(() => presenting.value || (editor.focusMode && route.name === 'home'))
const { isPhone } = useScreen()
const syncPlacement = useSyncPlacement()
/** Phone: the e-mail banner may be dismissed, until the app is opened again. */
const bannerDismissed = ref(false)
/** On a phone, past the sidebar step, the room goes to the notes (SPEC §8.1). */
const showsEmailBanner = computed(() => {
  if (!auth.user || auth.user.emailVerified || presenting.value) return false
  return !isPhone.value || (!bannerDismissed.value && paneFromQuery(route.query) === 'sidebar')
})

const { loadFailed, retrying, open: openLibrary, retry, close: closeLocalSession } = useLocalSession()

/** No page then, so no settings either: signing out is offered in the header. */
const libraryFailed = computed(() => loadFailed.value || library.failed)

onMounted(openLibrary)
// Desktop app: `calepin://note/<id>` links open their note here (SPEC §8.10).
useDeepLinkNote()
// Desktop app: the local HTTP server for scripts answers from here (SPEC §8.10).
useLocalApi()
// First launch: ask the browser to keep the local notes for good (SPEC §7).
// Shared state: the settings page shows the answer once it settles.
onMounted(() => void storage.requestOnFirstLaunch())

function openLogout() {
  errorKey.value = null
  logoutOpen.value = true
}
// The button is in the settings, « Account » tab.
provide(signOutKey, openLogout)

/**
 * Signs out (offline too: the server session is closed later), saves the
 * open draft, then closes or wipes the local database.
 */
async function logout(wipe: boolean) {
  const userId = auth.user?.id
  // Signing out unmounts the editor: its draft is saved first.
  await library.flushPending()
  if (!(await submit(() => auth.logout()))) return
  // The AI provider keys are local data too (still filed under the account here).
  if (wipe) assistant.forgetKeys()
  await closeLocalSession()
  if (wipe && userId) await deleteLocalDatabase(userId)
  logoutOpen.value = false
  await router.push({ name: 'login' })
}

/**
 * The session expired (sync got a 401) or another account signed in in
 * this browser (409): back to the login page, keeping the local database
 * and its outbox, pushed once signed in again.
 */
async function reconnect() {
  await library.flushPending()
  await closeLocalSession()
  auth.forgetSession()
  await router.push({ name: 'login' })
}

/**
 * Another tab signed out or signed in as another account: this tab stops
 * syncing at once (its data belongs to the previous account), saves the
 * open draft locally and goes to the login page. The outbox stays.
 */
watch(
  () => auth.sessionChangedElsewhere,
  async () => {
    // Runs before the editor unmounts (pre-flush watcher): its draft is saved first.
    await library.flushPending()
    await closeLocalSession()
    await router.push({ name: 'login' })
  }
)
</script>

<template>
  <div v-if="auth.user" class="flex h-dvh flex-col p-safe-edge">
    <SkipLink v-if="!presenting" />
    <PhoneHeader
      v-if="isPhone && !hidesHeader"
      :email="auth.user.email"
      :searchable="route.name === 'home' && library.ready"
      @logout="openLogout"
    />
    <header
      v-else-if="!hidesHeader"
      class="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-cream px-3 py-1"
    >
      <BrandLogo />
      <div class="flex flex-wrap items-center gap-3">
        <SyncIndicator v-if="!syncPlacement.inSidebar.value" />
        <span class="text-xs break-all text-cocoa-soft">{{
          t('app.shell.signedInAs', { email: auth.user.email })
        }}</span>
        <LocaleSwitcher />
        <BaseButton v-if="libraryFailed" variant="secondary" @click="openLogout">
          <LogOut class="size-4" aria-hidden="true" />
          {{ t('auth.logout') }}
        </BaseButton>
      </div>
    </header>
    <!-- Room on every side of the alerts; no alert, no room (`empty:` ignores Vue's placeholders). -->
    <div
      class="flex shrink-0 flex-col gap-2 px-3 py-2 empty:hidden max-md:gap-1 max-md:px-2 max-md:py-1"
      data-testid="app-alerts"
    >
      <SyncProblemAlert v-if="!presenting" @reconnect="reconnect" />
      <EmailVerificationBanner
        v-if="showsEmailBanner"
        :email="auth.user.email"
        :compact="isPhone"
        @dismiss="bannerDismissed = true"
      />
    </div>
    <LibraryLoadError v-if="libraryFailed" class="m-3" :pending="retrying" @retry="retry" />
    <p v-else-if="!library.ready" class="m-3 text-cocoa-soft">{{ t('common.loading') }}</p>
    <RouterView v-else />
    <CopyNotice />
    <TrashNotice />
    <PluginNotice />
    <AttachmentNotice />
    <WhatsNewDialog />
    <LogoutDialog v-model:open="logoutOpen" :pending="pending" :error-key="errorKey" @logout="logout" />
  </div>
</template>
