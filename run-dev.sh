#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
if ! POSTGRES_PASSWORD=$(security find-generic-password -a postgres -s personal-finance-dev -w) || [[ -z "$POSTGRES_PASSWORD" ]]; then
  echo 'Store the development database password in Keychain first:' >&2
  echo '  security add-generic-password -U -a postgres -s personal-finance-dev -w' >&2
  exit 1
fi
export POSTGRES_PASSWORD

exec docker --context orbstack compose --env-file /dev/null -p personal-finance-dev \
  -f docker-compose.dev.yml up --build --watch
