import React, { useEffect, useRef, useState } from 'react';
import { Save, LogOut, X } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';

// ============================================================
// '변경사항이 있습니다' 확인창 — 저장하고 나가기 / 저장 안 함 / 계속 편집 (원단 편집·견적서와 같은 모양)
//  · 다른 팝업 위에 뜨도록 z-[10010] (메인 디테일 작성 창 z-[9999] 위, 알림 z-[10050] 아래)
//  · 배경을 누르거나 Esc 면 '계속 편집' · 뜨면 [저장하고 나가기]에 커서 (Enter = 저장), 닫히면 적던 칸으로 되돌림 (2026-12-30)
//  · data-unsaved-ask: 이 창 안을 눌렀는지 · 커서가 이 창 안인지 알아보는 표시 (PopoverShell — 키보드 · 바깥 클릭 막기)
//  · busy: 저장하는 중 (파일을 올리느라 몇 초 걸릴 때 — 고객 상담) — [저장하고 나가기]만 잠금
// ============================================================
//  적던 칸 — 마우스로 [닫기]를 눌러서 뜬 거면 되돌릴 곳 없음 (:focus-visible 은 글자 칸 · 키보드로 간 단추만)
const typingSpot = () => {
  const el = document.activeElement;
  return el && el !== document.body && el.matches(':focus-visible') ? el : null;
};

const AskDialog = ({ message, onSave, onDiscard, onKeepEditing, busy }) => {
  const saveRef = useRef(null);
  const [before] = useState(typingSpot);
  useEffect(() => {
    saveRef.current?.focus({ preventScroll: true });
    return () => {
      //  닫힌 뒤 커서가 갈 곳이 없을 때만 — 다른 칸을 이미 골랐으면 그대로
      setTimeout(() => {
        const now = document.activeElement;
        if ((!now || now === document.body) && before?.isConnected) before.focus({ preventScroll: true });
      }, 0);
    };
  }, [before]);
  return (
    <ModalBackdrop data-unsaved-ask="" className="fixed inset-0 z-[10010] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={onKeepEditing}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-800 mb-1">변경사항이 있습니다</h3>
        <p className="text-sm text-slate-500 mb-5">{message || '저장하지 않은 변경사항이 있어요. 저장할까요?'}</p>
        <div className="flex flex-col gap-2">
          <button ref={saveRef} type="button" onClick={onSave} disabled={busy} className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait flex items-center justify-center gap-2">
            <Save className="w-4 h-4" /> {busy ? '저장하는 중…' : '저장하고 나가기'}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onDiscard} className="flex-1 bg-white border border-slate-300 text-slate-600 py-2.5 rounded-lg font-bold hover:bg-slate-50 flex items-center justify-center gap-1.5">
              <LogOut className="w-4 h-4" /> 저장 안 함
            </button>
            <button type="button" onClick={onKeepEditing} className="flex-1 bg-white border border-slate-300 text-slate-600 py-2.5 rounded-lg font-bold hover:bg-slate-50 flex items-center justify-center gap-1.5">
              <X className="w-4 h-4" /> 계속 편집
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
};

export const UnsavedChangesDialog = ({ open, busy = false, ...props }) => (open ? <AskDialog busy={busy} {...props} /> : null);
