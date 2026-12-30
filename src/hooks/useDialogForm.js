import { useRef, useState } from 'react';
import { useUnsavedGuard } from './useUnsavedGuard';

/** 작은 입력 창 공통: 처음 값 · 지금 값 · 저장 안 한 변경 · 저장 중 잠금 · 알림 — LAB-DIP 진행 창 · 시료 창 (2026-12-24 LabdipDialogs에서 뺌) */
export const useDialogForm = (makeInitial) => {
  const [initial] = useState(makeInitial);
  const [form, setForm] = useState(initial);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dirty = useUnsavedGuard(form, true, { initial }).isDirty();
  // 고치기 시작하면 빨간 알림은 지움
  const changeForm = (update) => { setProblem(''); setForm(update); };
  const patchRow = (colorId, fields) => changeForm(prev => ({
    ...prev, rows: prev.rows.map(r => (r.colorId === colorId ? { ...r, ...fields } : r)),
  }));
  const run = async (fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await fn(); } finally { busyRef.current = false; setBusy(false); }
  };
  return { form, setForm: changeForm, patchRow, dirty, problem, setProblem, busy, run };
};
