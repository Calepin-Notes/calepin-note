#!/bin/sh
# Runs a build command, trusting the CA of the optional `build_ca` build
# secret when one is given (a proxy that re-signs TLS). See docker/Dockerfile.
if [ -s /run/secrets/build_ca ]; then
  export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca
fi
exec "$@"
