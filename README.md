# 位置情報付き TODO アプリ

GeonicDB（FIWARE Context Broker）を永続層に使った TODO アプリ。各 TODO に任意で 1 地点の位置情報を持たせ、地図上に表示できる。

- 読み書き: [`@geolonia/geonicdb-sdk`](https://www.npmjs.com/package/@geolonia/geonicdb-sdk)（`useLdEntities`）
- 地図: [`@geolonia/embed`](https://www.npmjs.com/package/@geolonia/embed) の `/core` エントリ（`GeoloniaMap` / `GeoloniaMarker`）を直接使用
- スキーマ登録・シード投入・確認: [`geonic` CLI](https://www.npmjs.com/package/@geolonia/geonicdb-cli)

## 必要なもの

- Node.js 24.x（LTS）
- pnpm 11.22 以上
- `geonic` CLI（ログイン済み）

```bash
npm install -g @geolonia/geonicdb-cli
geonic auth login
```

## セットアップ

```bash
cp .env.example .env   # 接続先とテナント名。秘密情報は入らない
pnpm install
pnpm setup:model       # Todo データモデルを登録／更新
pnpm seed              # サンプル TODO を投入（任意）
pnpm dev
```

`.env` の `VITE_GEONICDB_TENANT` は `your-tenant` というプレースホルダになっているので、**自分のテナント名に書き換える**。テナント名は `geonic me` で確認できる。

テストは `vite.config.ts` の `test.env` から環境変数を受け取る。こちらもプレースホルダのままで通るので、変更する必要はない。

`http://localhost:5173/` を開き、GeonicDB のアカウントでログインする。

## 利用上の制約

地図タイルに `tile.openstreetmap.jp`（`osm-bright` スタイル）を使用している。**このタイルは非商用利用限定**なので、商用での利用や公開デプロイの際はタイル提供元を差し替えること。

## スクリプト

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバを起動 |
| `pnpm build` | 型チェック + 本番ビルド |
| `pnpm test` | テストを 1 回実行 |
| `pnpm test:watch` | テストを監視実行 |
| `pnpm setup:model` | `geonic` で Todo データモデルを登録／更新 |
| `pnpm seed` | `geonic import` でサンプル TODO を投入（upsert なので再実行可） |
| `pnpm verify` | `geonic` でブローカーの状態と Todo を確認 |

## データモデル

TODO は NGSI-LD エンティティとして保存される。

```jsonc
{
  "id": "urn:ngsi-ld:Todo:<uuid>",
  "type": "Todo",
  "title":    { "type": "Property", "value": "郵便局で書類を出す" },
  "done":     { "type": "Property", "value": false },
  "addedAt":  { "type": "Property", "value": "2026-08-20T11:45:00.000Z" },
  "dueDate":  { "type": "Property", "value": "2026-08-25" },        // 任意
  "location": {                                                      // 任意
    "type": "GeoProperty",
    "value": { "type": "Point", "coordinates": [139.6503, 35.6762] }
  }
}
```

`coordinates` は GeoJSON の順序に従い `[経度, 緯度]`。

## 実装上の注意点

開発中に実測して分かったこと。

- **`createdAt` は属性名に使えない。** NGSI-LD の予約システム属性名（`createdAt`, `modifiedAt`, `deletedAt`, `expiresAt`, `observedAt`, `lastUsedAt`, `datasetId`, `instanceId`, `unitCode`, `valueType`, `lang`, `entityIdSealed`, `entityTypeSealed`）を使うとエンティティ作成が 400 で失敗する（ETSI GS CIM 009 clause 4.5.1 / 4.8）。追加日時は `addedAt` で保存している
- **`useLdEntities` に `options` は渡せない。** 受け取るのは `type` / `limit` / `attrs` / `q` / `scopeQ` だけなので、システム属性（`sysAttrs`）は取得できない。これが `addedAt` を自前で持つ理由でもある
- **絞り込みのないクエリは 400 になる。** `type: 'Todo'` を必ず指定する（too wide query）
- **`@context` は明示しなくてよい。** 指定せずに作成でき、読み戻すと `ngsi-ld-core-context-v1.9.jsonld` が付与される
- **データモデルの `get`/`update`/`delete` は `type`（`Todo`）で指定する。** `create` が返す内部 `id` はパスに使えない
- **モデル登録時に予約語チェックは走らない。** `createdAt` を含むモデルは登録できてしまい、違反はエンティティ作成時に初めて判明する
- **`valueType` に使える値**: `string` / `number` / `integer` / `boolean` / `array` / `object` / `geojson` / `uri` / `datetime`（`geo:json` は不可）
- **位置情報の削除は未実装。** NGSI-LD の仕様上は属性削除エンドポイント（`db.request('DELETE', '/ngsi-ld/v1/entities/{id}/attrs/location')`）で行える（`updateEntity` に `null` を渡しても「値が null の属性」になるだけで削除にはならない）が、そこを通るコードは現状存在しない。編集 UI 自体がないため意図的に未実装
- **地図は SDK の `GeonicDbMap`（`@geolonia/geonicdb-sdk/react`）ではなく、`@geolonia/embed/core` の `GeoloniaMap` を直接使っている。** 理由は `GeonicDbMap` の実装に起因するバグ: `GeonicDbMap` は内部で container の `div` を自前で作り `@geolonia/embed` の既定エントリを動的 import して `new Map({ container, style, ... })` を呼ぶが、**embed はスタイルの種別判定をコンストラクタ引数の `style` ではなく container の `data-style` 属性から行う**（`isGeoloniaStyleCheck(container.dataset.style || 'geolonia/basic-v2')`）。`GeonicDbMap` が作る container には `data-style` が付かないため既定値の Geolonia ホストスタイルと判定され、`keyring.apiKey` が API キーを要求して `Cannot load API key.` を throw する。SDK 側の動的 import は `.then()` のみで `.catch()` がなく、この例外は無言で握りつぶされて地図が何のエラーも出さずに描画されない。`TodoMap` はこれを避けるため `GeoloniaMap` を直接使い、**container に `data-style` 属性を明示的に設定**している（`https://tile.openstreetmap.jp/styles/osm-bright/style.json`）。**この属性を外すと同じ理由で地図が出なくなる。**（利用上の制約は下記「利用上の制約」を参照）
- **`@geolonia/embed` は 5.x を使っている。** `@geolonia/geonicdb-sdk` の peer 指定は `^1.0.0`（任意）だが、5.x でも `/core` サブパスの `GeoloniaMap` / `GeoloniaMarker` / `keyring` は変わらず export されており動作する。peer 警告は `pnpm-workspace.yaml` の `peerDependencyRules` で許可している（pnpm 11 は `package.json` の `pnpm` フィールドを読まないため）
- **`~/.npmrc` の `@geolonia` スコープが CodeArtifact ミラーを指している場合**、トークンが失効していると `pnpm install` が 401 になる。プロジェクト直下の `.npmrc` で `registry.npmjs.org` に向けて回避している
- **SDK の型定義が二重宣言されている（`@geolonia/geonicdb-sdk@0.17.0`）。** ルートの `geonicdb.d.ts` と `/react` サブパスの `react/index.d.ts` がそれぞれ独立に同じ型を宣言している。`react/index.d.ts` は `class GeonicDB` をローカルに再宣言していて export しておらず（ファイル末尾は `export {}`）、両方の宣言が `private` フィールド（`_auth` / `_ws`）を持つため、実行時は同一クラスなのに型としては非互換になる。そのため以下の箇所でキャストが必要（コード内に理由のコメントあり。「不要そうだから」と削除するとビルドが壊れる）
  - `src/components/TodoApp.tsx` — `useLdEntities(db as unknown as Parameters<typeof useLdEntities>[0], ...)`
  - SDK 側が両サブパスで型を共有するようになれば削除できる
- **地図上で選択中のマーカーはハイライトされない。** `TodoMap` は `selectedId` を受け取るが使っていない。マーカーの選択状態を反映するスタイル切り替えが未実装のため（`GeoloniaMarker` 自体はマーカー要素の DOM を差し替えれば不可能ではないが、今回のスコープは「地図が出る」ことの修正に限定した）。連動は片方向で、マーカーをクリックすると一覧の該当行が選択されるが、一覧の行を選んでも地図上のマーカーは強調されない

## 認証について

API キーはフロントエンドに埋め込まない。email + password でログインし、トークンは SDK が DPoP（RFC 9449）で送信者拘束する。`rememberSession` により IndexedDB に永続化されるが、DPoP 秘密鍵は `extractable: false` のまま保存されるので JavaScript から読み出せない。

共有端末では使用後にログアウトすること。

## CLI から確認する

```bash
geonic entities list --type Todo -f table
geonic entities get urn:ngsi-ld:Todo:seed-0001
geonic models get Todo
```

アプリから追加した TODO も同じコマンドで見える。
