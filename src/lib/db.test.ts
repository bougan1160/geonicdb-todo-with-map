import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDb, db } from './db';

describe('createDb', () => {
  it('URL とテナントが揃っていればインスタンスを返す', () => {
    const instance = createDb({
      VITE_GEONICDB_URL: 'https://example.com/',
      VITE_GEONICDB_TENANT: 'demo',
    });
    expect(typeof instance.getEntities).toBe('function');
  });

  it('URL が欠けていれば変数名を含むエラーを投げる', () => {
    expect(() => createDb({ VITE_GEONICDB_TENANT: 'demo' })).toThrow(/VITE_GEONICDB_URL/);
  });

  it('テナントが欠けていれば変数名を含むエラーを投げる', () => {
    expect(() => createDb({ VITE_GEONICDB_URL: 'https://example.com/' })).toThrow(
      /VITE_GEONICDB_TENANT/,
    );
  });

  it('空文字も未設定として扱う', () => {
    expect(() => createDb({ VITE_GEONICDB_URL: '', VITE_GEONICDB_TENANT: 'demo' })).toThrow(
      /VITE_GEONICDB_URL/,
    );
  });

  describe('baseUrl の末尾スラッシュ', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('末尾スラッシュを 1 回だけ除去し、リクエスト URL が二重スラッシュにならない', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error('network disabled in test'));
      vi.stubGlobal('fetch', fetchMock);

      const instance = createDb({
        VITE_GEONICDB_URL: 'https://example.com/',
        VITE_GEONICDB_TENANT: 'demo',
      });

      await instance.login('user@example.com', 'pw').catch(() => {});

      expect(fetchMock).toHaveBeenCalled();
      const requestedUrl = fetchMock.mock.calls[0][0] as string;
      expect(requestedUrl).toBe('https://example.com/auth/login');
      expect(requestedUrl).not.toContain('//auth/login');
    });
  });
});

describe('db', () => {
  it('テスト環境の env から生成されている', () => {
    expect(typeof db.getEntities).toBe('function');
    expect(typeof db.restoreSession).toBe('function');
  });
});
