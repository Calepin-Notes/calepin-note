import type { Component } from 'vue'
import {
  Bookmark,
  Calendar,
  Clock,
  FileText,
  Hash,
  Link,
  List,
  Puzzle,
  Sparkles,
  Star,
  Wand,
  Zap,
} from 'lucide-vue-next'
import type { PluginIcon } from '@/helpers/plugin_contributions'

/** The icon a plugin picked by name (a fixed list, see `pluginIcons`). */
export const pluginIconComponents: Record<PluginIcon, Component> = {
  puzzle: Puzzle,
  star: Star,
  bookmark: Bookmark,
  calendar: Calendar,
  clock: Clock,
  link: Link,
  list: List,
  sparkles: Sparkles,
  wand: Wand,
  hash: Hash,
  'file-text': FileText,
  zap: Zap,
}
