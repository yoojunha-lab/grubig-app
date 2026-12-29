import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { clampPage, pageCountOf, pageNumbers } from '../../utils/paging';

// ============================================================
// 페이지 버튼 '‹ 1 2 3 ›' (공용 — 대표님 요청 2026-12-30: 상담 목록 30개 · 원단 추가 창 20개)
//  한 페이지에 다 들어가면 아무것도 안 보임. 많으면 '1 … 8 9 10 … 20'. 계산은 utils/paging
// props: page(1부터) · total(모두 몇 개) · size(한 페이지 개수) · onPage(페이지) · slots(번호 자리 수 — 좁은 칸은 5) · label(무슨 목록인지)
// ============================================================

const BTN = 'h-7 min-w-[28px] px-1 rounded-md flex items-center justify-center text-xs font-mono font-bold transition-colors';

export const Pager = ({ page, total, size, onPage, slots = 7, label = '목록', className = '' }) => {
  const pages = pageCountOf(total, size);
  if (pages <= 1) return null;
  const now = clampPage(page, total, size);
  const arrow = (to, text, Icon) => (
    <button type="button" onClick={() => onPage(to)} disabled={to < 1 || to > pages} aria-label={text} title={text}
      className={`${BTN} text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent`}><Icon className="w-4 h-4" /></button>
  );
  return (
    <nav aria-label={`${label} 페이지`} className={`flex items-center justify-center gap-0.5 ${className}`}>
      {arrow(now - 1, '이전 페이지', ChevronLeft)}
      {pageNumbers(now, pages, slots).map((n, i) => (n === null
        ? <span key={`gap${i}`} className="min-w-[28px] text-center text-xs text-slate-400" aria-hidden="true">…</span>
        : (
          <button key={n} type="button" onClick={() => onPage(n)} aria-label={`${n}페이지`} aria-current={n === now ? 'page' : undefined}
            className={`${BTN} ${n === now ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{n}</button>
        )))}
      {arrow(now + 1, '다음 페이지', ChevronRight)}
    </nav>
  );
};
