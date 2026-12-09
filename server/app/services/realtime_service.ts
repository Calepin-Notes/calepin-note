import transmit from '@adonisjs/transmit/services/main'
import { userChannel, type RealtimeMessage } from '@calepin/shared'

/**
 * Real-time signals to the user's open apps over SSE (Transmit). Messages
 * never carry note content: the apps pull the data through the sync.
 * Delivery is best effort: an app that misses one still pulls every 30 s.
 */
export default class RealtimeService {
  notify(userId: string, message: RealtimeMessage): void {
    transmit.broadcast(userChannel(userId), { ...message })
  }
}
