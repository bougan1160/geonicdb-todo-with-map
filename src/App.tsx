import { LoginForm } from './components/LoginForm';
import { TodoApp } from './components/TodoApp';
import { useAuth } from './hooks/useAuth';

export function App() {
  const { status, error, needsNewPassword, login, logout, expireSession } = useAuth();

  if (status === 'restoring') {
    return <p className="muted centered">セッションを確認しています…</p>;
  }

  if (status === 'anonymous') {
    return <LoginForm error={error} needsNewPassword={needsNewPassword} onSubmit={login} />;
  }

  return <TodoApp onLogout={logout} onSessionExpired={expireSession} />;
}
