#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  : "${POSTGRES_USER:?Missing POSTGRES_USER}" "${POSTGRES_PASSWORD:?Missing POSTGRES_PASSWORD}" "${POSTGRES_DB:?Missing POSTGRES_DB}"
  DATABASE_URL=$(node -e '
    const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env;
    const user = encodeURIComponent(POSTGRES_USER);
    const password = encodeURIComponent(POSTGRES_PASSWORD);
    const database = encodeURIComponent(POSTGRES_DB);
    process.stdout.write(`postgresql://${user}:${password}@database:5432/${database}?schema=public`);
  ')
  export DATABASE_URL
fi

exec "$@"
