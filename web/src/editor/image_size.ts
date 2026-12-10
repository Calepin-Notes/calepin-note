import { StateField, type EditorState } from '@codemirror/state'
import { EditorView, showTooltip, type Tooltip } from '@codemirror/view'
import { altWithSize, imageSyntaxAt, sizeChoiceOf, type ImageSizeChoice } from '@/helpers/image_markdown'
import { editorLabelsFacet } from './facets'

/**
 * Size of an attachment image (`![w:320 caption](attachment:<id>)`, SPEC
 * §8.2): while the cursor is in such a reference, a small group of buttons
 * next to it picks a preset (small, medium, large) or the original size by
 * rewriting the alt text.
 */
const choices: readonly ImageSizeChoice[] = ['small', 'medium', 'large', 'original']

interface Target {
  /** Document offsets of the alt text. */
  altFrom: number
  altTo: number
  alt: string
}

function targetAt(state: EditorState): Target | null {
  const selection = state.selection.main
  if (!selection.empty) return null
  const line = state.doc.lineAt(selection.head)
  const found = imageSyntaxAt(line.text, selection.head - line.from)
  if (!found) return null
  return { altFrom: line.from + found.altFrom, altTo: line.from + found.altTo, alt: found.alt }
}

/** Sets the size of the image under the cursor; false when the cursor is not in one. */
export function setImageSize(view: EditorView, choice: ImageSizeChoice): boolean {
  const target = targetAt(view.state)
  if (!target || view.state.readOnly) return false
  view.dispatch({
    changes: { from: target.altFrom, to: target.altTo, insert: altWithSize(target.alt, choice) },
  })
  return true
}

function buildTooltip(view: EditorView, target: Target): HTMLElement {
  const labels = view.state.facet(editorLabelsFacet)?.image
  const current = sizeChoiceOf(target.alt)
  const group = document.createElement('div')
  group.className =
    'flex items-center gap-1 rounded-control border border-outline bg-cream p-1 text-ui text-cocoa shadow-float'
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', labels?.size ?? '')
  group.dataset.testid = 'image-size'
  for (const choice of choices) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = labels?.[choice] ?? choice
    button.dataset.choice = choice
    button.setAttribute('aria-pressed', String(current === choice))
    button.className =
      'min-h-7 pointer-coarse:min-h-11 cursor-pointer rounded-control px-2 hover:bg-butter aria-pressed:bg-selected aria-pressed:font-semibold'
    // Keep the editor's selection and focus while clicking.
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      setImageSize(view, choice)
      view.focus()
    })
    group.append(button)
  }
  return group
}

function tooltipOf(state: EditorState): Tooltip | null {
  const target = targetAt(state)
  if (!target || state.readOnly || !state.facet(editorLabelsFacet)) return null
  return {
    pos: target.altFrom,
    above: true,
    strictSide: false,
    create: (view) => ({ dom: buildTooltip(view, target) }),
  }
}

const imageSizeTooltip = StateField.define<Tooltip | null>({
  create: tooltipOf,
  update: (value, transaction) =>
    transaction.docChanged || transaction.selection ? tooltipOf(transaction.state) : value,
  provide: (field) => showTooltip.from(field),
})

export function imageSizeActions() {
  return imageSizeTooltip
}
