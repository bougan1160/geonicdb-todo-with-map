import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LoginForm } from './LoginForm';

describe('LoginForm', () => {
  it('メールとパスワードを入力して送信できる', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.type(screen.getByLabelText('パスワード'), 'pw12345');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(onSubmit).toHaveBeenCalledWith('user@example.com', 'pw12345', undefined, true);
  });

  it('メールが空なら送信しない', async () => {
    const onSubmit = vi.fn();
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('パスワード'), 'pw12345');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('パスワードが空なら送信しない', async () => {
    const onSubmit = vi.fn();
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('エラーを表示する', () => {
    render(<LoginForm error="ログインに失敗しました。" needsNewPassword={false} onSubmit={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('ログインに失敗しました。');
  });

  it('needsNewPassword なら新パスワード欄が出る', () => {
    render(<LoginForm error={null} needsNewPassword onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('新しいパスワード')).toBeInTheDocument();
  });

  it('needsNewPassword でない間は新パスワード欄を出さない', () => {
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText('新しいパスワード')).not.toBeInTheDocument();
  });

  it('新パスワードを付けて送信できる', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<LoginForm error={null} needsNewPassword onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.type(screen.getByLabelText('パスワード'), 'temp');
    await userEvent.type(screen.getByLabelText('新しいパスワード'), 'brandnew');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(onSubmit).toHaveBeenCalledWith('user@example.com', 'temp', 'brandnew', true);
  });

  it('送信失敗後も入力値が保持される', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.type(screen.getByLabelText('パスワード'), 'pw12345');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(screen.getByLabelText('メールアドレス')).toHaveValue('user@example.com');
  });

  it('送信中はボタンを無効にする', async () => {
    let resolve: () => void = () => {};
    const onSubmit = vi.fn().mockReturnValue(new Promise<void>((r) => { resolve = r; }));
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.type(screen.getByLabelText('パスワード'), 'pw12345');
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(screen.getByRole('button', { name: 'ログイン中…' })).toBeDisabled();

    resolve();
    await waitFor(() => expect(screen.getByRole('button', { name: 'ログイン' })).toBeEnabled());
  });

  it('「このブラウザにログイン状態を保持する」は既定でオン', () => {
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={vi.fn()} />);
    expect(
      screen.getByLabelText('このブラウザにログイン状態を保持する'),
    ).toBeChecked();
  });

  it('チェックを外して送信すると onSubmit の第 4 引数が false になる', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<LoginForm error={null} needsNewPassword={false} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('メールアドレス'), 'user@example.com');
    await userEvent.type(screen.getByLabelText('パスワード'), 'pw12345');
    await userEvent.click(screen.getByLabelText('このブラウザにログイン状態を保持する'));
    await userEvent.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(onSubmit).toHaveBeenCalledWith('user@example.com', 'pw12345', undefined, false);
  });
});
