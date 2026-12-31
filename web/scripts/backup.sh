#!/usr/bin/env bash
# Use a private encrypted volume and an account with database backup rights.
set -euo pipefail
umask 077
: "${BACKUP_DIR:?Set BACKUP_DIR to a private directory outside the web root}"
[[ "$BACKUP_DIR" = /* ]] || exit 2
mkdir -p "$BACKUP_DIR"
: "${PGDATABASE:?Set PGDATABASE to the database name and PGHOST to the direct PostgreSQL host}"
: "${PGHOST:?Set PGHOST to the direct PostgreSQL host}"
[[ "$PGDATABASE" != *://* ]] || { echo "Use a database name without a connection string." >&2; exit 2; }
out="$BACKUP_DIR/site-money-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
trap 'rm -f -- "$out.partial"' EXIT
pg_dump --format=custom --no-owner --no-privileges --file="$out.partial"
pg_restore --list "$out.partial" >/dev/null
mv -- "$out.partial" "$out"
printf '%s\n' "$out"
