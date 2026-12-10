import { downloadBlob } from '@/helpers/download'

/**
 * The macOS script that exports the Apple Notes app as HTML folders
 * (`scripts/export-apple-notes.js`, SPEC §8.8), offered by the import guide.
 */
export const appleNotesScriptName = 'export-apple-notes.js'

/** Runs the downloaded script; its output is the folder to import. */
export const appleNotesCommand = `osascript -l JavaScript ~/Downloads/${appleNotesScriptName} ~/Desktop/notes-export`

/**
 * Saves the script through the browser's download. Its text is the
 * repository's own file, loaded on demand and cached with the app.
 */
export async function downloadAppleNotesScript(): Promise<void> {
  const { default: source } = await import('../../../scripts/export-apple-notes.js?raw')
  downloadBlob(new Blob([source], { type: 'text/javascript' }), appleNotesScriptName)
}
