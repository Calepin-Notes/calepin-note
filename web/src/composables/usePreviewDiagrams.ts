import { nextTick, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  identityTransform,
  panBy,
  parseTransform,
  serializeTransform,
  transformCss,
  zoomBy,
  type DiagramTransform,
} from '@/helpers/diagram_transform'
import { cachedDiagram, renderDiagram } from '@/markdown/diagrams'

/**
 * Mermaid diagrams of the preview (SPEC §8.3): drawn after each render
 * (at once from the cache when possible), with zoom (buttons or
 * Ctrl/Cmd+wheel), drag to pan and full screen.
 */
export function usePreviewDiagrams(root: Ref<HTMLElement | null>, html: Ref<string>) {
  const { t } = useI18n()

  function showError(canvas: HTMLElement, error: unknown): void {
    const message = document.createElement('p')
    message.className = 'diagram-error'
    message.textContent = t('editor.preview.diagramError', { message: error instanceof Error ? error.message : '' })
    canvas.append(message)
  }

  async function draw(canvas: HTMLElement): Promise<void> {
    const source = canvas.querySelector('.diagram-source')?.textContent ?? ''
    const cached = cachedDiagram(source)
    try {
      canvas.innerHTML = cached ?? (await renderDiagram(source))
      canvas.dataset.drawn = 'true'
    } catch (error) {
      showError(canvas, error)
    }
  }

  watch(
    html,
    async () => {
      await nextTick()
      const canvases = [...(root.value?.querySelectorAll<HTMLElement>('.diagram-canvas:not([data-drawn])') ?? [])]
      await Promise.all(canvases.map(draw))
    },
    { immediate: true, flush: 'post' }
  )

  function apply(diagram: HTMLElement, change: (transform: DiagramTransform) => DiagramTransform): void {
    const next = change(parseTransform(diagram.dataset.transform))
    diagram.dataset.transform = serializeTransform(next)
    const canvas = diagram.querySelector<HTMLElement>('.diagram-canvas')
    if (canvas) canvas.style.transform = transformCss(next)
  }

  const actions: Record<string, (diagram: HTMLElement) => void> = {
    'diagram-zoom-in': (diagram) => apply(diagram, (transform) => zoomBy(transform, 1.25)),
    'diagram-zoom-out': (diagram) => apply(diagram, (transform) => zoomBy(transform, 0.8)),
    'diagram-reset': (diagram) => apply(diagram, () => identityTransform),
    'diagram-fullscreen': (diagram) => void diagram.requestFullscreen?.().catch(() => undefined),
  }

  /** Runs a diagram button's action; returns whether the click was one. */
  function onAction(action: string, target: HTMLElement): boolean {
    const diagram = target.closest<HTMLElement>('.diagram')
    const run = actions[action]
    if (!diagram || !run) return false
    run(diagram)
    return true
  }

  function onWheel(event: WheelEvent): void {
    const diagram = (event.target as HTMLElement).closest<HTMLElement>('.diagram')
    if (!diagram || !(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    apply(diagram, (transform) => zoomBy(transform, event.deltaY < 0 ? 1.1 : 0.9))
  }

  function onPointerDown(event: PointerEvent): void {
    const viewport = (event.target as HTMLElement).closest<HTMLElement>('.diagram-viewport')
    const diagram = viewport?.closest<HTMLElement>('.diagram')
    if (!viewport || !diagram || event.button !== 0) return
    let last = { x: event.clientX, y: event.clientY }
    viewport.setPointerCapture?.(event.pointerId)
    const move = (next: PointerEvent) => {
      apply(diagram, (transform) => panBy(transform, next.clientX - last.x, next.clientY - last.y))
      last = { x: next.clientX, y: next.clientY }
    }
    const stop = () => {
      viewport.removeEventListener('pointermove', move)
      viewport.removeEventListener('pointerup', stop)
    }
    viewport.addEventListener('pointermove', move)
    viewport.addEventListener('pointerup', stop)
  }

  return { onAction, onWheel, onPointerDown }
}
