import { nextTick, onScopeDispose, watch, type Ref } from 'vue'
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
import { useTheme } from './useTheme'

/**
 * Mermaid diagrams of the preview (SPEC §8.3): drawn after each render
 * (at once from the cache when possible), with zoom (buttons or
 * Ctrl/Cmd+wheel), drag to pan and full screen. Each render replaces the
 * preview's HTML, so zoom and pan are kept by diagram source and put back,
 * and `fullscreen` tells the preview to hold its renders meanwhile.
 * Diagrams follow the theme: they are drawn again when it changes (once
 * full screen closes, if a diagram is in it), and a drawing that ends after
 * the theme changed again is dropped.
 */
export function usePreviewDiagrams(
  root: Ref<HTMLElement | null>,
  html: Ref<string>,
  fullscreen: Ref<boolean>
) {
  const { t } = useI18n()
  const { theme } = useTheme()
  const transforms = new Map<string, DiagramTransform>()

  function showError(canvas: HTMLElement, error: unknown): void {
    const message = document.createElement('p')
    message.className = 'diagram-error'
    // Drawn again after a theme change: one message, not one per attempt.
    canvas.querySelector('.diagram-error')?.remove()
    message.textContent = t('editor.preview.diagramError', {
      message: error instanceof Error ? error.message : '',
    })
    canvas.append(message)
  }

  async function draw(canvas: HTMLElement): Promise<void> {
    const diagram = canvas.closest<HTMLElement>('.diagram')
    // Drawn once already (theme change): the source element was replaced.
    const source = canvas.querySelector('.diagram-source')?.textContent ?? diagram?.dataset.source ?? ''
    if (diagram) diagram.dataset.source = source
    const shown = theme.value
    const cached = cachedDiagram(source, shown)
    try {
      const svg = cached ?? (await renderDiagram(source, shown))
      // The theme changed while drawing: the drawing for the new one wins.
      if (shown !== theme.value) return
      canvas.innerHTML = svg
      canvas.dataset.drawn = 'true'
      const kept = transforms.get(source)
      if (diagram && kept) apply(diagram, () => kept)
    } catch (error) {
      if (shown === theme.value) showError(canvas, error)
    }
  }

  watch(
    html,
    async () => {
      await nextTick()
      const canvases = [
        ...(root.value?.querySelectorAll<HTMLElement>('.diagram-canvas:not([data-drawn])') ?? []),
      ]
      await Promise.all(canvases.map(draw))
    },
    { immediate: true, flush: 'post' }
  )

  /** A theme change seen while a diagram was full screen: drawn once it closes. */
  let themeChanged = false

  /**
   * Draws every diagram in the theme shown, those still drawing included
   * (their drawing in the previous theme is dropped when it ends).
   */
  async function drawInTheme(): Promise<void> {
    themeChanged = fullscreen.value
    if (themeChanged) return
    const canvases = [...(root.value?.querySelectorAll<HTMLElement>('.diagram-canvas') ?? [])]
    await Promise.all(canvases.map(draw))
  }

  watch(theme, drawInTheme)
  watch(fullscreen, async (shown) => {
    if (!shown && themeChanged) await drawInTheme()
  })

  function apply(diagram: HTMLElement, change: (transform: DiagramTransform) => DiagramTransform): void {
    const next = change(parseTransform(diagram.dataset.transform))
    diagram.dataset.transform = serializeTransform(next)
    if (diagram.dataset.source !== undefined) transforms.set(diagram.dataset.source, next)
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
    const ends = ['pointerup', 'pointercancel', 'lostpointercapture'] as const
    const stop = () => {
      viewport.removeEventListener('pointermove', move)
      for (const end of ends) viewport.removeEventListener(end, stop)
    }
    viewport.addEventListener('pointermove', move)
    for (const end of ends) viewport.addEventListener(end, stop)
  }

  function onFullscreenChange(): void {
    const element = document.fullscreenElement
    fullscreen.value = Boolean(element && root.value?.contains(element))
  }
  document.addEventListener('fullscreenchange', onFullscreenChange)
  onScopeDispose(() => document.removeEventListener('fullscreenchange', onFullscreenChange))

  return { onAction, onWheel, onPointerDown }
}
