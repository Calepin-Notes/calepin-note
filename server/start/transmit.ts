/*
|--------------------------------------------------------------------------
| Transmit channels
|--------------------------------------------------------------------------
|
| `users/:id` carries the real-time signals of one user (`RealtimeMessage`
| from @calepin/shared). Only that user, signed in with a session, may
| subscribe: the subscribe route sits behind the auth middleware
| (start/routes/realtime.ts).
|
*/

import transmit from '@adonisjs/transmit/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { canSubscribeToUserChannel } from '#helpers/realtime'

transmit.authorize<{ id: string }>('users/:id', (ctx: HttpContext, { id }) =>
  canSubscribeToUserChannel(ctx.auth.user?.id, id)
)
