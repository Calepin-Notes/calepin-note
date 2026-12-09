import type { Component } from 'vue'
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  MessageSquareWarning,
} from 'lucide-vue-next'
import type { FormatKey } from '@/editor/format_actions'

/** Lucide icon of each formatting action (selection toolbar and edit bar). */
export const formatIcons: Record<FormatKey, Component> = {
  bold: Bold,
  italic: Italic,
  code: Code,
  link: Link,
  highlight: Highlighter,
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  bullet: List,
  ordered: ListOrdered,
  task: ListTodo,
  alert: MessageSquareWarning,
}
