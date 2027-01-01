// What `pnpm mobile:ios` runs (scripts/ios.mjs). Pure functions.

/** Usage, shown for an unknown action. */
export const USAGE = 'Usage: pnpm mobile:ios <dev|run|open> [device] [tauri options]'

/**
 * - `run`: the app with its own pages, on a simulator or an iPhone; it then
 *   works without the Mac.
 * - `dev`: the simulator, reloading as the code changes, with the local server.
 * - `open`: the same app as `run`, started from Xcode (to pick the signing team).
 */
const TAURI_ARGUMENTS = {
  run: ['ios', 'run', '--no-watch'],
  dev: ['ios', 'dev'],
  open: ['ios', 'run', '--no-watch', '--open'],
}

/**
 * The Tauri command of `action`, or an error message: iOS apps are built on
 * a Mac only. `dev` says whether the pages come from the dev server.
 */
export function iosCommand(action, rest, platform) {
  if (!Object.hasOwn(TAURI_ARGUMENTS, action ?? '')) return { error: USAGE }
  if (platform !== 'darwin') return { error: 'iOS apps can only be built on a Mac, with Xcode.' }
  return { dev: action === 'dev', args: [...TAURI_ARGUMENTS[action], ...rest] }
}
