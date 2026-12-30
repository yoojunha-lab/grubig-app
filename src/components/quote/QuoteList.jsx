import React from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { ExpandButton } from '../common/ExpandButton';
import { CountPill, MarketBadge } from '../counsel/CounselParts';
import { COUNSEL_GRID, CT, MINI_BTN, MINI_PLAIN } from '../counsel/counselTableStyle';
import { QUOTE_COLS, QUOTE_TABLE_CLS } from './quoteTableStyle';
import { QuoteExportMenu } from './QuoteExportMenu';
import { QuoteBadges, RunningGreigeBadge, SmallLotBadge } from './QuoteParts';
import { useOpenRows } from '../../hooks/useOpenRows';
import { useCurrentRowInView } from '../../hooks/useCurrentRowInView';
import { num } from '../../utils/helpers';
import { quoteRowCounts } from '../../utils/quoteDocModel';
import {
  calcCustomQuotePrice, calcQuotePrice, formatColorSplit, formatQuotePrice, formatUnitPrice, getShownTiers, isGreigeRunningItem, isMoqQuote, isSmallLotRow,
  itemTierCells, normalizeRunning, quoteMarket, quoteUnit, rowUnitQty, smallLotRowPricing, tierUnitLabel, toUnitBreak, toUnitMcq,
} from '../../utils/quoteModel';

// ============================================================
// 영업 ▾ 견적서 — 목록 (2026-12-30 고객 상담 목록과 같은 모양)
//  PC: 견적 하나 = 한 줄. 줄을 누르면 견적서가 열리고, 앞의 ▸를 누르면 그 자리에서 단가 표를 펼쳐 보기만 (보낸 그대로의 판매가)
//  견적서 왼쪽: 좁은 목록 QuoteSideList (지금 보는 견적은 파란 줄) · 휴대폰: 카드
//  칸 폭은 quoteTableStyle · 글자 모양은 counselTableStyle (CT)
// ============================================================

const Empty = () => <span className="text-slate-400">—</span>;
const EXPAND_HINT = '품목 · 단가 펼치기';
const nameOf = (q) => q.buyerName || '바이어 없는 견적';

/** 품목 수 — '⑥ 별도 2' */
const ItemCounts = ({ q }) => {
  const { std, custom } = quoteRowCounts(q);
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {std > 0 && <CountPill n={std} />}
      {custom > 0 && <span className="text-[11px] font-bold text-amber-700">별도 {custom}</span>}
      {!std && !custom && <Empty />}
    </span>
  );
};

const ExcludeNote = ({ visual, chem }) => {
  const text = [visual && '외관검사 제외', chem && '시험성적서 제외'].filter(Boolean).join(' · ');
  return text ? <span className="font-bold text-rose-600">{text}</span> : null;
};

const pTh = 'px-1.5 py-1 whitespace-nowrap';
const pTd = 'px-1.5 py-1 whitespace-nowrap';
const PREVIEW_TABLE = `w-full text-left border-collapse bg-white ${COUNSEL_GRID}`;

// 기준 견적 — 바이어 견적서에 나간 판매가 · 칸 이름 그대로 (calcQuotePrice = 기준원가 + 이익율 + 정액 · M 견적서는 M 단가 · 기본 단가 칸은 견적서처럼 'MOQ –')
const StdPreview = ({ q }) => {
  const tiers = getShownTiers(q);
  const moq = isMoqQuote(q);
  const unit = quoteUnit(q);
  return (
    <div className="border border-slate-200 overflow-x-auto">
      <table className={PREVIEW_TABLE}>
        <thead>
          <tr className={CT.headRow}>
            <th className={pTh}>ARTICLE</th><th className={pTh}>원단명</th>
            {moq && <th className={`${pTh} text-right`}>MOQ ({unit})</th>}
            <th className={`${pTh} text-right`}>MCQ ({unit})</th>
            {tiers.map(t => <th key={t.key} className={`${pTh} text-right`}>{tierUnitLabel(t, q)}</th>)}
          </tr>
        </thead>
        <tbody>
          {q.items.map((item, i) => (
            <tr key={i} className="border-b border-slate-100">
              <td className={`${pTd} font-mono font-extrabold text-xs text-slate-800 uppercase`}>{item.article || '-'}</td>
              <td className={`${pTd} text-[11px] text-slate-600`}><div className="max-w-[220px] truncate" title={item.itemName}>{item.itemName}</div></td>
              {moq && <td className={`${pTd} ${CT.mono} text-right`} title={isGreigeRunningItem(item) ? '생지 러닝 아이템 — MOQ 없음 · 수량 상관없이 2,000YD 단가' : undefined}>{isGreigeRunningItem(item) ? '없음' : item.moqYd ? num(toUnitBreak(item.moqYd, q)) : '—'}</td>}
              <td className={`${pTd} ${CT.mono} text-right`}>{num(toUnitMcq(item.mcqYd, q))}</td>
              {itemTierCells(item, tiers, q).map(c => (
                <td key={c.keys.join('_')} colSpan={c.span > 1 ? c.span : undefined} className={`${pTd} font-mono font-extrabold text-xs text-emerald-800 ${c.span > 1 ? 'text-center' : 'text-right'}`}>
                  {formatUnitPrice(calcQuotePrice(item, c.key, q, q.currency), q, q.currency)}
                  {c.anyQty && <span className="ml-1 text-[10px] font-sans font-bold text-teal-700">수량 무관</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// 별도 견적 — 흐린 줄은 바이어 견적서에 안 나감
const CustomPreview = ({ q }) => {
  const unit = quoteUnit(q);
  return (
    <div className="border border-slate-200 overflow-x-auto">
      <table className={PREVIEW_TABLE}>
        <thead>
          <tr className={CT.headRow}>
            <th className={pTh}>ARTICLE</th><th className={`${pTh} text-right`}>수량 ({unit})</th><th className={`${pTh} text-right`}>컬러</th><th className={`${pTh} text-right`}>판매가 / {unit}</th>
          </tr>
        </thead>
        <tbody>
          {q.customItems.map((row, i) => {
            const running = normalizeRunning(row.running);
            const small = isSmallLotRow(row);
            const lines = small ? smallLotRowPricing(row, q, q.currency)?.lines : null;   // 소량 견적 줄 — 컬러마다 단가
            return (
              <tr key={row.id || i} className={`border-b border-slate-100 ${row.show === false ? 'opacity-50' : ''}`} title={row.show === false ? '바이어 견적서에 안 나가는 줄' : undefined}>
                <td className={`${pTd} font-mono font-extrabold text-xs text-slate-800 uppercase`}>
                  {row.article || '-'}{running && <RunningGreigeBadge greigeQty={running.greigeQty} />}{small && <SmallLotBadge />}
                </td>
                <td className={`${pTd} ${CT.mono} text-right`}>{num(rowUnitQty(row, q))}{(running || small) && <span className="text-slate-500"> ({formatColorSplit(row, { quote: q })})</span>}</td>
                <td className={`${pTd} ${CT.mono} text-right`}>{num(row.colors)}</td>
                <td className={`${pTd} font-mono font-extrabold text-xs text-emerald-800 text-right`}>
                  {small ? (lines ? lines.map(l => formatQuotePrice(l.price, q.currency)).join(' · ') : '—') : formatUnitPrice(calcCustomQuotePrice(row, q, q.currency), q, q.currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// 2026년 6월 전 견적에만 있는 바이어 구분 (지금은 '거래 구분' — 브랜드 직거래 / 도매상)
const OLD_BUYER_TYPES = { converter: '컨버터', brand: '브랜드' };

/** 펼친 내용 — 보기만 (고치기는 줄을 눌러 견적서에서). narrow: 견적서 왼쪽 좁은 목록 (들여쓰기 줄임) */
const QuoteExpand = ({ q, narrow = false }) => {
  const { std, custom } = quoteRowCounts(q);
  const head = 'mb-0.5 flex flex-wrap items-center gap-x-2 text-[11px]';
  return (
    <div className={`py-2 pr-3 space-y-2 cursor-default ${narrow ? 'pl-2.5' : 'pl-9'}`}>
      <div className={narrow ? 'space-y-2' : 'flex flex-wrap items-start gap-x-4 gap-y-2'}>
        {std > 0 && (
          <div className="min-w-0 max-w-full">
            <div className={head}><b className="text-slate-600">기준 견적</b><ExcludeNote visual={q.excludeVisual === true} chem={q.excludeChem === true} /></div>
            <StdPreview q={q} />
          </div>
        )}
        {custom > 0 && (
          <div className="min-w-0 max-w-full">
            <div className={head}><b className="text-slate-600">별도 견적</b><ExcludeNote visual={q.customExcludeVisual === true} chem={q.customExcludeChem === true} /></div>
            <CustomPreview q={q} />
          </div>
        )}
      </div>
      <div className="text-[11px] text-slate-600 leading-relaxed">
        {q.exchangeRate ? <span className="mr-3">견적 환율 <b className="font-mono">₩{num(q.exchangeRate)}</b></span> : null}
        {q.buyerType && <span>바이어 구분 <b>{OLD_BUYER_TYPES[q.buyerType] || q.buyerType}</b></span>}
        {q.remarks && <div className="whitespace-pre-line break-words"><b className="text-slate-500">비고</b> {q.remarks}</div>}
      </div>
    </div>
  );
};

export const QuoteTable = ({ items, onOpen, onDuplicate, onDelete, onPdf, onExcel }) => {
  const { openIds, toggle } = useOpenRows();
  return (
    <div className="overflow-x-auto">
      <table className={QUOTE_TABLE_CLS}>
        <thead>
          <tr className={CT.headRow}>
            {QUOTE_COLS.map(col => <th key={col.key} className={`${CT.th} ${col.cls}`}>{col.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, q, raw }) => {
            const open = openIds.has(id);
            const note = String(q.remarks || '').replace(/\s+/g, ' ').trim();
            return (
              <React.Fragment key={id}>
                <tr onClick={() => onOpen(id)} className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`}>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}><ExpandButton open={open} name={nameOf(q)} hint={EXPAND_HINT} onClick={() => toggle(id)} /></td>
                  <td className={CT.td}><span className={CT.mono}>{q.date || <Empty />}</span></td>
                  <td className={CT.td}><div className={`${CT.main} uppercase`} title={q.buyerName}>{q.buyerName || <Empty />}</div></td>
                  <td className={CT.td}><div className={`${CT.text} uppercase`} title={q.attention}>{q.attention}</div></td>
                  <td className={CT.td}><div className="flex items-center gap-1 whitespace-nowrap"><MarketBadge market={quoteMarket(q)} plain /><QuoteBadges q={q} /></div></td>
                  <td className={CT.td}><ItemCounts q={q} /></td>
                  <td className={CT.td}><div className={CT.text} title={q.remarks || undefined}>{note}</div></td>
                  <td className={CT.td}><div className={CT.text} title={q.authorName}>{q.authorName || <Empty />}</div></td>
                  <td className="p-0" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-0.5">
                      <QuoteExportMenu quote={raw} onPdf={kind => onPdf(raw, kind)} onExcel={kind => onExcel(raw, kind)} className={`${MINI_BTN} ${MINI_PLAIN} !h-5 !px-1.5`} />
                      <button type="button" onClick={() => onDuplicate(id)} title="복제 — 이 견적으로 새 견적서" aria-label="복제" className={`${CT.icon} hover:text-indigo-600 hover:bg-indigo-50`}><Copy className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => onDelete(id)} title="삭제" aria-label="삭제" className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
                {open && <tr className={CT.open}><td colSpan={QUOTE_COLS.length} className="p-0"><QuoteExpand q={q} /></td></tr>}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

/** 견적서 왼쪽 목록 (PC) — 지금 거른 견적들. 줄을 누르면 오른쪽이 그 견적서로 (저장 안 한 변경이 있으면 먼저 물음). 쓰는 법은 CounselSideList와 같음 */
export const QuoteSideList = ({ items, currentId, page = 1, footer = null, onOpen, zoom = 1 }) => {
  const { openIds, toggle } = useOpenRows();
  const { boxRef, currentRef } = useCurrentRowInView(currentId, page);
  return (
    <div className="h-full flex flex-col">
      <div ref={boxRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <table className={`w-full table-fixed text-left border-collapse ${COUNSEL_GRID}`} style={{ zoom }}>
          <thead className="sticky top-0 z-10">
            <tr className={CT.headRow}>
              <th className="w-[26px]" />
              <th className={`${CT.th} w-[82px]`}>견적일</th>
              <th className={CT.th}>바이어</th>
              <th className={`${CT.th} w-[78px]`}>품목</th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ id, q }) => {
              const open = openIds.has(id);
              const current = String(id) === String(currentId || '');
              return (
                <React.Fragment key={id}>
                  <tr ref={current ? currentRef : undefined} onClick={() => onOpen(id)} aria-current={current || undefined}
                    className={`${CT.row} ${current ? '!bg-indigo-100/70' : open ? 'bg-indigo-50/40' : ''}`}>
                    <td className="p-0 text-center" onClick={e => e.stopPropagation()}><ExpandButton open={open} name={nameOf(q)} hint={EXPAND_HINT} onClick={() => toggle(id)} /></td>
                    <td className={CT.td}><span className={CT.mono}>{q.date || <Empty />}</span></td>
                    <td className={CT.td}><div className={`${CT.main} uppercase`} title={[q.buyerName, q.attention, q.remarks].filter(Boolean).join('\n')}>{q.buyerName || <Empty />}</div></td>
                    <td className={CT.td}><ItemCounts q={q} /></td>
                  </tr>
                  {open && <tr className={CT.open}><td colSpan={4} className="p-0"><QuoteExpand q={q} narrow /></td></tr>}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
};

/** 휴대폰 목록 — 견적 하나 = 카드 하나 */
export const QuoteCards = ({ items, onOpen }) => (
  <div className="divide-y divide-slate-100">
    {items.map(({ id, q }) => {
      const { std, custom } = quoteRowCounts(q);
      return (
        <button key={id} type="button" onClick={() => onOpen(id)} className="w-full text-left px-3 py-2 hover:bg-indigo-50/50">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-800 truncate uppercase min-w-0">{q.buyerName || '(바이어 없음)'}</span>
            <span className="ml-auto text-xs font-mono font-bold text-slate-500 shrink-0">{q.date}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[11px] text-slate-500">
            <MarketBadge market={quoteMarket(q)} plain />
            <QuoteBadges q={q} />
            {std > 0 && <span>품목 <b className="font-mono text-slate-700">{std}</b></span>}
            {custom > 0 && <span className="font-bold text-amber-700">별도 {custom}</span>}
            {[q.attention, q.authorName].filter(Boolean).map((t, i) => <span key={i} className="truncate">{t}</span>)}
          </div>
          {q.remarks && <div className="mt-0.5 text-[11px] text-slate-500 truncate">{q.remarks}</div>}
        </button>
      );
    })}
  </div>
);
