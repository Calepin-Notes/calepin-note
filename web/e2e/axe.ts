import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/**
 * Automated axe check (WCAG 2.0 A/AA and 2.1 AA) of the page as it is now:
 * a readable list of the violations, so a failure names the rule, the node
 * and the cause.
 */
export async function violations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id}: ${node.target.join(' ')} ${node.failureSummary?.replace(/\s+/g, ' ') ?? ''}`
    )
  )
}
