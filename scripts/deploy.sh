#!/bin/sh
# Runs on the server, from the checkout of the release tag:
#   sh scripts/deploy.sh <image> <version>
#   sh scripts/deploy.sh ghcr.io/calepin-notes/calepin-note 1.2.0
# Called over SSH by .github/workflows/release.yml; also the way to go back to
# an earlier image by hand (migrations already applied are not undone).
# Backs up, records the image in docker/.env.prod (so a later `dc up -d` keeps
# it), pulls it and restarts the stack, waiting for the containers to be healthy.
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
  docker compose -f docker/docker-compose.prod.yml --env-file "$env_file" "$@"
}

# Sets KEY=value in the env file, in place: its owner and mode (600) are kept.
set_env() {
  kept=$(grep -v "^$1=" "$env_file" || true)
  printf '%s\n%s=%s\n' "$kept" "$1" "$2" > "$env_file"
}

previous=$(sed -n 's/^CALEPIN_IMAGE_TAG=//p' "$env_file" | tail -n 1)

if compose ps --status running --services | grep -qx worker; then
  echo "deploy: backing up before the update"
  compose exec -T worker node ace backup:run
else
  echo "deploy: the worker is not running, no backup taken"
fi

set_env CALEPIN_IMAGE "$image"
set_env CALEPIN_IMAGE_TAG "$version"
echo "deploy: $image:$version (was: ${previous:-built on the server})"

compose pull migrate app worker
if ! compose up -d --no-build --remove-orphans --wait --wait-timeout 300; then
  compose ps
  [ -n "$previous" ] && echo "deploy: to go back: git checkout --detach v$previous && sh scripts/deploy.sh $image $previous" >&2
  fail "the stack did not become healthy"
fi
echo "deploy: $version is running"
