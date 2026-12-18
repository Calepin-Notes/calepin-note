#!/bin/sh
# Runs a build command, trusting the CA of the optional `build_ca` build
# secret when one is given (a proxy that re-signs TLS). See docker/Dockerfile.
# NODE_EXTRA_CA_CERTS for pnpm, SSL_CERT_FILE for apk (OpenSSL): the secret
# must then hold the public roots too, as a full CA bundle does.
if [ -s /run/secrets/build_ca ]; then
  export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca
  export SSL_CERT_FILE=/run/secrets/build_ca
fi
exec "$@"
