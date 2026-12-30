import React from 'react';

/** ▸ 펼친 칸의 한 줄 — '이름 | 내용' (고객 상담 · 개발/설계 현황 · 원사 라이브러리 공용 — 버튼은 ExpandButton · 어느 줄이 펼쳐졌는지는 hooks/useOpenRows) */
export const ExpandRow = ({ label, children }) => (
  <div className="flex gap-2 text-[11px] leading-relaxed">
    <span className="w-16 shrink-0 font-extrabold text-slate-500">{label}</span>
    <div className="min-w-0 flex-1 text-slate-700">{children}</div>
  </div>
);
