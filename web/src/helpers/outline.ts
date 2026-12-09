import type { Heading } from './headings'

/**
 * Note outline (SPEC §8.5): the section holding a line, and how deep each
 * heading sits under the note's highest level.
 */

/** Index of the heading whose section holds `line` (1-based), -1 above the first heading. */
export function currentHeadingIndex(headings: readonly Heading[], line: number): number {
  return headings.findLastIndex((heading) => heading.line <= line)
}

/** Depth of each heading below the highest level used in the note (0 for the top ones). */
export function outlineDepths(headings: readonly Heading[]): number[] {
  const top = Math.min(...headings.map((heading) => heading.level))
  return headings.map((heading) => heading.level - top)
}
