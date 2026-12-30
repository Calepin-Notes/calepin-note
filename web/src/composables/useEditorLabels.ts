import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { maxGithubSnippetLines } from '@calepin/shared'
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
    () =>
      Object.fromEntries(alertTypes.map((type) => [type, t(`editor.alerts.${type}`)])) as Record<
        AlertType,
        string
      >
  )

  const editorLabels = computed<EditorLabels>(() => ({
    copyCode: t('editor.links.copyCode'),
    codeCopied: t('editor.links.codeCopied'),
    createNote: (title) => t('editor.links.createNote', { title }),
    slash: Object.fromEntries(slashKeys.map((key) => [key, t(`editor.slash.${key}`)])),
    alerts: alerts.value,
    image: {
      size: t('editor.image.size.label'),
      small: t('editor.image.size.small'),
      medium: t('editor.image.size.medium'),
      large: t('editor.image.size.large'),
      original: t('editor.image.size.original'),
    },
    urlPaste: {
      label: t('editor.urlPaste.label'),
      titled: t('editor.urlPaste.titled'),
      bare: t('editor.urlPaste.bare'),
      autolink: t('editor.urlPaste.autolink'),
    },
    assistant: {
      loading: t('assistant.proposal.loading'),
      ready: (proposal) => t('assistant.proposal.announce', { proposal }),
    },
  }))

  const previewLabels = computed<PreviewLabels>(() => ({
    copy: t('editor.preview.copy'),
    zoomIn: t('editor.preview.zoomIn'),
    zoomOut: t('editor.preview.zoomOut'),
    resetZoom: t('editor.preview.resetZoom'),
    fullscreen: t('editor.preview.fullscreen'),
    diagram: t('editor.preview.diagram'),
    openImage: t('editor.preview.openImage'),
    alerts: alerts.value,
    githubSnippet: {
      loading: t('editor.preview.githubSnippet.loading'),
      truncated: t('editor.preview.githubSnippet.truncated', { count: maxGithubSnippetLines }),
      open: t('editor.preview.githubSnippet.open'),
      errors: {
        not_found: t('editor.preview.githubSnippet.notFound'),
        too_large: t('editor.preview.githubSnippet.tooLarge'),
        binary: t('editor.preview.githubSnippet.binary'),
        network: t('editor.preview.githubSnippet.network'),
        offline: t('editor.preview.githubSnippet.offline'),
      },
    },
  }))

  return { editorLabels, previewLabels }
}
