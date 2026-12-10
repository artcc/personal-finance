#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
read_keychain_secret() {
  local variable="$1"
  local account="$2"
  local value
  if value=$(security find-generic-password -a "$account" -s personal-finance-dev -w 2>/dev/null) &&
    [[ -n "$value" ]]; then
    printf -v "$variable" '%s' "$value"
  fi
}

read_keychain_secret POSTGRES_PASSWORD postgres
read_keychain_secret COINMARKETCAP_API_KEY coinmarketcap

if [[ -z "${POSTGRES_PASSWORD:-}" ]]; then
  echo 'Store the development database password in Keychain or set POSTGRES_PASSWORD in the environment:' >&2
  echo '  security add-generic-password -U -a postgres -s personal-finance-dev -w' >&2
  exit 1
fi

COINMARKETCAP_API_KEY="${COINMARKETCAP_API_KEY:-}"
export POSTGRES_PASSWORD
export COINMARKETCAP_API_KEY

exec docker --context orbstack compose --env-file /dev/null -p personal-finance-dev \
  -f docker-compose.dev.yml up --build --watch
