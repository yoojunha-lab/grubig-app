import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';

// ============================================================
// 팝업 창 틀 (공용 — 2026-12-30) — 제목 줄(그림 · 제목 · 덧붙이는 말 · ×) / [찾기 줄] / 내용 / 맨 아래 버튼 줄
//  예전엔 창마다 틀을 따로 그려서 제목 크기 · × 자리 · [저장] 자리가 제각각이었음 → 새 창은 이 틀로
//  · 제목 줄과 버튼 줄은 늘 보임 — 내용이 길면 가운데만 위아래로 움직임 ([저장]을 찾아 내려가지 않게)
//  · 버튼 모양은 modalStyle.js (진한 버튼은 하나) · 고친 채 닫으면 묻기는 hooks/useGuardedModal
//  · 줄을 골라서 끝나는 창은 PickTableModal (이 틀을 씀)
// props: title · icon · sub(제목 아래 한 줄) · bar(제목 줄 아래 안 움직이는 줄 — 찾기) · footer(버튼 줄)
//        onClose: × · 바깥 누르기 · Esc 모두 같은 닫기 · z: 겹치는 순서 — 창 안에서 여는 창은 같거나 크게 (ModalBackdrop 설명)
//        width · tall(표 창 — 찾아도 창 높이가 안 바뀌게) · bodyClass · bodyRef(내용 칸 — 페이지를 넘기면 맨 위로)
// ============================================================
export const ModalFrame = ({ title, icon: Icon, sub, bar, onClose, footer, width = 'max-w-lg', z = 'z-[9999]', tall = false, bodyClass = 'p-4 sm:p-5 space-y-4', bodyRef, children }) => {
  const panelRef = useRef(null);
  //  열리면 커서를 창 안으로 — 뒤에 깔린 버튼이 Enter · 스페이스로 또 눌리지 않게 (첫 칸에 이미 커서가 있으면 그대로)
  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  }, []);
  return (
    <ModalBackdrop className={`fixed inset-0 ${z} bg-black/50 flex items-center justify-center p-2 sm:p-4`} onClose={onClose}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        className={`bg-white rounded-2xl w-full ${width} ${tall ? 'h-[min(90vh,800px)]' : 'max-h-[94vh]'} shadow-2xl flex flex-col outline-none`}>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              {Icon && <Icon className="w-5 h-5 text-indigo-600 shrink-0" />}
              <span className="truncate" title={title}>{title}</span>
            </h3>
            {sub && <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" title="닫기" className="text-slate-400 hover:text-slate-600 shrink-0"><X className="w-6 h-6" /></button>
        </div>
        {bar && <div className="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-200 shrink-0">{bar}</div>}
        <div ref={bodyRef} className={`flex-1 min-h-0 overflow-y-auto ${bodyClass}`}>{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 shrink-0 bg-slate-50 rounded-b-2xl">{footer}</div>}
      </div>
    </ModalBackdrop>
  );
};
