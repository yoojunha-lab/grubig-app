import React from 'react';
import { Wand2 } from 'lucide-react';

// ============================================================
// 시험 의뢰서 창 공용 부품 (TestRequestModal · BuyerFormSections — 2026-11-30)
// ============================================================

export const INPUT = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
export const LABEL = 'block text-[11px] font-bold text-slate-500 mb-0.5';

export const Chip = ({ on, onClick, children, title }) => (
  <button type="button" onClick={onClick} title={title}
    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold break-keep transition-colors ${on ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-teal-400'}`}>
    {children}
  </button>
);

/** [섬유 혼용률로 채우기 → …] — 아이템 섬유 혼용률이 지금 칸과 다를 때만 (KOTITI 조성섬유 · 바이어 양식 제시 혼용율) */
export const BlendFillButton = ({ blend, value, onFill }) => (blend && blend !== value ? (
  <button type="button" onClick={() => onFill(blend)} className="mt-1 text-[11px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1.5 py-0.5 hover:bg-violet-100 inline-flex items-center gap-1 text-left">
    <Wand2 className="w-3 h-3 shrink-0" /> 섬유 혼용률로 채우기 → {blend}
  </button>
) : null);

/** 조건 한 줄 — 이름 | 고르는 단추들 (휴대폰에서 다음 줄로 넘어가도 단추끼리 줄이 맞음) */
export const ChoiceRow = ({ label, children }) => (
  <div className="flex items-start gap-1">
    <span className="w-20 shrink-0 font-bold text-slate-500 leading-6">{label}</span>
    <div className="flex flex-wrap items-center gap-1 min-w-0">{children}</div>
  </div>
);

export const Section = ({ title, children, right = null, className = '' }) => (
  <section className={`bg-white border border-slate-200 rounded-xl p-3 ${className}`}>
    <div className="flex flex-wrap items-center gap-2 mb-2">
      <h4 className="text-xs font-extrabold text-slate-700">{title}</h4>
      {right && <div className="ml-auto">{right}</div>}
    </div>
    {children}
  </section>
);
