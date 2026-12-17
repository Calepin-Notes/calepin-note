import type { UserFilesNative } from './desktop_user_files'
import { stylesFileState, userFileErrorMessage, type UserFileState } from './user_files'

/**
 * Loading the user's `styles.css` and `init.js` at startup (issue #209).
 * Effects on the document and a dynamic import, injected so that tests run
 * them without Tauri.
 */

/** Runs a module from its address (the browser's `import()` in the app). */
export type ModuleImporter = (url: string) => Promise<unknown>

/** Marks the `<link>` of the user's style sheet. */
export const userStylesAttribute = 'data-user-styles'

/**
 * Adds the user's style sheet after the app's own (so it overrides them);
 * resolves to whether it loaded (a missing file does not).
 */
export async function addUserStyles(
  native: UserFilesNative,
  doc: Pick<Document, 'createElement' | 'head'>
): Promise<boolean> {
  const link = doc.createElement('link')
  link.rel = 'stylesheet'
  link.setAttribute(userStylesAttribute, '')
  const loaded = new Promise<boolean>((resolve) => {
    link.addEventListener('load', () => resolve(true), { once: true })
    link.addEventListener('error', () => resolve(false), { once: true })
  })
  link.href = await native.url('styles.css')
  doc.head.append(link)
  return loaded
}

/** Runs `init.js` once; whatever it throws stays here, the app goes on. */
export async function runUserInit(native: UserFilesNative, importer: ModuleImporter): Promise<UserFileState> {
  try {
    await importer(await native.url('init.js'))
    return { kind: 'loaded' }
  } catch (error) {
    // eslint-disable-next-line no-console -- the user's own script: its error, with its stack, belongs in the console
    console.error('init.js failed', error)
    return { kind: 'failed', message: userFileErrorMessage(error) }
  }
}

export interface UserFilesResult {
  dir: string | null
  styles: UserFileState
  init: UserFileState
}

/**
 * What became of both files, once the app is mounted: `styles` is the
 * sheet added before the mount (`addUserStyles`); `init.js` runs only when
 * it is there, so a missing file is told apart from a failing one.
 */
export async function loadUserFiles(
  native: UserFilesNative,
  styles: Promise<boolean>,
  importer: ModuleImporter
): Promise<UserFilesResult> {
  const info = await native.info()
  const init = info.init ? await runUserInit(native, importer) : ({ kind: 'missing' } as const)
  return { dir: info.dir, styles: stylesFileState(info.styles, await styles), init }
}
