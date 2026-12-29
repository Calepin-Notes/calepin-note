<script setup lang="ts">
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { brand } from '@calepin/shared/brand'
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
import { sameAddress } from '@/helpers/redirect'
import { paneFromQuery } from '@/helpers/phone_stack'
import { PRESENTATION_ROUTE } from '@/helpers/presentation'
import AccountMenu from '@/components/app/AccountMenu.vue'
import EmailVerificationBanner from '@/components/app/EmailVerificationBanner.vue'
import LibraryLoadError from '@/components/app/LibraryLoadError.vue'
import AttachmentNotice from '@/components/app/AttachmentNotice.vue'
import CopyNotice from '@/components/app/CopyNotice.vue'
import PluginNotice from '@/components/plugins/PluginNotice.vue'
import PhoneHeader from '@/components/app/PhoneHeader.vue'
import StartupScreen from '@/components/app/StartupScreen.vue'
import LogoutDialog from '@/components/app/LogoutDialog.vue'
import TrashNotice from '@/components/notes/TrashNotice.vue'
import StartupColumns from '@/components/app/StartupColumns.vue'
import SyncProblemAlert from '@/components/app/SyncProblemAlert.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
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
const { isPhone } = useScreen()
/**
 * Only a phone has an app header (issue #310): elsewhere the sidebar, or the
 * page's own header, holds the account menu and the sync status. Focus mode
 * hides it on the notes screen, never on settings.
 */
const showsPhoneHeader = computed(
  () => isPhone.value && !presenting.value && !(editor.focusMode && route.name === 'home')
)
/** Phone: the e-mail banner may be dismissed, until the app is opened again. */
const bannerDismissed = ref(false)
/** On a phone, past the sidebar step, the room goes to the notes (SPEC §8.1). */
const showsEmailBanner = computed(() => {
  if (!auth.user || auth.user.emailVerified || presenting.value) return false
  return !isPhone.value || (!bannerDismissed.value && paneFromQuery(route.query) === 'sidebar')
})

const { loadFailed, retrying, open: openLibrary, retry, close: closeLocalSession } = useLocalSession()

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
// The account menu and the settings, « Account » tab.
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
 * Another tab signed out or signed in as another account, or the server
 * refused the session opened from the device's profile: this tab stops
 * syncing at once (its data belongs to the previous account), saves the
 * open draft locally, then the route guard decides: the login page, or
 * this page again for the account the browser is really signed in to.
 * The outbox stays.
 */
watch(
  () => auth.sessionChangedElsewhere,
  async () => {
    // Runs before the editor unmounts (pre-flush watcher): its draft is saved first.
    await library.flushPending()
    await closeLocalSession()
    await router.replace(sameAddress(route))
    if (route.meta.requiresAuth) await openLibrary()
  }
)
</script>

<template>
  <div v-if="auth.user" class="flex h-dvh flex-col p-safe-edge">
    <SkipLink v-if="!presenting" />
    <PhoneHeader v-if="showsPhoneHeader" :searchable="route.name === 'home' && library.ready" />
    <!-- No page, so no sidebar nor page header: the way out of the account stays. -->
    <header
      v-else-if="libraryFailed && !isPhone && !presenting"
      class="flex items-center justify-between border-b border-line bg-page px-3 py-1"
    >
      <BrandLogo />
      <AccountMenu />
    </header>
    <!-- Room on every side of the alerts; no alert, no room (`empty:` ignores Vue's placeholders). -->
    <div
      class="flex shrink-0 flex-col gap-2 px-3 py-2 empty:hidden max-md:gap-1 max-md:px-2 max-md:py-1"
      data-testid="app-alerts"
    >
      <EmailVerificationBanner
        v-if="showsEmailBanner"
        :email="auth.user.email"
        :compact="isPhone"
        @dismiss="bannerDismissed = true"
      />
    </div>
    <main v-if="libraryFailed" class="m-3">
      <h1 class="sr-only">{{ brand.name }}</h1>
      <LibraryLoadError :pending="retrying" @retry="retry" />
    </main>
    <StartupColumns v-else-if="!library.ready && route.name === 'home'" />
    <p v-else-if="!library.ready" class="m-3 text-ink-soft">{{ t('common.loading') }}</p>
    <RouterView v-else />
    <SyncProblemAlert v-if="!presenting" @reconnect="reconnect" />
    <CopyNotice />
    <TrashNotice />
    <PluginNotice />
    <AttachmentNotice />
    <WhatsNewDialog />
    <LogoutDialog v-model:open="logoutOpen" :pending="pending" :error-key="errorKey" @logout="logout" />
  </div>
  <!-- The session belongs to another account: its profile is on its way. -->
  <StartupScreen v-else-if="!auth.loaded" />
</template>
