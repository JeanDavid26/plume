#!/bin/sh
# Sauvegarde quotidienne de la base Plume (cron sur le VPS) :
#   15 3 * * * ~/plume/backup.sh >> ~/plume/backups/backup.log 2>&1
# Garde 14 jours d'archives dans ~/plume/backups.
set -eu
cd "$(dirname "$0")"
mkdir -p backups
file="backups/plume-$(date +%F).archive.gz"
# Fichier temporaire : une sauvegarde ratée ne laisse pas d'archive vide ou tronquée
tmp="$file.tmp"
trap 'rm -f "$tmp"' EXIT
docker compose -f docker-compose.prod.yml exec -T mongo mongodump --archive --gzip --db plume > "$tmp"
mv "$tmp" "$file"
find backups -name 'plume-*.archive.gz' -mtime +14 -delete
echo "$(date -Iseconds) sauvegarde : $file ($(du -h "$file" | cut -f1))"
