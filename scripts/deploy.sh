#!/bin/sh
# Runs on the server, from the checkout of the release tag:
#   sh scripts/deploy.sh <image> <version>
#   sh scripts/deploy.sh ghcr.io/calepin-notes/calepin-note 1.2.0
# Called over SSH by .github/workflows/release.yml; also the way to go back to
# an earlier image by hand (migrations already applied are not undone).
# Backs up, records the image in docker/.env.prod (so a later `dc up -d` keeps
# it), pulls it and restarts the stack, waiting for the containers to be healthy,
# then recreates Caddy so that it reads the Caddyfile of the release.
# Guide: docs/release.md (English: docs/release.en.md).
set -eu

fail() {
  echo "deploy: $*" >&2
  exit 1
}

[ "$#" -eq 2 ] || fail "usage: sh scripts/deploy.sh <image> <version>"
image=$1
version=$2
case "$image" in
  '' | *[!a-z0-9./_:-]*) fail "image must be a lowercase registry path: $image" ;;
esac
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || fail "version must look like 1.2.3: $version"

cd "$(dirname "$0")/.."
env_file=docker/.env.prod
[ -f "$env_file" ] || fail "$env_file is missing (see docs/deploy.md)"

compose() {
  if [ -f docker/docker-compose.local.yml ]; then
    docker compose -f docker/docker-compose.prod.yml -f docker/docker-compose.local.yml --env-file "$env_file" "$@"
  else
    docker compose -f docker/docker-compose.prod.yml --env-file "$env_file" "$@"
  fi
}

# Sets KEY=value in the env file. The new content goes to a copy (same owner
# and mode, 600) that then replaces the file in one rename: an interrupted
# write never leaves the secrets half written.
set_env() {
  tmp="$env_file.tmp.$$"
  cp -p "$env_file" "$tmp"
  {
    grep -v "^$1=" "$env_file" || true
    printf '%s=%s\n' "$1" "$2"
  } > "$tmp"
  mv "$tmp" "$env_file"
}

previous=$(sed -n 's/^CALEPIN_IMAGE_TAG=//p' "$env_file" | tail -n 1)

# A failing `ps` must stop the update, not pass for a stopped worker.
running=$(compose ps --status running --services) || fail "docker compose ps failed: nothing changed"
if printf '%s\n' "$running" | grep -qx worker; then
  echo "deploy: backing up before the update"
  compose exec -T worker node ace backup:run
else
  echo "deploy: the worker is not running, no backup taken"
fi

echo "deploy: $image:$version (was: ${previous:-built on the server})"
# Variables of the shell win over the env file: the new image is pulled before
# the env file names it, so a failed pull leaves the server as it was.
CALEPIN_IMAGE=$image CALEPIN_IMAGE_TAG=$version compose pull migrate app worker ||
  fail "pulling $image:$version failed: nothing changed (a private image needs docker login ghcr.io, see docs/release.md)"
set_env CALEPIN_IMAGE "$image"
set_env CALEPIN_IMAGE_TAG "$version"

# Compose leaves Caddy running when only the content of docker/Caddyfile changed,
# and the bind mount of a single file keeps the one git replaced: without a new
# container, the site of this release would be served with the earlier rules.
# Only when it ran before the update: a server may have a proxy of its own.
recreate_caddy() {
  if printf '%s\n' "$running" | grep -qx caddy; then
    compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 60 caddy
  else
    echo "deploy: caddy is not part of the running stack: update the rules of your own proxy from docker/Caddyfile"
  fi
}

if ! compose up -d --no-build --remove-orphans --wait --wait-timeout 300 ||
  ! recreate_caddy; then
  compose ps
  if [ -n "$previous" ] && [ "$previous" != "$version" ]; then
    echo "deploy: to go back: git checkout --detach v$previous && sh scripts/deploy.sh $image $previous" >&2
  fi
  fail "the stack did not become healthy"
fi
echo "deploy: $version is running"
