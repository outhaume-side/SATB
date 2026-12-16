#!/usr/bin/env bash
# import.sh — Import OMR vers la bibliothèque du SATB Reader Pro
# Pipeline : image/PDF --homr--> MusicXML --contrôles--> library/ + manifest.json
#
# Dépendances : uv (uvx) ; jq optionnel (mise à jour du manifest).
# Backend homr : BACKEND=cpu (défaut) ou BACKEND=cuda ; export DR4RUN pour désactiver l'écriture.
#
# Usage :
#   ./import.sh page1.png [page2.png ...]           # titre = nom de fichier
#   TITLE="Bach BWV 229" ./import.sh img_*.png      # titre explicite
#   ./import.sh --dry-run page1.png                 # conversion + contrôles sans écriture
set -euo pipefail

BACKEND="${BACKEND:-cpu}"
LIB_DIR="${LIB_DIR:-library}"
DRY_RUN=0
TITLE="${TITLE:-}"

if [ "${1:-}" = "--dry-run" ]; then DRY_RUN=1; shift; fi
if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0; fi
if [ "$#" -eq 0 ]; then echo "Aucun fichier fourni. Usage : ./import.sh image1 [image2 ...]" >&2; exit 1; fi

command -v uvx >/dev/null 2>&1 || { echo "Erreur : uv (uvx) est requis. https://docs.astral.sh/uv/" >&2; exit 1; }

EXTRA=()
if [ "$BACKEND" = "cpu" ]; then EXTRA=('--from' 'homr[cpu]'); fi
if [ "$BACKEND" = "cuda" ]; then EXTRA=('--from' 'homr[cuda]'); fi

IMPORTED=()
for input in "$@"; do
  [ -f "$input" ] || { echo "Fichier introuvable : $input" >&2; exit 1; }
  echo "==> homr ($BACKEND) : $input"
  # uvx --from 'homr[cpu]' homr <image>  (écrit le MusicXML à côté de l'entrée)
  uvx "${EXTRA[@]}" homr "$input"
  name_base="${input%.*}"
  xml="$name_base.musicxml"
  if [ ! -f "$xml" ] && [ -f "merged_$name_base.musicxml" ]; then xml="merged_$name_base.musicxml"; fi
  if [ ! -f "$xml" ]; then echo "Erreur : aucun MusicXML produit pour $input" >&2; exit 1; fi

  # Contrôle 1 : le XML contient au moins une mesure (règle d'exclusion Dkod-part)
  if ! grep -q '<measure' "$xml"; then
    echo "Exclu (aucune <measure>) : $xml — conversion échouée, non importée." >&2
    rm -f "$xml"; continue
  fi

  # Contrôle 2 : nombre de voix distinctes (le lecteur en ignore au-delà de 4)
  nvoices=$(grep -o '<voice>[0-9]*</voice>' "$xml" | sort -u | wc -l | tr -d ' ')
  if [ "$nvoices" -gt 4 ]; then
    echo "⚠ $xml : $nvoices voix détectées — le lecteur n'en gardera que 4 (vérifier le rapport)." >&2
  else
    echo "OK : $nvoices voix."
  fi

  if [ "$DRY_RUN" = "1" ]; then echo "[dry-run] conservé en place : $xml"; IMPORTED+=("$xml"); continue; fi

  mkdir -p "$LIB_DIR"
  fname="$(basename "$xml")"
  mv "$xml" "$LIB_DIR/$fname"
  title="${TITLE:-${fname%.*}}"
  IMPORTED+=("$LIB_DIR/$fname")

  # Mise à jour du manifest
  if [ -f "$LIB_DIR/manifest.json" ] && command -v jq >/dev/null 2>&1; then
    tmp=$(mktemp)
    jq --arg t "$title" --arg f "$fname" '. + [{"title": $t, "file": $f}]' "$LIB_DIR/manifest.json" > "$tmp" \
      && mv "$tmp" "$LIB_DIR/manifest.json"
    echo "Manifest mis à jour : {title: $title, file: $fname}"
  else
    echo "⚠ Ajouter à la main dans $LIB_DIR/manifest.json : {\"title\": \"$title\", \"file\": \"$fname\"}" >&2
  fi
done

if [ "$DRY_RUN" = "1" ]; then
  echo "Dry-run terminé (${#IMPORTED[@]} fichier(s) validé(s))."
else
  echo "Import terminé (${#IMPORTED[@]} fichier(s))."
  echo "Rappels :"
  echo "  1. Si un fichier existant a changé à nom égal, incrémenter SCORE_CACHE_NAME dans js/app.js"
  echo "     et les paramètres ?v=N des liens js/css dans index.html."
  echo "  2. Relire output/*.report.json côté Dkod-part pour les avertissements OMR (encre seule, voix)."
fi
