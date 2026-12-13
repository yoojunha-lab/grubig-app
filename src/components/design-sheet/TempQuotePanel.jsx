import React from 'react';
import { DollarSign, RotateCcw, Home, Globe, CheckSquare, Square } from 'lucide-react';
import { num, usd, clampNum, rateLabel, rateForMarket, QUOTE_VALIDITY_OPTIONS } from '../../utils/helpers';
import { QUOTE_TIER_GROUPS, MOQ_TIER_GROUPS, MOQ_BASE_TIER_KEY, PRICE_MODEL_MOQ, SALES_CHANNELS, SALES_CHANNEL_WHOLESALE } from '../../constants/quote';
import { chemIncludedParts, formatQuotePrice, getBasePrice, itemSurcharges, quoteTestFeePerColor, toUnitBreak } from '../../utils/quoteModel';
import { DraftNumberInput, ExcludeToggles, ExportButtons, SurchargeLine, SurchargeTableToggle } from '../quote/QuoteParts';
import {
  buildTempQuote, tempSellPrice, tempShownTiers, tempShownTiersField, tempMarket, toTempTierRate, toTempTierAdd, tempBaseBeforeExclude,
  tempExclude, tempExcludeLabel, tempTiers, tempPriceModel, tempSalesChannel, tempDefaultMargins, TEMP_DEFAULT_VALIDITY,
} from '../../utils/tempQuoteModel';

/**
 * 가설계서 영업 견적 시뮬레이션 · 가견적서 (대표님 요청 2026-11-24 — 견적서와 같은 계산)
 *  · 시장 구분(TempMarketToggle — 원가 표 머리줄) · 외관검사/시험성적서 제외 · 6구간 매출이익율·YD당 정액 → 최종 판매가
 *  · '가견적서 표시' 체크한 구간만 가견적서 PDF·엑셀에 나감 (견적서와 같은 양식 — Article = 원단명)
 *  [2026-12-13] 수출 가설계서 = 소량 견적 방식 (견적서와 같은 구조) — 기본 단가(MOQ~1,999YD)·2,000·3,000·5,000YD,
 *   원단 MOQ·MCQ · 서차지 줄 · [서차지 표 넣기] · 시험성적서 컬러당 · 거래 구분 (내수 가설계서는 6구간 그대로)
 *  계산 규칙: utils/tempQuoteModel.js · docs/costing-model.md §5-D · §5-E
 */

// 판매가 표 — 항목 칸 + 구간 칸 (내수 6구간 / 수출 소량 견적 방식 4구간)
//  설계서 둘째 장 폭(1280px 화면에서 약 490px)에 가로 스크롤 없이 들어가게 칸을 좁게
const priceGrid = (n) => ({ gridTemplateColumns: `minmax(78px, 1.1fr) repeat(${n}, minmax(0, 1fr))` });
// 묶음(2컬러 기준 / MCQ 충족 기준)이 바뀌는 첫 칸에 굵은 왼쪽 선
const groupEdge = (tiers, i) => (i > 0 && tiers[i - 1].group !== tiers[i].group ? 'border-l-2 border-slate-300' : '');
const groupsOf = (tiers, moq) => (moq ? MOQ_TIER_GROUPS : QUOTE_TIER_GROUPS)
  .map(g => ({ ...g, count: tiers.filter(t => t.group === g.key).length }))
  .filter(g => g.count > 0);
// 구간 이름 — 소량 견적 방식의 1,000YD 원가 칸은 '기본 단가' (견적서 화면과 같은 말)
const tierHead = (t, moq) => (moq && t.key === MOQ_BASE_TIER_KEY ? '기본 단가' : t.label);

/** 시장 구분 [내수 ₩ | 수출 $] — 가설계서마다 저장. 원가 표·판매가가 같이 바뀜 (원가 표 머리줄에 둠) */
export const TempMarketToggle = ({ sheet, setSheet, exchangeRates }) => {
  const market = tempMarket(sheet);
  const isExport = market === 'export';
  const rate = rateForMarket(exchangeRates, market);   // 판매가·가견적서와 같은 환율 (값이 없으면 기본 환율)
  const setMarket = (m) => { if (m !== market) setSheet?.(prev => ({ ...prev, marketType: m })); };
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-extrabold text-slate-500">시장 구분</span>
      <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold"
        title="원가 표·판매가·가견적서 통화 (내수 = 관세 포함 · 내수 환율 / 수출 = 관세 제외 · 수출 환율로 $). 화면 위 [내수|수출] 보기와 상관없이 이 가설계서는 이 시장으로 계산해요.">
        <button type="button" onClick={() => setMarket('domestic')}
          className={`px-2.5 py-1 flex items-center gap-1 ${!isExport ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>
          <Home className="w-3.5 h-3.5" /> 내수 ₩
        </button>
        <button type="button" onClick={() => setMarket('export')}
          className={`px-2.5 py-1 flex items-center gap-1 border-l border-slate-300 ${isExport ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>
          <Globe className="w-3.5 h-3.5" /> 수출 $
        </button>
      </div>
      {rate > 0 && <span className="hidden sm:inline text-[10px] text-slate-400 whitespace-nowrap">{rateLabel(market)} ₩{num(rate)}</span>}
    </div>
  );
};

// 판매가 표 한 줄 — 항목 칸 + 구간 칸 (3,000YD 강조)
const PriceRow = ({ tiers, label, sub, head, strong, children }) => (
  <div
    className={`grid items-center border-t border-slate-100 ${head ? 'bg-slate-200 text-xs font-extrabold text-slate-600' : strong ? 'bg-emerald-50' : 'bg-white'}`}
    style={priceGrid(tiers.length)}
  >
    <div className={`px-2 py-1.5 text-left leading-tight ${head ? '' : strong ? 'text-[11px] font-extrabold text-emerald-800' : 'text-[10px] font-bold text-slate-500'}`}>
      {label}
      {sub && <div className="text-[9px] font-semibold text-slate-400 leading-tight">{sub}</div>}
    </div>
    {tiers.map((t, i) => (
      <div key={t.key}
        className={`px-0.5 py-1.5 text-center whitespace-nowrap ${groupEdge(tiers, i)} ${t.main ? (head ? 'text-blue-700 bg-blue-100/70' : strong ? 'bg-emerald-100 text-emerald-900 font-black text-[13px]' : 'bg-blue-50/40') : (strong ? 'text-emerald-800 font-extrabold text-[12px]' : 'text-[11px]')}`}>
        {children(t)}
      </div>
    ))}
  </div>
);

export const TempQuotePanel = ({ sheet, setSheet, calc, exchangeRates, onExport }) => {
  const built = buildTempQuote(sheet, calc, exchangeRates);
  const { item, quote, rate, currency, market } = built;
  const isExport = market === 'export';
  const sym = isExport ? '$' : '₩';
  const tiers = tempTiers(sheet);                         // 내수 6구간 / 수출 기본·2,000·3,000·5,000YD
  const moq = tempPriceModel(sheet) === PRICE_MODEL_MOQ;  // 수출 = 소량 견적 방식
  const groups = groupsOf(tiers, moq);
  const wholesale = tempSalesChannel(sheet) === SALES_CHANNEL_WHOLESALE;
  const sur = moq ? itemSurcharges(item, quote) : null;   // 서차지 (그 품목 기본 단가 이익율 — 견적서와 같음)
  const testFee = moq ? quoteTestFeePerColor(quote) : null;
  const shown = tempShownTiers(sheet);
  const exclude = tempExclude(sheet);
  const excludedLabel = tempExcludeLabel(sheet);   // '외관검사' / '시험성적서' / '외관검사·시험성적서' / '' (안 뺌)
  const excluding = excludedLabel !== '';

  const patch = (p) => setSheet?.(prev => ({ ...prev, ...p }));
  const setRate = (key, v) => setSheet?.(prev => ({ ...prev, quoteMarginRate: { ...toTempTierRate(prev.quoteMarginRate), [key]: clampNum(v, 0, 99) } }));
  const setAdd = (key, v) => setSheet?.(prev => ({ ...prev, quoteMarginAdd: { ...toTempTierAdd(prev.quoteMarginAdd), [key]: Math.max(0, Number(v) || 0) } }));
  // 가견적서 표시 — 1개 이상은 켜 둠 (견적서와 같음). 방식마다 따로 저장 (수출 quoteShownTiersMoq / 내수 quoteShownTiers)
  const toggleShown = (key) => setSheet?.(prev => {
    const cur = tempShownTiers(prev);
    const next = cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key];
    if (next.length === 0) return prev;
    return { ...prev, [tempShownTiersField(prev)]: tempTiers(prev).map(t => t.key).filter(k => next.includes(k)) };
  });
  const resetMargins = () => setSheet?.(prev => ({ ...prev, ...tempDefaultMargins(prev) }));

  return (
    <div className="mt-3 border-2 border-emerald-300 bg-emerald-50/40 rounded-lg p-3 space-y-2">
      {/* 머리줄 — 제목 · 시장 · [기본값으로] · 가견적서 PDF·엑셀 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold text-emerald-800 flex items-center gap-1.5 flex-wrap">
          <DollarSign className="w-3.5 h-3.5" /> 영업 견적 시뮬레이션 — 견적서와 같은 계산
          <span className={`text-[10px] font-bold rounded px-1.5 py-0.5 border ${isExport ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-blue-600 text-white border-blue-600'}`}>
            {isExport ? '수출 $' : '내수 ₩'} · {rateLabel(market)} ₩{num(rate)}
          </span>
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={resetMargins} title="구간별 매출이익율·YD당 정액을 견적서 기본값으로"
            className="flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
            <RotateCcw className="w-3 h-3" /> 기본값으로
          </button>
          {onExport && <ExportButtons label="가견적서" onPdf={() => onExport(sheet, 'pdf')} onExcel={() => onExport(sheet, 'excel')} />}
        </div>
      </div>

      {/* 거래 구분 — 브랜드 직거래 / 도매상(YD당 정액 없음) (견적서와 같음) */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-extrabold text-slate-500">거래 구분</span>
        <div className="flex bg-slate-100 p-0.5 rounded-lg gap-0.5">
          {SALES_CHANNELS.map(c => {
            const on = tempSalesChannel(sheet) === c.key;
            return (
              <button key={c.key} type="button" aria-pressed={on} title={c.hint}
                onClick={() => { if (!on) patch({ quoteSalesChannel: c.key }); }}
                className={`px-2.5 py-1 rounded-md font-bold ${on ? `bg-white shadow-sm ${c.key === SALES_CHANNEL_WHOLESALE ? 'text-orange-600' : 'text-indigo-600'}` : 'text-slate-400'}`}>
                {c.label}
              </button>
            );
          })}
        </div>
        {wholesale && <span className="text-orange-600 font-bold">도매상 — YD당 정액을 판매가에 안 더해요</span>}
      </div>

      {/* 소량 견적 방식 (수출) — 서차지 표 넣기 · 시험성적서 컬러당 (견적서와 같은 부품) */}
      {moq && (
        <SurchargeTableToggle
          checked={sheet?.quoteShowSurcharge === true}
          onChange={(v) => patch({ quoteShowSurcharge: v })}
          testFee={testFee}
          chemIncluded={!exclude.excludeChem}
          chemParts={chemIncludedParts(quote, 'ko')}
          docLabel="가견적서"
        />
      )}

      {/* 외관검사 · 시험성적서 제외 (견적서와 같은 버튼) */}
      <ExcludeToggles
        label="이 가설계서"
        visual={exclude.excludeVisual}
        chem={exclude.excludeChem}
        onChange={(field, value) => patch({ [field]: value })}
        note={moq
          ? "누르면 영업 기준원가에서 그 비용을 빼고, 가견적서에 '불포함'(시험성적서는 '컬러당 금액 별도')으로 적혀요."
          : "누르면 영업 기준원가에서 그 비용을 빼고, 가견적서에 '불포함'으로 적혀요."}
      />

      {/* 구간별 판매가 표 */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <div className="min-w-[470px]">
          <div className="grid bg-slate-100 text-[10px] font-extrabold" style={priceGrid(tiers.length)}>
            <div />
            {groups.map((g, gi) => (
              <div key={g.key} title={g.hint} style={{ gridColumn: `span ${g.count}` }}
                className={`py-1 text-center ${gi > 0 ? 'border-l-2 border-slate-300' : ''} ${g.key === 'mcq' ? 'text-blue-700' : 'text-amber-700'}`}>
                {g.label}
              </div>
            ))}
          </div>
          <PriceRow tiers={tiers} label="구간" head>
            {(t) => (moq && t.key === MOQ_BASE_TIER_KEY
              ? <span className="leading-tight">{tierHead(t, moq)}<span className="block text-[10px] font-bold text-slate-500">MOQ~1,999</span></span>
              : <span>{tierHead(t, moq)}</span>)}
          </PriceRow>
          <PriceRow tiers={tiers} label={`영업 기준원가 (${sym})`} sub={excluding ? `${excludedLabel} 뺀 값` : ''}>
            {(t) => (
              <div className="flex flex-col items-center leading-tight">
                <span className="font-mono text-slate-600">{formatQuotePrice(getBasePrice(item, t.key), currency)}</span>
                {excluding && (
                  <span className="text-[9px] text-slate-400 font-mono line-through" title="빼기 전 (원가 표의 영업 기준원가)">
                    {formatQuotePrice(tempBaseBeforeExclude(calc, sheet, t.key), currency)}
                  </span>
                )}
              </div>
            )}
          </PriceRow>
          <PriceRow tiers={tiers} label="매출이익율 (%)">
            {(t) => (
              <DraftNumberInput step="any" min="0" max="99" value={quote.bulkMarginRate?.[t.key] ?? ''} onValue={(v) => setRate(t.key, v)} placeholder="0"
                className="w-12 border border-emerald-300 rounded px-0.5 py-0.5 text-center font-mono text-[11px] font-bold text-emerald-800 outline-none focus:ring-2 ring-emerald-200 bg-white" />
            )}
          </PriceRow>
          <PriceRow tiers={tiers} label="YD당 정액 (₩)" sub={wholesale ? '도매상 — 안 더함' : isExport ? `원화로 적고 ${rateLabel('export')} ₩${num(rate)}로 $ 환산` : ''}>
            {(t) => (
              <div className="flex flex-col items-center">
                <DraftNumberInput step="any" min="0" value={quote.marginAdd?.[t.key] ?? ''} onValue={(v) => setAdd(t.key, v)} placeholder="0"
                  disabled={wholesale} title={wholesale ? '도매상 — YD당 정액은 판매가에 안 더해요 (브랜드 직거래로 바꾸면 이 값이 다시 더해져요)' : undefined}
                  className="w-12 border border-emerald-300 rounded px-0.5 py-0.5 text-center font-mono text-[11px] font-bold text-slate-700 outline-none focus:ring-2 ring-emerald-200 bg-white disabled:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed" />
                {isExport && Number(quote.marginAdd?.[t.key]) > 0 && (
                  <span className="text-[9px] text-slate-400 font-mono">≈ ${usd(Number(quote.marginAdd[t.key]) / rate)}</span>
                )}
              </div>
            )}
          </PriceRow>
          <PriceRow tiers={tiers} label={`최종 판매가 / yd (${sym})`} strong>
            {(t) => <span className="font-mono">{formatQuotePrice(tempSellPrice(built, t.key), currency)}</span>}
          </PriceRow>
          <PriceRow tiers={tiers} label="가견적서 표시" sub="체크한 구간만 PDF·엑셀에">
            {(t) => {
              const on = shown.includes(t.key);
              return (
                <button type="button" onClick={() => toggleShown(t.key)} aria-pressed={on}
                  title={on ? (shown.length === 1 ? '1개 이상은 켜 둬야 해요' : '가견적서에서 빼기') : '가견적서에 넣기'}
                  className={`inline-flex items-center justify-center w-7 h-6 rounded ${on ? 'text-emerald-700' : 'text-slate-300 hover:text-slate-500'}`}>
                  {on ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                </button>
              );
            }}
          </PriceRow>
        </div>
      </div>

      {/* 가견적서 칸 — Spec · 유효기간 / MCQ 안내 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
        <label className="flex items-center gap-1.5">
          <span className="font-bold text-slate-600 whitespace-nowrap">가견적서 Spec</span>
          <input type="text" value={sheet?.quoteSpec ?? ''} onChange={e => patch({ quoteSpec: e.target.value })}
            placeholder="선택 — 예: C/SP 40/1 SINGLE JERSEY"
            className="w-56 border border-slate-300 rounded px-2 py-1 text-[11px] outline-none focus:ring-2 ring-emerald-200 bg-white" />
        </label>
        <label className="flex items-center gap-1.5">
          <span className="font-bold text-slate-600 whitespace-nowrap">유효기간</span>
          <select value={sheet?.quoteValidityOption || TEMP_DEFAULT_VALIDITY} onChange={e => patch({ quoteValidityOption: e.target.value })}
            className="border border-slate-300 rounded px-1.5 py-1 text-[11px] outline-none focus:ring-2 ring-emerald-200 bg-white">
            {QUOTE_VALIDITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {moq ? (
          <span className="text-slate-500">
            원단 MOQ <b className="font-mono text-teal-700">{item.moqYd ? `${num(toUnitBreak(item.moqYd, quote))} YD` : '—'}</b>
            {' · '}MCQ (컬러당) <b className="font-mono text-orange-600">{num(item.mcqYd)} YD</b>
            <span className="text-slate-400"> · 그보다 적으면 서차지 (아래)</span>
          </span>
        ) : (
          <span className="text-slate-500">
            MCQ (컬러당) <b className="font-mono text-orange-600">{num(item.mcqYd)} YD</b>
            <span className="text-slate-400"> · 300~700YD는 2컬러까지(소량 염색비 포함), 1,000YD 이상은 컬러마다 MCQ 기준</span>
          </span>
        )}
      </div>
      {moq && (
        <SurchargeLine sur={sur} currency={currency} unit="YD" warnings={item.smallLot?.warnings}
          emptyText="원단 MOQ·MCQ를 계산하지 못했어요 — 원사·원가 칸을 확인해 주세요 (원가 설정 ⑨ 소량 견적)." />
      )}
      <p className="text-[10px] text-slate-400">
        판매가 = 영업 기준원가 ÷ (1 − 매출이익율%) + YD당 정액{moq ? ' · 서차지 = 서차지 원가 ÷ (1 − 기본 단가 이익율) → 올림 (정액 안 붙음)' : ''} · 가견적서는 견적서와 같은 양식 (Article = 원단명, 폭·GSM·g/YD 같이) — 견적 이력에는 남지 않아요.
      </p>
    </div>
  );
};
