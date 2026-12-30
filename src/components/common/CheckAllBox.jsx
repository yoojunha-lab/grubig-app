import React from 'react';

/** 표 머리의 '모두 고르기' 체크칸 — 일부만 골랐으면 가운데 줄(–). 고객 상담 원단 표 · 견적서 기준 / 별도 견적 공용 */
export const CheckAllBox = ({ all, some, onChange, title = '모두 고르기', accent = 'accent-indigo-600' }) => (
  <label className="flex items-center justify-center py-1 cursor-pointer" title={title}>
    <input type="checkbox" checked={all} onChange={onChange} aria-label="모두 고르기"
      ref={el => { if (el) el.indeterminate = some && !all; }} className={`w-3.5 h-3.5 ${accent} cursor-pointer`} />
  </label>
);
