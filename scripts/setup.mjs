#!/usr/bin/env node
// One-command local setup: `pnpm dev:setup` (add `--seed` for the demo accounts).
// Uses Node built-ins only, so it runs before dependencies are installed.
// Safe to run again: an existing server/.env and APP_KEY are never overwritten.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const serverDir = join(root, 'server')
const envPath = join(serverDir, '.env')
const envExamplePath = join(serverDir, '.env.example')
const composeFile = join('docker', 'docker-compose.yml')

/** Smallest Node major accepted by an `engines.node` range such as ">=24". */
export function requiredNodeMajor(enginesRange) {
  const match = /(\d+)/.exec(enginesRange ?? '')
  return match ? Number(match[1]) : 0
}

/** Whether a Node version ("v24.1.0" or "24.1.0") satisfies the required major. */
export function nodeVersionSatisfies(version, requiredMajor) {
  const major = Number(String(version).replace(/^v/, '').split('.')[0])
  return Number.isInteger(major) && major >= requiredMajor
}

/** Value of APP_KEY in a .env content, or an empty string when unset. */
export function readAppKey(envContent) {
  const match = /^APP_KEY=(.*)$/m.exec(envContent)
  return match ? match[1].trim() : ''
}

/** Returns the .env content with APP_KEY set, keeping every other line as is. */
export function writeAppKey(envContent, key) {
  if (/^APP_KEY=.*$/m.test(envContent)) {
    return envContent.replace(/^APP_KEY=.*$/m, () => `APP_KEY=${key}`)
  }
  const separator = envContent === '' || envContent.endsWith('\n') ? '' : '\n'
  return `${envContent}${separator}APP_KEY=${key}\n`
}

/** Extracts the key from the output of `node ace generate:key --show`. */
export function parseGeneratedKey(output) {
  const match = /APP_KEY\s*=\s*(\S+)/.exec(output)
  return match ? match[1] : ''
}

class SetupError extends Error {}

const onWindows = process.platform === 'win32'

function exec(command, args, options = {}) {
  return spawnSync(command, args, { cwd: root, shell: onWindows, encoding: 'utf8', ...options })
}

function run(command, args, hint) {
  const result = exec(command, args, { stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    throw new SetupError(`\`${command} ${args.join(' ')}\` failed. ${hint ?? ''}`.trim())
  }
}

function step(title) {
  console.log(`\n==> ${title}`)
}

function checkPrerequisites() {
  step('Checking prerequisites')
  const { engines } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const requiredMajor = requiredNodeMajor(engines?.node)
  if (!nodeVersionSatisfies(process.version, requiredMajor)) {
    throw new SetupError(
      `Node ${requiredMajor} or newer is required, found ${process.version}. Install it (see .nvmrc), then run this again.`
    )
  }
  if (exec('docker', ['--version']).status !== 0) {
    throw new SetupError('Docker is not installed. Install Docker Desktop (or Docker Engine), then run this again.')
  }
  if (exec('docker', ['info']).status !== 0) {
    throw new SetupError('Docker is installed but not running. Start Docker Desktop, then run this again.')
  }
  console.log(`Node ${process.version} and Docker are ready.`)
}

function ensureEnvFile() {
  step('Preparing server/.env')
  if (existsSync(envPath)) {
    console.log('server/.env already exists, kept as is.')
  } else {
    copyFileSync(envExamplePath, envPath)
    console.log('Created server/.env from server/.env.example.')
  }

  const content = readFileSync(envPath, 'utf8')
  if (readAppKey(content) !== '') {
    console.log('APP_KEY already set, kept as is.')
    return
  }
  // `--show` prints the key instead of writing it: the plain command also rewrites .env.example.
  const result = exec('node', ['ace', 'generate:key', '--show'], { cwd: serverDir })
  const key = result.status === 0 ? parseGeneratedKey(result.stdout) : ''
  if (key === '') {
    throw new SetupError(`Could not generate APP_KEY.\n${result.stderr ?? ''}`.trim())
  }
  writeFileSync(envPath, writeAppKey(content, key))
  console.log('Generated APP_KEY.')
}

function main() {
  const seed = process.argv.includes('--seed')

  checkPrerequisites()

  step('Installing dependencies')
  run('pnpm', ['install'], 'Check that pnpm is enabled: `corepack enable`.')

  step('Starting PostgreSQL and Mailpit')
  run(
    'docker',
    ['compose', '-f', composeFile, 'up', '-d', '--wait', 'postgres', 'mailpit'],
    'A port may already be in use (5438, 8025, 1025): set POSTGRES_HOST_PORT, MAILPIT_UI_PORT or MAILPIT_SMTP_PORT.'
  )

  ensureEnvFile()

  step('Building the shared package')
  run('pnpm', ['--filter', '@calepin/shared', 'build'])

  step('Running database migrations')
  run(
    'pnpm',
    ['--filter', 'server', 'exec', 'node', 'ace', 'migration:run'],
    'Check the DB_* values in server/.env against docker/docker-compose.yml.'
  )

  if (seed) {
    step('Seeding demo accounts')
    run(
      'pnpm',
      ['--filter', 'server', 'exec', 'node', 'ace', 'db:seed'],
      'The demo accounts may already exist: run `pnpm dev:setup` without --seed.'
    )
  }

  console.log(`
Setup complete. Start the app with: pnpm dev

  App      http://localhost:5173
  API      http://localhost:3333/api
  Mailpit  http://localhost:8025
`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    if (!(error instanceof SetupError)) throw error
    console.error(`\nSetup stopped: ${error.message}`)
    process.exitCode = 1
  }
}
