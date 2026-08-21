import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticationError, PasswordResetRequiredError, TemporaryPasswordExpiredError } from '@geolonia/geonicdb-sdk';
import { useAuth } from './useAuth';
import { db } from '../lib/db';

vi.mock('../lib/db', () => ({
  db: {
    restoreSession: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

const mockDb = vi.mocked(db);

beforeEach(() => {
  vi.clearAllMocks();
  mockDb.restoreSession.mockResolvedValue(false);
});

describe('useAuth', () => {
  it('復元中は restoring から始まる', async () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.status).toBe('restoring');
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
  });

  it('セッションが復元できれば authenticated になる', async () => {
    mockDb.restoreSession.mockResolvedValue(true);
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
  });

  it('セッションがなければ anonymous になる', async () => {
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
  });

  it('restoreSession が失敗しても anonymous に落ちる', async () => {
    mockDb.restoreSession.mockRejectedValue(new Error('idb unavailable'));
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
  });

  it('login 成功で authenticated になり rememberSession が渡る', async () => {
    mockDb.login.mockResolvedValue({ accessToken: 'token', refreshToken: 'refresh', expiresIn: 3600, tokenType: 'DPoP' });
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'pw');
    });

    expect(mockDb.login).toHaveBeenCalledWith('user@example.com', 'pw', {
      rememberSession: true,
    });
    expect(result.current.status).toBe('authenticated');
  });

  it('PasswordResetRequiredError で needsNewPassword が立つ', async () => {
    mockDb.login.mockRejectedValue(new PasswordResetRequiredError('reset required'));
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'temp');
    });

    expect(result.current.needsNewPassword).toBe(true);
    expect(result.current.status).toBe('anonymous');
    expect(result.current.error).toContain('新しいパスワード');
  });

  it('新パスワード付きで login すると newPassword が渡る', async () => {
    mockDb.login.mockResolvedValue({ accessToken: 'token', refreshToken: 'refresh', expiresIn: 3600, tokenType: 'DPoP' });
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'temp', 'newpw');
    });

    expect(mockDb.login).toHaveBeenCalledWith('user@example.com', 'temp', {
      rememberSession: true,
      newPassword: 'newpw',
    });
    expect(result.current.status).toBe('authenticated');
    expect(result.current.needsNewPassword).toBe(false);
  });

  it('TemporaryPasswordExpiredError は管理者への依頼を促す', async () => {
    mockDb.login.mockRejectedValue(new TemporaryPasswordExpiredError('expired'));
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'temp');
    });

    expect(result.current.error).toContain('管理者');
  });

  it('認証失敗では資格情報の誤りを伝え anonymous に留まる', async () => {
    mockDb.login.mockRejectedValue(new AuthenticationError('bad credentials'));
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'wrong');
    });

    expect(result.current.status).toBe('anonymous');
    expect(result.current.error).toContain('メールアドレスまたはパスワード');
    expect(result.current.error).not.toContain('有効期限');
  });

  it('logout で anonymous に戻り SDK の logout を呼ぶ', async () => {
    mockDb.restoreSession.mockResolvedValue(true);
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    act(() => {
      result.current.logout();
    });

    expect(mockDb.logout).toHaveBeenCalled();
    expect(result.current.status).toBe('anonymous');
    expect(result.current.error).toBeNull();
  });

  it('login に remember=false を渡すと db.login に rememberSession: false が渡る', async () => {
    mockDb.login.mockResolvedValue({ accessToken: 'token', refreshToken: 'refresh', expiresIn: 3600, tokenType: 'DPoP' });
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'pw', undefined, false);
    });

    expect(mockDb.login).toHaveBeenCalledWith('user@example.com', 'pw', {
      rememberSession: false,
    });
    expect(result.current.status).toBe('authenticated');
  });

  it('expireSession は anonymous に戻り、セッション切れの文言を出し、SDK の logout を呼ぶ', async () => {
    mockDb.restoreSession.mockResolvedValue(true);
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    act(() => {
      result.current.expireSession();
    });

    expect(mockDb.logout).toHaveBeenCalled();
    expect(result.current.status).toBe('anonymous');
    expect(result.current.error).toContain('セッションの有効期限が切れました');
  });

  it('仮パスワード期限切れでは needsNewPassword を false に戻す', async () => {
    mockDb.login
      .mockRejectedValueOnce(new PasswordResetRequiredError('reset required'))
      .mockRejectedValueOnce(new TemporaryPasswordExpiredError('expired'));
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(async () => {
      await result.current.login('user@example.com', 'temp');
    });
    expect(result.current.needsNewPassword).toBe(true);

    await act(async () => {
      await result.current.login('user@example.com', 'temp', 'newpw');
    });
    expect(result.current.needsNewPassword).toBe(false);
    expect(result.current.error).toContain('管理者');
  });
});
