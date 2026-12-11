<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { LogOut } from 'lucide-vue-next'
import { deleteLocalDatabase } from '@/db/session'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useStorageStore } from '@/stores/storage'
import { useSyncStore } from '@/stores/sync'
import { useAgentsStore } from '@/stores/agents'
import { useAssistantStore } from '@/stores/assistant'
import { useAttachmentsStore } from '@/stores/attachments'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useEditorStore } from '@/stores/editor'
import { useScreen } from '@/composables/useScreen'
import { useSyncPlacement } from '@/composables/useSyncPlacement'
import { paneFromQuery } from '@/helpers/phone_stack'
import EmailVerificationBanner from '@/components/app/EmailVerificationBanner.vue'
import LibraryLoadError from '@/components/app/LibraryLoadError.vue'
import AttachmentNotice from '@/components/app/AttachmentNotice.vue'
import CopyNotice from '@/components/app/CopyNotice.vue'
import LogoutDialog from '@/components/app/LogoutDialog.vue'
import SyncIndicator from '@/components/app/SyncIndicator.vue'
import SyncProblemAlert from '@/components/app/SyncProblemAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const library = useLibraryStore()
const notebooks = useNotebooksStore()
const navigation = useNavigationStore()
const sync = useSyncStore()
const agents = useAgentsStore()
const assistant = useAssistantStore()
const attachments = useAttachmentsStore()
const storage = useStorageStore()
const { pending, errorKey, submit } = useFormSubmit()
const logoutOpen = ref(false)
const editor = useEditorStore()
/** Focus mode only hides the header on the notes screen, never on settings. */
const hidesHeader = computed(() => editor.focusMode && route.name === 'home')
const { isPhone } = useScreen()
const syncPlacement = useSyncPlacement()
/**
 * Phone, past the sidebar (note list, editor): the header keeps the logo and
 * the sync status, leaving the room to the notes; account, language and the
 * e-mail banner stay on the sidebar step (SPEC §8.1).
 */
const compactHeader = computed(
  () => isPhone.value && route.name === 'home' && paneFromQuery(route.query) !== 'sidebar'
)

const loadFailed = ref(false)
const retrying = ref(false)

/**
 * Opens the local database of the signed-in user and starts syncing it. A
 * fresh one gets its default notebook once the first pull is done (or at
 * once offline), so a second device does not create a duplicate. A failure
 * shows an error with a retry button instead of loading forever.
 */
async function openLibrary(): Promise<void> {
  if (!auth.user) return
  loadFailed.value = false
  try {
    await library.start(auth.user.id)
    await sync.start(auth.user.id)
    agents.start(auth.user.id)
    await attachments.start(auth.user.id)
    await sync.waitForInitialSync()
    if (library.ready) await notebooks.ensureDefault(t('notes.notebook.defaultName'))
  } catch {
    loadFailed.value = true
  }
}

/** Stops syncing and closes what is left of the failed database, then opens it again. */
async function retry(): Promise<void> {
  retrying.value = true
  try {
    agents.stop()
    await attachments.stop().catch(() => undefined)
    await sync.stop().catch(() => undefined)
    await library.stop().catch(() => undefined)
    await openLibrary()
  } finally {
    retrying.value = false
  }
}

onMounted(openLibrary)
// First launch: ask the browser to keep the local notes for good (SPEC §7).
// Shared state: the settings page shows the answer once it settles.
onMounted(() => void storage.requestOnFirstLaunch())

function openLogout() {
  errorKey.value = null
  logoutOpen.value = true
}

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

async function closeLocalSession(): Promise<void> {
  agents.stop()
  await attachments.stop()
  await sync.stop()
  await library.stop()
  navigation.reset()
  editor.reset()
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
    <SkipLink />
    <header
      v-if="!hidesHeader"
      class="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-cream px-3 py-1"
    >
      <BrandLogo />
      <div class="flex flex-wrap items-center gap-3">
        <SyncIndicator v-if="!syncPlacement.inSidebar.value" />
        <template v-if="!compactHeader">
          <span class="text-xs break-all text-cocoa-soft">{{
            t('app.shell.signedInAs', { email: auth.user.email })
          }}</span>
          <LocaleSwitcher />
          <BaseButton variant="secondary" @click="openLogout">
            <LogOut class="size-4" aria-hidden="true" />
            {{ t('auth.logout') }}
          </BaseButton>
        </template>
      </div>
    </header>
    <SyncProblemAlert class="mx-3 mt-2" @reconnect="reconnect" />
    <EmailVerificationBanner
      v-if="!auth.user.emailVerified && !compactHeader"
      :email="auth.user.email"
      class="mx-3 mt-2"
    />
    <LibraryLoadError v-if="loadFailed || library.failed" class="m-3" :pending="retrying" @retry="retry" />
    <p v-else-if="!library.ready" class="m-3 text-cocoa-soft">{{ t('common.loading') }}</p>
    <RouterView v-else />
    <CopyNotice />
    <AttachmentNotice />
    <LogoutDialog v-model:open="logoutOpen" :pending="pending" :error-key="errorKey" @logout="logout" />
  </div>
</template>
