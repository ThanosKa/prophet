#!/usr/bin/env bash
# The steps of the deploy workflow's migrate job (.github/workflows/deploy.yml).
# Each one reads DATABASE_URL, so the same commands run against a local database.
#
#   deploy-migrate.sh pending            list journal migrations the database has not applied
#   deploy-migrate.sh backup <file>      pg_dump public + drizzle, encrypted with BACKUP_PASSPHRASE
#   deploy-migrate.sh rehearse <file>    restore <file> into REHEARSAL_DATABASE_URL and migrate it there
#   deploy-migrate.sh apply              apply the pending migrations to DATABASE_URL
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is not set}"
marketing_dir="$(cd "$(dirname "$0")/.." && pwd)"
journal="$marketing_dir/lib/db/migrations/meta/_journal.json"

# drizzle-kit applies every journal entry whose `when` is newer than the last
# created_at in drizzle.__drizzle_migrations; this lists the same entries.
pending() {
  local url=$1 last=0
  if [ "$(psql "$url" -XAtq -v ON_ERROR_STOP=1 -c "select to_regclass('drizzle.__drizzle_migrations') is not null")" = "t" ]; then
    last=$(psql "$url" -XAtq -v ON_ERROR_STOP=1 -c "select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations")
  fi
  psql "$url" -XAtq -v ON_ERROR_STOP=1 -v journal="$(cat "$journal")" -v last="$last" <<'SQL'
select e.tag || '.sql'
from json_to_recordset((:'journal')::json -> 'entries') as e(idx int, tag text, "when" bigint)
where e."when" > (:'last')::bigint
order by e.idx;
SQL
}

check_pg_dump_version() {
  local client server
  client=$(pg_dump --version | grep -oE '[0-9]+' | head -1)
  server=$(psql "$DATABASE_URL" -XAtq -v ON_ERROR_STOP=1 -c "show server_version_num")
  server=$((server / 10000))
  if [ "$client" -lt "$server" ]; then
    echo "pg_dump $client is older than the server ($server)" >&2
    exit 1
  fi
}

migrate() {
  (cd "$marketing_dir" && DATABASE_URL=$1 pnpm exec drizzle-kit migrate)
}

case "${1:-}" in
  pending)
    pending "$DATABASE_URL"
    ;;
  backup)
    out=${2:?backup needs an output file}
    : "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is not set}"
    check_pg_dump_version
    pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --schema=public --schema=drizzle |
      gpg --batch --yes --quiet --symmetric --cipher-algo AES256 --pinentry-mode loopback \
        --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") --output "$out"
    echo "backup written: $(wc -c <"$out" | tr -d ' ') bytes, encrypted"
    ;;
  rehearse)
    in=${2:?rehearse needs the backup file}
    : "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is not set}"
    : "${REHEARSAL_DATABASE_URL:?REHEARSAL_DATABASE_URL is not set}"
    plain=$(mktemp)
    trap 'rm -f "$plain"' EXIT
    gpg --batch --yes --quiet --decrypt --pinentry-mode loopback \
      --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") --output "$plain" "$in"
    pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error -d "$REHEARSAL_DATABASE_URL" "$plain"
    migrate "$REHEARSAL_DATABASE_URL"
    left=$(pending "$REHEARSAL_DATABASE_URL")
    if [ -n "$left" ]; then
      echo "still pending after the rehearsal: $left" >&2
      exit 1
    fi
    echo "rehearsal: every migration applied to a copy of the database"
    ;;
  apply)
    migrate "$DATABASE_URL"
    left=$(pending "$DATABASE_URL")
    if [ -n "$left" ]; then
      echo "still pending after apply: $left" >&2
      exit 1
    fi
    ;;
  *)
    echo "usage: $0 pending | backup <file> | rehearse <file> | apply" >&2
    exit 2
    ;;
esac
