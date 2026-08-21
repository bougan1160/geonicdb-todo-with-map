import { useEffect, useRef } from 'react';
import { GeoloniaMap, GeoloniaMarker } from '@geolonia/embed/core';
import type { Todo } from '../lib/todo';

/**
 * API キー不要の外部スタイル。
 *
 * `@geolonia/embed` はスタイルの種別判定を **コンストラクタ引数ではなく
 * container の `data-style` 属性** から行う（`isGeoloniaStyleCheck` は
 * `container.dataset.style || 'geolonia/basic-v2'` を見る）。
 * この属性がないと既定値の Geolonia ホストスタイルと判定され、
 * `keyring.apiKey` が API キーを要求して `Cannot load API key.` で
 * 例外を投げる。SDK の `GeonicDbMap`（`@geolonia/geonicdb-sdk/react`）が
 * 作る container にはこの属性が付かないため、地図が無言で描画されなかった
 * のがこのアプリで実際に起きていたバグの原因。
 *
 * そのため SDK の `GeonicDbMap` は使わず、`@geolonia/embed/core`
 * （embed 自身が「For modern web frameworks」向けに推奨する副作用なし
 * エントリ）の `GeoloniaMap` を直接使い、container に `data-style` を
 * 明示的に設定している。**この属性を外すと地図が出なくなる。**
 *
 * 注意: tile.openstreetmap.jp は非商用利用限定。
 */
const STYLE_URL = 'https://tile.openstreetmap.jp/styles/osm-bright/style.json';

/** マーカーが 0 件のときの表示位置（東京駅周辺）。 */
const FALLBACK_CENTER: [number, number] = [139.7671, 35.6812];
const FALLBACK_ZOOM = 12;

export interface TodoMapProps {
  /** location を持つ TODO だけが渡される */
  todos: Todo[];
  selectedId: string | null;
  picking: boolean;
  onSelect(id: string): void;
  onPick(location: [number, number]): void;
}

/**
 * 2 点以上の座標を包含する範囲を返す（`fitBounds` 用）。
 * `coords` は最低 1 件を渡すこと。
 */
function boundsOf(coords: [number, number][]): [[number, number], [number, number]] {
  return coords.reduce<[[number, number], [number, number]]>(
    (bounds, coord) => [
      [Math.min(bounds[0][0], coord[0]), Math.min(bounds[0][1], coord[1])],
      [Math.max(bounds[1][0], coord[0]), Math.max(bounds[1][1], coord[1])],
    ],
    [
      [coords[0][0], coords[0][1]],
      [coords[0][0], coords[0][1]],
    ],
  );
}

export function TodoMap({ todos, picking, onSelect, onPick }: TodoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<InstanceType<typeof GeoloniaMap> | null>(null);
  const markersRef = useRef<InstanceType<typeof GeoloniaMarker>[]>([]);
  // 地図の load 前にマーカーを追加すると失敗しうるため、load 済みかを
  // 自前で管理する（SDK の GeonicDbMap が mapLoadedRef でやっていたのと
  // 同じ問題への対処）。
  const loadedRef = useRef(false);
  const applyMarkersRef = useRef<() => void>(() => {});

  // props/コールバックの最新値を ref に保持する。地図のイベントリスナーは
  // マウント時に一度だけ張るクロージャなので、ここを経由しないと
  // `picking` の切り替えや `onSelect`/`onPick` の差し替えに追随できない。
  const todosRef = useRef(todos);
  const pickingRef = useRef(picking);
  const onSelectRef = useRef(onSelect);
  const onPickRef = useRef(onPick);
  todosRef.current = todos;
  pickingRef.current = picking;
  onSelectRef.current = onSelect;
  onPickRef.current = onPick;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new GeoloniaMap({
      container,
      style: STYLE_URL,
      center: FALLBACK_CENTER,
      zoom: FALLBACK_ZOOM,
    });
    mapRef.current = map;
    loadedRef.current = false;

    const applyMarkers = () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];

      const coordsList: [number, number][] = [];
      todosRef.current.forEach((todo) => {
        if (!todo.location) return;
        coordsList.push(todo.location);
        const marker = new GeoloniaMarker().setLngLat(todo.location).addTo(map);
        marker.getElement().addEventListener('click', (event) => {
          event.stopPropagation();
          onSelectRef.current(todo.id);
        });
        markersRef.current.push(marker);
      });

      if (coordsList.length === 1) {
        map.flyTo({ center: coordsList[0], zoom: 14 });
      } else if (coordsList.length > 1) {
        map.fitBounds(boundsOf(coordsList), { padding: 30 });
      }
    };
    applyMarkersRef.current = applyMarkers;

    map.once('load', () => {
      loadedRef.current = true;
      applyMarkers();
    });

    map.on('click', (event) => {
      if (pickingRef.current) {
        onPickRef.current([event.lngLat.lng, event.lngLat.lat]);
      }
    });

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // マウント時に一度だけ地図を作る。STYLE_URL / FALLBACK_* は定数。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // todos が変わるたびにマーカーを作り直す（load 前なら load 時にまとめて反映）。
  useEffect(() => {
    if (loadedRef.current) {
      applyMarkersRef.current();
    }
  }, [todos]);

  return (
    <div className="map-pane">
      {picking && <p role="status">地図をクリックして位置を指定してください。</p>}
      <div ref={containerRef} data-style={STYLE_URL} style={{ height: '25rem', borderRadius: '6px' }} />
    </div>
  );
}
