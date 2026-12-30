import type { Locale } from '@calepin/shared'

/**
 * The guides of the Help page (SPEC §8.9): "Plan with your agent" and "One
 * place for the context of your projects". Their text is the repository's
 * own documentation (`docs/plan-with-your-agent*.md`, `docs/agent-context*.md`),
 * one file per language (`.fr.md` for French), loaded on demand and cached with the app, so the
 * links to them work offline too.
 */
export const guideIds = ['plan', 'context'] as const
export type GuideId = (typeof guideIds)[number]

/** Anchor of each guide on the Help page. */
export const guideAnchors: Record<GuideId, string> = { plan: 'guide', context: 'guide-context' }

/** Where the links to a guide point: its section of the Help page. */
export function guideRouteOf(id: GuideId) {
  return { name: 'help', hash: `#${guideAnchors[id]}` } as const
}

/** Where the links of the assistant point: "Plan with your agent". */
export const guideRoute = guideRouteOf('plan')

const sources: Record<GuideId, Record<Locale, () => Promise<{ default: string }>>> = {
  plan: {
    fr: () => import('../../../docs/plan-with-your-agent.fr.md?raw'),
    en: () => import('../../../docs/plan-with-your-agent.md?raw'),
  },
  context: {
    fr: () => import('../../../docs/agent-context.fr.md?raw'),
    en: () => import('../../../docs/agent-context.md?raw'),
  },
}

/** Markdown of a guide in a language. */
export async function loadGuide(id: GuideId, locale: Locale): Promise<string> {
  return (await sources[id][locale]()).default
}

/**
 * The guide without its first-level title (the page shows its own): the
 * title and the Markdown that follows.
 */
export function splitGuideTitle(markdown: string): { title: string; body: string } {
  const lines = markdown.replace(/^\uFEFF/, '').split('\n')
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
