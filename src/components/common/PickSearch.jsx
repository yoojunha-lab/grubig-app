import React, { useState } from 'react';
import { Search, X } from 'lucide-react';

// ============================================================
// 고르는 창의 찾기 칸 (공용 — quote/FabricPickerModal · PickTableModal, 2026-12-30)
//  글자를 적는 동안에는 표가 그대로 — Enter · [찾기]를 눌러야 찾음 (대표님 결정 2026-12-30, docs/ui-guide.md §5-F)
// props: onSearch(찾을 글자 — 지우면 '') · placeholder · label(무엇을 찾는지) · defaultText(처음 글자 — 다녀온 뒤에도 찾던 그대로)
// ============================================================
export const PickSearch = ({ onSearch, placeholder, label, defaultText = '', className = '' }) => {
  const [draft, setDraft] = useState(defaultText);   // 적는 중인 글자
  const [sent, setSent] = useState(defaultText);     // 찾은 글자
  const search = (text) => { setDraft(text); setSent(text.trim()); onSearch(text.trim()); };
  return (
    <form className={`flex items-center gap-1.5 ${className}`} onSubmit={e => { e.preventDefault(); search(draft); }}>
      <div className="relative flex-1 min-w-0">
        <input type="text" value={draft} onChange={e => setDraft(e.target.value)} autoFocus placeholder={placeholder} aria-label={label} enterKeyHint="search" spellCheck={false}
          className="w-full h-8 pl-7 pr-7 border border-slate-200 rounded-md outline-none text-xs bg-white focus:ring-2 focus:ring-indigo-500 placeholder-slate-400" />
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
        {(draft || sent) && (
          <button type="button" onClick={() => search('')} aria-label="찾기 지우기" title="지우고 전체 보기" className="absolute right-1 top-1 p-1 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
        )}
      </div>
      <button type="submit" title="글자를 적고 Enter를 눌러도 돼요" className="h-8 px-3 rounded-md text-xs font-bold bg-slate-800 text-white hover:bg-slate-900 whitespace-nowrap">찾기</button>
    </form>
  );
};
