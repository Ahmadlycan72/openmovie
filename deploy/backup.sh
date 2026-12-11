#!/usr/bin/env bash
# پشتیبان‌گیری openmovie — لینوکس
# استفاده: ./deploy/backup.sh [--with-posters]
# کرون پیشنهادی: 0 3 * * * /opt/openmovie/deploy/backup.sh >> /var/log/openmovie-backup.log 2>&1

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/backups"
KEEP=7
DB="$ROOT/server/data/openmovie.db"

mkdir -p "$OUT"
STAMP="$(date +%Y%m%d-%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# چک‌پوینت WAL
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1]);db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();" "$DB"

cp "$DB" "$WORK/openmovie.db"
[ -f "$DB-wal" ] && cp "$DB-wal" "$WORK/openmovie.db-wal" || true
[ -f "$DB-shm" ] && cp "$DB-shm" "$WORK/openmovie.db-shm" || true

if [ "${1:-}" = "--with-posters" ]; then
  cp -r "$ROOT/server/data/posters" "$WORK/posters"
fi

tar -czf "$OUT/openmovie-backup-$STAMP.tar.gz" -C "$WORK" .

ls -1t "$OUT"/openmovie-backup-*.tar.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f

echo "backup: $OUT/openmovie-backup-$STAMP.tar.gz"
