import type { RealtimeMessage } from '@calepin/shared'
import RealtimeService from '#services/realtime_service'

/**
 * Real-time service that records the signals instead of broadcasting them.
 * Swap it in the container (`app.container.swap(RealtimeService, () => fake)`)
 * and restore it after the test.
 */
export class RecordingRealtime extends RealtimeService {
  sent: Array<{ userId: string; message: RealtimeMessage }> = []

  notify(userId: string, message: RealtimeMessage): void {
    this.sent.push({ userId, message })
  }
}
