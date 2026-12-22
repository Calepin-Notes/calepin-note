import type { Component } from 'vue'
import { CloudAlert, CloudCheck, CloudOff, CloudUpload } from 'lucide-vue-next'
import type { SyncState } from './sync_status'

/** Icon of each sync state, for the full indicator and the phone's button. */
export const syncStateIcons: Record<SyncState, Component> = {
  synced: CloudCheck,
  pending: CloudUpload,
  offline: CloudOff,
  error: CloudAlert,
}
