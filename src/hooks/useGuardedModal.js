import { useRef, useState } from 'react';
import { useUnsavedGuard } from './useUnsavedGuard';

// ============================================================
// 입력하는 팝업 창 공통 — 저장 중 잠금 · 닫을 때 '저장할까요?' (팝업 창 규약 — docs/terminology.md §4, 2026-11-30 리팩토링)
//  시험성적서 창 4개(의뢰서 · 성적서 · FDS · 의뢰자 정보)가 똑같이 따로 가지고 있던 것을 한 곳으로
//  value: 지금 값 · initial: 비교 기준(새 문서면 빈 양식 — 없으면 창을 열 때 값) · onSave(...args) → 저장본 | true (실패면 null/false) · onClose
//  base: 다른 곳에서 고친 값을 받아들이는 창의 '지금 기준' (useUnsavedGuard 와 같음)
//  requestLeave(할 일): 창을 닫고 다른 곳으로 갈 때 — 저장 안 한 변경이 있으면 먼저 묻고, 닫은 뒤 할 일을 함 (비축사 창 order#, 2026-12-30)
//  반환 { doSave(...args) → 저장했는지, requestClose(), requestLeave(next), dialogProps — <UnsavedChangesDialog {...dialogProps} message=… /> }
// ============================================================
export const useGuardedModal = (value, { initial = null, base = null, onSave, onClose }) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const nextRef = useRef(null); // 닫은 뒤 할 일
  const savingRef = useRef(false);
  const guard = useUnsavedGuard(value, true, { initial, base });

  const doSave = async (...args) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      const saved = await onSave(...args);
      if (saved) guard.rebase();
      return !!saved;
    } finally {
      savingRef.current = false;
    }
  };
  const leave = () => { const next = nextRef.current; nextRef.current = null; onClose(); next?.(); };
  const requestLeave = (next = null) => {
    nextRef.current = next;
    if (guard.isDirty()) setConfirmOpen(true); else leave();
  };
  const requestClose = () => requestLeave();
  const dialogProps = {
    open: confirmOpen,
    onSave: async () => { setConfirmOpen(false); if (await doSave()) leave(); },
    onDiscard: () => { setConfirmOpen(false); leave(); },
    onKeepEditing: () => { nextRef.current = null; setConfirmOpen(false); },
  };
  return { doSave, requestClose, requestLeave, dialogProps };
};
