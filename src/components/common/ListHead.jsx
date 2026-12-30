import React from 'react';
import { FilterX, Search } from 'lucide-react';

// ============================================================
// 목록 화면 제목 줄의 [지우기] · 찾기 칸, 목록이 비었을 때 안내 (공용 — 2026-12-30)
//  고객 상담 · 견적서 · 개발/설계 현황 · 원단 관리 · 원사 라이브러리가 같은 모양을 따로 그리던 것을 한곳으로
//  거르는 칸은 FilterSelect · filterCls, 흰 단추는 LIST_BTN (counsel/counselTableStyle)
// ============================================================

/** [지우기] — 찾거나 거르는 중일 때만 보여 줌 (부르는 쪽에서) */
export const ClearFilters = ({ onClick, title = '찾기 · 거르기 지우기' }) => (
  <button type="button" onClick={onClick} title={title} className="h-8 px-2 rounded-md text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1 whitespace-nowrap">
    <FilterX className="w-3.5 h-3.5" /> 지우기
  </button>
);

/** 찾기 칸 — 적는 대로 바로 찾음 (고르는 창은 Enter 로 찾는 PickSearch) · label: 무엇을 찾는지 · className: 폭 */
export const ListSearch = ({ value, onChange, placeholder, label, title, className = 'flex-1 md:max-w-[280px]' }) => (
  <span className={`relative ${className}`}>
    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
    <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} title={title}
      className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
  </span>
);

/** 목록이 비었을 때 — what: '원단이' (찾는 원단이 없어요) · blank: 하나도 없을 때 글자 · hint: 그때 무엇을 누르면 되는지 */
export const ListEmpty = ({ icon: Icon, filtered, what, blank, hint, onClear }) => (
  <div className="bg-white rounded-lg border border-slate-200 py-12 text-center text-slate-500">
    <Icon className="w-9 h-9 mx-auto mb-2 text-slate-300" />
    <p className="text-sm font-bold">{filtered ? `찾는 ${what} 없어요` : blank}</p>
    {filtered
      ? <button type="button" onClick={onClear} className="mt-2 h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50">찾기 · 거르기 지우기</button>
      : <p className="text-xs mt-1">{hint}</p>}
  </div>
);
