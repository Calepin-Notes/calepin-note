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
import { tauriPlugins } from './helpers/desktop_plugins'
import { usePluginsStore } from './stores/plugins'

// Before the mount: the first paint already has the chosen theme.
useTheme()
const pinia = createPinia()
// Desktop app (the literal drops it from the web build): the user's
// styles.css, asked for before the mount so it lands with the first paint,
// then the approved plugins and init.js once the app runs; what they throw
// never stops the app (#209, #210).
if (import.meta.env.MODE === 'desktop') {
  const userFiles = tauriUserFiles
  const userStyles = readUserFilesEnabled(localStorage) ? addUserStyles(userFiles, document) : null
  createApp(App).use(pinia).use(i18n).use(router).mount('#app')
  // Approved plugins first (#210), so that init.js may count on them.
  const importer = (url: string) => import(/* @vite-ignore */ url)
  void usePluginsStore(pinia)
    .start(tauriPlugins, importer, document)
    .catch(() => undefined)
    .then(() => useUserFilesStore(pinia).start(userFiles, userStyles, importer))
    .catch(() => undefined)
} else {
  createApp(App).use(pinia).use(i18n).use(router).mount('#app')
}

// The mode is compared in place, with a literal (DESKTOP_MODE): only then
// does the web build drop the branch and the Tauri code behind it.
if (import.meta.env.MODE === 'desktop' || import.meta.env.MODE === 'mobile') {
  openExternalLinksWith(async (url) => {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  })
}

if (import.meta.env.MODE === 'desktop') {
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
