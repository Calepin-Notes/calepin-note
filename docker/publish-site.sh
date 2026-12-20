#!/bin/sh
# Publishes the marketing site of this image (docker-compose.prod.yml, `site`
# service, issue #252) into the volume Caddy serves, without a moment where
# the site is missing: the files go to a new directory, then the `current`
# link moves to it in one rename, then the older directories are removed.
#   SITE_SOURCE: built site (default /app/site)
#   SITE_ROOT:   the volume (default /srv/site); Caddy serves SITE_ROOT/current
set -eu

source=${SITE_SOURCE:-/app/site}
root=${SITE_ROOT:-/srv/site}

[ -f "$source/index.html" ] || { echo "publish-site: no index.html in $source" >&2; exit 1; }

release="release-$(date +%Y%m%d%H%M%S)-$$"
cp -R "$source" "$root/$release"
ln -s "$release" "$root/current.next"
# -T: replace the link itself, never move into the directory it points to.
mv -T "$root/current.next" "$root/current"

# Everything else (older releases, files of an earlier layout) goes.
find "$root" -mindepth 1 -maxdepth 1 ! -name current ! -name "$release" -exec rm -rf {} +
echo "publish-site: $release published"
