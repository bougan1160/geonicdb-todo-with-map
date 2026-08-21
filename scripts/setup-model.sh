#!/usr/bin/env bash
# Todo データモデルをテナントに登録する。
# モデルの get/update/delete は type ("Todo") で指定する。
# create のレスポンスに含まれる内部 id はパスに使えない。
set -euo pipefail

cd "$(dirname "$0")/.."

if geonic models get Todo >/dev/null 2>&1; then
  echo "モデル Todo は既に登録済みです。propertyDetails を更新します。"
  payload=$(node --input-type=module -e "
    import { readFileSync } from 'node:fs';
    const model = JSON.parse(readFileSync('schema/todo.model.json', 'utf8'));
    process.stdout.write(JSON.stringify({ propertyDetails: model.propertyDetails }));
  ")
  geonic models update Todo "$payload"
else
  echo "モデル Todo を新規登録します。"
  geonic models create @schema/todo.model.json
fi

echo "完了しました。"
