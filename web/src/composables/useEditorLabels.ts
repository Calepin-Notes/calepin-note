import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { EditorLabels } from '@/editor/facets'
import { alertTypes, type AlertType, type PreviewLabels } from '@/markdown/env'

const slashKeys = [
  'h1',
  'h2',
  'h3',
  'bullet',
  'ordered',
  'task',
  'code',
  'quote',
  'divider',
  'image',
  ...alertTypes.map((type) => `alert-${type}`),
  'note-link',
]

/**
 * Translated texts handed to the editor and the Markdown renderer, which
 * live outside Vue templates.
 */
export function useEditorLabels() {
  const { t } = useI18n()

  const alerts = computed(
    () => Object.fromEntries(alertTypes.map((type) => [type, t(`editor.alerts.${type}`)])) as Record<AlertType, string>
  )

  const editorLabels = computed<EditorLabels>(() => ({
    copyCode: t('editor.links.copyCode'),
    codeCopied: t('editor.links.codeCopied'),
    createNote: (title) => t('editor.links.createNote', { title }),
    slash: Object.fromEntries(slashKeys.map((key) => [key, t(`editor.slash.${key}`)])),
    alerts: alerts.value,
  }))

  const previewLabels = computed<PreviewLabels>(() => ({
    copy: t('editor.preview.copy'),
    zoomIn: t('editor.preview.zoomIn'),
    zoomOut: t('editor.preview.zoomOut'),
    resetZoom: t('editor.preview.resetZoom'),
    fullscreen: t('editor.preview.fullscreen'),
    alerts: alerts.value,
  }))

  return { editorLabels, previewLabels }
}
