import React from 'react';
import { Home, Globe, Paperclip, Star, Trash2 } from 'lucide-react';
import { FoldHead } from '../common/FoldHead';
import { SectionBar } from '../design-sheet/SheetCells';
import { formatMonthDay } from '../../utils/helpers';
import { fabricView, swatchStatus, quoteStatus, marketLabel } from '../../utils/counselModel';
import { hasEtcQuote } from '../../utils/etcQuoteModel';
import { CT } from './counselTableStyle';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 화면 부품 (목록 · 작성 화면 공용, 2026-12-13)
//  내수/수출 색은 견적서와 같음 (내수 파랑 · 수출 초록)
//  2026-12-29 컴팩트 — 목록 칸은 한 줄 · 상세 칸은 눌러서 펼치는 CounselSection (모양은 counselTableStyle)
// ============================================================

/** 내수/수출 배지 — plain: 표 칸처럼 좁은 곳은 색 글자만 (테두리 · 아이콘 없이) */
export const MarketBadge = ({ market, plain = false }) => {
  const isExport = market === 'export';
  if (plain) return <span className={`text-[11px] font-extrabold whitespace-nowrap ${isExport ? 'text-emerald-700' : 'text-blue-700'}`}>{marketLabel(market)}</span>;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-px rounded border whitespace-nowrap ${isExport
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-blue-700 bg-blue-50 border-blue-200'}`}>
      {isExport ? <Globe className="w-3 h-3" /> : <Home className="w-3 h-3" />}{marketLabel(market)}
    </span>
  );
};

/** 개수 (목록 · 칸 제목 — 'EZ-TEX 원단 수' 모양) */
/** 첨부파일 개수 (목록) — 없으면 아무것도 안 보임 */
export const AttachCount = ({ files = [] }) => (files.length ? (
  <span title={files.map(a => a.name).join('\n')} className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-600 whitespace-nowrap shrink-0">
    <Paperclip className="w-3 h-3" /><span className="font-mono">{files.length}</span>
  </span>
) : null);

export const CountPill = ({ n, tone = 'bg-slate-100 text-slate-700' }) => (
  <span className={`inline-block align-middle min-w-[24px] text-center rounded-full px-1.5 text-[11px] leading-[18px] font-mono font-bold ${tone}`}>{n}</span>
);

/**
 * 상세 칸 — 제목 줄을 누르면 펼치고 접힘 (2026-12-29 대표님 '드롭다운 방식으로'). 접혀 있어도 개수 · 상태(미발송 · 미완료) · 요약은 보임
 *  fold: useFoldPref 결과 (이 컴퓨터에 기억) · count: 개수 · status: 늘 보이는 상태 · summary: 접혔을 때 요약 · actions: 제목 줄 오른쪽 버튼 (접혀 있어도 누를 수 있음)
 */
export const CounselSection = ({ fold, title, count, status, summary, actions, children }) => (
  <section className="border-t border-slate-200">
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 ${fold.open ? 'bg-slate-50/80' : 'hover:bg-slate-50/60'}`}>
      <div className="flex-1 min-w-[200px]">
        <FoldHead open={fold.open} onToggle={fold.toggle} className="!flex-nowrap overflow-hidden min-h-[24px]"
          titleCls="text-[13px] font-extrabold text-slate-800 whitespace-nowrap shrink-0"
          title={(
            <span className="inline-flex items-center gap-1.5">
              <SectionBar /> {title}
              {count !== undefined && <CountPill n={count} />}
              {status}
            </span>
          )}
          summary={summary ? <span className="text-[11px] text-slate-500 truncate min-w-0">{summary}</span> : null} />
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1">{actions}</div>}
    </div>
    {fold.open && <div className="px-3 pt-1.5 pb-3">{children}</div>}
  </section>
);

/** 즐겨찾기 별 — 누르면 바로 저장 (사람마다) */
export const FavoriteStar = ({ on, onClick, disabled = false, size = 'w-4 h-4' }) => (
  <button type="button" onClick={onClick} disabled={disabled}
    title={disabled ? '저장한 뒤 즐겨찾기할 수 있어요' : on ? '즐겨찾기 빼기 (나만)' : '즐겨찾기 (나만 — 목록에서 [즐겨찾기]로 모아 봐요)'}
    className={`p-1 rounded align-middle hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed ${on ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}>
    <Star className={size} fill={on ? 'currentColor' : 'none'} />
  </button>
);

/** 목록 — 스와치 칸 ('③ 보냄 12/04' / '③ 미발송') */
export const SwatchCell = ({ c }) => {
  const s = swatchStatus(c);
  const n = (c.swatch?.fabrics || []).length;
  if (s === 'none') return <span className="text-slate-400">—</span>;
  return (
    <div className="text-[11px] whitespace-nowrap flex items-center gap-1">
      {n > 0 && <CountPill n={n} />}
      {s === 'sent'
        ? <span className="font-bold text-slate-500">보냄 {formatMonthDay(c.swatch.sendDate)}</span>
        : <span className="font-extrabold text-amber-600">미발송</span>}
    </div>
  );
};

/** 목록 — 견적 칸 ('③ 완료 12/28' — 원단기타견적, 없으면 예전 견적 칸 '미완료 12/08 견적서 1') */
export const QuoteCell = ({ c }) => {
  const s = quoteStatus(c);
  if (s === 'none') return <span className="text-slate-400">—</span>;
  const etc = hasEtcQuote(c.etcQuote);
  const q = (etc ? c.etcQuote : c.quote) || {};
  const lines = etc ? (q.items || []).length : 0;
  const linked = etc ? 0 : (q.quoteIds || []).length;
  return (
    <div className="text-[11px] whitespace-nowrap flex items-center gap-1">
      {lines > 0 && <CountPill n={lines} />}
      {s === 'done'
        ? <span className="font-bold text-slate-500">완료</span>
        : <span className="font-extrabold text-amber-600">미완료</span>}
      {q.date && <span className="font-mono text-slate-500">{formatMonthDay(q.date)}</span>}
      {linked > 0 && <span className="text-[10px] font-bold text-indigo-600">견적서 {linked}</span>}
    </div>
  );
};

/**
 * 원단 표 (상담 원단 · 스와치 원단 공용) — No · ARTICLE · 원단명 · 폭(인치) · 중량 · 🗑
 *  Article · 원단명 · 폭 · 중량은 늘 지금 원단 값 (원단이 지워졌으면 담을 때 값 + '원단 없음')
 *  check: 주면 줄마다 체크칸 — { ids: Set(fabricId), onToggle(fabricId), onToggleAll(), all, some, title } (상담 원단 → 스와치 · 견적 / 스와치 → [TAG 뽑기] — 체크한 것만, 2026-12-29)
 *   원단 관리에서 지워진 원단은 체크 못 함 (뽑을 TAG 값이 없음)
 *  넓은 화면은 두 칸으로 나눠 보임 (2026-12-29 — 38개를 담아도 절반 높이. 순서는 왼쪽 위 → 아래 → 오른쪽 위)
 */
const FABRIC_TWO_COL_FROM = 6;   // 이만큼부터 두 칸

const FabricRowsHalf = ({ rows, from, fabricMap, onRemove, check, second = false }) => (
  <div className={`border border-slate-200 bg-white ${second ? 'border-t-0 2xl:border-t' : ''}`}>
    <table className="w-full table-fixed text-left">
      <thead className={second ? 'hidden 2xl:table-header-group' : ''}>
        <tr className={CT.headRow}>
          {check && (
            <th className="p-0 w-8 text-center">
              {!second && (
                <label className="flex items-center justify-center py-1 cursor-pointer" title={check.title}>
                  <input type="checkbox" checked={check.all} onChange={check.onToggleAll} aria-label="모두 고르기"
                    ref={el => { if (el) el.indeterminate = check.some && !check.all; }} className="w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
                </label>
              )}
            </th>
          )}
          <th className="px-1 py-1 w-8 text-center">No</th>
          <th className="px-1.5 py-1 w-[92px]">ARTICLE</th>
          <th className="px-1.5 py-1">원단명</th>
          <th className="px-1.5 py-1 w-[84px]">폭 (내/외)</th>
          <th className="px-1.5 py-1 w-[136px]">중량</th>
          {onRemove && <th className="w-7" />}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r, i) => {
          const v = fabricView(r, fabricMap);
          return (
            <tr key={r.fabricId || `art_${r.article}_${from + i}`} className={check?.ids.has(String(r.fabricId)) ? 'bg-amber-50/70' : 'hover:bg-slate-50/60'}>
              {check && (
                <td className="p-0 w-8 text-center">
                  <label className={`flex items-center justify-center py-1 ${v.missing ? 'cursor-not-allowed' : 'cursor-pointer'}`} title={v.missing ? '원단 관리에서 지워진 원단이라 고를 수 없어요' : undefined}>
                    <input type="checkbox" disabled={v.missing} checked={!v.missing && check.ids.has(String(r.fabricId))} onChange={() => check.onToggle(String(r.fabricId))}
                      aria-label={`${v.article} 고르기`} className="w-3.5 h-3.5 accent-amber-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40" />
                  </label>
                </td>
              )}
              <td className="px-1 py-0.5 w-8 text-center font-mono text-[10px] text-slate-400">{from + i + 1}</td>
              <td className="px-1.5 py-0.5 w-[92px] whitespace-nowrap font-mono font-extrabold text-xs text-slate-800">{v.article || '-'}</td>
              <td className="px-1.5 py-0.5 text-xs text-slate-700">
                <div className="truncate" title={v.itemName}>
                  {v.missing && <span className="mr-1 text-[10px] font-bold text-red-500" title="원단 관리에서 지워진 원단 — 담을 때 적어 둔 값을 보여 줘요">원단 없음</span>}
                  {v.itemName || <span className="text-slate-400">—</span>}
                </div>
              </td>
              <td className="px-1.5 py-0.5 w-[84px] font-mono text-[11px] text-slate-600 whitespace-nowrap">{v.width || <span className="text-slate-400">—</span>}</td>
              <td className="px-1.5 py-0.5 w-[136px] font-mono text-[11px] text-slate-600 whitespace-nowrap">{v.weight || <span className="text-slate-400">—</span>}</td>
              {onRemove && (
                <td className="p-0 w-7 text-center">
                  <button type="button" onClick={() => onRemove(r)} title="빼기" className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const FabricRowsTable = ({ rows, fabricMap, onRemove, check, emptyText = '아직 담은 원단이 없어요.' }) => {
  const list = rows || [];
  if (!list.length) return <div className="py-2.5 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded">{emptyText}</div>;
  const half = list.length >= FABRIC_TWO_COL_FROM ? Math.ceil(list.length / 2) : list.length;
  return (
    <div className="overflow-x-auto">
      <div className="grid 2xl:grid-cols-2 2xl:gap-3 items-start min-w-[520px]">
        <FabricRowsHalf rows={list.slice(0, half)} from={0} fabricMap={fabricMap} onRemove={onRemove} check={check} />
        {half < list.length && <FabricRowsHalf rows={list.slice(half)} from={half} fabricMap={fabricMap} onRemove={onRemove} check={check} second />}
      </div>
    </div>
  );
};
