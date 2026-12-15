import { ref } from 'vue'
import { exportApi } from '@/api/export'
import { downloadBlob } from '@/helpers/download'
import { serverExportErrorKey } from '@/helpers/server_export'

/**
 * « Export complet (serveur) » (SPEC §8.8, §9): asks the server for the
 * ZIP of the whole account and saves it. Needs the network, unlike
 * « Exporter tout ». One download at a time.
 */
export function useServerExport() {
  const busy = ref(false)
  /** i18n key of the last failure, if any. */
  const errorKey = ref<string | null>(null)
  /** Name of the last archive saved, if any. */
  const fileName = ref<string | null>(null)

  async function download(): Promise<void> {
    if (busy.value) return
    busy.value = true
    errorKey.value = null
    fileName.value = null
    try {
      const archive = await exportApi.account()
      downloadBlob(archive.blob, archive.fileName)
      fileName.value = archive.fileName
    } catch (error) {
      errorKey.value = serverExportErrorKey(error)
    } finally {
      busy.value = false
    }
  }

  return { busy, errorKey, fileName, download }
}
