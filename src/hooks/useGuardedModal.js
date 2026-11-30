import { useRef, useState } from 'react';
import { useUnsavedGuard } from './useUnsavedGuard';

// ============================================================
// 입력하는 팝업 창 공통 — 저장 중 잠금 · 닫을 때 '저장할까요?' (팝업 창 규약 — docs/terminology.md §4, 2026-11-30 리팩토링)
//  시험성적서 창 4개(의뢰서 · 성적서 · FDS · 의뢰자 정보)가 똑같이 따로 가지고 있던 것을 한 곳으로
//  value: 지금 값 · initial: 비교 기준(새 문서면 빈 양식 — 없으면 창을 열 때 값) · onSave(...args) → 저장본 | true (실패면 null/false) · onClose
//  반환 { doSave(...args) → 저장했는지, requestClose(), dialogProps — <UnsavedChangesDialog {...dialogProps} message=… /> }
// ============================================================
export const useGuardedModal = (value, { initial = null, onSave, onClose }) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const savingRef = useRef(false);
  const guard = useUnsavedGuard(value, true, { initial });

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
  const requestClose = () => { if (guard.isDirty()) setConfirmOpen(true); else onClose(); };
  const dialogProps = {
    open: confirmOpen,
    onSave: async () => { setConfirmOpen(false); if (await doSave()) onClose(); },
    onDiscard: () => { setConfirmOpen(false); onClose(); },
    onKeepEditing: () => setConfirmOpen(false),
  };
  return { doSave, requestClose, dialogProps };
};
