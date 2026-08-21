import type { Todo } from '../lib/todo';

export type TodoFilter = 'all' | 'open' | 'done';

interface TodoListProps {
  /** 呼び出し側で sortTodos 済みの配列 */
  todos: Todo[];
  filter: TodoFilter;
  onFilterChange(filter: TodoFilter): void;
  selectedId: string | null;
  /** 書き込み中の TODO id。その行の操作を止めて二重送信を防ぐ */
  busyId: string | null;
  onSelect(id: string): void;
  onToggle(todo: Todo): void;
  onDelete(todo: Todo): void;
}

function applyFilter(todos: Todo[], filter: TodoFilter): Todo[] {
  if (filter === 'open') return todos.filter((t) => !t.done);
  if (filter === 'done') return todos.filter((t) => t.done);
  return todos;
}

export function TodoList({
  todos,
  filter,
  onFilterChange,
  selectedId,
  busyId,
  onSelect,
  onToggle,
  onDelete,
}: TodoListProps) {
  const visible = applyFilter(todos, filter);

  return (
    <section className="todo-list">
      <div className="todo-list-header">
        <label htmlFor="filter">表示</label>
        <select
          id="filter"
          value={filter}
          onChange={(e) => onFilterChange(e.target.value as TodoFilter)}
        >
          <option value="all">すべて</option>
          <option value="open">未完了</option>
          <option value="done">完了</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <p className="muted">TODO がありません。</p>
      ) : (
        <ul>
          {visible.map((todo) => (
            <li
              key={todo.id}
              aria-current={todo.id === selectedId ? true : undefined}
              className={todo.done ? 'done' : undefined}
            >
              <input
                type="checkbox"
                checked={todo.done}
                disabled={busyId === todo.id}
                aria-label={todo.title}
                onChange={() => onToggle(todo)}
              />
              <button type="button" className="todo-title" onClick={() => onSelect(todo.id)}>
                {todo.title}
              </button>
              {todo.location && <span title="位置情報あり">📍</span>}
              {todo.dueDate && <span className="muted small">{todo.dueDate}</span>}
              <button
                type="button"
                className="danger"
                disabled={busyId === todo.id}
                aria-label={`「${todo.title}」を削除`}
                onClick={() => onDelete(todo)}
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
