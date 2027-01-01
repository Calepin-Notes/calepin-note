import type { StateCommand } from '@codemirror/state'
import {
  convertList,
  insertAlert,
  insertLink,
  setLineKind,
  toggleBold,
  toggleCode,
  toggleHighlight,
  toggleItalic,
} from './formatting'

/**
 * Formatting actions shared by the floating selection toolbar and the edit
 * bar above a phone's keyboard (SPEC §8.1, §8.2), in their order on screen:
 * inline styles, link, headings, lists, then an alert.
 */
export const formatKeys = [
  'bold',
  'italic',
  'code',
  'link',
  'highlight',
  'h1',
  'h2',
  'h3',
  'bullet',
  'ordered',
  'task',
  'alert',
] as const
export type FormatKey = (typeof formatKeys)[number]

export const formatCommands: Record<FormatKey, StateCommand> = {
  bold: toggleBold,
  italic: toggleItalic,
  code: toggleCode,
  link: insertLink,
  highlight: toggleHighlight,
  h1: setLineKind('h1'),
  h2: setLineKind('h2'),
  h3: setLineKind('h3'),
  bullet: convertList('bullet'),
  ordered: convertList('ordered'),
  task: convertList('task'),
  alert: insertAlert('note'),
}
