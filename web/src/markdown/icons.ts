import { Copy, ListTodo, Maximize2, Minus, Plus, RotateCcw, type IconNode } from 'lucide'
import { escapeHtml } from '@/helpers/code_html'

/**
 * Lucide icons as SVG markup, for the buttons the Markdown renderer writes
 * into the preview's HTML (code copy, diagram zoom).
 */
function iconSvg(node: IconNode): string {
  const children = node
    .map(([tag, attributes]) => {
      const attrs = Object.entries(attributes)
        .map(([name, value]) => `${name}="${escapeHtml(String(value))}"`)
        .join(' ')
      return `<${tag} ${attrs}></${tag}>`
    })
    .join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    `${children}</svg>`
  )
}

export const icons = {
  copy: iconSvg(Copy),
  convertList: iconSvg(ListTodo),
  zoomIn: iconSvg(Plus),
  zoomOut: iconSvg(Minus),
  reset: iconSvg(RotateCcw),
  fullscreen: iconSvg(Maximize2),
} as const
