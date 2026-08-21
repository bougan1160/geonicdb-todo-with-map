import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLdEntities } from '@geolonia/geonicdb-sdk/react';
import { db } from '../lib/db';
import { describeError, isGone, isSessionExpired } from '../lib/errors';
import { newTodoId, sortTodos, toEntity, toPatch, toTodo, type Todo } from '../lib/todo';
import { TodoForm, type NewTodoInput } from './TodoForm';
import { TodoList, type TodoFilter } from './TodoList';
import { TodoMap } from './TodoMap';

interface TodoAppProps {
  onLogout(): void;
  onSessionExpired(): void;
}

export function TodoApp({ onLogout, onSessionExpired }: TodoAppProps) {
  // `@geolonia/geonicdb-sdk/react` bundles its own private, unexported
  // `GeonicDB` class declaration (dts-bundle-generator runs per entry point),
  // so it is nominally distinct from the `GeonicDB` exported by the package
  // root even though it is the same runtime class. Cast through the
  // parameter type itself to bridge the two declarations.
  const { entities, loading, error, refetch } = useLdEntities(
    db as unknown as Parameters<typeof useLdEntities>[0],
    { type: 'Todo', limit: 200 },
  );

  const [filter, setFilter] = useState<TodoFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [draftLocation, setDraftLocation] = useState<[number, number] | undefined>();

  const todos = useMemo(
    () => sortTodos(entities.map(toTodo).filter((todo): todo is Todo => todo !== null)),
    [entities],
  );

  const located = useMemo(() => todos.filter((todo) => todo.location), [todos]);

  /** 書き込みを共通の後処理（refetch・エラー分類）で包む。成功したら true。 */
  const run = useCallback(
    async (id: string | null, action: () => Promise<unknown>): Promise<boolean> => {
      setWriteError(null);
      setBusyId(id);
      try {
        await action();
        await refetch();
        return true;
      } catch (e) {
        if (isSessionExpired(e)) {
          onSessionExpired();
          return false;
        }
        setWriteError(describeError(e));
        if (isGone(e)) await refetch();
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [refetch, onSessionExpired],
  );

  const handleCreate = useCallback(
    async (input: NewTodoInput) => {
      const todo: Todo = {
        id: newTodoId(),
        title: input.title,
        done: false,
        addedAt: new Date().toISOString(),
        ...(input.dueDate ? { dueDate: input.dueDate } : {}),
        ...(input.location ? { location: input.location } : {}),
      };
      const created = await run(null, () => db.createEntity(toEntity(todo)));
      // reject して TodoForm に入力を保持させる。エラー表示は writeError が担う。
      if (!created) throw new Error('TODO の作成に失敗しました');
      setDraftLocation(undefined);
      setPicking(false);
    },
    [run],
  );

  const handleToggle = useCallback(
    (todo: Todo) => {
      void run(todo.id, () => db.updateEntity(todo.id, toPatch({ done: !todo.done })));
    },
    [run],
  );

  const handleDelete = useCallback(
    (todo: Todo) => {
      void run(todo.id, () => db.deleteEntity(todo.id));
    },
    [run],
  );

  const handlePick = useCallback((location: [number, number]) => {
    setDraftLocation(location);
    setPicking(false);
  }, []);

  const displayedError = writeError ?? (error ? describeError(error) : null);

  // 初回ロード（IndexedDB 復元済みだが refresh token が失効している、等）で
  // 読み取りが AuthenticationError を返した場合もログイン画面に戻す。
  useEffect(() => {
    if (isSessionExpired(error)) onSessionExpired();
  }, [error, onSessionExpired]);

  return (
    <main className="app">
      <header className="app-header">
        <h1>位置情報付き TODO</h1>
        <button type="button" onClick={onLogout}>
          ログアウト
        </button>
      </header>

      {displayedError && (
        <p role="alert" className="error">
          {displayedError}
        </p>
      )}

      <div className="app-body">
        <div className="app-pane">
          <TodoForm
            draftLocation={draftLocation}
            picking={picking}
            onStartPicking={() => setPicking(true)}
            onStopPicking={() => setPicking(false)}
            onLocationChange={setDraftLocation}
            onSubmit={handleCreate}
          />

          {loading && todos.length === 0 ? (
            <p className="muted">読み込み中…</p>
          ) : (
            <TodoList
              todos={todos}
              filter={filter}
              onFilterChange={setFilter}
              selectedId={selectedId}
              busyId={busyId}
              onSelect={setSelectedId}
              onToggle={handleToggle}
              onDelete={handleDelete}
            />
          )}
        </div>

        <div className="app-pane">
          <TodoMap
            todos={located}
            selectedId={selectedId}
            picking={picking}
            onSelect={setSelectedId}
            onPick={handlePick}
          />
        </div>
      </div>
    </main>
  );
}
