import { useRef, useState } from 'react';
import { readPref } from '../utils/screenPref';

// ============================================================
// 표 칸 폭 끌어서 조절 + 이 컴퓨터에 기억 (대표님 요청 2026-12-29 '드래그로 가로 사이즈 조정 후 저장')
// ------------------------------------------------------------
//  머리글 오른쪽 끝을 끌면 폭이 바뀌고, 놓으면 저장 · 두 번 누르면 그 칸만 원래 폭
//  폭은 표에 CSS 변수(--w-칸key)로 넣음 → 끄는 동안 줄을 다시 그리지 않아 오더가 많아도 안 버벅임
//   <table ref={tableRef} style={{ ...widthVars(columns), width: tableWidthCss(columns) }}>
//   <col style={{ width: colWidthCss(key) }} /> · 왼쪽 고정 칸 left = leftOffsetCss(앞 칸 key 들)
//  손잡이는 components/common/ColResizeHandle
// ============================================================

export const COL_MIN_WIDTH = 48;
export const COL_MAX_WIDTH = 900;

// 칸 key → CSS 변수 이름 (추가 공정 key 에 특수문자가 있어도 안전하게)
const varName = (key) => `--w-${String(key).replace(/[^A-Za-z0-9_-]/g, '_')}`;
export const colWidthCss = (key) => `var(${varName(key)})`;
const sumCss = (keys) => (keys.length ? `calc(${keys.map(colWidthCss).join(' + ')})` : '0px');
export const leftOffsetCss = sumCss;
export const tableWidthCss = (columns) => sumCss(columns.map(c => c.key));

const clampWidth = (w) => Math.min(COL_MAX_WIDTH, Math.max(COL_MIN_WIDTH, Math.round(w)));

const readWidths = (storageKey, oldKey) => {
  try {
    const obj = JSON.parse(readPref(storageKey, oldKey) || '{}');
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    return Object.fromEntries(Object.entries(obj).filter(([, w]) => Number.isFinite(w) && w > 0).map(([k, w]) => [k, clampWidth(w)]));
  } catch {
    return {};
  }
};

/**
 * @param {string} storageKey  localStorage 키 (표마다 다르게)
 * @param {number} zoom        표 확대 배율 ([글자 크기]) — 마우스가 움직인 만큼 칸이 따라오게
 * @param {string} oldKey      화면을 둘로 나누기 전에 같이 쓰던 키 (아직 이 화면에서 폭을 안 바꿨으면 그 값 — utils/screenPref)
 * @returns {{ tableRef, widthVars(columns), handleProps(col), resetAll(), customCount(columns) }}
 */
export const useColWidths = (storageKey, zoom = 1, oldKey = '') => {
  const [widths, setWidths] = useState(() => readWidths(storageKey, oldKey));
  const tableRef = useRef(null);
  const dragRef = useRef(null); // 끄는 중 { key, startX, startW, width }

  const save = (next) => {
    setWidths(next);
    try {
      // 모두 처음 폭이면 지움 — 예전 키가 있으면 빈 값으로 남겨 둠 (지우면 다음에 예전 폭이 다시 살아나서)
      if (Object.keys(next).length || oldKey) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch { /* 저장 못 해도 화면은 그대로 동작 */ }
  };
  const widthOf = (col) => widths[col.key] ?? col.width;
  const paint = (key, w) => tableRef.current?.style.setProperty(varName(key), `${w}px`);

  const reset = (col) => {
    paint(col.key, col.width);
    if (!(col.key in widths)) return;
    const next = { ...widths };
    delete next[col.key];
    save(next);
  };

  const handleProps = (col) => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dragRef.current = { key: col.key, startX: e.clientX, startW: widthOf(col), width: widthOf(col) };
    },
    onPointerMove: (e) => {
      const d = dragRef.current;
      if (!d || d.key !== col.key) return;
      d.width = clampWidth(d.startW + (e.clientX - d.startX) / (zoom || 1));
      paint(d.key, d.width);
    },
    onPointerUp: () => {
      const d = dragRef.current;
      dragRef.current = null;
      if (!d || d.width === d.startW) return;
      if (d.width === col.width) reset(col);
      else save({ ...widths, [d.key]: d.width });
    },
    onPointerCancel: () => {
      const d = dragRef.current;
      dragRef.current = null;
      if (d) paint(d.key, d.startW);
    },
    onDoubleClick: (e) => {
      e.stopPropagation();
      reset(col);
    },
  });

  return {
    tableRef,
    widthVars: (columns) => Object.fromEntries(columns.map(c => [varName(c.key), `${widthOf(c)}px`])),
    handleProps,
    resetAll: () => save({}),
    customCount: (columns) => columns.filter(c => c.key in widths).length,
  };
};

export default useColWidths;
