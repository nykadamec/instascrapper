#!/bin/bash
# Skript pro export dat z D1 databáze
DB_NAME=$(wrangler d1 list | grep -E '^│ [0-9a-f-]{36}' | sed 's/│/|/g' | cut -d'|' -f3 | sed 's/^ //;s/ $//')
TABLE=$1
OUTPUT_FILE=${2:-dump.sql}

if [ -z "$TABLE" ]; then
  echo "Použití: $0 <název_tabule> [výstupní_soubor.sql]"
  exit 1
fi

echo "Export dat z tabulky $TABLE do $OUTPUT_FILE"
wrangler d1 execute $DB_NAME --remote --command="SELECT * FROM $TABLE;" > $OUTPUT_FILE