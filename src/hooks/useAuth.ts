import { useCallback, useEffect, useState } from 'react';
import {
  AuthenticationError,
  PasswordResetRequiredError,
  TemporaryPasswordExpiredError,
} from '@geolonia/geonicdb-sdk';
import { db } from '../lib/db';
import { describeError } from '../lib/errors';

export type AuthStatus = 'restoring' | 'anonymous' | 'authenticated';

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [error, setError] = useState<string | null>(null);
  const [needsNewPassword, setNeedsNewPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    db.restoreSession()
      .then((restored) => {
        if (!cancelled) setStatus(restored ? 'authenticated' : 'anonymous');
      })
      .catch(() => {
        if (!cancelled) setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string, newPassword?: string, remember = true) => {
      setError(null);
      try {
        await db.login(email, password, {
          rememberSession: remember,
          ...(newPassword ? { newPassword } : {}),
        });
        setNeedsNewPassword(false);
        setStatus('authenticated');
      } catch (e) {
        if (e instanceof PasswordResetRequiredError) {
          setNeedsNewPassword(true);
          setError('初回ログインです。新しいパスワードを設定してください。');
          return;
        }
        if (e instanceof TemporaryPasswordExpiredError) {
          setNeedsNewPassword(false);
          setError('仮パスワードの有効期限が切れています。管理者に再発行を依頼してください。');
          return;
        }
        if (e instanceof AuthenticationError) {
          setNeedsNewPassword(false);
          setError('メールアドレスまたはパスワードが正しくありません。');
          return;
        }
        setNeedsNewPassword(false);
        setError(describeError(e));
      }
    },
    [],
  );

  const logout = useCallback(() => {
    db.logout();
    setNeedsNewPassword(false);
    setError(null);
    setStatus('anonymous');
  }, []);

  /**
   * セッションが途中で失効したとき（書き込み・読み取りが AuthenticationError で
   * 失敗した場合）に呼ぶ。logout と異なり、ログイン画面に理由を表示する。
   */
  const expireSession = useCallback(() => {
    db.logout();
    setNeedsNewPassword(false);
    setError(describeError(new AuthenticationError('session expired')));
    setStatus('anonymous');
  }, []);

  return { status, error, needsNewPassword, login, logout, expireSession };
}
