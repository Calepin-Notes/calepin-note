import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'

/** A verified account past the theme step that has not been through the assistant. */
export function newAccount(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: TEST_USER_ID,
    email: 'alice@example.test',
    emailVerified: true,
    verificationExempt: false,
    locale: 'en',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    theme: 'calepin',
    themeStepSeen: true,
    onboardingCompleted: false,
    lastSeenVersion: null,
    twoFactorEnabled: false,
    mcpEnabled: true,
    plan: 'free',
    createdAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  }
}

/** Router with the signed-in routes the assistant, the tour and the help link to. */
export async function onboardingRouter(start = '/'): Promise<Router> {
  const page = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: page },
      { path: '/settings/:tab', name: 'settings', component: page },
      { path: '/stats', name: 'stats', component: page },
      { path: '/help', name: 'help', component: page },
    ],
  })
  await router.push(start)
  return router
}
