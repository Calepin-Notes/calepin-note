import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type RouteRecordRaw,
} from 'vue-router'
import { sharedNotePathPrefix } from '@calepin/shared'
import { useAuthStore } from '@/stores/auth'
import { themeStepQuery, themeStepRedirect } from '@/helpers/account_update'
import { loadWithRetry } from '@/helpers/load_with_retry'
import { sameAddress } from '@/helpers/redirect'
import { NOTE_WINDOW_PATH, NOTE_WINDOW_ROUTE } from '@/helpers/note_window'
import { PRESENTATION_PATH, PRESENTATION_ROUTE } from '@/helpers/presentation'
import {
  availableSettingsTabs,
  DEFAULT_SETTINGS_TAB,
  settingsTabForHash,
  SETTINGS_TABS,
} from '@/helpers/settings_tabs'
import { isDesktop } from '@/api/server_url'

declare module 'vue-router' {
  interface RouteMeta {
    /** Requires a signed-in user. */
    requiresAuth?: boolean
    /** Only for signed-out visitors (login, register). */
    guestOnly?: boolean
    /**
     * Outside the account (the public page of a shared note, the legal
     * pages): the guard does not even load the session, signed in or not.
     */
    public?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  {
    // Signed-in layout: opens the local library and syncs it for its children.
    path: '/',
    component: () => loadWithRetry(() => import('@/pages/app/HomePage.vue')),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'home',
        component: () => loadWithRetry(() => import('@/components/app/AppShell.vue')),
      },
      {
        // One tab per topic (issue #235). A tab shown only in the desktop
        // app is refused on the web by the guard below.
        path: `settings/:tab(${SETTINGS_TABS.join('|')})`,
        name: 'settings',
        component: () => loadWithRetry(() => import('@/pages/app/SettingsPage.vue')),
      },
      {
        // A bare, old (`/settings#templates`) or unknown settings address:
        // to the tab its anchor names, anchor kept, else the first tab.
        path: 'settings/:rest(.*)*',
        redirect: (to) => ({
          name: 'settings',
          params: { tab: settingsTabForHash(to.hash) },
          hash: to.hash,
        }),
      },
      {
        path: 'stats',
        name: 'stats',
        component: () => loadWithRetry(() => import('@/pages/app/StatsPage.vue')),
      },
      {
        path: 'help',
        name: 'help',
        component: () => loadWithRetry(() => import('@/pages/app/HelpPage.vue')),
      },
      {
        // Presentation mode of a note (desktop app, SPEC §8.10), over the
        // whole window; `?slide=` keeps the slide shown across a reload.
        path: `${PRESENTATION_PATH.slice(1)}/:id`,
        name: PRESENTATION_ROUTE,
        component: () => loadWithRetry(() => import('@/pages/app/PresentationPage.vue')),
      },
    ],
  },
  {
    // A note in its own window (desktop app, SPEC §8.10): the editor alone,
    // with its own local session; without id, a new note. Reachable on the
    // web too (a tab on this path behaves like a note window), harmless.
    path: `${NOTE_WINDOW_PATH}/:id?`,
    name: NOTE_WINDOW_ROUTE,
    component: () => loadWithRetry(() => import('@/pages/app/NoteWindowPage.vue')),
    meta: { requiresAuth: true },
  },
  {
    // Theme step of the first entry (SPEC §8.9), shown once per account.
    path: '/welcome',
    name: 'welcome',
    component: () => loadWithRetry(() => import('@/pages/app/WelcomePage.vue')),
    meta: { requiresAuth: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => loadWithRetry(() => import('@/pages/auth/LoginPage.vue')),
    meta: { guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => loadWithRetry(() => import('@/pages/auth/RegisterPage.vue')),
    meta: { guestOnly: true },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => loadWithRetry(() => import('@/pages/auth/ForgotPasswordPage.vue')),
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => loadWithRetry(() => import('@/pages/auth/ResetPasswordPage.vue')),
  },
  {
    path: '/verify-email',
    name: 'verify-email',
    component: () => loadWithRetry(() => import('@/pages/auth/VerifyEmailPage.vue')),
  },
  {
    // Link of an e-mail change, opened from the new address, signed in or not.
    path: '/confirm-email-change',
    name: 'confirm-email-change',
    component: () => loadWithRetry(() => import('@/pages/auth/ConfirmEmailChangePage.vue')),
  },
  {
    // Public page of a shared note (SPEC §8.8): for anyone who has the link.
    path: `${sharedNotePathPrefix}:slug`,
    name: 'shared-note',
    component: () => loadWithRetry(() => import('@/pages/shared/SharedNotePage.vue')),
    meta: { public: true },
  },
  {
    // Terms, privacy policy and legal notice (SPEC §9), signed in or not.
    path: '/legal/:page',
    name: 'legal',
    component: () => loadWithRetry(() => import('@/pages/legal/LegalPage.vue')),
    meta: { public: true },
  },
  { path: '/:pathMatch(.*)*', redirect: { name: 'home' } },
]

if (import.meta.env.DEV) {
  routes.unshift({
    path: '/design-system',
    name: 'design-system',
    component: () => import('@/pages/dev/DesignSystemPage.vue'),
  })
}

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

/** Where the account shown now (or its absence) sends `to` instead; `null` to stay. */
function accountRedirect(to: RouteLocationNormalized): RouteLocationRaw | null {
  const auth = useAuthStore()
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'home' }
  }
  if (!auth.user || !to.meta.requiresAuth) return null
  const redirect = themeStepRedirect(auth.user, to.name)
  if (redirect === 'welcome') return { name: 'welcome', query: themeStepQuery(to.fullPath) }
  return redirect && { name: redirect }
}

/**
 * The profile of the device opened the page (issue #325); the server has
 * now answered: the theme step may be due, or already done on another
 * device. A session it refused is left by the pages that hold the local
 * data (`useLocalSession`), which close it first; the theme step has none.
 */
async function followSessionCheck(): Promise<void> {
  const auth = useAuthStore()
  await auth.whenSessionChecked()
  await router.isReady()
  const current = router.currentRoute.value
  if (!auth.user && current.name !== 'welcome') return
  if (accountRedirect(current)) await router.replace(sameAddress(current))
}

router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const auth = useAuthStore()
  const starting = !auth.loaded
  await auth.load().catch(() => undefined)
  if (starting) void followSessionCheck()
  const redirect = accountRedirect(to)
  if (redirect) return redirect
  const hiddenSettingsTab =
    to.name === 'settings' && !availableSettingsTabs(isDesktop()).some((tab) => tab === to.params.tab)
  if (hiddenSettingsTab) return { name: 'settings', params: { tab: DEFAULT_SETTINGS_TAB } }
  return true
})

// The server may have refused the profile of the device while the page's files loaded.
router.beforeResolve((to) => (to.meta.public ? true : (accountRedirect(to) ?? true)))
