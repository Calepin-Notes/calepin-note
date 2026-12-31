import type { PluginCodeMirror } from './api'

/** Loads the modules a plugin gets as `api.codemirror`. */
export type CodeMirrorLoader = () => Promise<PluginCodeMirror>

let loading: Promise<PluginCodeMirror> | null = null

/**
 * The app's own CodeMirror modules for the plugins (#211), loaded once, on
 * demand: imported statically, they would weigh on the first load of every
 * build, the web's included, where no plugin runs. Only `keymap` is not
 * CodeMirror's own: a plugin's keys make way for the app's (#487).
 */
export const loadPluginCodeMirror: CodeMirrorLoader = () => {
  loading ??= Promise.all([
    import('@codemirror/autocomplete'),
    import('@codemirror/commands'),
    import('@codemirror/language'),
    import('@codemirror/state'),
    import('@codemirror/view'),
    import('@/editor/plugin_keys'),
  ])
    .then(([autocomplete, commands, language, state, view, { guardedKeymap }]) =>
      Object.freeze({
        autocomplete,
        commands,
        language,
        state,
        view: Object.freeze({ ...view, keymap: guardedKeymap }),
      })
    )
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}
