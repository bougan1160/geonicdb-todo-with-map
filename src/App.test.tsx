import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { useAuth } from './hooks/useAuth';

vi.mock('./hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

// TodoApp の本体は useLdEntities と db を要求するため、ここでは props の
// 受け渡しだけを検査する差し替えにする。
vi.mock('./components/TodoApp', () => ({
  TodoApp: vi.fn(() => <div>TodoApp</div>),
}));

const mockUseAuth = vi.mocked(useAuth);

function baseAuth(overrides: Partial<ReturnType<typeof useAuth>> = {}) {
  return {
    status: 'restoring' as const,
    error: null,
    needsNewPassword: false,
    login: vi.fn(),
    logout: vi.fn(),
    expireSession: vi.fn(),
    ...overrides,
  };
}

describe('App', () => {
  it('status が restoring ならセッション確認中の文言を出す', () => {
    mockUseAuth.mockReturnValue(baseAuth({ status: 'restoring' }));
    render(<App />);
    expect(screen.getByText('セッションを確認しています…')).toBeInTheDocument();
  });

  it('status が anonymous なら LoginForm を描画する', () => {
    mockUseAuth.mockReturnValue(baseAuth({ status: 'anonymous' }));
    render(<App />);
    expect(screen.getByLabelText('メールアドレス')).toBeInTheDocument();
  });

  it('status が authenticated なら TodoApp を描画し、onSessionExpired に expireSession を渡す', async () => {
    const logout = vi.fn();
    const expireSession = vi.fn();
    mockUseAuth.mockReturnValue(baseAuth({ status: 'authenticated', logout, expireSession }));
    render(<App />);

    expect(screen.getByText('TodoApp')).toBeInTheDocument();

    const { TodoApp } = await import('./components/TodoApp');
    const mockTodoApp = vi.mocked(TodoApp);
    const props = mockTodoApp.mock.calls[0][0];
    expect(props.onLogout).toBe(logout);
    expect(props.onSessionExpired).toBe(expireSession);
    expect(props.onSessionExpired).not.toBe(logout);
  });
});
