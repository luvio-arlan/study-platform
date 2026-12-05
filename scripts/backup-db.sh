#!/usr/bin/env bash
set -euo pipefail
umask 077

# Daily cron (run as a user with access to the deployment's .env and backup directory):
# 0 3 * * * /opt/study-platform/scripts/backup-db.sh
app_dir=${STUDY_PLATFORM_DIR:-/opt/study-platform}
backup_dir="$app_dir/backups"
mkdir -p "$backup_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="$backup_dir/study-platform-$stamp.sql.gz"
temporary=$(mktemp "$backup_dir/.study-platform-$stamp.XXXXXXXX")
trap 'rm -f -- "$temporary"' EXIT

unset DATABASE_URL
node --env-file="$app_dir/.env" <<'NODE' | gzip -c > "$temporary"
const { spawnSync } = require('node:child_process');
let url;
try {
  url = new URL(process.env.DATABASE_URL);
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error();
} catch {
  console.error('A valid PostgreSQL DATABASE_URL is required in .env');
  process.exit(1);
}

// Prisma connection options are not libpq options. Dump the entire database.
for (const key of ['schema', 'connection_limit', 'pool_timeout', 'pgbouncer', 'socket_timeout',
  'statement_cache_size', 'sslaccept', 'sslidentity', 'sslpassword']) {
  url.searchParams.delete(key);
}
const password = url.searchParams.get('password') ?? decodeURIComponent(url.password);
url.searchParams.delete('password');
url.password = '';
const env = { ...process.env, PGPASSWORD: password };
delete env.DATABASE_URL;
const dump = spawnSync('pg_dump', ['--no-password', '--dbname', url.href], { env, stdio: 'inherit' });
if (dump.error) console.error(`Could not run pg_dump: ${dump.error.message}`);
process.exit(dump.status ?? 1);
NODE

gzip -t "$temporary"
mv "$temporary" "$file"
find "$backup_dir" -type f -name 'study-platform-*.sql.gz' -mtime +29 -delete
# Remove stale partial temp files left by interrupted runs (> 1 day old).
find "$backup_dir" -type f -name '.study-platform-*' -mtime +0 -delete
printf 'Backup saved: %s\n' "$file"
