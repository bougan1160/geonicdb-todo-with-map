import { describe, expect, it, vi } from 'vitest';
import { EPOCH, newTodoId, sortTodos, toEntity, toPatch, toTodo, type Todo } from './todo';

const fullTodo: Todo = {
  id: 'urn:ngsi-ld:Todo:abc',
  title: '郵便局で書類を出す',
  done: false,
  dueDate: '2026-08-25',
  location: [139.6503, 35.6762],
  addedAt: '2026-08-20T11:45:00.000Z',
};

describe('newTodoId', () => {
  it('urn:ngsi-ld:Todo: 前置きの UUID を返す', () => {
    const spy = vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-2222-3333-4444-555555555555');
    expect(newTodoId()).toBe('urn:ngsi-ld:Todo:11111111-2222-3333-4444-555555555555');
    spy.mockRestore();
  });
});

describe('toEntity', () => {
  it('NGSI-LD の属性表現に変換する', () => {
    expect(toEntity(fullTodo)).toEqual({
      id: 'urn:ngsi-ld:Todo:abc',
      type: 'Todo',
      title: { type: 'Property', value: '郵便局で書類を出す' },
      done: { type: 'Property', value: false },
      addedAt: { type: 'Property', value: '2026-08-20T11:45:00.000Z' },
      dueDate: { type: 'Property', value: '2026-08-25' },
      location: { type: 'GeoProperty', value: { type: 'Point', coordinates: [139.6503, 35.6762] } },
    });
  });

  it('未設定の dueDate / location は属性そのものを含めない', () => {
    const entity = toEntity({ ...fullTodo, dueDate: undefined, location: undefined });
    expect(entity).not.toHaveProperty('dueDate');
    expect(entity).not.toHaveProperty('location');
  });

  it('addedAt を Property として必ず含める', () => {
    expect(toEntity(fullTodo)).toHaveProperty('addedAt.value', '2026-08-20T11:45:00.000Z');
  });

  it('予約語 createdAt を出力しない', () => {
    expect(toEntity(fullTodo)).not.toHaveProperty('createdAt');
  });

  it('@context を含めない（サーバが付与する）', () => {
    expect(toEntity(fullTodo)).not.toHaveProperty('@context');
  });
});

describe('toTodo', () => {
  it('toEntity の出力を往復できる', () => {
    expect(toTodo(toEntity(fullTodo))).toEqual(fullTodo);
  });

  it('done がなければ false として扱う', () => {
    const todo = toTodo({
      id: 'urn:ngsi-ld:Todo:x',
      type: 'Todo',
      title: { type: 'Property', value: 'タイトル' },
    });
    expect(todo?.done).toBe(false);
  });

  it('addedAt がなければエポックを補う', () => {
    const todo = toTodo({
      id: 'urn:ngsi-ld:Todo:x',
      type: 'Todo',
      title: { type: 'Property', value: 'タイトル' },
    });
    expect(todo?.addedAt).toBe(EPOCH);
  });

  it('title がなければ null を返す', () => {
    expect(toTodo({ id: 'urn:ngsi-ld:Todo:x', type: 'Todo' })).toBeNull();
  });

  it('title が空文字なら null を返す', () => {
    expect(
      toTodo({ id: 'urn:ngsi-ld:Todo:x', type: 'Todo', title: { type: 'Property', value: '' } }),
    ).toBeNull();
  });

  it('title が文字列でなければ null を返す', () => {
    expect(
      toTodo({ id: 'urn:ngsi-ld:Todo:x', type: 'Todo', title: { type: 'Property', value: 42 } }),
    ).toBeNull();
  });

  it('id がなければ null を返す', () => {
    expect(toTodo({ type: 'Todo', title: { type: 'Property', value: 'a' } })).toBeNull();
  });

  it.each([
    ['coordinates が 1 要素', { type: 'Point', coordinates: [139.6] }],
    ['coordinates が文字列', { type: 'Point', coordinates: '139.6,35.6' }],
    ['coordinates がない', { type: 'Point' }],
    ['coordinates に数値以外', { type: 'Point', coordinates: ['139.6', 35.6] }],
    ['coordinates に NaN', { type: 'Point', coordinates: [Number.NaN, 35.6] }],
    ['Point 以外のジオメトリ', { type: 'Polygon', coordinates: [[[139, 35]]] }],
  ])('壊れた location (%s) は location なしの Todo として扱う', (_label, value) => {
    const todo = toTodo({
      id: 'urn:ngsi-ld:Todo:x',
      type: 'Todo',
      title: { type: 'Property', value: 'タイトル' },
      location: { type: 'GeoProperty', value },
    });
    expect(todo).not.toBeNull();
    expect(todo?.location).toBeUndefined();
  });

  it('Todo 以外の type は null を返す', () => {
    expect(
      toTodo({ id: 'urn:ngsi-ld:Building:1', type: 'Building', title: { type: 'Property', value: 'a' } }),
    ).toBeNull();
  });

  it('null や文字列を渡しても例外を投げず null を返す', () => {
    expect(toTodo(null)).toBeNull();
    expect(toTodo('todo')).toBeNull();
    expect(toTodo(undefined)).toBeNull();
  });
});

describe('toPatch', () => {
  it('渡されたキーだけを NGSI-LD 属性形式で返す', () => {
    expect(toPatch({ done: true })).toEqual({ done: { type: 'Property', value: true } });
  });

  it('title と dueDate を同時に更新できる', () => {
    expect(toPatch({ title: '新しい件名', dueDate: '2026-09-01' })).toEqual({
      title: { type: 'Property', value: '新しい件名' },
      dueDate: { type: 'Property', value: '2026-09-01' },
    });
  });

  it('location を渡せば GeoProperty にする', () => {
    expect(toPatch({ location: [139.7, 35.6] })).toEqual({
      location: { type: 'GeoProperty', value: { type: 'Point', coordinates: [139.7, 35.6] } },
    });
  });

  it('location: undefined は削除を意味するのでキーを含めない', () => {
    expect(toPatch({ location: undefined, done: true })).toEqual({
      done: { type: 'Property', value: true },
    });
  });

  it('空のパッチは空オブジェクトを返す', () => {
    expect(toPatch({})).toEqual({});
  });

  it('id は更新対象に含めない', () => {
    expect(toPatch({ id: 'urn:ngsi-ld:Todo:x', done: true })).toEqual({
      done: { type: 'Property', value: true },
    });
  });
});

describe('sortTodos', () => {
  const base: Todo = { id: 'a', title: 'a', done: false, addedAt: '2026-01-01T00:00:00.000Z' };

  it('未完了を完了より前に置く', () => {
    const sorted = sortTodos([
      { ...base, id: 'done', done: true },
      { ...base, id: 'open', done: false },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['open', 'done']);
  });

  it('期限の昇順に並べる', () => {
    const sorted = sortTodos([
      { ...base, id: 'late', dueDate: '2026-09-01' },
      { ...base, id: 'soon', dueDate: '2026-08-21' },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['soon', 'late']);
  });

  it('期限なしは期限ありより後ろに置く', () => {
    const sorted = sortTodos([
      { ...base, id: 'none' },
      { ...base, id: 'dated', dueDate: '2026-12-31' },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['dated', 'none']);
  });

  it('期限が同じなら addedAt の降順に並べる', () => {
    const sorted = sortTodos([
      { ...base, id: 'old', addedAt: '2026-01-01T00:00:00.000Z' },
      { ...base, id: 'new', addedAt: '2026-08-01T00:00:00.000Z' },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['new', 'old']);
  });

  it('元の配列を破壊しない', () => {
    const input = [
      { ...base, id: 'done', done: true },
      { ...base, id: 'open' },
    ];
    sortTodos(input);
    expect(input.map((t) => t.id)).toEqual(['done', 'open']);
  });
});
