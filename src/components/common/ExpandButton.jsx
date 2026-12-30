import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/** 줄 앞 ▸ (펼치기) · ▾ (접기) — 고객 상담 · 견적서 공용. name: 무슨 줄인지(화면 읽기용) · hint: 펼치면 무엇이 보이는지 */
export const ExpandButton = ({ open, name = '', hint = '펼치기', onClick }) => (
  <button type="button" onClick={onClick} aria-expanded={open} aria-label={`${name} ${open ? '접기' : '펼치기'}`} title={open ? '접기' : hint}
    className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 align-middle">
    {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
  </button>
);
