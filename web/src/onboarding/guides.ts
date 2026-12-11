import type { Locale } from '@calepin/shared'

/**
 * The guide "Plan with your agent" (SPEC §8.9), shown on the Help page. Its
 * text is the repository's own documentation (`docs/plan-with-your-agent*.md`),
 * one file per language, loaded on demand and cached with the app, so the
 * link of the first-launch assistant works offline too.
 */
export const guideAnchor = 'guide'

/** Where the links of the assistant point: the guide, on the Help page. */
export const guideRoute = { name: 'help', hash: `#${guideAnchor}` } as const

const sources: Record<Locale, () => Promise<{ default: string }>> = {
  fr: () => import('../../../docs/plan-with-your-agent.md?raw'),
  en: () => import('../../../docs/plan-with-your-agent.en.md?raw'),
}

/** Markdown of the guide in a language. */
export async function loadAgentGuide(locale: Locale): Promise<string> {
  return (await sources[locale]()).default
}

/**
 * The guide without its first-level title (the page shows its own): the
 * title and the Markdown that follows.
 */
export function splitGuideTitle(markdown: string): { title: string; body: string } {
  const lines = markdown.replace(/^﻿/, '').split('\n')
  const index = lines.findIndex((line) => line.trim() !== '')
  const heading = /^#\s+(.*)$/.exec(lines[index] ?? '')
  if (!heading) return { title: '', body: markdown }
  return {
    title: (heading[1] ?? '').trim(),
    body: lines
      .slice(index + 1)
      .join('\n')
      .replace(/^\n+/, ''),
  }
}
