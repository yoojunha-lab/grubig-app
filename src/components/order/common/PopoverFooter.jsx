import React from 'react';

// ============================================================
// 생산 현황 입력 창 아래 줄 — 왼쪽 안내 글자 + [취소] [저장] (2026-12-20 검토 R1)
//  출고 · 생지 출고 · 컨펌 · pp · 스와치 창이 같은 모양 (예전엔 창마다 복사본)
// props: status(왼쪽 글자 — 없으면 버튼만 오른쪽), onCancel, onSave, saving, disabled(저장 못 함 — 잘못 넣은 칸)
// ============================================================
export const PopoverFooter = ({ status = null, onCancel, onSave, saving = false, disabled = false }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-[10px] text-slate-500 min-w-0">{status}</span>
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
      >
        취소
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={saving || disabled}
        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-[11px] font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {saving ? '저장 중…' : '저장'}
      </button>
    </div>
  </div>
);

export default PopoverFooter;
