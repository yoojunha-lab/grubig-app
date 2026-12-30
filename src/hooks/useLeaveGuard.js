import { useEffect, useRef, useState } from 'react';
import { useUnsavedMark } from './useScreen';

// ============================================================
// 작성 화면을 떠날 때 '저장할까요?' — 고객 상담 · 견적서 · LAB-DIP · PI 공용 (목록과 작성이 한 화면인 곳, 2026-12-30)
//  · guard(할 일): 저장 안 한 변경이 있으면 먼저 묻고, 없으면 바로 함 (다른 문서 · 새 문서 · 목록)
//  · navGuardRef: 화면 탭을 닫을 때(휴대폰은 다른 메뉴로 갈 때) 부르는 자리 (같은 guard — hooks/useScreenTabs)
//  · 저장 안 한 변경이 있는 동안 화면 탭에 ● 가 붙음 (useUnsavedMark)
//  · dialog: UnsavedChangesDialog 에 그대로 넘길 값
//  저장이 끝났을 때 '할 일'이 아직 그대로일 때만 나감 — 저장되는 동안 [계속 편집] · [저장 안 함]을 눌렀으면 그 뜻대로
// ============================================================
export const useLeaveGuard = ({ dirty, save, discard, busy = false, navGuardRef }) => {
  useUnsavedMark(dirty);
  const [pending, setPending] = useState(null);  // '저장할까요?' 뒤에 할 일
  const pendingRef = useRef(null);
  const ask = (action) => { pendingRef.current = action; setPending(() => action); };
  const guard = (action) => { if (dirty) ask(action); else action(); };
  useEffect(() => {
    if (!navGuardRef) return undefined;
    navGuardRef.current = guard;
    return () => { navGuardRef.current = null; };
  });
  const finish = () => { const act = pendingRef.current; ask(null); return act; };
  return {
    guard,
    dialog: {
      open: !!pending,
      busy,
      onKeepEditing: () => { finish(); },
      onDiscard: () => { const act = finish(); discard(); if (act) act(); },
      onSave: async () => {
        const act = pendingRef.current;
        const saved = await save();
        if (!saved || pendingRef.current !== act) return; // 저장 못 했으면 그대로 (입력값 보존)
        finish();
        if (act) act();
      },
    },
  };
};
