import type TurndownService from 'turndown'
import { markdownListItem, restoreImageMarkers } from '@/helpers/import_text'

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

/** Turndown rule for list items (Turndown pads the marker to four columns). */
function listItem(content: string, node: Node): string {
  const item = node as HTMLElement
  return markdownListItem({ content, prefix: listPrefix(item), followed: item.nextElementSibling !== null })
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

/**
 * Converts the element (never a string: the document was already parsed,
 * inert, by `readHtmlNote`), then puts the image markers back.
 */
export async function htmlToMarkdown(
  root: HTMLElement,
  imageMarkers: readonly string[] = []
): Promise<string> {
  // A failed load (offline, first use) is not kept: the next import tries again.
  service ??= createService().catch((error: unknown) => {
    service = null
    throw error
  })
  const markdown = (await service).turndown(root)
  return restoreImageMarkers(markdown, imageMarkers).trim()
}
