import { expect, test } from 'vitest'
import {
  ariaKeyShortcuts,
  codeMirrorKey,
  formatBinding,
  formatChord,
  bindingFromCodeMirror,
  isApplePlatform,
  keyPlatform,
  isMacComputer,
  pluginBinding,
  spokenKeys,
} from './key_display'

test('detects Apple platforms from client hints or the user agent', () => {
  expect(isApplePlatform({ userAgent: 'x', userAgentData: { platform: 'macOS' } })).toBe(true)
  expect(isApplePlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' })).toBe(true)
  expect(isApplePlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe(false)
})

test('tells a Mac computer from an iPhone, an iPad and other computers', () => {
  const macintosh = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
  expect(isMacComputer({ userAgent: 'x', userAgentData: { platform: 'macOS' } })).toBe(true)
  expect(isMacComputer({ userAgent: macintosh, maxTouchPoints: 0 })).toBe(true)
  expect(isMacComputer({ userAgent: macintosh, maxTouchPoints: 5 })).toBe(false)
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  expect(isMacComputer({ userAgent: iphone, maxTouchPoints: 5 })).toBe(false)
  expect(isMacComputer({ userAgent: iphone })).toBe(false)
  expect(isMacComputer({ userAgent: iphone.replace('iPhone;', 'iPad;') })).toBe(false)
  expect(isMacComputer({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe(false)
})

test('shows symbols on macOS and names elsewhere', () => {
  expect(formatChord('mod+shift+d', true)).toBe('⌘⇧D')
  expect(formatChord('mod+shift+d', false)).toBe('Ctrl+Shift+D')
  expect(formatChord('alt+arrowleft', false)).toBe('Alt+←')
})

test('shows the Control key of Apple platforms apart from Cmd', () => {
  expect(formatChord('ctrl+e', true)).toBe('⌃E')
  expect(formatChord('ctrl+mod+k', true)).toBe('⌃⌘K')
  expect(formatChord('ctrl+e', false)).toBe('Ctrl+E')
})

test('shows each chord of a sequence apart', () => {
  expect(formatBinding('g n', false)).toEqual(['G', 'N'])
  expect(formatBinding('mod+k mod+s', true)).toEqual(['⌘K', '⌘S'])
})

test('capitalizes unknown named keys', () => {
  expect(formatChord('f5', false)).toBe('F5')
})

test('converts bindings to CodeMirror notation', () => {
  expect(codeMirrorKey('mod+alt+j')).toBe('Mod-Alt-j')
  expect(codeMirrorKey('mod+shift+arrowup')).toBe('Mod-Shift-ArrowUp')
  expect(codeMirrorKey('mod+k mod+s')).toBe('Mod-k Mod-s')
  expect(codeMirrorKey('f2')).toBe('F2')
  expect(codeMirrorKey('mod+space')).toBe('Mod-Space')
  expect(codeMirrorKey('ctrl+mod+k')).toBe('Ctrl-Mod-k')
})

test('writes a binding for aria-keyshortcuts, in the names of the platform', () => {
  expect(ariaKeyShortcuts('mod+shift+d', false)).toBe('Control+Shift+D')
  expect(ariaKeyShortcuts('mod+shift+d', true)).toBe('Meta+Shift+D')
  expect(ariaKeyShortcuts('alt+arrowup', false)).toBe('Alt+ArrowUp')
  expect(ariaKeyShortcuts('mod+plus', false)).toBe('Control+Plus')
})

test('leaves out of aria-keyshortcuts what it cannot tell', () => {
  expect(ariaKeyShortcuts('g n', false)).toBeUndefined()
  expect(ariaKeyShortcuts(undefined, false)).toBeUndefined()
})

test('names the modifiers of the platform, chord by chord', () => {
  expect(spokenKeys('mod+shift+d', false)).toEqual([[{ name: 'control' }, { name: 'shift' }, { text: 'D' }]])
  expect(spokenKeys('mod+alt+d', true)).toEqual([[{ name: 'command' }, { name: 'option' }, { text: 'D' }]])
  expect(spokenKeys('g n', false)).toEqual([[{ text: 'G' }], [{ text: 'N' }]])
})

test('names the keys a screen reader would skip', () => {
  expect(spokenKeys('mod+space', false)).toEqual([[{ name: 'control' }, { name: 'space' }]])
  expect(spokenKeys('alt+arrowup', false)).toEqual([[{ name: 'alt' }, { name: 'arrowup' }]])
  expect(spokenKeys('?', false)).toEqual([[{ name: 'question' }]])
  expect(spokenKeys('f5', false)).toEqual([[{ text: 'F5' }]])
})

test('names the platform as the keymaps of CodeMirror do', () => {
  expect(keyPlatform({ userAgent: 'x', userAgentData: { platform: 'macOS' } })).toBe('mac')
  expect(keyPlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('linux')
  expect(keyPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe('win')
})

test('reads a key of a CodeMirror keymap as the app writes it', () => {
  expect(bindingFromCodeMirror('Shift-Mod-k', 'linux')).toBe('mod+shift+k')
  expect(bindingFromCodeMirror('Alt-A', 'win')).toBe('alt+shift+a')
  expect(bindingFromCodeMirror('Ctrl-Space', 'mac')).toBe('ctrl+space')
  expect(bindingFromCodeMirror('Ctrl-Space', 'win')).toBe('mod+space')
  expect(bindingFromCodeMirror('Cmd-ArrowLeft', 'mac')).toBe('mod+arrowleft')
  expect(bindingFromCodeMirror('F3', 'win')).toBe('f3')
})

test('names the character Shift types, as the recorder does', () => {
  expect(bindingFromCodeMirror('Shift-Mod-\\', 'linux')).toBe('mod+|')
  expect(bindingFromCodeMirror('Mod-Alt-\\', 'linux')).toBe('mod+alt+\\')
})

test.each([
  ['Mod-b', 'mod+b'],
  ['c-A-h x', 'mod+alt+h x'],
  ['Control-Shift-k Mod-s', 'mod+shift+k mod+s'],
  ['Mod-Space', 'mod+space'],
  ['Mod- ', 'mod+space'],
  ['Mod-+', 'mod+plus'],
  ['Mod--', 'mod+-'],
  ['Cmd-b', 'meta+b'],
  ['Foo-b', null],
  ['Mod-k Foo-b', null],
])('reads the key %s of a plugin', (key, binding) => {
  expect(pluginBinding(key, 'linux')).toBe(binding)
})

test('tells Control from Cmd in the keys of a plugin on a Mac', () => {
  expect(pluginBinding('Cmd-b', 'mac')).toBe('mod+b')
  expect(pluginBinding('Ctrl-b', 'mac')).toBe('ctrl+b')
})
