import { Decoration, WidgetType } from '@codemirror/view'
import { icons } from '@/markdown/icons'
import type { EditorLabels } from './facets'

/**
 * Copy button at the end of a code block's opening fence (SPEC §8.2).
 */
class CodeCopyWidget extends WidgetType {
  constructor(
    readonly code: string,
    readonly labels: EditorLabels | null
  ) {
    super()
  }

  /** Redrawn when the language changes, so its labels follow. */
  override eq(other: CodeCopyWidget): boolean {
    return other.code === this.code && other.labels === this.labels
  }

  toDOM(): HTMLElement {
    const labels = this.labels
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'cm-code-copy'
    button.setAttribute('aria-label', labels?.copyCode ?? '')
    button.title = labels?.copyCode ?? ''
    button.innerHTML = icons.copy
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      void navigator.clipboard?.writeText(this.code).then(() => {
        button.dataset.copied = 'true'
        button.title = labels?.codeCopied ?? ''
      })
    })
    return button
  }

  override ignoreEvent(): boolean {
    return true
  }
}

export function codeCopyWidget(code: string, labels: EditorLabels | null): Decoration {
  return Decoration.widget({ widget: new CodeCopyWidget(code, labels), side: 1 })
}
