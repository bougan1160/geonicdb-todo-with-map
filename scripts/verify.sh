#!/usr/bin/env bash
# ブローカーの状態と Todo エンティティを CLI から確認する。
set -euo pipefail

cd "$(dirname "$0")/.."

echo "== health =="
geonic health

echo
echo "== 登録済みのエンティティ型 =="
geonic types list

echo
echo "== Todo データモデル =="
geonic models get Todo

echo
echo "== Todo エンティティ =="
geonic entities list --type Todo -f table
