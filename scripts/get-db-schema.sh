#!/bin/bash
# Skript pro získání celého DB schema pro D1 a uložení do remote_db/db_schema.sql
DB_NAME=$(wrangler d1 list | grep -E '^│ [0-9a-f-]{36}' | sed 's/│/|/g' | cut -d'|' -f3 | sed 's/^ //;s/ $//')

echo "Schema databáze $DB_NAME:"

mkdir -p remote_db
TEMP_FILE=$(mktemp)
wrangler d1 execute $DB_NAME --remote --command="SELECT sql FROM sqlite_master WHERE type='table';" --json > $TEMP_FILE
jq -r '.[0].results[] | .sql + ";\n"' $TEMP_FILE > remote_db/db_schema.sql
rm $TEMP_FILE
echo "Schema uloženo do remote_db/db_schema.sql"