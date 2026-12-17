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
import { tauriUserFiles } from './helpers/desktop_user_files'
import { readUserFilesEnabled } from './helpers/user_files'
import { addUserStyles } from './helpers/user_files_loader'
import { useUserFilesStore } from './stores/user_files'

// Before the mount: the first paint already has the chosen theme.
useTheme()
const pinia = createPinia()
// Desktop app (the literal drops it from the web build): the user's
// styles.css, asked for before the mount so it lands with the first paint,
// then init.js once the app runs; what it throws never stops the app (#209).
if (import.meta.env.MODE === 'desktop') {
  const userFiles = tauriUserFiles
  const userStyles = readUserFilesEnabled(localStorage) ? addUserStyles(userFiles, document) : null
  createApp(App).use(pinia).use(i18n).use(router).mount('#app')
  void useUserFilesStore(pinia)
    .start(userFiles, userStyles, (url) => import(/* @vite-ignore */ url))
    .catch(() => undefined)
} else {
  createApp(App).use(pinia).use(i18n).use(router).mount('#app')
}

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
