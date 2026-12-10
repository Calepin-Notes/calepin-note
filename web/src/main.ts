import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource/nunito/800.css'
import '@fontsource/nunito/900.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './styles/main.css'
import App from './App.vue'
import { i18n } from './i18n'
import { router } from './router'
import { useTheme } from './composables/useTheme'
import { isDesktop } from './api/server_url'
import { openExternalLinksWith } from './helpers/external_links'

// Before the mount: the first paint already has the chosen theme.
useTheme()
createApp(App).use(createPinia()).use(i18n).use(router).mount('#app')

if (isDesktop()) {
  openExternalLinksWith(async (url) => {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  })
}
