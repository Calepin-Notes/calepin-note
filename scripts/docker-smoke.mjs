// Smoke test of the production stack (SPEC §11.16): builds docker/Dockerfile,
// starts docker/docker-compose.prod.yml with throwaway settings, checks that
// the app answers through Caddy over HTTPS (headers, cache, compression,
// sign-up with its e-mail, real-time stream, real-time signals between two
// app instances, a scheduled purge run by the worker, a backup restored),
// then removes everything.
//   pnpm test:docker
// Extra `docker build` flags (a TLS-intercepting proxy, for instance):
//   DOCKER_BUILD_FLAGS="--network host --secret id=build_ca,src=/path/ca.crt" pnpm test:docker
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:https'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { withValues } from './deploy_env.mjs'
import { cookieHeader, cookiesFrom, firstAssetPath, xsrfHeader } from './smoke_http.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const project = 'calepin-smoke'
const imageTag = 'smoke'
const httpPort = process.env.SMOKE_HTTP_PORT ?? '8080'
const httpsPort = process.env.SMOKE_HTTPS_PORT ?? '8443'
const mailpitPort = process.env.SMOKE_MAILPIT_PORT ?? '18025'
const site = `https://localhost:${httpsPort}`

/** A host whose kernel has no IPv6 (some sandboxes) runs the stack without it. */
const hostHasIpv6 = existsSync('/proc/net/if_inet6')

class SmokeError extends Error {}

function run(command, args, env = process.env) {
  console.log(`$ ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env })
  if (result.error || result.status !== 0) {
    throw new SmokeError(`\`${command} ${args[0]}\` failed`)
  }
}

/** A stuck proxy or app fails the test quickly instead of holding the CI job. */
const requestTimeoutMs = 10_000

/**
 * Status, headers and body of a request, trusting Caddy's local certificate.
 * `options` adds request options (method, headers, a host name to present)
 * and `body` is sent as is.
 */
function send(url, options = {}, body = undefined) {
  const open = url.startsWith('https:') ? request : httpRequest
  return new Promise((resolve, reject) => {
    const settings = { rejectUnauthorized: false, timeout: requestTimeoutMs, ...options }
    const req = open(url, settings, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () =>
        resolve({
          status: response.statusCode,
          headers: response.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        })
      )
    })
    req.on('timeout', () => req.destroy(new SmokeError(`${url} got no answer within ${requestTimeoutMs} ms`)))
    req.on('error', reject)
    req.end(body)
  })
}

/**
 * Status, headers and first chunk of a response that may never end (a
 * stream), then hangs up. A proxy that buffers it never gives that chunk.
 */
function firstChunk(url, options = {}) {
  return new Promise((resolve, reject) => {
    const settings = { rejectUnauthorized: false, timeout: requestTimeoutMs, ...options }
    let received = false
    const req = request(url, settings, (response) => {
      response.once('data', (chunk) => {
        received = true
        resolve({ status: response.statusCode, headers: response.headers, body: chunk.toString('utf8') })
        req.destroy()
      })
      response.once('end', () => {
        if (!received) reject(new SmokeError(`${url} ended without a first chunk`))
      })
    })
    req.on('timeout', () => req.destroy(new SmokeError(`${url} got no answer within ${requestTimeoutMs} ms`)))
    // Hanging up after the first chunk resets the connection: only an earlier error counts.
    req.on('error', (error) => (received ? undefined : reject(error)))
    req.end()
  })
}

function expect(condition, message) {
  if (!condition) throw new SmokeError(message)
  console.log(`ok - ${message}`)
}

/** Unknown public share: a GET throttled per client address, 120 a minute. */
const sharePath = '/api/shared/AAAAAAAAAAAAAAAAAAAAAA'
const sharesPerMinute = 120

/**
 * The app reads the client address from Caddy's X-Forwarded-For (issue #9):
 * once the requests sent through Caddy exhaust their per-IP limit, a request
 * from the Caddy container itself still gets through, on its own counter.
 */
async function checkForwardedClientAddress(compose, env) {
  const statuses = []
  for (let attempt = 0; attempt <= sharesPerMinute; attempt += 1) {
    statuses.push((await send(`https://localhost:${httpsPort}${sharePath}`)).status)
  }
  expect(statuses.at(-1) === 429, 'the per-IP limit applies to requests through Caddy')

  const direct = spawnSync(
    'docker',
    [...compose, 'exec', '-T', 'caddy', 'wget', '-S', '-O', '/dev/null', `http://app:3333${sharePath}`],
    { cwd: root, env, encoding: 'utf8' }
  )
  const answer = `${direct.stdout}${direct.stderr}`
  expect(
    answer.includes(' 404') && !answer.includes(' 429'),
    'the app counts each forwarded client address apart from the proxy'
  )
}

/** Output of a command run once; the test reads it. */
function capture(command, args, env) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: 'utf8' })
  return `${result.stdout}${result.stderr}`
}

/** The worker polls its tables every 30 s (server/config/queue.ts). */
const workerRunTimeoutMs = 90_000

/**
 * Daily purges (issue #219): the app defines their schedules at boot and the
 * worker runs them. One schedule is made due now, then the worker must run
 * its job for real against the stack's database.
 */
async function checkScheduledJobs(compose, env) {
  const list = capture('docker', [...compose, 'exec', '-T', 'app', 'node', 'ace', 'queue:scheduler:list'], env)
  expect(
    ['backup', 'purge-sync-mutations', 'purge-agent-activity', 'purge-deleted-accounts'].every((id) =>
      list.includes(id)
    ),
    'the app schedules the nightly backup and the three purges'
  )

  const sql = 'UPDATE queue_schedules SET next_run_at = (extract(epoch from now()) * 1000)::bigint ' +
    "WHERE id = 'purge-sync-mutations'"
  run(
    'docker',
    [...compose, 'exec', '-T', 'postgres', 'sh', '-c', `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "${sql}"`],
    env
  )
  const deadline = Date.now() + workerRunTimeoutMs
  let logs = ''
  while (Date.now() < deadline) {
    logs = capture('docker', [...compose, 'logs', 'worker'], env)
    if (logs.includes('purged stored sync results')) break
    await new Promise((resolve) => setTimeout(resolve, 2_000))
  }
  expect(logs.includes('purged stored sync results'), 'the worker runs a due purge')
}

/** Rows of the stack's database for an SQL count. */
function sqlCount(compose, env, query) {
  const output = capture(
    'docker',
    [...compose, 'exec', '-T', 'postgres', 'sh', '-c', `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "${query}"`],
    env
  )
  return Number(output.trim())
}

/**
 * Backups (issue #220): the worker backs up the database and the attachment
 * files and copies them off-site; after the account and a file are lost,
 * the documented restore (app and worker stopped) brings both back.
 */
async function checkBackupAndRestore(compose, env, email) {
  const userQuery = `SELECT count(*) FROM users WHERE email = '${email}'`
  const file = '/data/attachments/smoke/file'
  run('docker', [...compose, 'exec', '-T', 'worker', 'sh', '-c', `mkdir -p /data/attachments/smoke && echo kept > ${file}`], env)

  const backup = capture('docker', [...compose, 'exec', '-T', 'worker', 'node', 'ace', 'backup:run'], env)
  const name = backup.match(/Backup (\S+) created and copied off-site/)?.[1]
  expect(name !== undefined, 'the worker takes a backup and copies it off-site')
  const offsite = capture('docker', [...compose, 'exec', '-T', 'worker', 'ls', `/tmp/offsite/${name}`], env)
  expect(offsite.includes('database.dump') && offsite.includes('attachments.tar.gz'), 'the off-site copy holds both archives')

  run('docker', [...compose, 'exec', '-T', 'postgres', 'sh', '-c', `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM users WHERE email = '${email}'"`], env)
  run('docker', [...compose, 'exec', '-T', 'worker', 'rm', file], env)
  expect(sqlCount(compose, env, userQuery) === 0, 'the account is lost')

  run('docker', [...compose, 'stop', 'app', 'worker'], env)
  run('docker', [...compose, 'run', '--rm', '-T', 'worker', 'node', 'ace', 'backup:restore', name, '--force'], env)
  run('docker', [...compose, 'start', 'app', 'worker'], env)

  expect(sqlCount(compose, env, userQuery) === 1, 'the restore brings the account back')
  const restored = capture('docker', [...compose, 'exec', '-T', 'worker', 'cat', file], env)
  expect(restored.trim() === 'kept', 'the restore brings the attachment file back')
}

/**
 * IPv6 is on inside the stack, so Docker hands the host's IPv6 connections to
 * Caddy with their own source address rather than the gateway's. (A loopback
 * connection still goes through Docker's relay: the source address itself
 * can only be seen from another machine.)
 */
async function checkIpv6(env) {
  if (!hostHasIpv6) {
    console.log('skip - IPv6 checks: this host has no IPv6 (stack started with DOCKER_IPV6=false)')
    return
  }
  const inspect = spawnSync(
    'docker',
    ['network', 'inspect', '--format', '{{.EnableIPv6}}', `${project}_default`],
    { cwd: root, env, encoding: 'utf8' }
  )
  expect(inspect.stdout.trim() === 'true', 'the stack network has IPv6 on')

  // Caddy serves the site `localhost` only: present that name (TLS and Host).
  const health = await send(`https://[::1]:${httpsPort}/health`, {
    servername: 'localhost',
    headers: { host: `localhost:${httpsPort}` },
  })
  expect(health.status === 200, 'GET /health answers over IPv6')
}

/**
 * Caddy has no healthcheck: `compose up --wait` returns once it runs, maybe
 * before it serves its certificate. Connection errors are retried a while.
 */
async function waitForProxy(url, attempts = 30) {
  try {
    return await send(url)
  } catch (error) {
    if (attempts <= 1 || error instanceof SmokeError) throw error
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return waitForProxy(url, attempts - 1)
  }
}

async function checkStack() {
  const health = await waitForProxy(`https://localhost:${httpsPort}/health`)
  expect(health.status === 200 && JSON.parse(health.body).status === 'ok', 'GET /health answers ok over HTTPS')

  const home = await send(`https://localhost:${httpsPort}/`)
  expect(home.status === 200 && home.body.includes('id="app"'), 'GET / serves the web app')

  const api = await send(`https://localhost:${httpsPort}/api/auth/me`)
  expect(api.status === 401, 'the API answers and asks for a session')

  const plain = await send(`http://localhost:${httpPort}/`)
  expect(plain.status === 308 && plain.headers.location?.startsWith('https://'), 'HTTP redirects to HTTPS')
}

/**
 * Security headers (Caddy and the app's Content-Security-Policy, issue #218),
 * cache of the hashed assets and compression.
 */
async function checkHeadersAndCache() {
  const home = await send(`${site}/`)
  const policy = home.headers['content-security-policy'] ?? ''
  expect(
    policy.includes("default-src 'self'") && policy.includes("frame-ancestors 'none'"),
    'the SPA document has the Content-Security-Policy'
  )
  expect(home.headers['cache-control'] === 'no-cache', 'the SPA document is revalidated')
  expect(home.headers['referrer-policy'] === 'strict-origin-when-cross-origin', 'Caddy sets Referrer-Policy')
  expect(home.headers['permissions-policy']?.includes('camera=()'), 'Caddy sets Permissions-Policy')
  expect(home.headers['strict-transport-security']?.startsWith('max-age='), 'HSTS is set')
  expect(home.headers['x-content-type-options'] === 'nosniff', 'nosniff is set')
  expect(home.headers.server === undefined, 'no Server header')

  const asset = firstAssetPath(home.body)
  expect(asset !== null, 'the SPA document loads a hashed script')
  const script = await send(`${site}${asset}`, { headers: { 'accept-encoding': 'gzip' } })
  expect(script.headers['cache-control']?.includes('immutable'), 'hashed assets are cached for good')
  expect(script.headers['content-encoding'] === 'gzip', 'Caddy compresses the assets')
}

/**
 * The marketing site (site/, issue #252): served by Caddy from the volume the
 * `site` service filled, under its own Content-Security-Policy.
 */
async function checkMarketingSite() {
  const asSite = { servername: 'site.localhost', headers: { host: `site.localhost:${httpsPort}` } }
  const home = await send(`${site}/`, asSite)
  expect(home.status === 200 && home.body.includes('releases/latest/download/'), 'the site links the latest disk image')
  expect(home.body.includes('https://app.'), 'the site links the web app')
  const policy = home.headers['content-security-policy'] ?? ''
  expect(policy.includes("default-src 'none'") && policy.includes("style-src 'self'"), 'the site has its own Content-Security-Policy')
  expect(policy.includes("script-src 'self';"), 'the site runs scripts from its own files only')
  expect(home.headers['referrer-policy'] === 'strict-origin-when-cross-origin', 'the site has the security headers')

  expect(home.body.includes('<html lang="en"'), 'the site is in English at /')
  const frenchBrowser = { ...asSite, headers: { ...asSite.headers, 'accept-language': 'fr-FR,fr;q=0.9' } }
  const same = await send(`${site}/`, frenchBrowser)
  expect(same.status === 200 && same.body.includes('<html lang="en"'), 'a French browser gets the English page too')
  const french = await send(`${site}/fr/`, asSite)
  expect(french.status === 200 && french.body.includes('<html lang="fr"'), 'the site serves the French page at /fr/')
  const formerEnglish = await send(`${site}/en/`, asSite)
  expect(formerEnglish.status === 301 && formerEnglish.headers.location === '/', 'the former /en/ goes to /')
  const formerFrench = await send(`${site}/?lang=fr`, asSite)
  expect(formerFrench.status === 301 && formerFrench.headers.location === '/fr/', 'the former /?lang=fr goes to /fr/')

  const agents = await send(`${site}/agents/`, asSite)
  expect(agents.status === 200 && agents.body.includes('id="connect"'), 'the site serves the page about AI agents')

  const www = await send(`${site}/fr/`, { servername: 'www.site.localhost', headers: { host: `www.site.localhost:${httpsPort}` } })
  expect(www.status === 301 && www.headers.location?.startsWith('https://site.localhost/'), 'www. goes to the bare domain')

  const stylesheet = home.body.match(/href="(\/_astro\/[^"]+\.css)"/)?.[1]
  expect(stylesheet !== undefined, 'the site loads a hashed stylesheet')
  const css = await send(`${site}${stylesheet}`, asSite)
  expect(css.status === 200 && css.headers['cache-control']?.includes('immutable'), 'the site caches its hashed files for good')
}

/** Messages Mailpit caught for `address`. */
async function mailsTo(address) {
  const answer = await send(`http://127.0.0.1:${mailpitPort}/api/v1/messages`)
  const { messages } = JSON.parse(answer.body)
  return messages.filter((message) => message.To.some((to) => to.Address === address))
}

/**
 * A visitor signs up through Caddy (CSRF token, session cookie, verification
 * e-mail over SMTP), then opens the real-time stream: it must come through
 * as server-sent events, unbuffered and never compressed (issue #45).
 */
async function checkSignUpAndStream() {
  let jar = cookiesFrom((await send(`${site}/api/auth/me`)).headers['set-cookie'])
  const email = `smoke-${randomBytes(4).toString('hex')}@example.test`
  const signUp = await send(
    `${site}/api/auth/register`,
    {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'cookie': cookieHeader(jar),
        'x-xsrf-token': xsrfHeader(jar) ?? '',
      },
    },
    JSON.stringify({ email, password: `Smoke-${randomBytes(8).toString('hex')}` })
  )
  expect(signUp.status === 201, 'a visitor signs up through Caddy')
  jar = cookiesFrom(signUp.headers['set-cookie'], jar)
  expect((await mailsTo(email)).length === 1, 'the verification e-mail leaves over SMTP')

  const stream = await firstChunk(`${site}/__transmit/events?uid=${randomBytes(8).toString('hex')}`, {
    headers: { 'accept': 'text/event-stream', 'accept-encoding': 'gzip, zstd', 'cookie': cookieHeader(jar) },
  })
  expect(
    stream.status === 200 && stream.headers['content-type']?.startsWith('text/event-stream'),
    'the signed-in visitor opens the real-time stream'
  )
  expect(stream.headers['content-encoding'] === undefined, 'the real-time stream is not compressed')
  expect(stream.body.startsWith(':ok'), 'its first event comes through at once, unbuffered')
  return { email, jar, userId: JSON.parse(signUp.body).data.id }
}

/**
 * Two app instances run (APP_REPLICAS=2): a stream opened on one gets the
 * signal of a change pushed through the other, relayed by PostgreSQL
 * (TRANSMIT_TRANSPORT=postgres, issue #225). The probe runs inside the
 * first container, which reaches both instances directly.
 */
function checkRealtimeAcrossInstances(compose, env, visitor) {
  const replicas = capture('docker', [...compose, 'ps', '-q', 'app'], env).trim().split('\n')
  expect(replicas.length === 2, 'two app instances run behind Caddy')

  const probe = spawnSync(
    'docker',
    [
      ...compose, 'exec', '-T',
      '-e', `SMOKE_COOKIE=${cookieHeader(visitor.jar)}`,
      '-e', `SMOKE_XSRF=${xsrfHeader(visitor.jar) ?? ''}`,
      '-e', `SMOKE_USER_ID=${visitor.userId}`,
      'app', 'node', '--input-type=module', '-',
    ],
    { cwd: root, env, encoding: 'utf8', input: readFileSync(join(root, 'scripts/smoke_realtime_probe.mjs')) }
  )
  const line = probe.stdout.trim().split('\n').at(-1) ?? ''
  const seen = line.startsWith('{') ? JSON.parse(line) : {}
  const succeeded = (status) => status >= 200 && status < 300
  if (!seen.received || !succeeded(seen.subscribe) || !succeeded(seen.push)) {
    console.error(`probe output:\n${probe.stdout}${probe.stderr}`)
  }
  expect(
    seen.peer !== null && succeeded(seen.subscribe) && succeeded(seen.push),
    'the other instance accepts the subscription and the change'
  )
  expect(seen.received === true, 'the stream of one instance gets the signal sent by the other')
}

function smokeSettings(directory) {
  const example = readFileSync(join(root, 'docker/.env.prod.example'), 'utf8')
  const path = join(directory, 'env.smoke')
  writeFileSync(
    path,
    withValues(example, {
      APP_DOMAIN: 'localhost',
      APP_KEY: randomBytes(24).toString('base64url'),
      DB_PASSWORD: randomBytes(16).toString('hex'),
      SMTP_HOST: 'mailpit',
      SMTP_PORT: '1025',
      APP_REPLICAS: '2',
    }) +
      // Off-site copies to a directory of the worker container (rclone `local` remote).
      '\nBACKUP_RCLONE_REMOTE=smoke:/tmp/offsite\nRCLONE_CONFIG_SMOKE_TYPE=local\n'
  )
  return path
}

async function main() {
  const directory = mkdtempSync(join(tmpdir(), 'calepin-smoke-'))
  const envFile = smokeSettings(directory)
  const env = {
    ...process.env,
    CALEPIN_ENV_FILE: envFile,
    CALEPIN_IMAGE_TAG: imageTag,
    HTTP_PORT: httpPort,
    HTTPS_PORT: httpsPort,
    SMOKE_MAILPIT_PORT: mailpitPort,
    ...(hostHasIpv6 ? {} : { DOCKER_IPV6: 'false' }),
  }
  const compose = [
    'compose',
    '-p',
    project,
    '-f',
    'docker/docker-compose.prod.yml',
    '-f',
    'docker/docker-compose.smoke.yml',
    '--env-file',
    envFile,
  ]
  const buildFlags = (process.env.DOCKER_BUILD_FLAGS ?? '').split(/\s+/).filter(Boolean)
  try {
    run('docker', ['build', ...buildFlags, '-f', 'docker/Dockerfile', '-t', `calepin-notes:${imageTag}`, '.'])
    run('docker', [...compose, 'up', '-d', '--no-build', '--wait', '--wait-timeout', '180'], env)
    await checkStack()
    await checkHeadersAndCache()
    await checkMarketingSite()
    const visitor = await checkSignUpAndStream()
    checkRealtimeAcrossInstances(compose, env, visitor)
    await checkIpv6(env)
    await checkForwardedClientAddress(compose, env)
    await checkScheduledJobs(compose, env)
    await checkBackupAndRestore(compose, env, visitor.email)
  } finally {
    spawnSync('docker', [...compose, 'down', '-v', '--remove-orphans'], { cwd: root, stdio: 'inherit', env })
    rmSync(directory, { recursive: true, force: true })
  }
}

try {
  await main()
  console.log('\nSmoke test passed')
} catch (error) {
  if (!(error instanceof SmokeError)) throw error
  console.error(`\nSmoke test failed: ${error.message}`)
  process.exitCode = 1
}
