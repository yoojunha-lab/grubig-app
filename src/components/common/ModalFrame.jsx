import React from 'react';
import { X } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';

// ============================================================
// 팝업 창 틀 (공용 — 2026-12-30) — 제목 줄(그림 · 제목 · 덧붙이는 말 · ×) / 내용 / 맨 아래 버튼 줄
//  예전엔 창마다 틀을 따로 그려서 제목 크기 · × 자리 · [저장] 자리가 제각각이었음 → 새 창은 이 틀로
//  · 제목 줄과 버튼 줄은 늘 보임 — 내용이 길면 가운데만 위아래로 움직임 ([저장]을 찾아 내려가지 않게)
//  · 버튼 모양은 modalStyle.js (진한 버튼은 하나) · 고친 채 닫으면 묻기는 hooks/useGuardedModal
//  · z: 겹치는 순서 — 창 안에서 여는 창은 같거나 크게 (ModalBackdrop 설명)
//  · onClose: × · 바깥 누르기 · Esc 모두 같은 닫기
// ============================================================
export const ModalFrame = ({ title, icon: Icon, sub, onClose, footer, width = 'max-w-lg', z = 'z-[9999]', bodyClass = 'p-4 sm:p-5 space-y-4', children }) => (
  <ModalBackdrop className={`fixed inset-0 ${z} bg-black/50 flex items-center justify-center p-2 sm:p-4`} onClose={onClose}>
    <div role="dialog" aria-modal="true" aria-label={title} className={`bg-white rounded-2xl w-full ${width} max-h-[94vh] shadow-2xl flex flex-col`}>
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
      <div className={`flex-1 min-h-0 overflow-y-auto ${bodyClass}`}>{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 shrink-0 bg-slate-50 rounded-b-2xl">{footer}</div>}
    </div>
  </ModalBackdrop>
);
