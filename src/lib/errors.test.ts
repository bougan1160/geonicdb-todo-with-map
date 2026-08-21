import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NetworkError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '@geolonia/geonicdb-sdk';
import { describeError, isGone, isSessionExpired } from './errors';

describe('describeError', () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it('AuthenticationError はセッション切れを伝える', () => {
    expect(describeError(new AuthenticationError('unauthorized'))).toContain('セッション');
  });

  it('AuthorizationError は権限不足を伝える', () => {
    expect(describeError(new AuthorizationError('forbidden'))).toContain('権限');
  });

  it('ValidationError はサーバのメッセージをそのまま見せる', () => {
    expect(describeError(new ValidationError('title must not be empty'))).toContain(
      'title must not be empty',
    );
  });

  it('ConflictError は重複を伝える', () => {
    expect(describeError(new ConflictError('already exists'))).toContain('既に');
  });

  it('NotFoundError は対象が見つからないことを伝える', () => {
    expect(describeError(new NotFoundError('not found'))).toContain('見つかりません');
  });

  it('RateLimitError は時間を置くよう促す', () => {
    expect(describeError(new RateLimitError('too many requests'))).toContain('しばらく');
  });

  it('NetworkError は通信の問題を伝える', () => {
    expect(describeError(new NetworkError('offline'))).toContain('通信');
  });

  it('未知の例外は汎用メッセージにする', () => {
    expect(describeError(new Error('boom'))).toContain('予期しないエラー');
  });

  it('Error 以外を渡しても例外を投げない', () => {
    expect(describeError('文字列')).toContain('予期しないエラー');
    expect(describeError(null)).toContain('予期しないエラー');
  });

  it('未知の例外の原文を console.error に残す', () => {
    const boom = new Error('boom');
    describeError(boom);
    expect(consoleSpy).toHaveBeenCalledWith(boom);
  });
});

describe('isSessionExpired', () => {
  it('AuthenticationError なら true', () => {
    expect(isSessionExpired(new AuthenticationError('unauthorized'))).toBe(true);
  });

  it('AuthorizationError では false（ログアウトさせない）', () => {
    expect(isSessionExpired(new AuthorizationError('forbidden'))).toBe(false);
  });

  it('その他の例外では false', () => {
    expect(isSessionExpired(new Error('boom'))).toBe(false);
  });
});

describe('isGone', () => {
  it('NotFoundError なら true', () => {
    expect(isGone(new NotFoundError('not found'))).toBe(true);
  });

  it('その他の例外では false', () => {
    expect(isGone(new ValidationError('invalid'))).toBe(false);
  });
});
