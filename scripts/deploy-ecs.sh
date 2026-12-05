#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  ""|--skip-check) ;;
  *) echo "Usage: $0 [--skip-check]" >&2; exit 2 ;;
esac
if (( $# > 1 )); then
  echo "Usage: $0 [--skip-check]" >&2
  exit 2
fi

cd "$(dirname "$0")/.."
host=talent-ecs
app_dir=/opt/study-platform

pnpm db:generate
if [[ "${1:-}" != --skip-check ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "Working tree is dirty. Commit your changes or rerun with --skip-check." >&2
    git status --short >&2
    exit 1
  fi
  pnpm check
fi
pnpm build

stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
rsync -a --exclude='.env*' .next/standalone/ "$stage/"
test -f "$stage/server.js"
mkdir -p "$stage/.next/static" "$stage/prisma" "$stage/scripts"
rsync -a .next/static/ "$stage/.next/static/"
if [[ -d public ]]; then
  rsync -a public/ "$stage/public/"
fi
cp prisma/schema.prisma "$stage/prisma/schema.prisma"
cp scripts/backup-db.sh "$stage/scripts/backup-db.sh"
node -p 'require("prisma/package.json").version' > "$stage/prisma/cli-version"

# Standalone tracing may keep only the local Prisma engine. Include the ECS engine explicitly.
client_dir=$(node -p 'require("node:path").dirname(require.resolve(".prisma/client/package.json", { paths: [require.resolve("@prisma/client")] }))')
engine=libquery_engine-debian-openssl-3.0.x.so.node
while IFS= read -r -d '' schema; do
  cp "$client_dir/$engine" "$(dirname "$schema")/$engine"
done < <(find "$stage/node_modules" -path '*/.prisma/client/schema.prisma' -print0)
if [[ -z $(find "$stage/node_modules" -name "$engine" -print -quit) ]]; then
  echo "The standalone bundle is missing the Linux Prisma engine" >&2
  exit 1
fi

ssh "$host" "test -r '$app_dir/.env'"
rsync -az --delete-delay --exclude='.env*' --exclude='/backups/' --exclude='/.deploy-cache/' \
  "$stage/" "$host:$app_dir/"

ssh "$host" bash -s -- "$app_dir" <<'REMOTE'
set -euo pipefail
cd "$1"
version=$(cat prisma/cli-version)
cache="$PWD/.deploy-cache"
cli_dir="$cache/prisma-$version"
mkdir -p "$cache"

# Include the target DB and CLI version so a database switch forces a new push.
schema_key=$(
  unset DATABASE_URL
  node --env-file=.env -e '
    const { createHash } = require("node:crypto");
    const { readFileSync } = require("node:fs");
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL missing from .env");
    console.log(createHash("sha256").update(process.env.DATABASE_URL).update("\0")
      .update(process.argv[1]).update("\0").update(readFileSync("prisma/schema.prisma")).digest("hex"));
  ' "$version"
)
if [[ ! -f "$cache/schema-key" || $(cat "$cache/schema-key") != "$schema_key" ]]; then
  if [[ ! -x "$cli_dir/node_modules/.bin/prisma" ]]; then
    npm install --prefix "$cli_dir" --no-audit --no-fund --no-save "prisma@$version"
  fi
  if [[ -f scripts/backup-db.sh ]]; then
    echo "Backing up production database before prisma db push…"
    bash scripts/backup-db.sh
  fi
  (unset DATABASE_URL; "$cli_dir/node_modules/.bin/prisma" db push --schema prisma/schema.prisma --skip-generate)
  printf '%s\n' "$schema_key" > "$cache/schema-key.tmp"
  mv "$cache/schema-key.tmp" "$cache/schema-key"
fi

sudo systemctl restart study-platform
curl --fail --silent --show-error --max-time 5 --retry 12 --retry-delay 2 --retry-connrefused \
  http://127.0.0.1:3210/api/health
REMOTE
curl --fail --silent --show-error --max-time 10 --retry 5 --retry-delay 2 \
  https://study.echoxai.net/api/health
printf '\n'
