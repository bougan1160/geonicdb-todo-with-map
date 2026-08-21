import { describe, expect, it } from 'vitest';

describe('テスト基盤', () => {
  it('jsdom 環境で document が使える', () => {
    const el = document.createElement('div');
    el.textContent = 'ok';
    expect(el).toHaveTextContent('ok');
  });

  it('テスト用の環境変数が供給されている', () => {
    expect(import.meta.env.VITE_GEONICDB_URL).toBe('https://geonicdb.geolonia.com/');
    expect(import.meta.env.VITE_GEONICDB_TENANT).toBe('your-tenant');
  });
});
