#!/usr/bin/env bash
# Relance un schema.sql sur une base Supabase (DB_URL), en une transaction, puis recharge l'API.
# verrou.sql réserve d'abord toutes les tables d'un coup, pour ne pas se bloquer avec les rappels de chaque minute.
# Filet de sécurité : sur un « deadlock detected » (Postgres annule tout), on réessaie, 4 fois au plus.
# Toute autre erreur arrête tout de suite.
set -euo pipefail
fichier="$1"
sortie="$(mktemp)"
trap 'rm -f "$sortie"' EXIT
for essai in 1 2 3 4; do
  code=0
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction \
    -c "set client_min_messages to warning;" \
    -f "$(dirname "$0")/../supabase/verrou.sql" \
    -f "$fichier" \
    -c "notify pgrst, 'reload schema';" 2>"$sortie" || code=$?
  cat "$sortie" >&2
  if [ "$code" -eq 0 ]; then exit 0; fi
  if ! grep -q "deadlock detected" "$sortie" || [ "$essai" -eq 4 ]; then exit "$code"; fi
  echo "::notice::Base occupée par les rappels (essai $essai sur 4) : rien n'a changé, nouvel essai."
  sleep "${ATTENTE:-15}"
done
