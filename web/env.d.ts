/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vue" />

/** `APP_VERSION` of the build, empty without one (vite.config.ts). */
declare const __APP_VERSION__: string

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}
