/**
 * NGSI-LD エンティティとアプリ内 Todo 型の変換層。
 *
 * ここはネットワークにも React にも依存しない純粋関数だけで構成する。
 * NGSI-LD の冗長な属性表現 ({ type: 'Property', value: ... }) を
 * この 1 ファイルに閉じ込め、UI からは素の Todo 型だけを見せる。
 */

export interface Todo {
  id: string;
  title: string;
  done: boolean;
  /** ISO 8601 の日付 (YYYY-MM-DD) */
  dueDate?: string;
  /** [経度, 緯度] — GeoJSON の順序 */
  location?: [number, number];
  /**
   * 追加日時 (ISO 8601)。NGSI-LD の createdAt は予約システム属性名で
   * 自前の属性には使えないため addedAt という名前で保存する。
   */
  addedAt: string;
}

/** addedAt を持たないエンティティに補う値。ソートでは最も古い扱いになる。 */
export const EPOCH = '1970-01-01T00:00:00.000Z';

export function newTodoId(): string {
  return `urn:ngsi-ld:Todo:${crypto.randomUUID()}`;
}

function attrValue(attr: unknown): unknown {
  if (attr !== null && typeof attr === 'object' && 'value' in attr) {
    return (attr as { value: unknown }).value;
  }
  return undefined;
}

function parseLocation(attr: unknown): [number, number] | undefined {
  const value = attrValue(attr);
  if (value === null || typeof value !== 'object') return undefined;
  const geometry = value as { type?: unknown; coordinates?: unknown };
  if (geometry.type !== 'Point') return undefined;
  if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length !== 2) return undefined;
  const [lng, lat] = geometry.coordinates;
  if (typeof lng !== 'number' || typeof lat !== 'number') return undefined;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return undefined;
  return [lng, lat];
}

/**
 * NGSI-LD エンティティを Todo に変換する。
 * 壊れたエンティティは null を返し、呼び出し側で除外する
 * （不正データ 1 件で画面全体が落ちるのを防ぐ）。
 */
export function toTodo(entity: unknown): Todo | null {
  if (entity === null || typeof entity !== 'object') return null;
  const record = entity as Record<string, unknown>;
  if (typeof record.id !== 'string' || record.id === '') return null;
  if (record.type !== 'Todo') return null;

  const title = attrValue(record.title);
  if (typeof title !== 'string' || title === '') return null;

  const done = attrValue(record.done);
  const addedAt = attrValue(record.addedAt);
  const dueDate = attrValue(record.dueDate);

  const todo: Todo = {
    id: record.id,
    title,
    done: typeof done === 'boolean' ? done : false,
    addedAt: typeof addedAt === 'string' ? addedAt : EPOCH,
  };

  if (typeof dueDate === 'string' && dueDate !== '') todo.dueDate = dueDate;

  const location = parseLocation(record.location);
  if (location) todo.location = location;

  return todo;
}

/** 新規作成用のエンティティ表現。@context はサーバが付与するので含めない。 */
export function toEntity(todo: Todo): Record<string, unknown> {
  const entity: Record<string, unknown> = {
    id: todo.id,
    type: 'Todo',
    title: { type: 'Property', value: todo.title },
    done: { type: 'Property', value: todo.done },
    addedAt: { type: 'Property', value: todo.addedAt },
  };
  if (todo.dueDate) {
    entity.dueDate = { type: 'Property', value: todo.dueDate };
  }
  if (todo.location) {
    entity.location = {
      type: 'GeoProperty',
      value: { type: 'Point', coordinates: todo.location },
    };
  }
  return entity;
}

/**
 * 部分更新用の属性表現。
 *
 * location を undefined にした「位置の削除」はこの形では表現できない
 * （NGSI-LD の属性削除は DELETE /entities/{id}/attrs/location）。
 * そのため location が undefined のときはキーを含めず、削除は呼び出し側で
 * 別経路に振り分ける。
 */
export function toPatch(patch: Partial<Todo>): Record<string, unknown> {
  const attrs: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    attrs.title = { type: 'Property', value: patch.title };
  }
  if (patch.done !== undefined) {
    attrs.done = { type: 'Property', value: patch.done };
  }
  if (patch.dueDate !== undefined) {
    attrs.dueDate = { type: 'Property', value: patch.dueDate };
  }
  if (patch.location !== undefined) {
    attrs.location = {
      type: 'GeoProperty',
      value: { type: 'Point', coordinates: patch.location },
    };
  }
  return attrs;
}

/** 未完了優先 → 期限昇順（期限なしは後ろ） → addedAt 降順 */
export function sortTodos(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;

    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }

    if (a.addedAt === b.addedAt) return 0;
    return a.addedAt < b.addedAt ? 1 : -1;
  });
}
