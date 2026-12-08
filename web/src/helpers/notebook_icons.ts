import type { Component } from 'vue'
import {
  Archive,
  Book,
  BookOpen,
  Briefcase,
  Camera,
  Code,
  Coffee,
  Flag,
  Folder,
  GraduationCap,
  Heart,
  House,
  Inbox,
  Leaf,
  Lightbulb,
  Music,
  NotebookPen,
  Plane,
  ShoppingCart,
  Star,
} from 'lucide-vue-next'

/**
 * Curated Lucide icons a notebook can use (SPEC §8.4). The stored value is
 * the key, so renaming a component never breaks synced data.
 */
export const notebookIcons = {
  book: Book,
  'book-open': BookOpen,
  'notebook-pen': NotebookPen,
  inbox: Inbox,
  folder: Folder,
  archive: Archive,
  briefcase: Briefcase,
  house: House,
  lightbulb: Lightbulb,
  star: Star,
  heart: Heart,
  flag: Flag,
  code: Code,
  'graduation-cap': GraduationCap,
  music: Music,
  camera: Camera,
  plane: Plane,
  'shopping-cart': ShoppingCart,
  coffee: Coffee,
  leaf: Leaf,
} as const satisfies Record<string, Component>

export type NotebookIcon = keyof typeof notebookIcons
export const notebookIconNames = Object.keys(notebookIcons) as NotebookIcon[]

export function isNotebookIcon(value: unknown): value is NotebookIcon {
  return typeof value === 'string' && Object.hasOwn(notebookIcons, value)
}

/**
 * Component of a notebook's icon; unknown or empty values fall back to a book.
 */
export function notebookIconComponent(icon: string | null): Component {
  return isNotebookIcon(icon) ? notebookIcons[icon] : notebookIcons.book
}
