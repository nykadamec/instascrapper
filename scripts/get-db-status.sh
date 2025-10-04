#!/bin/bash
# Skript pro získání stavu D1 databáze v Cloudflare
DB_NAME=$(wrangler d1 list | grep -E '^│ [0-9a-f-]{36}' | sed 's/│/|/g' | cut -d'|' -f3 | sed 's/^ //;s/ $//')

echo "Stav databáze $DB_NAME:"
wrangler d1 info $DB_NAME --remote