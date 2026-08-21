import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TodoList } from './TodoList';
import type { Todo } from '../lib/todo';

const open: Todo = {
  id: 'urn:ngsi-ld:Todo:open',
  title: '郵便局で書類を出す',
  done: false,
  dueDate: '2026-08-25',
  location: [139.6503, 35.6762],
  addedAt: '2026-08-20T11:45:00.000Z',
};

const finished: Todo = {
  id: 'urn:ngsi-ld:Todo:done',
  title: '牛乳を買う',
  done: true,
  addedAt: '2026-08-19T09:00:00.000Z',
};

function setup(overrides: Partial<React.ComponentProps<typeof TodoList>> = {}) {
  const props = {
    todos: [open, finished],
    filter: 'all' as const,
    onFilterChange: vi.fn(),
    selectedId: null,
    busyId: null,
    onSelect: vi.fn(),
    onToggle: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<TodoList {...props} />);
  return props;
}

describe('TodoList', () => {
  it('TODO のタイトルを表示する', () => {
    setup();
    expect(screen.getByText('郵便局で書類を出す')).toBeInTheDocument();
    expect(screen.getByText('牛乳を買う')).toBeInTheDocument();
  });

  it('期限を表示する', () => {
    setup();
    expect(screen.getByText('2026-08-25')).toBeInTheDocument();
  });

  it('位置を持つ TODO にだけ位置の目印を出す', () => {
    setup();
    expect(screen.getAllByTitle('位置情報あり')).toHaveLength(1);
  });

  it('filter=open なら未完了だけ表示する', () => {
    setup({ filter: 'open' });
    expect(screen.getByText('郵便局で書類を出す')).toBeInTheDocument();
    expect(screen.queryByText('牛乳を買う')).not.toBeInTheDocument();
  });

  it('filter=done なら完了だけ表示する', () => {
    setup({ filter: 'done' });
    expect(screen.queryByText('郵便局で書類を出す')).not.toBeInTheDocument();
    expect(screen.getByText('牛乳を買う')).toBeInTheDocument();
  });

  it('チェックボックスの操作で onToggle を呼ぶ', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('checkbox', { name: '郵便局で書類を出す' }));
    expect(props.onToggle).toHaveBeenCalledWith(open);
  });

  it('削除ボタンで onDelete を呼ぶ', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '「郵便局で書類を出す」を削除' }));
    expect(props.onDelete).toHaveBeenCalledWith(open);
  });

  it('行のクリックで onSelect を呼ぶ', async () => {
    const props = setup();
    await userEvent.click(screen.getByText('郵便局で書類を出す'));
    expect(props.onSelect).toHaveBeenCalledWith(open.id);
  });

  it('busyId の行は操作できない（二重送信を防ぐ）', () => {
    setup({ busyId: open.id });
    expect(screen.getByRole('checkbox', { name: '郵便局で書類を出す' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '「郵便局で書類を出す」を削除' })).toBeDisabled();
  });

  it('busyId 以外の行は操作できる', () => {
    setup({ busyId: open.id });
    expect(screen.getByRole('checkbox', { name: '牛乳を買う' })).toBeEnabled();
  });

  it('選択中の行に aria-current を付ける', () => {
    setup({ selectedId: open.id });
    expect(screen.getByRole('listitem', { current: true })).toHaveTextContent('郵便局で書類を出す');
  });

  it('フィルタの変更で onFilterChange を呼ぶ', async () => {
    const props = setup();
    await userEvent.selectOptions(screen.getByLabelText('表示'), 'open');
    expect(props.onFilterChange).toHaveBeenCalledWith('open');
  });

  it('該当なしのときは空状態を表示する', () => {
    setup({ todos: [] });
    expect(screen.getByText('TODO がありません。')).toBeInTheDocument();
  });
});
