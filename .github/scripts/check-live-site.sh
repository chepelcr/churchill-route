#!/usr/bin/env bash
# Comprueba, después de publicar en Amplify, que la portada responde y que el módulo inicial que nombra existe.
# Una portada vieja que pide un /assets/index-<hash>.js que ya no está es lo que deja la página en blanco.
# El CDN es el de Amplify (cada despliegue se publica entero), así que aquí no hay nada que invalidar: sólo se
# espera a que el borde sirva la versión nueva y, si no la sirve, el job falla.
set -euo pipefail
: "${SITE_DOMAIN:?SITE_DOMAIN es obligatoria}"
for attempt in 1 2 3 4 5 6; do
  html=$(curl -fsSL -H 'Cache-Control: no-cache' "https://${SITE_DOMAIN}/?v=${GITHUB_SHA:-0}" || true)
  entry=$(printf '%s' "$html" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1 || true)
  if [ -n "$entry" ] && curl -fsS -o /dev/null "https://${SITE_DOMAIN}${entry}"; then
    echo "La portada responde y su módulo inicial ${entry} existe."
    exit 0
  fi
  echo "Intento ${attempt}: la portada todavía no sirve un módulo inicial válido (${entry:-ninguno}); espero 20 s."
  sleep 20
done
echo "::error::https://${SITE_DOMAIN}/ no sirve un módulo inicial que exista después del despliegue."
exit 1
