<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { isLocale, locales, setLocale } from '@/i18n'
import { DEFAULT_SETTINGS_TAB, settingsRoute } from '@/helpers/settings_tabs'
import { useSignOut } from '@/composables/useSignOut'
import { useAuthStore } from '@/stores/auth'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'

/**
 * Account menu (issues #56, #310): the address, the language, the settings
 * and sign-out. Lives in the signed-in layout, which holds the sign-out dialog.
 */
interface Props {
  /** Side of the button the menu is aligned on: `left` near the left edge of the window. */
  align?: 'left' | 'right'
}

const props = withDefaults(defineProps<Props>(), { align: 'right' })
const { t, locale } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const signOut = useSignOut()

const email = computed(() => auth.user?.email ?? '')
const initial = computed(() => email.value.charAt(0).toUpperCase())
const items = computed<MenuItem[]>(() => [
  ...locales.map((code) => ({
    key: code,
    label: t(`common.languages.${code}`),
    group: t('common.language'),
    checked: locale.value === code,
  })),
  { key: 'settings', label: t('settings.open') },
  { key: 'logout', label: t('auth.logout') },
])

function select(key: string): void {
  if (isLocale(key)) setLocale(key)
  else if (key === 'settings') void router.push(settingsRoute(DEFAULT_SETTINGS_TAB))
  else signOut()
}
</script>

<template>
  <BaseMenu
    :label="t('app.shell.account', { email })"
    :items="items"
    :align="props.align"
    data-testid="account-menu"
    @select="select"
  >
    <template #trigger>
      <span
        class="flex size-7 pointer-coarse:size-8 items-center justify-center rounded-pill border border-control bg-surface-muted font-display text-sm font-bold text-ink"
        aria-hidden="true"
        >{{ initial }}</span
      >
    </template>
    <template #header>{{ t('app.shell.signedInAs', { email }) }}</template>
  </BaseMenu>
</template>
