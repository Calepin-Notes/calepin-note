/**
 * Full screen for the presentation mode (SPEC §8.10): the native window of
 * the desktop app (macOS gets its own space), the Fullscreen API on the
 * web. Both may refuse (no permission, no user gesture): the presentation
 * then fills the window.
 */
export interface FullScreen {
  /** Whether the window (or page) is already full screen. */
  isOn(): Promise<boolean>
  /** Enters or leaves full screen. */
  set(on: boolean): Promise<void>
}

/** The desktop window, through the Tauri API loaded on demand. */
export const tauriFullScreen: FullScreen = {
  async isOn() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    return getCurrentWindow().isFullscreen()
  },
  async set(on) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().setFullscreen(on)
  },
}

/** The browser's Fullscreen API on the whole page. */
export const documentFullScreen: FullScreen = {
  async isOn() {
    return document.fullscreenElement !== null
  },
  async set(on) {
    if (on) await document.documentElement.requestFullscreen?.()
    else if (document.fullscreenElement) await document.exitFullscreen()
  },
}

/**
 * Full screen of the current build. The mode is compared in place, with a
 * literal, so the web build drops the Tauri import (as in desktop_window.ts).
 */
export function fullScreen(): FullScreen {
  return import.meta.env.MODE === 'desktop' ? tauriFullScreen : documentFullScreen
}
