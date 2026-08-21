#!/usr/bin/env bash
# サンプル TODO を一括投入する。
# geonic import は既定で upsert なので、再実行しても重複しない。
set -euo pipefail

cd "$(dirname "$0")/.."

geonic import seed/todos.ndjson --errors-out seed/failed.ndjson --errors-log seed/errors.log

echo "投入しました。geonic entities list --type Todo で確認できます。"
