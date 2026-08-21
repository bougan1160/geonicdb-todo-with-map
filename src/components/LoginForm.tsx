import { useState, type FormEvent } from 'react';

interface LoginFormProps {
  error: string | null;
  needsNewPassword: boolean;
  onSubmit(email: string, password: string, newPassword: string | undefined, remember: boolean): Promise<void>;
}

export function LoginForm({ error, needsNewPassword, onSubmit }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email || !password) return;
    if (needsNewPassword && !newPassword) return;

    setSubmitting(true);
    try {
      await onSubmit(email, password, needsNewPassword ? newPassword : undefined, remember);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login" onSubmit={handleSubmit}>
      <h1>位置情報付き TODO</h1>
      <p className="muted">GeonicDB のアカウントでログインしてください。</p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <label htmlFor="email">メールアドレス</label>
      <input
        id="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <label htmlFor="password">パスワード</label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      {needsNewPassword && (
        <>
          <label htmlFor="new-password">新しいパスワード</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </>
      )}

      <label className="checkbox-row" htmlFor="remember">
        <input
          id="remember"
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        このブラウザにログイン状態を保持する
      </label>

      <button type="submit" disabled={submitting}>
        {submitting ? 'ログイン中…' : 'ログイン'}
      </button>

      <p className="muted small">
        ログイン状態はこのブラウザに保持されます。共有端末では使用後にログアウトしてください。
      </p>
    </form>
  );
}
