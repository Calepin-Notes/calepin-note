import { EditorState, Facet, type Extension } from '@codemirror/state'
import { keymap, type KeyBinding } from '@codemirror/view'
import { bindingFromCodeMirror, keyPlatform, pluginBinding } from '@/helpers/key_display'
import { bindingsClash, withoutShadowedSequences } from '@/helpers/shortcuts'

/**
 * Keys the extensions of the plugins add to the editor (desktop app, #487).
 * CodeMirror throws at every key press when a key is both a shortcut and the
 * start of a sequence, whoever added them, and no key of the editor works
 * any more. The app cannot refuse such a pair when it is saved: a plugin's
 * keys are known only once its extension runs. So the plugins get a `keymap`
 * (`guardedKeymap`) that leaves out, in each editor state, the keys that get
 * in the way of the app's: the user's shortcuts always win.
 */

const flat = (lists: readonly (readonly string[])[]): readonly string[] => lists.flat()

/** Shortcuts of the settings' list, in effect: a plugin cannot take them. */
const shortcutKeys = Facet.define<readonly string[], readonly string[]>({ combine: flat })

/**
 * The app's other keys (Tab, Escape, Ctrl+←…): a plugin may handle them too,
 * CodeMirror runs one after the other, but not start a sequence with them.
 */
const sharedKeys = Facet.define<readonly string[], readonly string[]>({ combine: flat })

/** Every key the plugins ask for, those left out included. */
const pluginKeys = Facet.define<readonly string[], readonly string[]>({ combine: flat })

/** Declares shortcuts of the settings' list, as the app writes them (`mod+b`). */
export function claimShortcuts(bindings: readonly string[]): Extension {
  return shortcutKeys.of(bindings)
}

/** Declares other keys the app binds in the editor. */
export function claimSharedKeys(bindings: readonly string[]): Extension {
  return sharedKeys.of(bindings)
}

/** A keymap of the app for keys outside the shortcut list, declared as such. */
export function appKeymap(bindings: readonly KeyBinding[]): Extension {
  const platform = keyPlatform(navigator)
  const names = bindings.flatMap(({ key, shift }) =>
    key ? [key, ...(shift ? [`Shift-${key}`] : [])].map((name) => bindingFromCodeMirror(name, platform)) : []
  )
  return [keymap.of(bindings), claimSharedKeys(names)]
}

/** The keys the app declared in this state: a test holds them to those it binds. */
export function claimedKeys(state: EditorState): readonly string[] {
  return [...state.facet(shortcutKeys), ...state.facet(sharedKeys)]
}

interface PluginKey {
  /** The key as the app writes it. */
  binding: string
  source: KeyBinding
}

/**
 * The keys of a plugin's keymap, one entry each: the `shift` command of a
 * binding is a key of its own. One CodeMirror cannot read (`Foo-b`) is left
 * out: it would throw too.
 */
function keysOf(bindings: readonly KeyBinding[]): PluginKey[] {
  const platform = keyPlatform(navigator)
  return bindings.flatMap((source) => {
    const key = source[platform] ?? source.key
    if (!key) return []
    const { run, shift, scope, preventDefault, stopPropagation } = source
    const entry = (name: string, command: KeyBinding['run']): PluginKey[] => {
      const binding = pluginBinding(name, platform)
      return binding === null
        ? []
        : [{ binding, source: { key: name, run: command, scope, preventDefault, stopPropagation } }]
    }
    return [...entry(key, run), ...(shift ? entry(`Shift-${key}`, shift) : [])]
  })
}

/** What a plugin's keymap may bind in this state. */
function allowedBindings(bindings: readonly KeyBinding[], state: EditorState): KeyBinding[] {
  const shortcuts = state.facet(shortcutKeys)
  const shared = state.facet(sharedKeys)
  const free = (binding: string) =>
    !shortcuts.some((key) => bindingsClash(key, binding)) &&
    !shared.some((key) => key !== binding && bindingsClash(key, binding))
  // Between plugins, a key wins over the sequences it starts, as in the app's own shortcuts.
  const kept = new Set(
    withoutShadowedSequences(
      state
        .facet(pluginKeys)
        .filter(free)
        .map((binding) => ({ binding }))
    ).map(({ binding }) => binding)
  )
  return [
    // `any` handlers go with no key in particular.
    ...bindings.filter(({ any }) => any).map(({ any, scope }) => ({ any, scope })),
    ...keysOf(bindings)
      .filter(({ binding }) => kept.has(binding))
      .map(({ source }) => source),
  ]
}

type KeymapFacet = typeof keymap

const computeN: KeymapFacet['computeN'] = (deps, get) => [
  pluginKeys.computeN(deps, (state) => get(state).map((list) => keysOf(list).map(({ binding }) => binding))),
  keymap.computeN([...deps, shortcutKeys, sharedKeys, pluginKeys], (state) =>
    get(state).map((list) => allowedBindings(list, state))
  ),
]

/**
 * CodeMirror's `keymap` as the plugins get it: the same facet to read, and
 * the same precedence, but the keys given to it make way for the app's.
 */
export const guardedKeymap: KeymapFacet = Object.create(keymap, {
  of: { value: (bindings: readonly KeyBinding[]) => computeN([], () => [bindings]) },
  compute: {
    value: ((deps, get) => computeN(deps, (state) => [get(state)])) satisfies KeymapFacet['compute'],
  },
  computeN: { value: computeN },
}) as KeymapFacet

/** The keys a plugin's extension asks for, as the app writes them. */
export function keysOfExtension(extension: Extension): readonly string[] {
  return [...new Set(EditorState.create({ extensions: extension }).facet(pluginKeys))]
}
