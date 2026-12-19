#!/usr/bin/env bash
# Limpia la caché del sitio después de un despliegue a producción.
#
# Por qué existe: un despliegue nuevo cambia los nombres con hash de /assets/*,
# y una copia vieja de index.html que siga en una caché pide un módulo inicial
# que ya no existe, así que la página no carga. Lo que hace, en orden:
#
#   1. CloudFront: invalida /* en la distribución del dominio. La toma de
#      CLOUDFRONT_DISTRIBUTION_ID o, si no está, busca en la cuenta la que tenga
#      SITE_DOMAIN entre sus alias. Si el dominio lo sirve el CDN que administra
#      Amplify Gen 3, en la cuenta no hay ninguna y no hay nada que invalidar.
#   2. S3: en el bucket de origen (SITE_S3_BUCKET, o el origen S3 de esa
#      distribución) vuelve a escribir index.html, sw.js y el manifiesto con
#      «Cache-Control: no-cache», para que ninguna caché se quede con el HTML.
#      Los /assets/* llevan hash y no se tocan.
#   3. Comprueba que la portada responde y que el módulo inicial que nombra
#      existe. Si no, falla el job.
#
# Variables: SITE_DOMAIN (obligatoria), CLOUDFRONT_DISTRIBUTION_ID, SITE_S3_BUCKET.
set -euo pipefail

: "${SITE_DOMAIN:?SITE_DOMAIN es obligatoria}"
export AWS_PAGER=""
DIST_ID="${CLOUDFRONT_DISTRIBUTION_ID:-}"
BUCKET="${SITE_S3_BUCKET:-}"

# ---- 1. CloudFront ---------------------------------------------------------
if [ -z "$DIST_ID" ]; then
  DIST_ID=$(aws cloudfront list-distributions \
    --query "DistributionList.Items[?Aliases.Items && contains(Aliases.Items, '${SITE_DOMAIN}')].Id | [0]" \
    --output text)
  [ "$DIST_ID" = "None" ] && DIST_ID=""
fi

if [ -n "$DIST_ID" ]; then
  echo "CloudFront: invalidando /* en $DIST_ID"
  INV_ID=$(aws cloudfront create-invalidation --distribution-id "$DIST_ID" \
    --paths '/*' --query 'Invalidation.Id' --output text)
  aws cloudfront wait invalidation-completed --distribution-id "$DIST_ID" --id "$INV_ID"
  echo "CloudFront: invalidación $INV_ID completa"

  if [ -z "$BUCKET" ]; then
    # Origen S3: «<bucket>.s3.<región>.amazonaws.com» o «<bucket>.s3.amazonaws.com».
    ORIGIN=$(aws cloudfront get-distribution-config --id "$DIST_ID" \
      --query "DistributionConfig.Origins.Items[?contains(DomainName, '.s3.')].DomainName | [0]" \
      --output text)
    [ "$ORIGIN" != "None" ] && BUCKET="${ORIGIN%%.s3.*}"
  fi
else
  echo "::notice::No hay una distribución de CloudFront propia con el alias ${SITE_DOMAIN}: su CDN lo administra Amplify y cada despliegue se publica entero. No hay nada que invalidar."
fi

# ---- 2. S3 -----------------------------------------------------------------
if [ -n "$BUCKET" ]; then
  for key in index.html sw.js manifest.webmanifest; do
    if aws s3api head-object --bucket "$BUCKET" --key "$key" >/dev/null 2>&1; then
      type=$(aws s3api head-object --bucket "$BUCKET" --key "$key" --query ContentType --output text)
      aws s3api copy-object --bucket "$BUCKET" --key "$key" \
        --copy-source "${BUCKET}/${key}" --metadata-directive REPLACE \
        --content-type "$type" --cache-control "no-cache, no-store, must-revalidate" >/dev/null
      echo "S3: s3://${BUCKET}/${key} con Cache-Control no-cache"
    fi
  done
  if [ -n "$DIST_ID" ]; then
    # Lo reescrito no debe quedar con los metadatos viejos en el borde.
    INV_ID=$(aws cloudfront create-invalidation --distribution-id "$DIST_ID" \
      --paths /index.html / /sw.js /manifest.webmanifest --query 'Invalidation.Id' --output text)
    aws cloudfront wait invalidation-completed --distribution-id "$DIST_ID" --id "$INV_ID"
  fi
else
  echo "S3: no hay un bucket de origen propio que limpiar."
fi

# ---- 3. La portada carga ---------------------------------------------------
url="https://${SITE_DOMAIN}/"
entry=""
for attempt in 1 2 3 4 5 6; do
  html=$(curl -fsSL -H 'Cache-Control: no-cache' "${url}?v=${GITHUB_SHA:-0}" || true)
  entry=$(printf '%s' "$html" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1 || true)
  if [ -n "$entry" ] && curl -fsS -o /dev/null "https://${SITE_DOMAIN}${entry}"; then
    echo "La portada responde y su módulo inicial ${entry} existe."
    exit 0
  fi
  echo "Intento ${attempt}: la portada todavía no sirve un módulo inicial válido (${entry:-ninguno}); espero 20 s."
  sleep 20
done
echo "::error::${url} no sirve un módulo inicial que exista después del despliegue."
exit 1
