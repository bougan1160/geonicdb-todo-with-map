import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '@geolonia/geonicdb-sdk';
import { TodoApp } from './TodoApp';
import { db } from '../lib/db';
import { useLdEntities } from '@geolonia/geonicdb-sdk/react';

vi.mock('../lib/db', () => ({
  db: {
    createEntity: vi.fn(),
    updateEntity: vi.fn(),
    deleteEntity: vi.fn(),
    request: vi.fn(),
  },
}));

vi.mock('@geolonia/geonicdb-sdk/react', () => ({
  useLdEntities: vi.fn(),
}));

// 地図は Task 10 で実装するため、ここでは onPick を叩ける差し替えにする
vi.mock('./TodoMap', () => ({
  TodoMap: ({ onPick, todos }: { onPick(l: [number, number]): void; todos: unknown[] }) => (
    <div>
      <span data-testid="map-marker-count">{todos.length}</span>
      <button type="button" onClick={() => onPick([139.7671, 35.6812])}>
        地図をクリック
      </button>
    </div>
  ),
}));

const mockDb = vi.mocked(db);
const mockUseLdEntities = vi.mocked(useLdEntities);

const refetch = vi.fn().mockResolvedValue(undefined);

const entityWithLocation = {
  id: 'urn:ngsi-ld:Todo:one',
  type: 'Todo',
  title: { type: 'Property', value: '郵便局で書類を出す' },
  done: { type: 'Property', value: false },
  addedAt: { type: 'Property', value: '2026-08-20T11:45:00.000Z' },
  location: { type: 'GeoProperty', value: { type: 'Point', coordinates: [139.6503, 35.6762] } },
};

const entityWithoutLocation = {
  id: 'urn:ngsi-ld:Todo:two',
  type: 'Todo',
  title: { type: 'Property', value: '図書館で本を返す' },
  done: { type: 'Property', value: false },
  addedAt: { type: 'Property', value: '2026-08-19T10:00:00.000Z' },
};

function mockEntities(entities: unknown[], overrides: Record<string, unknown> = {}) {
  mockUseLdEntities.mockReturnValue({
    entities: entities as never,
    loading: false,
    error: null,
    refetch,
    ...overrides,
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  refetch.mockResolvedValue(undefined);
  mockEntities([entityWithLocation, entityWithoutLocation]);
});

describe('TodoApp', () => {
  it('type: Todo で問い合わせる', () => {
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(mockUseLdEntities).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ type: 'Todo', limit: 200 }),
    );
  });

  it('取得した TODO を一覧に表示する', () => {
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('郵便局で書類を出す')).toBeInTheDocument();
    expect(screen.getByText('図書館で本を返す')).toBeInTheDocument();
  });

  it('壊れたエンティティは一覧から除外し他を表示する', () => {
    mockEntities([entityWithLocation, { id: 'urn:ngsi-ld:Todo:broken', type: 'Todo' }]);
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('郵便局で書類を出す')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('地図には位置を持つ TODO だけ渡す', () => {
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByTestId('map-marker-count')).toHaveTextContent('1');
  });

  it('初回ロードでは読み込み表示を出す', () => {
    mockEntities([], { loading: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('読み込み中…')).toBeInTheDocument();
  });

  it('書き込み中の再取得では一覧を読み込み表示に差し替えない', () => {
    // 既にデータがある状態で loading: true になっても一覧が残る
    // （useLdEntities は fetchEntities の入口で setLoading(true) するため、
    // refetch のたびに loading: true になるが、一覧は消してはいけない）。
    mockEntities([entityWithLocation], { loading: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByText('郵便局で書類を出す')).toBeInTheDocument();
    expect(screen.queryByText('読み込み中…')).not.toBeInTheDocument();
  });

  it('取得エラーを表示する', () => {
    mockEntities([], { error: new ValidationError('too wide query') });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('too wide query');
  });

  it('読み取りエラーがセッション切れなら onSessionExpired を呼ぶ', async () => {
    const { AuthenticationError } = await import('@geolonia/geonicdb-sdk');
    mockEntities([], { error: new AuthenticationError('unauthorized') });
    const onSessionExpired = vi.fn();
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={onSessionExpired} />);
    await waitFor(() => expect(onSessionExpired).toHaveBeenCalled());
  });

  it('追加すると createEntity と refetch を呼ぶ', async () => {
    mockDb.createEntity.mockResolvedValue({ created: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('やること'), '牛乳を買う');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));

    await waitFor(() => expect(mockDb.createEntity).toHaveBeenCalled());
    const entity = mockDb.createEntity.mock.calls[0][0] as Record<string, never>;
    expect(entity).toMatchObject({
      type: 'Todo',
      title: { type: 'Property', value: '牛乳を買う' },
      done: { type: 'Property', value: false },
    });
    expect(entity.id).toMatch(/^urn:ngsi-ld:Todo:/);
    expect(entity).toHaveProperty('addedAt');
    expect(entity).not.toHaveProperty('createdAt');
    expect(refetch).toHaveBeenCalled();
  });

  it('地図クリックで指定した位置が追加時に含まれる', async () => {
    mockDb.createEntity.mockResolvedValue({ created: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: '地図で指定' }));
    await userEvent.click(screen.getByRole('button', { name: '地図をクリック' }));
    expect(screen.getByText('139.76710, 35.68120')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('やること'), '東京駅で待ち合わせ');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));

    await waitFor(() => expect(mockDb.createEntity).toHaveBeenCalled());
    expect(mockDb.createEntity.mock.calls[0][0]).toMatchObject({
      location: { type: 'GeoProperty', value: { type: 'Point', coordinates: [139.7671, 35.6812] } },
    });
  });

  it('完了トグルで updateEntity を呼ぶ', async () => {
    mockDb.updateEntity.mockResolvedValue({ updated: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: '郵便局で書類を出す' }));

    await waitFor(() =>
      expect(mockDb.updateEntity).toHaveBeenCalledWith('urn:ngsi-ld:Todo:one', {
        done: { type: 'Property', value: true },
      }),
    );
    expect(refetch).toHaveBeenCalled();
  });

  it('削除で deleteEntity を呼ぶ', async () => {
    mockDb.deleteEntity.mockResolvedValue({ deleted: true });
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: '「郵便局で書類を出す」を削除' }));

    await waitFor(() =>
      expect(mockDb.deleteEntity).toHaveBeenCalledWith('urn:ngsi-ld:Todo:one'),
    );
    expect(refetch).toHaveBeenCalled();
  });

  it('書き込み失敗時にエラーを表示する', async () => {
    mockDb.updateEntity.mockRejectedValue(new ValidationError('done must be boolean'));
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: '郵便局で書類を出す' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('done must be boolean'),
    );
  });

  it('NotFoundError なら refetch して追従する', async () => {
    mockDb.deleteEntity.mockRejectedValue(new NotFoundError('not found'));
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: '「郵便局で書類を出す」を削除' }));

    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('セッション切れなら onSessionExpired を呼ぶ', async () => {
    const { AuthenticationError } = await import('@geolonia/geonicdb-sdk');
    mockDb.updateEntity.mockRejectedValue(new AuthenticationError('unauthorized'));
    const onSessionExpired = vi.fn();
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={onSessionExpired} />);

    await userEvent.click(screen.getByRole('checkbox', { name: '郵便局で書類を出す' }));

    await waitFor(() => expect(onSessionExpired).toHaveBeenCalled());
  });

  it('書き込み中は同じ行を再操作できない', async () => {
    let resolveUpdate: () => void = () => {};
    mockDb.updateEntity.mockReturnValue(
      new Promise((resolve) => {
        resolveUpdate = () => resolve({ updated: true });
      }),
    );
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: '郵便局で書類を出す' }));

    expect(screen.getByRole('checkbox', { name: '郵便局で書類を出す' })).toBeDisabled();
    resolveUpdate();
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: '郵便局で書類を出す' })).toBeEnabled(),
    );
    expect(mockDb.updateEntity).toHaveBeenCalledTimes(1);
  });

  it('ログアウトボタンで onLogout を呼ぶ', async () => {
    const onLogout = vi.fn();
    render(<TodoApp onLogout={onLogout} onSessionExpired={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(onLogout).toHaveBeenCalled();
  });

  it('作成に失敗したらフォームの入力を保持する', async () => {
    mockDb.createEntity.mockRejectedValue(new ValidationError('title must not be empty'));
    render(<TodoApp onLogout={vi.fn()} onSessionExpired={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('やること'), '牛乳を買う');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('title must not be empty'),
    );
    expect(screen.getByLabelText('やること')).toHaveValue('牛乳を買う');
  });
});
