import React from 'react';
import { CheckSquare, Square } from 'lucide-react';
import { num, usd, clampNum, rateLabel } from '../../utils/helpers';
import { MOQ_QUOTE_TIERS, MOQ_TIER_GROUPS, MOQ_BASE_TIER_KEY, SALES_CHANNELS, SALES_CHANNEL_WHOLESALE } from '../../constants/quote';
import { ETC_UNITS } from '../../utils/etcQuoteModel';
import { DraftNumberInput } from '../quote/QuoteParts';

// ============================================================
// 원단기타견적 — 상담 안 견적 칸 · 견적 줄 창이 같이 쓰는 부품 (2026-12-28)
//  판매가 표 모양 · 색은 견적서와 같음 (예전 가설계서 '영업 견적 시뮬레이션' 표를 옮김) — 구간 = 기본 단가 · 2,000 · 3,000 · 5,000YD
// ============================================================

const TIERS = MOQ_QUOTE_TIERS;
const priceGrid = (n) => ({ gridTemplateColumns: `minmax(104px, 1.2fr) repeat(${n}, minmax(0, 1fr))` });
// 묶음(2컬러 기준 / MCQ 충족 기준)이 바뀌는 첫 칸에 굵은 왼쪽 선
const groupEdge = (tiers, i) => (i > 0 && tiers[i - 1].group !== tiers[i].group ? 'border-l-2 border-slate-300' : '');

/** 구간 이름 — 1,000YD 원가 칸은 '기본 단가' (견적서 화면과 같은 말) */
export const EtcTierName = ({ t }) => (t.key === MOQ_BASE_TIER_KEY
  ? <span className="leading-tight inline-block">기본 단가<span className="block text-[10px] font-bold text-slate-500">MOQ~1,999</span></span>
  : <span>{t.label}</span>);

/** 판매가 표 한 줄 — 항목 칸 + 구간 칸 (3,000YD 강조) */
export const EtcPriceRow = ({ tiers = TIERS, label, sub, head, strong, children }) => (
  <div className={`grid items-center border-t border-slate-100 ${head ? 'bg-slate-200 text-xs font-extrabold text-slate-600' : strong ? 'bg-emerald-50' : 'bg-white'}`} style={priceGrid(tiers.length)}>
    <div className={`px-2 py-1.5 text-left leading-tight ${head ? '' : strong ? 'text-[11px] font-extrabold text-emerald-800' : 'text-[11px] font-bold text-slate-600'}`}>
      {label}
      {sub && <div className="text-[10px] font-semibold text-slate-500 leading-tight">{sub}</div>}
    </div>
    {tiers.map((t, i) => (
      <div key={t.key}
        className={`px-0.5 py-1.5 text-center whitespace-nowrap ${groupEdge(tiers, i)} ${t.main ? (head ? 'text-blue-700 bg-blue-100/70' : strong ? 'bg-emerald-100 text-emerald-900 font-black text-sm' : 'bg-blue-50/40 text-xs') : (strong ? 'text-emerald-800 font-extrabold text-xs' : 'text-xs')}`}>
        {children(t)}
      </div>
    ))}
  </div>
);

/** 표 틀 — 묶음 머리 줄 + 구간 이름 줄 */
export const EtcPriceTable = ({ children }) => (
  <div className="overflow-x-auto rounded-lg border border-slate-200">
    <div className="min-w-[480px]">
      <div className="grid bg-slate-100 text-[10px] font-extrabold" style={priceGrid(TIERS.length)}>
        <div />
        {MOQ_TIER_GROUPS.map(g => ({ ...g, count: TIERS.filter(t => t.group === g.key).length })).filter(g => g.count > 0).map((g, gi) => (
          <div key={g.key} title={g.hint} style={{ gridColumn: `span ${g.count}` }}
            className={`py-1 text-center ${gi > 0 ? 'border-l-2 border-slate-300' : ''} ${g.key === 'mcq' ? 'text-blue-700' : 'text-amber-700'}`}>{g.label}</div>
        ))}
      </div>
      <EtcPriceRow label="구간" head>{(t) => <EtcTierName t={t} />}</EtcPriceRow>
      {children}
    </div>
  </div>
);

export const etcRateInputCls = 'w-14 border border-emerald-300 rounded px-0.5 py-0.5 text-center font-mono text-xs font-bold text-emerald-800 outline-none focus:ring-2 ring-emerald-200 bg-white disabled:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed';

/** 견적 이익율 · YD당 정액 · 견적서에 보일 구간 (견적 전체 — 줄마다 이익율은 줄 고치기 창에서) */
export const EtcMarginTable = ({ q, isExport, rate, onPatch }) => {
  const wholesale = q.salesChannel === SALES_CHANNEL_WHOLESALE;
  const isKg = q.priceUnit === 'KG';
  const toggleShown = (key) => {
    const next = q.shownTiers.includes(key) ? q.shownTiers.filter(k => k !== key) : [...q.shownTiers, key];
    if (next.length) onPatch({ shownTiers: TIERS.map(t => t.key).filter(k => next.includes(k)) });   // 1개 이상은 켜 둠
  };
  return (
    <EtcPriceTable>
      <EtcPriceRow label="매출이익율 (%)" sub={isKg ? '기준 수량이 든 구간' : ''}>
        {(t) => (
          <DraftNumberInput step="any" min="0" max="99" value={q.marginRate[t.key]} aria-label={`${t.label} 매출이익율`} className={etcRateInputCls}
            onValue={(v) => onPatch({ marginRate: { ...q.marginRate, [t.key]: clampNum(v, 0, 99) } })} />
        )}
      </EtcPriceRow>
      <EtcPriceRow label="YD당 정액 (₩)" sub={wholesale ? '도매상 — 안 더함' : isExport ? `원화로 적고 ${rateLabel('export')} ₩${num(rate)}로 환산` : ''}>
        {(t) => (
          <div className="flex flex-col items-center">
            <DraftNumberInput step="any" min="0" value={q.marginAdd[t.key]} disabled={wholesale} aria-label={`${t.label} YD당 정액`} className={etcRateInputCls}
              onValue={(v) => onPatch({ marginAdd: { ...q.marginAdd, [t.key]: Math.max(0, Number(v) || 0) } })} />
            {isExport && !wholesale && rate > 0 && Number(q.marginAdd[t.key]) > 0 && <span className="text-[10px] text-slate-500 font-mono">≈ ${usd(Number(q.marginAdd[t.key]) / rate)}</span>}
          </div>
        )}
      </EtcPriceRow>
      {!isKg && (
        <EtcPriceRow label="견적서 표시" sub="체크한 구간만 PDF · 엑셀에">
          {(t) => {
            const on = q.shownTiers.includes(t.key);
            return (
              <button type="button" onClick={() => toggleShown(t.key)} aria-pressed={on} aria-label={`${t.label} 견적서 표시`}
                title={on ? (q.shownTiers.length === 1 ? '1개 이상은 켜 둬야 해요' : '견적서에서 빼기') : '견적서에 넣기'}
                className={`inline-flex items-center justify-center w-7 h-6 rounded ${on ? 'text-emerald-700' : 'text-slate-400 hover:text-slate-600'}`}>
                {on ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              </button>
            );
          }}
        </EtcPriceRow>
      )}
    </EtcPriceTable>
  );
};

const segBtn = (on, color = 'text-indigo-600') => `px-2.5 py-1.5 rounded-md text-xs font-bold ${on ? `bg-white shadow-sm ${color}` : 'text-slate-500 hover:text-slate-700'}`;

/** 견적 단위 [YD | M | KG] */
export const EtcUnitToggle = ({ value, onChange }) => (
  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg gap-0.5">
    {ETC_UNITS.map(u => (
      <button key={u} type="button" aria-pressed={value === u} onClick={() => { if (value !== u) onChange(u); }} className={segBtn(value === u, u === 'YD' ? 'text-indigo-600' : 'text-teal-700')}
        title={u === 'YD' ? 'YD당 단가 (기본 · 2,000 · 3,000 · 5,000YD 구간)' : u === 'M' ? 'M 견적서 — PDF · 엑셀의 단가 · 중량 · 수량이 M로 나가요 (화면은 YD)' : 'kg 견적서 — 품목마다 기준 수량(kg) 하나, kg당 단가 하나'}>
        {u}
      </button>
    ))}
  </div>
);

/** 거래 구분 — 브랜드 직거래 / 도매상(YD당 정액 없음) */
export const EtcChannelToggle = ({ value, onChange }) => (
  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg gap-0.5">
    {SALES_CHANNELS.map(ch => (
      <button key={ch.key} type="button" aria-pressed={value === ch.key} title={ch.hint} onClick={() => { if (value !== ch.key) onChange(ch.key); }}
        className={segBtn(value === ch.key, ch.key === SALES_CHANNEL_WHOLESALE ? 'text-orange-600' : 'text-indigo-600')}>
        {ch.label}
      </button>
    ))}
  </div>
);

/** 바꾼 것 — '염가공료 8,800원/kg → 9,900원/kg' 칩 줄 (스펙이 바뀐 것은 주황, 원가만은 하늘색) */
export const EtcChangeChips = ({ changes, max = Infinity }) => {
  if (!changes.length) return null;
  const shown = changes.slice(0, max);
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map(ch => (
        <span key={ch.key} title={`${ch.label}: ${ch.from} → ${ch.to}`}
          className={`inline-flex items-baseline gap-1 max-w-full rounded border px-1.5 py-0.5 text-[11px] leading-snug ${ch.spec ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-sky-50 border-sky-200 text-sky-900'}`}>
          <b className="shrink-0">{ch.label}</b>
          <span className="text-slate-500 line-through decoration-slate-400 break-words min-w-0">{ch.from}</span>
          <span className="shrink-0">→</span>
          <span className="font-bold break-words min-w-0">{ch.to}</span>
        </span>
      ))}
      {changes.length > shown.length && <span className="text-[11px] font-bold text-slate-500 self-center" title={changes.slice(max).map(ch => `${ch.label}: ${ch.from} → ${ch.to}`).join('\n')}>외 {changes.length - shown.length}</span>}
    </span>
  );
};
