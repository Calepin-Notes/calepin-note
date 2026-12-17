import type { PluginCodeMirror } from './api'

/** Loads the modules a plugin gets as `api.codemirror`. */
export type CodeMirrorLoader = () => Promise<PluginCodeMirror>

let loading: Promise<PluginCodeMirror> | null = null

/**
 * The app's own CodeMirror modules for the plugins (#211), loaded once, on
 * demand: imported statically, they would weigh on the first load of every
 * build, the web's included, where no plugin runs.
 */
export const loadPluginCodeMirror: CodeMirrorLoader = () => {
  loading ??= Promise.all([
    import('@codemirror/autocomplete'),
    import('@codemirror/commands'),
    import('@codemirror/language'),
    import('@codemirror/state'),
    import('@codemirror/view'),
  ])
    .then(([autocomplete, commands, language, state, view]) =>
      Object.freeze({ autocomplete, commands, language, state, view })
    )
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}
