#!/usr/bin/env bash
# Gera dist/trail-backpacks-<versão>.mcaddon (para o CurseForge e para importar no Bedrock)
# e dist/trail-backpacks-server.tgz (pastas mochila_bp/mochila_rp para o servidor).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

npm test >/dev/null
VER=$(python3 -c "import json;print('.'.join(map(str,json.load(open('packs/mochila_bp/manifest.json'))['header']['version'])))")

rm -rf dist
mkdir -p "dist/mcaddon/Trail Backpacks BP" "dist/mcaddon/Trail Backpacks RP" dist/server
cp -R packs/mochila_bp/. "dist/mcaddon/Trail Backpacks BP/"
cp -R packs/mochila_rp/. "dist/mcaddon/Trail Backpacks RP/"
cp -R packs/mochila_bp packs/mochila_rp dist/server/
find dist -name '._*' -delete
find dist -name '.DS_Store' -delete

(
  cd dist/mcaddon
  COPYFILE_DISABLE=1 zip -X -r "../trail-backpacks-$VER.mcaddon" "Trail Backpacks BP" "Trail Backpacks RP" >/dev/null
)
(
  cd dist/server
  COPYFILE_DISABLE=1 tar -czf ../trail-backpacks-server.tgz mochila_bp mochila_rp
)
rm -rf dist/mcaddon dist/server

echo "Pacotes em dist/:"
ls -1 dist/
