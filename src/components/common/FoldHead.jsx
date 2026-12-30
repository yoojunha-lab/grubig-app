import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * 접는 칸 머리 — 누르면 펼치기 · 접기 (대표님 요청 2026-12-13 — 긴 칸은 눌러야 보이게)
 *  개발/설계 현황 '칸 접기'와 같은 모양 (▸ 접힘 / ▾ 펼침). 접혀 있으면 summary(요약 한 줄)가 보임
 *  인쇄에는 안 나옴 — 인쇄는 늘 펼친 내용 (칸 내용은 'hidden print:block'으로 감춤)
 *  기억은 hooks/useFoldPref
 *
 * @param {boolean} open
 * @param {() => void} onToggle
 * @param {React.ReactNode} title     칸 이름
 * @param {React.ReactNode} summary   접혔을 때 보이는 요약
 * @param {React.ReactNode} right     펼쳤을 때 오른쪽 끝 (안내 글 등)
 * @param {string} titleCls           칸 이름 글자 모양
 */
export const FoldHead = ({ open, onToggle, title, summary, right, className = '', titleCls = 'text-sm font-extrabold text-slate-700' }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-expanded={open}
    title={open ? '눌러서 접기' : '눌러서 펼치기'}
    className={`w-full flex items-center gap-x-2 gap-y-0.5 text-left flex-wrap print:hidden group/fold ${className}`}
  >
    {open
      ? <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      : <ChevronRight className="w-4 h-4 text-slate-500 shrink-0 group-hover/fold:text-blue-600" />}
    <span className={titleCls}>{title}</span>
    {!open && summary}
    {!open && <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap shrink-0 group-hover/fold:text-blue-600">눌러서 펼치기</span>}
    {open && right && <span className="ml-auto">{right}</span>}
  </button>
);
