import GeonicDB from '@geolonia/geonicdb-sdk';

interface Env {
  VITE_GEONICDB_URL?: string;
  VITE_GEONICDB_TENANT?: string;
}

function required(name: keyof Env, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `環境変数 ${name} が設定されていません。.env.example をコピーして .env を作成してください。`,
    );
  }
  return value;
}

/** 末尾のスラッシュを取り除く。SDK は baseUrl とパスを素朴に文字列連結するため、
 * 末尾スラッシュ付きの URL だと `//auth/login` のような二重スラッシュになる。 */
function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function createDb(env: Env): GeonicDB {
  return new GeonicDB({
    baseUrl: stripTrailingSlash(required('VITE_GEONICDB_URL', env.VITE_GEONICDB_URL)),
    tenant: required('VITE_GEONICDB_TENANT', env.VITE_GEONICDB_TENANT),
  });
}

/** アプリ全体で共有する 1 インスタンス。 */
export const db = createDb(import.meta.env);
