import React from 'react';
import { filterCls } from '../counsel/counselTableStyle';

// ============================================================
// 목록 위 거르기 칸 (공용 — 개발/설계 현황 · 원단 관리 · 원사 라이브러리, 2026-12-30)
//  고르면 남색 (무엇으로 걸렀는지 한눈에). '' = 전체
//  고른 값이 목록에서 사라져도(이름을 바꿈 · 지움) 칸에 'OO (0)'으로 그대로 보임
//   — 예전엔 칸은 '전체'로 보이는데 목록은 걸린 채라 풀 수가 없었음
// props: value · onChange(값) · all('편직처 전체') · options(['A'] 또는 [{ value, label }]) · label(무엇을 거르는지) · title
// ============================================================
export const FilterSelect = ({ value, onChange, all, options = [], label, title, className = '' }) => {
  const list = options.map(o => (typeof o === 'object' ? o : { value: o, label: o }));
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={`${filterCls(!!value)} ${className}`} aria-label={`${label} 거르기`} title={title || `${label} 거르기`}>
      <option value="">{all}</option>
      {list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      {value && !list.some(o => o.value === value) && <option value={value}>{value} (0)</option>}
    </select>
  );
};
