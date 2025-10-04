#!/bin/bash
# Skript pro úpravu DB schema pomocí migračního souboru
if [ $# -eq 0 ]; then
  echo "Použití: $0 <cesta_k_migracnimu_souboru.sql>"
  exit 1
fi

DB_NAME=$(wrangler d1 list | grep -E '^│ [0-9a-f-]{36}' | sed 's/│/|/g' | cut -d'|' -f3 | sed 's/^ //;s/ $//')
MIGRATION_FILE=$1

echo "Aplikuji migraci na databázi $DB_NAME z $MIGRATION_FILE"
wrangler d1 execute $DB_NAME --remote --file=$MIGRATION_FILE