// Run by scripts/docker-smoke.mjs inside one `app` container (stdin of
// `node --input-type=module -`), with two instances running (issue #225).
// It opens the real-time stream on its own instance, then subscribes and
// pushes a change through the other instance: the signal must come back on
// the stream, relayed by PostgreSQL. Prints one JSON line with what it saw.
//   SMOKE_COOKIE, SMOKE_XSRF, SMOKE_USER_ID: the session of a signed-in visitor
import { randomUUID } from 'node:crypto'
import { resolve4 } from 'node:dns/promises'
import { networkInterfaces } from 'node:os'

const { SMOKE_COOKIE: cookie, SMOKE_XSRF: xsrf, SMOKE_USER_ID: userId } = process.env
const waitMs = 10_000

/** Address of another `app` container, found in Docker's DNS. */
async function peerAddress() {
  const own = Object.values(networkInterfaces())
    .flat()
    .map((entry) => entry.address)
  return (await resolve4('app')).find((address) => !own.includes(address))
}

/** Resolves true once the stream carries `text`, false after `waitMs`. */
async function streamCarries(reader, text) {
  const decoder = new TextDecoder()
  let seen = ''
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), waitMs))
  const read = (async () => {
    while (!seen.includes(text)) {
      const { value, done } = await reader.read()
      if (done) return false
      seen += decoder.decode(value, { stream: true })
    }
    return true
  })()
  return Promise.race([read, timeout])
}

const peer = await peerAddress()
const uid = randomUUID()
const channel = `users/${userId}`
const headers = {
  'accept': 'application/json',
  'content-type': 'application/json',
  'cookie': cookie,
  'x-xsrf-token': xsrf,
}

const stream = await fetch(`http://127.0.0.1:3333/__transmit/events?uid=${uid}`, {
  headers: { accept: 'text/event-stream', cookie },
})
const reader = stream.body.getReader()
const subscribe = await fetch(`http://${peer}:3333/__transmit/subscribe`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ uid, channel }),
})
const push = await fetch(`http://${peer}:3333/api/sync/push`, {
  method: 'POST',
  headers: { ...headers, 'x-expected-user': userId },
  body: JSON.stringify({
    mutations: [
      {
        mutation_id: randomUUID(),
        entity: 'notebooks',
        op: 'upsert',
        id: randomUUID(),
        base_revision: null,
        data: { name: 'Smoke' },
      },
    ],
  }),
})
const received = await streamCarries(reader, `"channel":"${channel}"`)
await reader.cancel()

console.log(
  JSON.stringify({ peer: peer ?? null, subscribe: subscribe.status, push: push.status, received })
)
process.exit(0)
