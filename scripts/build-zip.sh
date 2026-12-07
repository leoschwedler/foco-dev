#!/bin/sh
# Gera dist/focodev-loja.zip com o manifest.json na raiz (formato exigido pela Chrome Web Store).
set -e
cd "$(dirname "$0")/../extension"
mkdir -p ../dist
rm -f ../dist/focodev-loja.zip
zip -r -X -q ../dist/focodev-loja.zip . -x ".*" -x "*/.*" -x "__MACOSX/*"
echo "pronto: dist/focodev-loja.zip"
