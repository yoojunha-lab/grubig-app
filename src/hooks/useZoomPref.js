import { useState } from 'react';
import { readPref } from '../utils/screenPref';

// ============================================================
// [글자 크기] — 화면 확대 배율 고르기 + 이 컴퓨터에 기억 (대표님 요청 2026-12-03 '글씨가 작아서 잘 안 보여')
//  보통 · 크게 · 아주 크게 = CSS zoom 1 · 1.15 · 1.3 (엑셀 확대처럼 글자 · 칸 폭이 같이 커짐)
//  화면마다 따로 기억 (storageKey) — 생산 현황 'grubig.production.zoom.main' · '….sample' · 개발/설계 현황 'grubig.devStatus.zoom'
//  버튼은 components/common/ZoomToggle
// ============================================================

export const ZOOM_LEVELS = [
  { key: 'normal', label: '보통',      zoom: 1,    cls: 'text-[11px]' },
  { key: 'large',  label: '크게',      zoom: 1.15, cls: 'text-[13px]' },
  { key: 'xlarge', label: '아주 크게', zoom: 1.3,  cls: 'text-[15px]' },
];

const readZoomKey = (storageKey, fallback, oldKey) => {
  const v = readPref(storageKey, oldKey);
  return ZOOM_LEVELS.some(z => z.key === v) ? v : fallback;
};

/**
 * @param {string} storageKey  localStorage 키 (화면마다 다르게)
 * @param {string} defaultKey  처음 값 ('normal' | 'large' | 'xlarge')
 * @param {string} oldKey      화면을 둘로 나누기 전에 같이 쓰던 키 (아직 따로 고르기 전이면 그 값 — utils/screenPref)
 * @returns {{ zoomKey: string, zoom: number, setZoomKey: (k: string) => void }}
 */
export const useZoomPref = (storageKey, defaultKey = 'large', oldKey = '') => {
  const [zoomKey, setKey] = useState(() => readZoomKey(storageKey, defaultKey, oldKey));
  const meta = ZOOM_LEVELS.find(z => z.key === zoomKey) || ZOOM_LEVELS[0];
  const setZoomKey = (k) => {
    if (!ZOOM_LEVELS.some(z => z.key === k)) return;
    setKey(k);
    try { localStorage.setItem(storageKey, k); } catch { /* 저장 못 해도 화면은 그대로 동작 */ }
  };
  return { zoomKey: meta.key, zoom: meta.zoom, setZoomKey };
};
