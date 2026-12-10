import type TurndownService from 'turndown'
import { placeholderClose, placeholderOpen } from './html_note'

/**
 * Markdown of an imported HTML note (SPEC §8.8). Turndown and its GFM
 * plugin (tables, task lists, strikethrough) are loaded on first use, so
 * they stay out of the main bundle. The Joplin fork of the plugin is used
 * because it also converts tables without a header row, as Apple Notes
 * writes them.
 */

function listPrefix(item: HTMLElement): string {
  const list = item.parentElement
  if (list?.nodeName !== 'OL') return '- '
  const start = Number(list.getAttribute('start') ?? '1') || 1
  const index = [...list.children].filter((child) => child.nodeName === 'LI').indexOf(item)
  return `${start + index}. `
}

/**
 * List items as the app writes them: one space after the marker (Turndown
 * pads to four columns), continuation lines indented under the text.
 */
function listItem(content: string, node: Node): string {
  const item = node as HTMLElement
  const prefix = listPrefix(item)
  const text = content
    .replace(/^\n+/, '')
    .replace(/\n+$/, '\n')
    .replace(/^(\[[ x]\])\s+/, '$1 ')
    .replace(/\n(?=.)/g, `\n${' '.repeat(prefix.length)}`)
  return prefix + text + (item.nextElementSibling && !text.endsWith('\n') ? '\n' : '')
}

let service: Promise<TurndownService> | null = null

async function createService(): Promise<TurndownService> {
  const [{ default: Turndown }, { gfm }] = await Promise.all([
    import('turndown'),
    import('@joplin/turndown-plugin-gfm'),
  ])
  const turndown = new Turndown({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
  })
  turndown.use(gfm)
  turndown.addRule('listItem', { filter: 'li', replacement: listItem })
  return turndown
}

function restoreImageMarkers(markdown: string, markers: readonly string[]): string {
  const placeholder = new RegExp(`${placeholderOpen}(\\d+)${placeholderClose}`, 'g')
  return markdown.replace(placeholder, (_match, index: string) => markers[Number(index)] ?? '')
}

/**
 * Converts the element (never a string: the document was already parsed,
 * inert, by `readHtmlNote`), then puts the image markers back.
 */
export async function htmlToMarkdown(
  root: HTMLElement,
  imageMarkers: readonly string[] = []
): Promise<string> {
  service ??= createService()
  const markdown = (await service).turndown(root)
  return restoreImageMarkers(markdown, imageMarkers).trim()
}
