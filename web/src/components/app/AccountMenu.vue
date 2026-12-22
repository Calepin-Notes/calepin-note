<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { DEFAULT_SETTINGS_TAB, settingsRoute } from '@/helpers/settings_tabs'
import BaseMenu from '@/components/base/BaseMenu.vue'

/** Account menu of the phone's header (issue #56): the address, settings and sign-out. */
interface Props {
  email: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ logout: [] }>()
const { t } = useI18n()
const router = useRouter()

const initial = computed(() => props.email.charAt(0).toUpperCase())
const items = computed(() => [
  { key: 'settings', label: t('settings.open') },
  { key: 'logout', label: t('auth.logout') },
])
const actions: Record<string, () => unknown> = {
  settings: () => router.push(settingsRoute(DEFAULT_SETTINGS_TAB)),
  logout: () => emit('logout'),
}
</script>

<template>
  <BaseMenu
    :label="t('app.shell.account', { email: props.email })"
    :items="items"
    data-testid="account-menu"
    @select="actions[$event]?.()"
  >
    <template #trigger>
      <span
        class="flex size-8 items-center justify-center rounded-pill border border-outline bg-butter font-display text-sm font-bold text-cocoa"
        aria-hidden="true"
        >{{ initial }}</span
      >
    </template>
    <template #header>{{ t('app.shell.signedInAs', { email: props.email }) }}</template>
  </BaseMenu>
</template>
