/**
 * Preview blocks remember their first source line. Some are rendered out of
 * source order (footnotes go to the end), so the block for a line is the
 * one with the greatest source line not after it, wherever it sits.
 * Returns its index, or 0 when the line is before every block, -1 when
 * there is no block.
 */
export function blockIndexForLine(sourceLines: readonly number[], line: number): number {
  if (sourceLines.length === 0) return -1
  const before = sourceLines.map((value, index) => ({ value, index })).filter(({ value }) => value <= line)
  if (before.length === 0) return 0
  return before.reduce((best, current) => (current.value >= best.value ? current : best)).index
}
