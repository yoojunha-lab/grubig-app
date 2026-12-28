import React from 'react';
import { Home, Globe, Star, Trash2 } from 'lucide-react';
import { formatMonthDay } from '../../utils/helpers';
import { fabricView, swatchStatus, quoteStatus, marketLabel } from '../../utils/counselModel';
import { hasEtcQuote } from '../../utils/etcQuoteModel';

// ============================================================
// 영업 ▾ 고객 상담 관리 — 화면 부품 (목록 · 작성 화면 공용, 2026-12-13)
//  내수/수출 색은 견적서와 같음 (내수 파랑 · 수출 초록)
// ============================================================

/** 내수/수출 배지 (목록) */
export const MarketBadge = ({ market }) => (
  <span className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-px rounded border whitespace-nowrap ${market === 'export'
    ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-blue-700 bg-blue-50 border-blue-200'}`}>
    {market === 'export' ? <Globe className="w-3 h-3" /> : <Home className="w-3 h-3" />}{marketLabel(market)}
  </span>
);

/** 내수/수출 고르기 (작성 화면) */
export const MarketToggle = ({ value, onChange }) => {
  const isExport = value === 'export';
  return (
    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold">
      <button type="button" onClick={() => onChange('domestic')} aria-pressed={!isExport}
        className={`px-3 py-2 flex items-center gap-1 ${!isExport ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>
        <Home className="w-3.5 h-3.5" /> 내수
      </button>
      <button type="button" onClick={() => onChange('export')} aria-pressed={isExport}
        className={`px-3 py-2 flex items-center gap-1 border-l border-slate-300 ${isExport ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>
        <Globe className="w-3.5 h-3.5" /> 수출
      </button>
    </div>
  );
};

/** 즐겨찾기 별 — 누르면 바로 저장 (사람마다) */
export const FavoriteStar = ({ on, onClick, disabled = false, size = 'w-4 h-4' }) => (
  <button type="button" onClick={onClick} disabled={disabled}
    title={disabled ? '저장한 뒤 즐겨찾기할 수 있어요' : on ? '즐겨찾기 빼기 (나만)' : '즐겨찾기 (나만 — 목록에서 [즐겨찾기]로 모아 봐요)'}
    className={`p-1 rounded hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed ${on ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}>
    <Star className={size} fill={on ? 'currentColor' : 'none'} />
  </button>
);

/** 목록 — 스와치 칸 ('N개 · 보냄 12/04' / 'N개 · 미발송') */
export const SwatchCell = ({ c }) => {
  const s = swatchStatus(c);
  const n = (c.swatch?.fabrics || []).length;
  if (s === 'none') return <span className="text-slate-400">—</span>;
  return (
    <div className="text-[11px] whitespace-nowrap">
      {n > 0 && <span className="font-mono font-bold text-slate-700 mr-1">{n}개</span>}
      {s === 'sent'
        ? <span className="font-bold text-slate-500">보냄 {formatMonthDay(c.swatch.sendDate)}</span>
        : <span className="font-extrabold text-amber-600">미발송</span>}
    </div>
  );
};

/** 목록 — 견적 칸 ('12/28 · 완료 · 3개' — 원단기타견적, 없으면 예전 견적 칸 '12/08 · 미완료 · 견적서 1') */
export const QuoteCell = ({ c }) => {
  const s = quoteStatus(c);
  if (s === 'none') return <span className="text-slate-400">—</span>;
  const etc = hasEtcQuote(c.etcQuote);
  const q = (etc ? c.etcQuote : c.quote) || {};
  const lines = etc ? (q.items || []).length : 0;
  const linked = etc ? 0 : (q.quoteIds || []).length;
  return (
    <div className="text-[11px] whitespace-nowrap">
      {q.date && <span className="font-mono text-slate-500 mr-1">{formatMonthDay(q.date)}</span>}
      {s === 'done'
        ? <span className="font-bold text-slate-500">완료</span>
        : <span className="font-extrabold text-amber-600">미완료</span>}
      {lines > 0 && <span className="ml-1 font-mono font-bold text-slate-700">{lines}개</span>}
      {linked > 0 && <span className="ml-1 text-[10px] font-bold text-indigo-600">견적서 {linked}</span>}
    </div>
  );
};

/** 목록 — 원단 칸 (개수 + 앞의 Article 몇 개) */
export const FabricSummary = ({ rows, fabricMap, max = 3 }) => {
  const list = (rows || []).map(r => fabricView(r, fabricMap).article).filter(Boolean);
  if (list.length === 0) return <span className="text-slate-400">—</span>;
  const shown = list.slice(0, max);
  return (
    <div className="text-[11px] leading-snug" title={list.join(', ')}>
      <span className="font-mono font-bold text-slate-700 mr-1">{list.length}개</span>
      <span className="font-mono text-slate-500">{shown.join(', ')}{list.length > max ? ' …' : ''}</span>
    </div>
  );
};

/**
 * 원단 표 (상담 원단 · 스와치 원단 공용) — No · ARTICLE · 원단명 · 폭(인치) · 중량 · 🗑
 *  Article · 원단명 · 폭 · 중량은 늘 지금 원단 값 (원단이 지워졌으면 담을 때 값 + '원단 없음')
 */
export const FabricRowsTable = ({ rows, fabricMap, onRemove, emptyText = '아직 담은 원단이 없어요.' }) => {
  if (!(rows || []).length) {
    return <div className="py-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">{emptyText}</div>;
  }
  return (
    <div className="overflow-x-auto border border-slate-200 rounded-lg">
      <table className="w-full text-sm min-w-[640px]">
        <thead>
          <tr className="text-left text-[11px] font-extrabold text-slate-500 bg-slate-50 border-b border-slate-200">
            <th className="py-2 px-2 w-10 text-center">No</th>
            <th className="py-2 px-2 w-32">ARTICLE</th>
            <th className="py-2 px-2">원단명</th>
            <th className="py-2 px-2 w-28">폭 (내/외 inch)</th>
            <th className="py-2 px-2 w-44">중량</th>
            {onRemove && <th className="py-2 px-2 w-10" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => {
            const v = fabricView(r, fabricMap);
            return (
              <tr key={r.fabricId || `art_${r.article}_${i}`} className="hover:bg-slate-50/60">
                <td className="py-1.5 px-2 text-center font-mono text-xs text-slate-400">{i + 1}</td>
                <td className="py-1.5 px-2">
                  <div className="font-mono font-extrabold text-xs text-slate-800">{v.article || '-'}</div>
                  {v.missing && <span className="text-[10px] font-bold text-red-500" title="원단 관리에서 지워진 원단 — 담을 때 적어 둔 값을 보여 줘요">원단 없음</span>}
                </td>
                <td className="py-1.5 px-2 text-slate-700"><div className="line-clamp-2" title={v.itemName}>{v.itemName || <span className="text-slate-400">—</span>}</div></td>
                <td className="py-1.5 px-2 font-mono text-xs text-slate-600 whitespace-nowrap">{v.width || <span className="text-slate-400">—</span>}</td>
                <td className="py-1.5 px-2 font-mono text-xs text-slate-600 whitespace-nowrap">{v.weight || <span className="text-slate-400">—</span>}</td>
                {onRemove && (
                  <td className="py-1.5 px-2 text-center">
                    <button type="button" onClick={() => onRemove(r)} title="빼기" className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-4 h-4" /></button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
