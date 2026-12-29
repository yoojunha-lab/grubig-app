import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Trash2, Star } from 'lucide-react';
import { MarketBadge, FavoriteStar, SwatchCell, QuoteCell, CountPill, AttachCount } from './CounselParts';
import { COUNSEL_COLS, COUNSEL_GRID, COUNSEL_TABLE_CLS, CT } from './counselTableStyle';
import { formatMonthDay, num } from '../../utils/helpers';
import { formatQuotePrice, formatUnitPrice, isKgQuote, isSinglePriceQuote, quoteUnit, toUnitQty } from '../../utils/quoteModel';
import { fileSizeText } from '../../utils/attachFiles';
import { fabricView, swatchStatus, quoteStatus, hasLegacyQuote, kindLabel } from '../../utils/counselModel';
import { buildEtcQuote, etcHeadPrice, etcPriceCells } from '../../utils/etcQuoteModel';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 목록 (2026-12-29 대표님 'EZ-TEX처럼 한 줄로 컴팩트하게')
//  PC: 상담 하나 = 한 줄. 앞의 ▸를 누르면 그 자리에서 펼쳐짐 (상담 원단 · 스와치 · 견적 단가 · 비고 전체) — 줄을 누르면 상세
//  상세 왼쪽: 좁은 목록 CounselSideList (2026-12-29 대표님 '옆에 목록도 띄워줘' — EZ-TEX처럼 상담 번호 · 고객사 · 담당자, 지금 보는 상담은 파란 줄)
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

// 견적 줄 — Article · 기본 단가 (견적서에 나가는 판매가 — 기본 단가를 안 넣은 줄은 그다음 구간을 이름과 같이. KG 견적은 kg당 단가 · 단일단가는 견적서 단위 단가 하나 + 수량 · 컬러 수)
const QuoteLines = ({ c }) => {
  const quote = buildEtcQuote(c);
  const lines = c.etcQuote.items;
  if (!lines.length) return hasLegacyQuote(c) ? <span className="text-slate-500">예전 견적 — 상담을 열면 보여요</span> : <Empty />;
  const single = isSinglePriceQuote(quote);
  const unit = isKgQuote(quote) ? '/kg' : single ? `/${quoteUnit(quote) === 'M' ? 'M' : 'yd'}` : '';
  const heads = lines.map((line, i) => etcHeadPrice(etcPriceCells(quote.items[i], quote, line)));
  const foot = [single ? '단일단가' : !unit && heads.some(h => !h.tierLabel) ? '기본 단가' : '', c.etcQuote.date && `견적일 ${formatMonthDay(c.etcQuote.date)}`].filter(Boolean).join(' · ');
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5">
      {lines.map((line, i) => {
        const item = quote.items[i];
        const { price, tierLabel } = heads[i];
        return (
          <span key={line.id} className="whitespace-nowrap" title={item.itemName || undefined}>
            <b className="font-mono text-slate-800">{item.article || '(이름 없음)'}</b>{' '}
            {tierLabel && <span className="text-slate-500">{tierLabel} </span>}
            <span className="font-mono font-bold text-emerald-800">{single ? formatUnitPrice(price, quote, quote.currency) : formatQuotePrice(price, quote.currency)}{unit}</span>
            {single && item.single && <span className="text-slate-500"> ({num(toUnitQty(item.single.moqYd, quote))}{quoteUnit(quote)} · {item.single.colors}컬러)</span>}
          </span>
        );
      })}
      {foot && <span className="text-[10px] text-slate-500">{foot}</span>}
    </span>
  );
};

/** 펼친 내용 — 보기만 (고치기는 줄을 눌러 상세에서). narrow: 상세 왼쪽 좁은 목록 (들여쓰기 줄임) */
const CounselExpand = ({ c, fabricMap, narrow = false }) => (
  <div className={`py-1.5 pr-3 space-y-0.5 ${narrow ? 'pl-2.5' : 'pl-9'}`}>
    {(c.phone || c.email || c.address) && <ExpandRow label="연락처"><span className="break-words">{[c.contact, c.phone, c.email, c.address].filter(Boolean).join(' · ')}</span></ExpandRow>}
    <ExpandRow label="상담 원단"><ArticleList rows={c.fabrics} fabricMap={fabricMap} /></ExpandRow>
    <ExpandRow label="스와치"><ArticleList rows={c.swatch.fabrics} fabricMap={fabricMap} /></ExpandRow>
    <ExpandRow label="견적"><QuoteLines c={c} /></ExpandRow>
    {c.attachments.length > 0 && <ExpandRow label="첨부파일"><span className="break-words">{c.attachments.map(a => `${a.name} (${fileSizeText(a.size)})`).join(' · ')}</span></ExpandRow>}
    {c.note && <ExpandRow label="비고"><span className="whitespace-pre-line">{c.note}</span></ExpandRow>}
  </div>
);

// 펼친 줄 (▸) — 목록 · 상세 왼쪽 목록이 같은 규칙
const useOpenRows = () => {
  const [openIds, setOpenIds] = useState(() => new Set());
  const toggle = (id) => setOpenIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return { openIds, toggle };
};

const ExpandButton = ({ open, no, onClick }) => (
  <button type="button" onClick={onClick} aria-expanded={open} aria-label={`${no} ${open ? '접기' : '펼치기'}`} title={open ? '접기' : '원단 · 스와치 · 견적 · 비고 펼치기'}
    className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 align-middle">
    {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
  </button>
);

export const CounselTable = ({ items, kinds, fabricMap, isFav, onToggleFavorite, onOpen, onDuplicate, onDelete }) => {
  const { openIds, toggle } = useOpenRows();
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
                    <ExpandButton open={open} no={c.counselNo} onClick={() => toggle(id)} />
                  </td>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}><FavoriteStar on={isFav(c)} onClick={() => onToggleFavorite(id)} size="w-3.5 h-3.5" /></td>
                  <td className={CT.td}><span className={CT.no}>{c.counselNo || '-'}</span></td>
                  <td className={CT.td}><span className={CT.mono}>{c.counselDate}</span></td>
                  <td className={`${CT.td} whitespace-nowrap`}><div className="text-[11px] font-bold text-slate-700 truncate" title={kindLabel(c.kind, kinds)}>{kindLabel(c.kind, kinds)}</div></td>
                  <td className={CT.td}><div className={`${CT.main} uppercase`} title={c.buyerName}>{c.buyerName || <Empty />}</div></td>
                  <td className={CT.td}><div className={CT.text} title={c.brand}>{c.brand}</div></td>
                  <td className={CT.td}><div className={CT.text} title={c.contact}>{c.contact}</div></td>
                  <td className={CT.td}><MarketBadge market={c.marketType} plain /></td>
                  <td className={CT.td}><div className={CT.text} title={c.counselor}>{c.counselor || <Empty />}</div></td>
                  <td className={`${CT.td} text-center`}>{c.fabrics.length ? <CountPill n={c.fabrics.length} /> : <Empty />}</td>
                  <td className={CT.td}><SwatchCell c={c} /></td>
                  <td className={CT.td}><QuoteCell c={c} /></td>
                  <td className={CT.td}><div className="flex items-center gap-1.5 min-w-0"><AttachCount files={c.attachments} /><div className={`${CT.text} min-w-0`} title={c.note}>{note}</div></div></td>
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

/**
 * 상세 왼쪽 목록 (PC) — 지금 거른 상담들. 줄을 누르면 오른쪽 상세가 그 상담으로 (저장 안 한 변경이 있으면 먼저 물음)
 *  currentId: 지금 보는 상담 — 파란 줄 · 이전/다음으로 넘어가도 이 목록 안에서 보이게 스크롤 (새 상담이면 없음)
 *  page: 지금 페이지 — 넘기면 맨 위부터 (보는 상담이 그 페이지에 있으면 그 줄이 보이게) · footer: 맨 아래 붙는 페이지 버튼
 *  담당자 칸은 넓은 화면(xl)에서만 · 칸을 줄이지 않고 이름을 … 으로 (마우스를 올리면 전체)
 */
export const CounselSideList = ({ items, currentId, page = 1, footer = null, fabricMap, isFav, onToggleFavorite, onOpen, zoom = 1 }) => {
  const { openIds, toggle } = useOpenRows();
  const boxRef = useRef(null);
  const currentRef = useRef(null);
  useLayoutEffect(() => { if (boxRef.current) boxRef.current.scrollTop = 0; }, [page]);   // 아래 '보이게'보다 먼저
  // 이 상자만 움직임 (scrollIntoView 는 페이지까지 움직여서 안 씀)
  useLayoutEffect(() => {
    const box = boxRef.current;
    const row = currentRef.current;
    if (!box || !row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const head = box.querySelector('thead')?.getBoundingClientRect().height || 0;
    if (r.top < b.top + head) box.scrollTop -= b.top + head - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [currentId, page]);
  return (
    <div className="h-full flex flex-col">
    <div ref={boxRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
      <table className={`w-full table-fixed text-left border-collapse ${COUNSEL_GRID}`} style={{ zoom }}>
        <thead className="sticky top-0 z-10">
          <tr className={CT.headRow}>
            <th className="w-[26px]" />
            <th className="w-[26px]" />
            <th className={`${CT.th} w-[100px]`}>상담 번호</th>
            <th className={CT.th}>고객사</th>
            {/* 담당자 — 좁은 PC에서는 폭 0 (칸을 없애면 펼친 줄 때문에 빈 칸이 생겨 고객사가 눌림) */}
            <th className="whitespace-nowrap p-0 w-0 xl:p-1.5 xl:w-[84px]"><span className="hidden xl:inline">담당자</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, c }) => {
            const open = openIds.has(id);
            const current = String(id) === String(currentId || '');
            return (
              <React.Fragment key={id}>
                <tr ref={current ? currentRef : undefined} onClick={() => onOpen(id)} aria-current={current || undefined}
                  className={`${CT.row} ${current ? '!bg-indigo-100/70' : open ? 'bg-indigo-50/40' : ''}`}>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}><ExpandButton open={open} no={c.counselNo} onClick={() => toggle(id)} /></td>
                  <td className="p-0 text-center" onClick={e => e.stopPropagation()}><FavoriteStar on={isFav(c)} onClick={() => onToggleFavorite(id)} size="w-3.5 h-3.5" /></td>
                  <td className={CT.td}><span className={CT.no}>{c.counselNo || '-'}</span></td>
                  <td className={CT.td}><div className={`${CT.main} uppercase`} title={c.buyerName}>{c.buyerName || <Empty />}</div></td>
                  <td className="align-middle leading-4 p-0 xl:px-1.5 xl:py-[5px]"><div className={`${CT.text} hidden xl:block`} title={c.contact}>{c.contact}</div></td>
                </tr>
                {open && (
                  <tr className={CT.open}>
                    <td colSpan={5} className="p-0"><CounselExpand c={c} fabricMap={fabricMap} narrow /></td>
                  </tr>
                )}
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

/** 휴대폰 목록 — 상담 하나 = 카드 하나 */
export const CounselCards = ({ items, kinds, isFav, onOpen }) => (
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
            <span className="font-bold text-slate-700">{kindLabel(c.kind, kinds)}</span>
            <MarketBadge market={c.marketType} plain />
            {[c.brand, c.contact].filter(Boolean).map((t, i) => <span key={i} className="truncate">{t}</span>)}
            {c.fabrics.length > 0 && <span>원단 <b className="font-mono text-slate-700">{c.fabrics.length}</b></span>}
            <AttachCount files={c.attachments} />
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
