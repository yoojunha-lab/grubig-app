import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Trash2, Star } from 'lucide-react';
import { MarketBadge, FavoriteStar, SwatchCell, QuoteCell, CountPill } from './CounselParts';
import { COUNSEL_COLS, COUNSEL_TABLE_CLS, CT } from './counselTableStyle';
import { formatMonthDay } from '../../utils/helpers';
import { formatQuotePrice, isKgQuote } from '../../utils/quoteModel';
import { fabricView, swatchStatus, quoteStatus, hasLegacyQuote } from '../../utils/counselModel';
import { buildEtcQuote, etcPriceCells } from '../../utils/etcQuoteModel';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 목록 (2026-12-29 대표님 'EZ-TEX처럼 한 줄로 컴팩트하게')
//  PC: 상담 하나 = 한 줄. 앞의 ▸를 누르면 그 자리에서 펼쳐짐 (상담 원단 · 스와치 · 견적 단가 · 비고 전체) — 줄을 누르면 상세
//  휴대폰: 카드
//  칸 폭 · 글자 모양은 counselTableStyle
// ============================================================

const Empty = () => <span className="text-slate-400">—</span>;

const ExpandRow = ({ label, children }) => (
  <div className="flex gap-2 text-[11px] leading-relaxed">
    <span className="w-16 shrink-0 font-extrabold text-slate-500">{label}</span>
    <div className="min-w-0 flex-1 text-slate-700">{children}</div>
  </div>
);

const ArticleList = ({ rows, fabricMap }) => {
  const views = (rows || []).map(r => fabricView(r, fabricMap));
  if (!views.length) return <Empty />;
  return (
    <span className="flex flex-wrap gap-x-2.5 gap-y-0.5">
      {views.map((v, i) => (
        <span key={`${v.article}_${i}`} title={v.itemName || undefined} className="whitespace-nowrap">
          <b className="font-mono text-slate-800">{v.article || '-'}</b>
          {v.missing && <span className="ml-1 text-[10px] font-bold text-red-500">원단 없음</span>}
        </span>
      ))}
    </span>
  );
};

// 견적 줄 — Article · 기본 단가 (견적서에 나가는 판매가. KG 견적은 kg당 단가)
const QuoteLines = ({ c }) => {
  const quote = buildEtcQuote(c);
  const lines = c.etcQuote.items;
  if (!lines.length) return hasLegacyQuote(c) ? <span className="text-slate-500">예전 견적 — 상담을 열면 보여요</span> : <Empty />;
  const unit = isKgQuote(quote) ? '/kg' : '';
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5">
      {lines.map((line, i) => {
        const item = quote.items[i];
        const price = etcPriceCells(item, quote, line)[0]?.price;
        return (
          <span key={line.id} className="whitespace-nowrap" title={item.itemName || undefined}>
            <b className="font-mono text-slate-800">{item.article || '(이름 없음)'}</b>{' '}
            <span className="font-mono font-bold text-emerald-800">{formatQuotePrice(price, quote.currency)}{unit}</span>
          </span>
        );
      })}
      {!unit && <span className="text-[10px] text-slate-500">기본 단가 · 견적일 {formatMonthDay(quote.date)}</span>}
    </span>
  );
};

/** 펼친 내용 — 보기만 (고치기는 줄을 눌러 상세에서) */
const CounselExpand = ({ c, fabricMap }) => (
  <div className="py-1.5 pl-9 pr-3 space-y-0.5">
    <ExpandRow label="상담 원단"><ArticleList rows={c.fabrics} fabricMap={fabricMap} /></ExpandRow>
    <ExpandRow label="스와치"><ArticleList rows={c.swatch.fabrics} fabricMap={fabricMap} /></ExpandRow>
    <ExpandRow label="견적"><QuoteLines c={c} /></ExpandRow>
    {c.note && <ExpandRow label="비고"><span className="whitespace-pre-line">{c.note}</span></ExpandRow>}
  </div>
);

export const CounselTable = ({ items, fabricMap, isFav, onToggleFavorite, onOpen, onDuplicate, onDelete }) => {
  const [openIds, setOpenIds] = useState(() => new Set());
  const toggle = (id) => setOpenIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <div className="overflow-x-auto">
      <table className={COUNSEL_TABLE_CLS}>
        <thead>
          <tr className={CT.headRow}>
            {COUNSEL_COLS.map(col => <th key={col.key} className={`${CT.th} ${col.cls}`}>{col.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, c }) => {
            const open = openIds.has(id);
            const note = c.note.replace(/\s+/g, ' ').trim();
            return (
              <React.Fragment key={id}>
                <tr onClick={() => onOpen(id)} className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`}>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}>
                    <button type="button" onClick={() => toggle(id)} aria-expanded={open} aria-label={`${c.counselNo} ${open ? '접기' : '펼치기'}`} title={open ? '접기' : '원단 · 스와치 · 견적 · 비고 펼치기'}
                      className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 align-middle">
                      {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                  </td>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}><FavoriteStar on={isFav(c)} onClick={() => onToggleFavorite(id)} size="w-3.5 h-3.5" /></td>
                  <td className={CT.td}><span className={CT.no}>{c.counselNo || '-'}</span></td>
                  <td className={CT.td}><span className={CT.mono}>{c.counselDate}</span></td>
                  <td className={CT.td}><div className={`${CT.main} uppercase`} title={c.buyerName}>{c.buyerName || <Empty />}</div></td>
                  <td className={CT.td}><div className={CT.text} title={c.brand}>{c.brand}</div></td>
                  <td className={CT.td}><div className={CT.text} title={c.contact}>{c.contact}</div></td>
                  <td className={CT.td}><MarketBadge market={c.marketType} plain /></td>
                  <td className={CT.td}><div className={CT.text} title={c.counselor}>{c.counselor || <Empty />}</div></td>
                  <td className={`${CT.td} text-center`}>{c.fabrics.length ? <CountPill n={c.fabrics.length} /> : <Empty />}</td>
                  <td className={CT.td}><SwatchCell c={c} /></td>
                  <td className={CT.td}><QuoteCell c={c} /></td>
                  <td className={CT.td}><div className={CT.text} title={c.note}>{note}</div></td>
                  <td className="p-0" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-center">
                      <button type="button" onClick={() => onDuplicate(id)} title="복제 — 같은 원단으로 다른 고객사 상담" className={`${CT.icon} hover:text-indigo-600 hover:bg-indigo-50`}><Copy className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => onDelete(id)} title="삭제" className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
                {open && (
                  <tr className={CT.open}>
                    <td colSpan={COUNSEL_COLS.length} className="p-0"><CounselExpand c={c} fabricMap={fabricMap} /></td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

/** 휴대폰 목록 — 상담 하나 = 카드 하나 */
export const CounselCards = ({ items, isFav, onOpen }) => (
  <div className="divide-y divide-slate-100">
    {items.map(({ id, c }) => {
      const sw = swatchStatus(c);
      const qt = quoteStatus(c);
      return (
        <button key={id} type="button" onClick={() => onOpen(id)} className="w-full text-left px-3 py-2 hover:bg-indigo-50/50">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-800 truncate uppercase min-w-0">{c.buyerName || '(고객사 없음)'}</span>
            {isFav(c) && <Star className="w-3 h-3 text-amber-500 shrink-0" fill="currentColor" />}
            <span className="ml-auto text-xs font-mono font-bold text-slate-500 shrink-0">{c.counselNo}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[11px] text-slate-500">
            <MarketBadge market={c.marketType} plain />
            {[c.brand, c.contact].filter(Boolean).map((t, i) => <span key={i} className="truncate">{t}</span>)}
            {c.fabrics.length > 0 && <span>원단 <b className="font-mono text-slate-700">{c.fabrics.length}</b></span>}
            {sw === 'waiting' && <span className="font-extrabold text-amber-600">스와치 미발송</span>}
            {sw === 'sent' && <span className="font-bold">스와치 보냄</span>}
            {qt === 'waiting' && <span className="font-extrabold text-amber-600">견적 미완료</span>}
            {qt === 'done' && <span className="font-bold">견적 완료</span>}
          </div>
        </button>
      );
    })}
  </div>
);
