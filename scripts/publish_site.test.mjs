// docker/publish-site.sh (the `site` service of docker-compose.prod.yml) on temporary directories.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../docker/publish-site.sh', import.meta.url))

/** Busybox and GNU `mv` know `-T`, macOS's does not: a stand-in renames atomically there. */
function binDirectory(root) {
  const bin = join(root, 'bin')
  mkdirSync(bin)
  const probe = spawnSync('mv', ['-T', join(root, 'none'), join(root, 'none2')], { encoding: 'utf8' })
  if (/illegal option|invalid option|unrecognized option/i.test(probe.stderr)) {
    writeFileSync(
      join(bin, 'mv'),
      `#!/bin/sh
[ "$1" = "-T" ] && shift
exec python3 -c 'import os, sys; os.replace(sys.argv[1], sys.argv[2])' "$1" "$2"
`
    )
    chmodSync(join(bin, 'mv'), 0o755)
  }
  return bin
}

function sandbox({ page = 'v1' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'calepin-site-'))
  const source = join(root, 'source')
  const volume = join(root, 'volume')
  mkdirSync(join(source, 'en'), { recursive: true })
  mkdirSync(volume)
  if (page !== null) writeFileSync(join(source, 'index.html'), page)
  writeFileSync(join(source, 'en', 'index.html'), 'en')
  return { root, source, volume, bin: binDirectory(root) }
}

function publish({ source, volume, bin }) {
  return spawnSync('sh', [script], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SITE_SOURCE: source, SITE_ROOT: volume },
  })
}

test('publishes the site behind the current link', () => {
  const box = sandbox()

  const result = publish(box)

  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(join(box.volume, 'current', 'index.html'), 'utf8'), 'v1')
  assert.equal(readFileSync(join(box.volume, 'current', 'en', 'index.html'), 'utf8'), 'en')
})

test('an update moves the link to the new files and removes the older ones', () => {
  const box = sandbox()
  publish(box)
  const first = readlinkSync(join(box.volume, 'current'))
  writeFileSync(join(box.source, 'index.html'), 'v2')

  const result = publish(box)

  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(join(box.volume, 'current', 'index.html'), 'utf8'), 'v2')
  assert.notEqual(readlinkSync(join(box.volume, 'current')), first)
  assert.deepEqual(readdirSync(box.volume).sort(), ['current', readlinkSync(join(box.volume, 'current'))].sort())
})

test('removes the files of an earlier layout left at the root of the volume', () => {
  const box = sandbox()
  writeFileSync(join(box.volume, 'index.html'), 'old')

  publish(box)

  assert.equal(existsSync(join(box.volume, 'index.html')), false)
})

test('refuses a source without index.html and leaves the published site as it was', () => {
  const box = sandbox()
  publish(box)
  const published = readlinkSync(join(box.volume, 'current'))
  const empty = sandbox({ page: null })

  const result = publish({ ...box, source: empty.source })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /no index\.html/)
  assert.equal(readlinkSync(join(box.volume, 'current')), published)
})
