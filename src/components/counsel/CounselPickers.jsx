import React, { useMemo, useState } from 'react';
import { X, Search, Boxes, FileText, Check } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { formatMonthDay } from '../../utils/helpers';
import { fabricsOfCollection } from '../../utils/counselModel';
import { MarketBadge } from './CounselParts';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 고르는 창 2개 (2026-12-13)
//  · CollectionPickModal: 영업 ▾ 컬렉션 관리의 컬렉션 하나를 골라 그 아티클을 한 번에 담기
//    (EZ-TEX에서 'F/W 북 발송' · 'Full Collection 발송'처럼 30개씩 담던 것)
//  · QuotePickModal: GRP 견적서를 상담에 연결 (같은 고객사 견적서 먼저)
//  고르기만 하는 창이라 '저장할까요?'는 없음 (누르면 바로 담고 닫힘)
// ============================================================

const shellCls = 'bg-white rounded-2xl w-full max-w-xl shadow-2xl flex flex-col max-h-[80vh]';

const Header = ({ icon: Icon, title, hint, onClose }) => (
  <div className="p-4 border-b border-slate-200 flex items-start justify-between shrink-0">
    <div>
      <h3 className="text-base font-bold text-slate-800 flex items-center gap-2"><Icon className="w-5 h-5 text-indigo-600" /> {title}</h3>
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
    <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
  </div>
);

const SearchBox = ({ value, onChange, placeholder }) => (
  <div className="p-3 border-b border-slate-100 shrink-0">
    <div className="relative">
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
      <input autoFocus value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none" />
    </div>
  </div>
);

/** 컬렉션에서 담기 — onPick(fabrics, collection) */
export const CollectionPickModal = ({ collections = [], fabricMap, targetLabel = '', onPick, onClose }) => {
  const [term, setTerm] = useState('');
  const list = useMemo(() => {
    const t = term.trim().toUpperCase();
    return [...(collections || [])]
      .map(col => ({ col, fabrics: fabricsOfCollection(col, fabricMap) }))
      .filter(({ col }) => !t || [col.name, col.type, col.date].filter(Boolean).join(' ').toUpperCase().includes(t))
      .sort((a, b) => String(b.col.date || '').localeCompare(String(a.col.date || '')) || String(a.col.name || '').localeCompare(String(b.col.name || '')));
  }, [collections, fabricMap, term]);

  return (
    <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4" onClose={onClose}>
      <div className={shellCls}>
        <Header icon={Boxes} title="컬렉션에서 담기" onClose={onClose}
          hint={`컬렉션을 고르면 그 아티클을 ${targetLabel || '이 칸'}에 한 번에 담아요. 이미 담긴 원단은 빼고 담아요.`} />
        <SearchBox value={term} onChange={setTerm} placeholder="컬렉션 이름 · 분류 검색" />
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {list.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-400">
              {(collections || []).length === 0 ? '아직 컬렉션이 없어요. 영업 ▾ 컬렉션 관리에서 만들 수 있어요.' : '찾는 컬렉션이 없어요.'}
            </div>
          )}
          {list.map(({ col, fabrics }) => (
            <button key={col.id} type="button" disabled={fabrics.length === 0} onClick={() => onPick(fabrics, col)}
              className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-50 disabled:cursor-not-allowed">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 truncate">{col.name || '(이름 없음)'}</span>
                <span className="text-[11px] font-mono font-bold text-indigo-600 shrink-0">{fabrics.length}개</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {[col.type, col.date].filter(Boolean).join(' · ') || '—'}
                {fabrics.length < (col.items || []).length && <span className="ml-1 text-amber-600">(지워진 원단 {(col.items || []).length - fabrics.length}개는 빼고)</span>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </ModalBackdrop>
  );
};

/** 견적서 연결 — onPick(quote). linkedIds: 이미 연결한 견적서 id */
export const QuotePickModal = ({ quotes = [], buyerName = '', linkedIds = [], onPick, onClose }) => {
  const [term, setTerm] = useState('');
  const buyerKey = String(buyerName || '').trim().toUpperCase();
  const linked = useMemo(() => new Set((linkedIds || []).map(String)), [linkedIds]);
  const list = useMemo(() => {
    const t = term.trim().toUpperCase();
    return [...(quotes || [])]
      .filter(q => !t || [q.buyerName, q.date, q.authorName, q.attention].filter(Boolean).join(' ').toUpperCase().includes(t))
      .map(q => ({ q, same: !!buyerKey && String(q.buyerName || '').trim().toUpperCase() === buyerKey }))
      .sort((a, b) => Number(b.same) - Number(a.same) || String(b.q.date || '').localeCompare(String(a.q.date || '')));
  }, [quotes, term, buyerKey]);

  return (
    <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4" onClose={onClose}>
      <div className={shellCls}>
        <Header icon={FileText} title="견적서 연결" onClose={onClose}
          hint="영업 ▾ 견적서에 저장한 견적서를 이 상담에 연결해요. 같은 고객사 견적서가 위에 나와요." />
        <SearchBox value={term} onChange={setTerm} placeholder="고객사 · 견적일 · 작성자 검색" />
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {list.length === 0 && <div className="py-12 text-center text-sm text-slate-400">{(quotes || []).length === 0 ? '저장한 견적서가 없어요.' : '찾는 견적서가 없어요.'}</div>}
          {list.map(({ q, same }) => {
            const isLinked = linked.has(String(q.id));
            const count = (q.items || []).length + (q.customItems || []).length;
            return (
              <button key={q.id} type="button" disabled={isLinked} onClick={() => onPick(q)}
                className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 disabled:bg-slate-50 disabled:cursor-not-allowed">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 uppercase truncate">{q.buyerName || '(고객사 없음)'}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    {same && <span className="text-[10px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-px rounded">같은 고객사</span>}
                    {isLinked && <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-px rounded flex items-center gap-0.5"><Check className="w-3 h-3" />연결됨</span>}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono">{q.date || '날짜 없음'}</span>
                  <MarketBadge market={q.marketType} />
                  <span>품목 {count}개</span>
                  {q.authorName && <span>· {q.authorName}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </ModalBackdrop>
  );
};

/** 연결한 견적서 한 줄 글자 (작성 화면 견적 칸) */
export const quoteLineText = (q) => [formatMonthDay(q?.date), String(q?.buyerName || '').toUpperCase()].filter(Boolean).join(' · ');
