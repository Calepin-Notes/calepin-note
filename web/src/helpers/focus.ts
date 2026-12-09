/**
 * Whether the focus of a document was lost (left on the page itself, or
 * nowhere) rather than moved somewhere on purpose: a closed dialog then
 * gives it back to its trigger.
 */
export function focusIsLost(doc: Pick<Document, 'activeElement' | 'body'>): boolean {
  const active = doc.activeElement
  return active === null || active === doc.body
}
