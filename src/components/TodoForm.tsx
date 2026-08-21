import { useEffect, useState, type FormEvent } from 'react';

export interface NewTodoInput {
  title: string;
  dueDate?: string;
  location?: [number, number];
}

interface TodoFormProps {
  /** 親（TodoApp）が持つ入力中の位置。地図クリックや現在地で更新される */
  draftLocation?: [number, number];
  picking: boolean;
  onStartPicking(): void;
  onStopPicking(): void;
  onLocationChange(location: [number, number] | undefined): void;
  onSubmit(input: NewTodoInput): Promise<void>;
}

function formatLocation([lng, lat]: [number, number]): string {
  return `${lng.toFixed(5)}, ${lat.toFixed(5)}`;
}

export function TodoForm({
  draftLocation,
  picking,
  onStartPicking,
  onStopPicking,
  onLocationChange,
  onSubmit,
}: TodoFormProps) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 地図クリックで位置が届いたときも、現在地取得失敗などの古い案内を消す。
  useEffect(() => {
    if (draftLocation) setNotice(null);
  }, [draftLocation]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    setSubmitting(true);
    try {
      await onSubmit({
        title: trimmed,
        dueDate: dueDate || undefined,
        location: draftLocation,
      });
      setTitle('');
      setDueDate('');
      setNotice(null);
    } catch {
      // 失敗時は入力を保持する。エラー表示は親が受け持つ。
    } finally {
      setSubmitting(false);
    }
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setNotice('この環境では現在地を取得できません。地図をクリックして指定してください。');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onLocationChange([position.coords.longitude, position.coords.latitude]);
        setNotice(null);
      },
      () => {
        setNotice('現在地を取得できませんでした。地図をクリックして指定してください。');
      },
    );
  }

  return (
    <form className="todo-form" onSubmit={handleSubmit}>
      <label htmlFor="title">やること</label>
      <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} />

      <label htmlFor="due">期限</label>
      <input id="due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />

      <p className="location-row">
        {draftLocation ? (
          <span>{formatLocation(draftLocation)}</span>
        ) : (
          <span className="muted">位置: 未設定</span>
        )}
      </p>

      <div className="location-actions">
        <button type="button" onClick={picking ? onStopPicking : onStartPicking}>
          {picking ? '指定をやめる' : '地図で指定'}
        </button>
        <button type="button" onClick={handleUseCurrentLocation}>
          現在地を使う
        </button>
        {draftLocation && (
          <button type="button" onClick={() => onLocationChange(undefined)}>
            位置をクリア
          </button>
        )}
      </div>

      {notice && <p role="status">{notice}</p>}

      <button type="submit" disabled={submitting}>
        追加
      </button>
    </form>
  );
}
