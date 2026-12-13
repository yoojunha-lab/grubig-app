import { useState } from 'react';

// ============================================================
// 칸 펼침 · 접힘 — 이 컴퓨터에 기억 (대표님 요청 2026-12-13 '너무 긴 것들 구간별 산출 이런 건 눌러야 보이게')
//  원가 표 ③ 구간별 산출 'grubig.cost.tiers.open' · 소량 견적 칸 'grubig.cost.smallLot.open'
//  (원가 계산기 · 설계서 · 가설계서가 같은 표라 같은 기억). 머리 버튼은 components/common/FoldHead
// ============================================================

const readOpen = (storageKey, fallback) => {
  try {
    const v = localStorage.getItem(storageKey);
    if (v === '1') return true;
    if (v === '0') return false;
    return fallback;
  } catch {
    return fallback;
  }
};

/**
 * @param {string} storageKey   localStorage 키 (칸마다 다르게)
 * @param {boolean} defaultOpen 처음 값 (기억이 없을 때)
 * @returns {{ open: boolean, setOpen: (v: boolean) => void, toggle: () => void }}
 */
export const useFoldPref = (storageKey, defaultOpen = false) => {
  const [open, setOpenState] = useState(() => readOpen(storageKey, defaultOpen));
  const setOpen = (next) => {
    setOpenState(next);
    try { localStorage.setItem(storageKey, next ? '1' : '0'); } catch { /* 저장 못 해도 화면은 그대로 동작 */ }
  };
  return { open, setOpen, toggle: () => setOpen(!open) };
};
