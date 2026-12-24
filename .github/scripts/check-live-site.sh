#!/usr/bin/env bash
# Comprueba, después de publicar en Amplify, que el CDN sirve ESTA versión y que su módulo inicial existe.
# El CDN guarda una copia por compresión y por dirección: `/` en Brotli —la que pide un navegador— se quedó tres
# despliegues atrás mientras `/` sin comprimir ya era la nueva. Se piden todas y se comparan con `dist/index.html`.
set -euo pipefail
: "${SITE_DOMAIN:?SITE_DOMAIN es obligatoria}"
entry_of() { grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1 || true; }
want=$(entry_of < "${DIST_INDEX:-dist/index.html}")
[ -n "$want" ] || { echo "::error::dist/index.html no nombra un módulo inicial."; exit 1; }
attempts=${CHECK_ATTEMPTS:-6}
for attempt in $(seq 1 "$attempts"); do
  stale=""
  for path in / /index.html; do
    for encoding in identity gzip "gzip, deflate, br, zstd"; do
      got=$(curl -fsSL --compressed -H "Accept-Encoding: ${encoding}" "https://${SITE_DOMAIN}${path}" | entry_of || true)
      [ "$got" = "$want" ] || stale+=" ${path} (${encoding}): ${got:-ninguno};"
    done
  done
  if [ -z "$stale" ] && curl -fsS -o /dev/null "https://${SITE_DOMAIN}${want}"; then
    echo "El CDN sirve la versión publicada: ${want}."
    exit 0
  fi
  echo "Intento ${attempt}: falta ${want} en${stale:- su propio archivo}"
  [ "$attempt" = "$attempts" ] || sleep "${CHECK_WAIT:-20}"
done
echo "::error::https://${SITE_DOMAIN}/ sigue sirviendo otra versión después del despliegue."
exit 1
