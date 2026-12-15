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
import { openExternalLinksWith } from './helpers/external_links'
import { followLocaleInTray } from './helpers/desktop_tray'
import { desktopWindows } from './helpers/desktop_window'

// Before the mount: the first paint already has the chosen theme.
useTheme()
createApp(App).use(createPinia()).use(i18n).use(router).mount('#app')

// The mode is compared in place, with a literal (DESKTOP_MODE): only then
// does the web build drop the branch and the Tauri code behind it.
if (import.meta.env.MODE === 'desktop') {
  openExternalLinksWith(async (url) => {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  })
  // The tray menu (native) speaks the language the main window shows; a
  // note window has no say in it (nor the permission).
  void desktopWindows()
    ?.isMain()
    .then((isMain) => {
      if (!isMain) return
      followLocaleInTray(i18n.global.locale, async (locale) => {
        const { invoke } = await import('@tauri-apps/api/core')
        await invoke('set_tray_locale', { locale })
      })
    })
    .catch(() => undefined)
}
