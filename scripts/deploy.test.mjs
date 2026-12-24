// scripts/deploy.sh against a fake `docker` that records its arguments.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const IMAGE = 'ghcr.io/calepin-notes/calepin-note'
const script = new URL('./deploy.sh', import.meta.url)

/** A copy of the repository layout the script needs, and a fake `docker` on the PATH. */
function sandbox({
  env = 'APP_DOMAIN=notes.example.test\n',
  running = 'app\nworker\ncaddy\n',
  failPs = false,
  failPull = false,
  failUp = false,
  failCaddy = false,
  localOverride = false,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'calepin-deploy-'))
  mkdirSync(join(root, 'scripts'))
  mkdirSync(join(root, 'docker'))
  mkdirSync(join(root, 'bin'))
  copyFileSync(script, join(root, 'scripts', 'deploy.sh'))
  if (env !== null) {
    writeFileSync(join(root, 'docker', '.env.prod'), env)
    chmodSync(join(root, 'docker', '.env.prod'), 0o600)
  }
  if (localOverride) writeFileSync(join(root, 'docker', 'docker-compose.local.yml'), 'services: {}\n')
  writeFileSync(
    join(root, 'bin', 'docker'),
    `#!/bin/sh
echo "$*" >> "${join(root, 'docker.log')}"
case "$*" in
  *" ps --status running --services") ${failPs ? 'exit 1' : `printf '${running.replace(/\n/g, '\\n')}'`} ;;
  *" pull "*)
    echo "$CALEPIN_IMAGE:$CALEPIN_IMAGE_TAG" > "${join(root, 'pulled')}"
    ${failPull ? 'exit 1' : 'exit 0'} ;;
  *" --force-recreate "*) ${failCaddy ? 'exit 1' : 'exit 0'} ;;
  *" up "*) ${failUp ? 'exit 1' : 'exit 0'} ;;
esac
`
  )
  chmodSync(join(root, 'bin', 'docker'), 0o755)
  const run = (...args) =>
    spawnSync('sh', [join(root, 'scripts', 'deploy.sh'), ...args], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}` },
    })
  const calls = () => {
    try {
      return readFileSync(join(root, 'docker.log'), 'utf8').trim().split('\n')
    } catch {
      return []
    }
  }
  const envFile = () => readFileSync(join(root, 'docker', '.env.prod'), 'utf8')
  const envMode = () => statSync(join(root, 'docker', '.env.prod')).mode & 0o777
  const pulled = () => readFileSync(join(root, 'pulled'), 'utf8').trim()
  const dockerDir = () => readdirSync(join(root, 'docker'))
  return { run, calls, envFile, envMode, pulled, dockerDir }
}

const compose = 'compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod'

test('backs up, pulls the image, restarts the stack and recreates Caddy, in that order', () => {
  const { run, calls } = sandbox()

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(calls(), [
    `${compose} ps --status running --services`,
    `${compose} exec -T worker node ace backup:run`,
    `${compose} pull migrate app worker`,
    `${compose} up -d --no-build --remove-orphans --wait --wait-timeout 300`,
    `${compose} up -d --no-build --no-deps --force-recreate --wait --wait-timeout 60 caddy`,
  ])
})

test('adds the server-side docker-compose.local.yml to every compose call when it exists', () => {
  const { run, calls } = sandbox({ localOverride: true })

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  const withOverride =
    'compose -f docker/docker-compose.prod.yml -f docker/docker-compose.local.yml --env-file docker/.env.prod'
  assert.deepEqual(calls(), [
    `${withOverride} ps --status running --services`,
    `${withOverride} exec -T worker node ace backup:run`,
    `${withOverride} pull migrate app worker`,
    `${withOverride} up -d --no-build --remove-orphans --wait --wait-timeout 300`,
    `${withOverride} up -d --no-build --no-deps --force-recreate --wait --wait-timeout 60 caddy`,
  ])
})

test('records the image in the env file, replacing the earlier one and keeping its mode', () => {
  const { run, envFile, envMode } = sandbox({
    env: 'APP_DOMAIN=notes.example.test\nCALEPIN_IMAGE=old/image\nCALEPIN_IMAGE_TAG=1.1.0\nDB_PASSWORD=secret\n',
  })

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(
    envFile(),
    `APP_DOMAIN=notes.example.test\nDB_PASSWORD=secret\nCALEPIN_IMAGE=${IMAGE}\nCALEPIN_IMAGE_TAG=1.2.0\n`
  )
  assert.equal(envMode(), 0o600)
  assert.match(result.stdout, /was: 1\.1\.0/)
})

test('pulls the new image before the env file names it, and leaves no temporary file', () => {
  const { run, pulled, dockerDir } = sandbox({ env: 'CALEPIN_IMAGE=old/image\nCALEPIN_IMAGE_TAG=1.1.0\n' })

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(pulled(), `${IMAGE}:1.2.0`)
  assert.deepEqual(dockerDir(), ['.env.prod'])
})

test('leaves the env file untouched when the pull fails', () => {
  const env = 'APP_DOMAIN=notes.example.test\nCALEPIN_IMAGE_TAG=1.1.0\n'
  const { run, calls, envFile } = sandbox({ env, failPull: true })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /pulling ghcr\.io\/calepin-notes\/calepin-note:1\.2\.0 failed: nothing changed/)
  assert.equal(envFile(), env)
  assert.ok(!calls().some((call) => call.includes(' up ')))
})

test('stops before the backup and the pull when docker compose ps fails', () => {
  const { run, calls, envFile } = sandbox({ failPs: true })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /docker compose ps failed: nothing changed/)
  assert.deepEqual(calls(), [`${compose} ps --status running --services`])
  assert.equal(envFile(), 'APP_DOMAIN=notes.example.test\n')
})

test('goes on without a backup when the worker is not running', () => {
  const { run, calls } = sandbox({ running: 'app\n' })

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  assert.ok(!calls().some((call) => call.includes('backup:run')))
  assert.match(result.stdout, /no backup taken/)
})

test('fails and tells how to go back when the stack does not become healthy', () => {
  const { run } = sandbox({ env: 'CALEPIN_IMAGE_TAG=1.1.0\n', failUp: true })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /git checkout --detach v1\.1\.0 && sh scripts\/deploy\.sh ghcr\.io\/calepin-notes\/calepin-note 1\.1\.0/)
  assert.match(result.stderr, /did not become healthy/)
})

// v0.3.0: Caddy kept the earlier Caddyfile, which sent English browsers to a removed page.
test('fails and tells how to go back when Caddy does not start with the Caddyfile of the release', () => {
  const { run } = sandbox({ env: 'CALEPIN_IMAGE_TAG=1.1.0\n', failCaddy: true })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /git checkout --detach v1\.1\.0/)
  assert.doesNotMatch(result.stdout, /1\.2\.0 is running/)
})

// Created by force, it would fight for ports 80 and 443 with the server's own proxy.
test('does not create Caddy on a server where another proxy serves the stack', () => {
  const { run, calls } = sandbox({ running: 'app\nworker\n' })

  const result = run(IMAGE, '1.2.0')

  assert.equal(result.status, 0, result.stderr)
  assert.ok(!calls().some((call) => call.includes('caddy')))
  assert.match(result.stdout, /caddy is not part of the running stack/)
})

test('leaves Caddy alone when the stack does not become healthy', () => {
  const { run, calls } = sandbox({ failUp: true })

  run(IMAGE, '1.2.0')

  assert.ok(!calls().some((call) => call.includes('--force-recreate')))
})

test('offers no way back when the failing version is the one already recorded', () => {
  const { run } = sandbox({ env: 'CALEPIN_IMAGE_TAG=1.2.0\n', failUp: true })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.doesNotMatch(result.stderr, /to go back/)
})

test('refuses a version that is not three numbers, before touching anything', () => {
  const { run, calls, envFile } = sandbox()

  const result = run(IMAGE, 'v1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /version must look like 1\.2\.3/)
  assert.deepEqual(calls(), [])
  assert.equal(envFile(), 'APP_DOMAIN=notes.example.test\n')
})

test('refuses an image name that could break out of the command', () => {
  const { run, calls } = sandbox()

  const result = run('ghcr.io/x;rm -rf /', '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /image must be a lowercase registry path/)
  assert.deepEqual(calls(), [])
})

test('refuses to run without the production env file', () => {
  const { run, calls } = sandbox({ env: null })

  const result = run(IMAGE, '1.2.0')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /docker\/\.env\.prod is missing/)
  assert.deepEqual(calls(), [])
})

test('refuses to run without both arguments', () => {
  const { run } = sandbox()

  assert.match(run(IMAGE).stderr, /usage: sh scripts\/deploy\.sh <image> <version>/)
})
