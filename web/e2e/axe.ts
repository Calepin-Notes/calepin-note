import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { settledColors } from './contrast'

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21aa']
/** Best practices axe leaves out of the WCAG tags: the landmarks and the title of a screen (issue #332). */
const structureRules = [
  'landmark-banner-is-top-level',
  'landmark-complementary-is-top-level',
  'landmark-contentinfo-is-top-level',
  'landmark-main-is-top-level',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-contentinfo',
  'landmark-no-duplicate-main',
  'landmark-one-main',
  'landmark-unique',
  'page-has-heading-one',
]

/**
 * Automated axe check (WCAG 2.0 A/AA and 2.1 AA, landmarks and level-1
 * heading) of the page once its color fades are over (a label halfway through
 * its fade has a contrast nobody is meant to read, issue #432):
 * a readable list of the violations, so a failure names the rule, the node
 * and the cause.
 */
export async function violations(page: Page): Promise<string[]> {
  const rules = Object.fromEntries(structureRules.map((id) => [id, { enabled: true }]))
  await settledColors(page)
  const results = await new AxeBuilder({ page })
    .options({ runOnly: { type: 'tag', values: wcagTags }, rules })
    .analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id}: ${node.target.join(' ')} ${node.failureSummary?.replace(/\s+/g, ' ') ?? ''}`
    )
  )
}
