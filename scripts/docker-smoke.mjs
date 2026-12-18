// Smoke test of the production stack (SPEC §11.16): builds docker/Dockerfile,
// starts docker/docker-compose.prod.yml with throwaway settings, checks that
// the app answers through Caddy over HTTPS, then removes everything.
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

const root = fileURLToPath(new URL('..', import.meta.url))
const project = 'calepin-smoke'
const imageTag = 'smoke'
const httpPort = process.env.SMOKE_HTTP_PORT ?? '8080'
const httpsPort = process.env.SMOKE_HTTPS_PORT ?? '8443'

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
 * Status, headers and body of a GET, trusting Caddy's local certificate.
 * `options` adds request options (a host name to present, for instance).
 */
function get(url, options = {}) {
  const send = url.startsWith('https:') ? request : httpRequest
  return new Promise((resolve, reject) => {
    const settings = { rejectUnauthorized: false, timeout: requestTimeoutMs, ...options }
    const req = send(url, settings, (response) => {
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
    req.on('timeout', () => req.destroy(new SmokeError(`GET ${url} got no answer within ${requestTimeoutMs} ms`)))
    req.on('error', reject)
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
    statuses.push((await get(`https://localhost:${httpsPort}${sharePath}`)).status)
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
  const health = await get(`https://[::1]:${httpsPort}/health`, {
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
    return await get(url)
  } catch (error) {
    if (attempts <= 1 || error instanceof SmokeError) throw error
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return waitForProxy(url, attempts - 1)
  }
}

async function checkStack() {
  const health = await waitForProxy(`https://localhost:${httpsPort}/health`)
  expect(health.status === 200 && JSON.parse(health.body).status === 'ok', 'GET /health answers ok over HTTPS')

  const home = await get(`https://localhost:${httpsPort}/`)
  expect(home.status === 200 && home.body.includes('id="app"'), 'GET / serves the web app')

  const api = await get(`https://localhost:${httpsPort}/api/auth/me`)
  expect(api.status === 401, 'the API answers and asks for a session')

  const plain = await get(`http://localhost:${httpPort}/`)
  expect(plain.status === 308 && plain.headers.location?.startsWith('https://'), 'HTTP redirects to HTTPS')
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
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: '1025',
    })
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
    ...(hostHasIpv6 ? {} : { DOCKER_IPV6: 'false' }),
  }
  const compose = ['compose', '-p', project, '-f', 'docker/docker-compose.prod.yml', '--env-file', envFile]
  const buildFlags = (process.env.DOCKER_BUILD_FLAGS ?? '').split(/\s+/).filter(Boolean)
  try {
    run('docker', ['build', ...buildFlags, '-f', 'docker/Dockerfile', '-t', `calepin-notes:${imageTag}`, '.'])
    run('docker', [...compose, 'up', '-d', '--no-build', '--wait', '--wait-timeout', '180'], env)
    await checkStack()
    await checkIpv6(env)
    await checkForwardedClientAddress(compose, env)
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
