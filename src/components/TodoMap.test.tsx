import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TodoMap } from './TodoMap';
import type { Todo } from '../lib/todo';

// GeoloniaMap は maplibre-gl 経由で実際の地図を描くため jsdom では
// 描画できない。ここでは以下を検証する:
//   - container に data-style 属性が付くこと（今回のバグの回帰テスト。
//     この属性がないと embed が既定の Geolonia ホストスタイルと誤認し、
//     API キーを要求して地図が出なくなる）
//   - GeoloniaMap / GeoloniaMarker に渡る引数
//   - クリックイベント（地図クリック / マーカークリック）の配線
//
// `on`/`once` で登録されたハンドラを `trigger()` で手動発火できる
// フェイクの Map インスタンスを使う。

interface FakeMapOptions {
  container: HTMLElement;
  style: string;
  center: [number, number];
  zoom: number;
}

// vi.mock のファクトリはファイル先頭に巻き上げられるため、そこから参照する
// クラスやインスタンス一覧も一緒に vi.hoisted に入れる必要がある。
const { mapInstances, markerInstances, FakeMap, FakeMarker } = vi.hoisted(() => {
  class FakeMap {
    options: FakeMapOptions;
    handlers: Record<string, ((arg?: unknown) => void)[]> = {};
    remove = vi.fn();
    flyTo = vi.fn();
    fitBounds = vi.fn();

    constructor(options: FakeMapOptions) {
      this.options = options;
      mapInstances.push(this);
    }

    on(event: string, cb: (arg?: unknown) => void) {
      (this.handlers[event] ??= []).push(cb);
      return this;
    }

    once(event: string, cb: (arg?: unknown) => void) {
      (this.handlers[event] ??= []).push(cb);
      return this;
    }

    trigger(event: string, arg?: unknown) {
      (this.handlers[event] ?? []).forEach((cb) => cb(arg));
    }
  }

  class FakeMarker {
    el = document.createElement('div');
    lngLat: [number, number] | null = null;
    map: InstanceType<typeof FakeMap> | null = null;
    remove = vi.fn();

    constructor() {
      markerInstances.push(this);
    }

    setLngLat(coord: [number, number]) {
      this.lngLat = coord;
      return this;
    }

    addTo(map: InstanceType<typeof FakeMap>) {
      this.map = map;
      return this;
    }

    getElement() {
      return this.el;
    }
  }

  const mapInstances: InstanceType<typeof FakeMap>[] = [];
  const markerInstances: InstanceType<typeof FakeMarker>[] = [];

  return { mapInstances, markerInstances, FakeMap, FakeMarker };
});

vi.mock('@geolonia/embed/core', () => ({
  GeoloniaMap: FakeMap,
  GeoloniaMarker: FakeMarker,
}));

type FakeMap = InstanceType<typeof FakeMap>;
type FakeMarker = InstanceType<typeof FakeMarker>;

const located: Todo = {
  id: 'urn:ngsi-ld:Todo:one',
  title: '郵便局で書類を出す',
  done: false,
  location: [139.6503, 35.6762],
  addedAt: '2026-08-20T11:45:00.000Z',
};

const located2: Todo = {
  id: 'urn:ngsi-ld:Todo:two',
  title: '本屋で本を受け取る',
  done: false,
  location: [139.7, 35.7],
  addedAt: '2026-08-20T12:00:00.000Z',
};

function lastMap(): FakeMap {
  const map = mapInstances[mapInstances.length - 1];
  if (!map) throw new Error('GeoloniaMap が構築されていない');
  return map;
}

beforeEach(() => {
  vi.clearAllMocks();
  mapInstances.length = 0;
  markerInstances.length = 0;
});

describe('TodoMap', () => {
  it('container に data-style で外部スタイルを設定する（未設定だと API キーを要求されて地図が出ない）', () => {
    render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    const container = lastMap().options.container;
    expect(container.dataset.style).toBe('https://tile.openstreetmap.jp/styles/osm-bright/style.json');
  });

  it('GeoloniaMap に container/style/center/zoom を渡す', () => {
    render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    expect(lastMap().options).toMatchObject({
      style: 'https://tile.openstreetmap.jp/styles/osm-bright/style.json',
      center: [139.7671, 35.6812],
      zoom: 12,
    });
    expect(lastMap().options.container).toBeInstanceOf(HTMLElement);
  });

  it('マーカーが 0 件でも東京駅周辺のフォールバック座標で構築する', () => {
    render(
      <TodoMap todos={[]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    expect(lastMap().options).toMatchObject({ center: [139.7671, 35.6812], zoom: 12 });
    expect(markerInstances).toHaveLength(0);
  });

  it('load 後に todos の件数だけマーカーを作る', () => {
    render(
      <TodoMap
        todos={[located, located2]}
        selectedId={null}
        picking={false}
        onSelect={vi.fn()}
        onPick={vi.fn()}
      />,
    );
    // load 前はマーカーを作らない
    expect(markerInstances).toHaveLength(0);

    lastMap().trigger('load');

    expect(markerInstances).toHaveLength(2);
    expect(markerInstances.map((m) => m.lngLat)).toEqual([
      [139.6503, 35.6762],
      [139.7, 35.7],
    ]);
  });

  it('マーカー 1 件なら load 後に flyTo する', () => {
    render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    const map = lastMap();
    map.trigger('load');
    expect(map.flyTo).toHaveBeenCalledWith({ center: [139.6503, 35.6762], zoom: 14 });
    expect(map.fitBounds).not.toHaveBeenCalled();
  });

  it('マーカー複数なら load 後に fitBounds する', () => {
    render(
      <TodoMap
        todos={[located, located2]}
        selectedId={null}
        picking={false}
        onSelect={vi.fn()}
        onPick={vi.fn()}
      />,
    );
    const map = lastMap();
    map.trigger('load');
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [139.6503, 35.6762],
        [139.7, 35.7],
      ],
      { padding: 30 },
    );
    expect(map.flyTo).not.toHaveBeenCalled();
  });

  it('マーカークリックで onSelect を呼ぶ', async () => {
    const onSelect = vi.fn();
    render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={onSelect} onPick={vi.fn()} />,
    );
    lastMap().trigger('load');
    const marker = markerInstances[0];
    await userEvent.click(marker.el);
    expect(onSelect).toHaveBeenCalledWith('urn:ngsi-ld:Todo:one');
  });

  it('picking 中の地図クリックで onPick を呼ぶ', () => {
    const onPick = vi.fn();
    render(
      <TodoMap todos={[located]} selectedId={null} picking onSelect={vi.fn()} onPick={onPick} />,
    );
    lastMap().trigger('click', { lngLat: { lng: 139.7671, lat: 35.6812 } });
    expect(onPick).toHaveBeenCalledWith([139.7671, 35.6812]);
  });

  it('picking でない地図クリックは onPick を呼ばない', () => {
    const onPick = vi.fn();
    render(
      <TodoMap
        todos={[located]}
        selectedId={null}
        picking={false}
        onSelect={vi.fn()}
        onPick={onPick}
      />,
    );
    lastMap().trigger('click', { lngLat: { lng: 139.7671, lat: 35.6812 } });
    expect(onPick).not.toHaveBeenCalled();
  });

  it('picking の切り替え後も最新の onPick/picking で反応する', () => {
    const onPickFalseFirst = vi.fn();
    const { rerender } = render(
      <TodoMap
        todos={[located]}
        selectedId={null}
        picking={false}
        onSelect={vi.fn()}
        onPick={onPickFalseFirst}
      />,
    );
    const map = lastMap();
    map.trigger('click', { lngLat: { lng: 1, lat: 2 } });
    expect(onPickFalseFirst).not.toHaveBeenCalled();

    const onPickAfterToggle = vi.fn();
    rerender(
      <TodoMap
        todos={[located]}
        selectedId={null}
        picking
        onSelect={vi.fn()}
        onPick={onPickAfterToggle}
      />,
    );
    map.trigger('click', { lngLat: { lng: 3, lat: 4 } });
    expect(onPickAfterToggle).toHaveBeenCalledWith([3, 4]);
  });

  it('picking 中は指定を促す案内を出す', () => {
    render(
      <TodoMap todos={[located]} selectedId={null} picking onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('クリック');
  });

  it('picking でないときは案内を出さない', () => {
    render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('アンマウント時に地図とマーカーを破棄する', () => {
    const { unmount } = render(
      <TodoMap todos={[located]} selectedId={null} picking={false} onSelect={vi.fn()} onPick={vi.fn()} />,
    );
    const map = lastMap();
    map.trigger('load');
    const marker = markerInstances[0];
    unmount();
    expect(marker.remove).toHaveBeenCalled();
    expect(map.remove).toHaveBeenCalled();
  });
});
