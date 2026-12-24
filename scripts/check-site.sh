#!/bin/sh
# Checks the marketing site as visitors see it:
#   sh scripts/check-site.sh https://calepinnotes.com
# Asks for the home page as an English, then as a French browser, follows the
# redirects, and wants an HTML page both times: a site that answers one
# language only passes any check that sends no Accept-Language.
# Called by .github/workflows/release.yml after each deployment.
#   CHECK_RETRIES: tries after the first one, 6 s apart (default 10)
set -eu

[ "$#" -eq 1 ] || { echo "usage: sh scripts/check-site.sh <url>" >&2; exit 1; }
url="${1%/}/"
page=$(mktemp)
trap 'rm -f "$page"' EXIT

for language in en-US fr-FR; do
  if ! curl --fail --silent --show-error --location --max-time 20 \
    --retry "${CHECK_RETRIES:-10}" --retry-delay 6 --retry-all-errors \
    --header "Accept-Language: $language,${language%-*};q=0.9" --output "$page" "$url"; then
    echo "check-site: $url does not answer a browser in $language" >&2
    exit 1
  fi
  if ! grep -qi '<html' "$page"; then
    echo "check-site: $url answers a browser in $language without an HTML page" >&2
    exit 1
  fi
done
echo "check-site: $url answers English and French browsers"
