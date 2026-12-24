import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

// ============================================================
// LAB-DIP 창 공용 틀 — 진행 창 4개(LabdipDialogs) · 시료 창(LabdipSampleDialogs)이 같이 씀 (2026-12-24 따로 뺌)
//  팝업 규약 (terminology §4): 배경 ModalBackdrop · 닫기 전 '저장할까요?' — [취소] · X · ESC · 배경 모두 같은 확인
//   창 안 버튼으로 다른 창 · 다른 화면에 갈 때도 같은 확인 — 내용을 함수로 주면 leave(갈 곳)을 받음
//  입력 값 · 저장 중 잠금은 hooks/useDialogForm
// ============================================================

/**
 * 진행 창 틀 — 머리(제목 · X) · 내용 · 아래 버튼(footer(close) — close = 고친 게 있으면 묻고 닫기)
 *  children: 내용 또는 (leave) => 내용 — leave(go) = 고친 게 있으면 묻고 go() (묻는 창에서 [저장하고 나가기]면 onSaveDirty(go))
 */
export const DialogShell = ({ width, title, subtitle, onClose, dirty, onSaveDirty, dirtyMessage, footer, children }) => {
  const [asking, setAsking] = useState(null); // 묻는 중이면 { go } — 저장 · 저장 안 함 뒤에 갈 곳
  const panelRef = useRef(null);
  const leave = (go) => { if (dirty) setAsking(prev => prev || { go }); else go(); }; // 이미 묻는 중이면 (ESC) 그대로
  const requestClose = () => leave(onClose);
  const closeRef = useRef(requestClose);
  useEffect(() => { closeRef.current = requestClose; });
  // 열리면 첫 칸(data-autofocus)에 커서 · ESC = 닫기 (묻는 창이 떠 있으면 그 창이 받음)
  useEffect(() => {
    panelRef.current?.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[210] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={requestClose}>
        <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden max-h-[90vh]" style={{ maxWidth: `${width}px` }}>
          <div className="flex items-start justify-between gap-2 px-4 py-2.5 bg-gradient-to-r from-teal-600 to-cyan-600 text-white shrink-0">
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">{title}</div>
              {subtitle && <div className="text-[11px] text-teal-100 truncate">{subtitle}</div>}
            </div>
            <button type="button" onClick={requestClose} className="text-white/80 hover:text-white shrink-0" title="닫기 (ESC)"><X className="w-4 h-4" /></button>
          </div>
          <div className="overflow-y-auto flex-1">{typeof children === 'function' ? children(leave) : children}</div>
          {footer && <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 shrink-0">{footer(requestClose)}</div>}
        </div>
      </ModalBackdrop>
      <UnsavedChangesDialog
        open={!!asking}
        message={dirtyMessage}
        onSave={() => { const { go } = asking; setAsking(null); onSaveDirty?.(go); }}
        onDiscard={() => asking.go()}
        onKeepEditing={() => setAsking(null)}
      />
    </>
  );
};

export const Problem = ({ text }) => (text ? (
  <div className="mx-3 mb-3 px-2.5 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">{text}</div>
) : null);

export const FooterButtons = ({ onCancel, children }) => (
  <div className="flex items-center justify-end gap-2">
    <button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100">취소</button>
    {children}
  </div>
);
export const primaryBtn = 'flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50';
