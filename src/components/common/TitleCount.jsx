import React from 'react';

// ============================================================
// 화면 제목 옆 개수 (공용 — 2026-12-30) — '10건' · 찾거나 거르는 중이면 '10건 중 3건'
//  예전엔 '10' · '3/10' · '(1)' 로 화면마다 달랐고 무엇을 센 숫자인지 안 보였음
//  · unit: 의뢰 · 상담 · 견적 · PI · L/D 는 '건' / 원단 · 원사 · 컬렉션은 '개' · shown: 거르는 중일 때만 (안 거르면 비움)
// ============================================================
export const TitleCount = ({ total, shown = null, unit, className = 'text-xs' }) => (
  <span className={`font-bold text-slate-500 whitespace-nowrap ${className}`}>
    {total}{unit}{shown !== null && <> 중 <b className="font-extrabold text-indigo-700">{shown}{unit}</b></>}
  </span>
);
