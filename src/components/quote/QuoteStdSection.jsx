import React, { useState } from 'react';
import { AlertTriangle, Copy, Info, Plus, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import { CounselSection } from '../counsel/CounselParts';
import { CT, MINI_BTN, MINI_MAIN, MINI_PLAIN } from '../counsel/counselTableStyle';
import { ExpandButton } from '../common/ExpandButton';
import { FoldHead } from '../common/FoldHead';
import { CostWarningBadge, COST_WARNING_TITLE } from '../cost/CostWarnings';
import { QuoteExportMenu } from './QuoteExportMenu';
import { QUOTE_FOLD_KEYS, QUOTE_TAG } from './quoteTableStyle';
import { ArticlePaste, DevSourceBadge, DraftNumberInput, GreigeRunningBadge, SurchargeLine, ToggleButton } from './QuoteParts';
import { useFoldPref } from '../../hooks/useFoldPref';
import { useOpenRows } from '../../hooks/useOpenRows';
import { num, roundUsd, usd } from '../../utils/helpers';
import { DEV_QUOTE_SOURCE, MOQ_BASE_TIER_KEY, MOQ_TIER_GROUPS, QUOTE_TIER_GROUPS } from '../../constants/quote';
import {
  calcQuotePrice, chemIncludedParts, describeCustomRateChanges, describeTierUpgrade, findQuoteTier, formatQuotePrice, formatUnitPrice, getBasePrice, getItemTierRate,
  getMarginAddCurrency, getQuoteTiers, getShownTiers, isGreigeRunningItem, isMoqQuote, isNewMarginModel, isWholesaleQuote, itemSurcharges, itemTierCells, quoteTestFeePerColor,
  quoteUnit, tierPriceInversion, tierQtyLabel, tierScreenName, tierValuesText, toQuoteCurrencyAdd, toUnitBreak, toUnitMcq, toUnitWeight,
} from '../../utils/quoteModel';

// ============================================================
// 견적서 — '기준 견적' 칸 (2026-12-30 고객 상담 원단기타견적과 같은 모양으로 — 예전 QuotationPage의 기준 견적 칸)
//  품목 하나 = 한 줄 (판매가가 바로 보임). 줄을 누르거나 ▸를 누르면 그 원단의 이익율 · 원가 · 서차지
//  [단가 조건] 한 줄 — 모든 품목에 똑같이 쓰는 이익율 · YD당 정액 · 견적서에 넣을 구간 · 서차지 표 · 제외 (접혀 있어도 지금 값이 보임)
//  · 새 견적 = 소량 견적 방식(기본 · 2,000 · 3,000 · 5,000YD + 서차지). 예전 6구간 · 800YD · 추가 마크업 견적은 보낸 그대로 보이고 안내 한 줄
//  · M 견적서면 판매가 · 원가 · MOQ · MCQ · 중량이 모두 M (바이어 견적서와 같은 함수) — YD당 정액 칸만 YD
//  · 단가는 넣을 때 고정 — [현재 원가로 다시 계산]을 누를 때만 바뀜
//  계산은 utils/quoteModel · hooks/domains/useQuotation
// ============================================================

const tierValue = (obj, key) => (obj && typeof obj === 'object' ? (obj[key] ?? '') : '');
const priceCls = 'font-mono font-extrabold text-xs text-emerald-800 whitespace-nowrap';
const rateInput = 'w-full h-6 bg-white border border-indigo-200 rounded pl-1 pr-4 text-right text-[11px] font-mono font-bold text-indigo-700 outline-none focus:border-indigo-500';

export const QuoteStdSection = ({ quotation, quoteRate, onOpenPicker, onCopied, onPdf, onExcel }) => {
  const {
    quoteInput: quote, handleQuoteSettingChange, handleRecalcQuote, handleQuoteMarginChange, handleBulkMarginRateChange, handleQuoteItemMarginChange, handleToggleShownTier,
    handleResetTierDefaults, handleQuoteExcludeChange, handleGridPaste, handleRemoveItemFromQuote, handleRemoveItemsFromQuote, handleCopyToCustom,
  } = quotation;
  const fold = useFoldPref(QUOTE_FOLD_KEYS.std, true);
  const condFold = useFoldPref(QUOTE_FOLD_KEYS.cond);
  const { openIds, toggle, setAll } = useOpenRows();
  const [selected, setSelected] = useState([]);   // 체크한 품목 (fabricId)

  const items = quote.items || [];
  const currency = quote.currency;
  const isLegacy = items.length > 0 && !isNewMarginModel(quote);   // 아주 옛날(추가 마크업) 견적 — 가격 보존을 위해 고치기를 막음
  const isMoq = isMoqQuote(quote);
  const isWholesale = isWholesaleQuote(quote);
  const unit = quoteUnit(quote);
  const isM = unit === 'M';
  const tiers = getQuoteTiers(quote);                 // 이 견적의 구간 (예전 800YD 견적은 800YD 그대로)
  const shownTiers = getShownTiers(quote);
  const shownKeys = shownTiers.map(t => t.key);
  const tierName = (t) => tierScreenName(t, quote);
  const unitPrice = (yd) => formatUnitPrice(yd, quote, currency);
  // M 견적서 — 화면에는 M만 보여서, 마우스를 올리면 어느 YD 값에서 왔는지
  const ydHint = (yd, what) => (isM && yd !== null && yd !== undefined ? `YD ${what} ${formatQuotePrice(yd, currency)} × 1.0936 (1M = 1.0936YD)` : '');

  // ── 품목 줄 (PC 표 · 휴대폰 카드가 같이 씀) ──
  const seen = new Map();
  const rows = items.map((item, idx) => {
    const id = String(item.fabricId);
    const nth = seen.get(id) || 0;                    // 예전 견적에는 같은 원단이 두 줄일 수 있음
    seen.set(id, nth + 1);
    const cells = itemTierCells(item, shownTiers, quote).map(cell => {
      const own = tierValue(item.marginRate, cell.key);
      const rate = own === '' ? getItemTierRate(item, quote, cell.key) : own;
      return {
        ...cell, rate, tier: findQuoteTier(cell.key) || shownTiers.find(x => x.key === cell.keys[0]),
        price: calcQuotePrice(item, cell.key, quote, currency), base: getBasePrice(item, cell.key),
      };
    });
    return {
      item, idx, id, key: `${id}#${nth}`, cells,
      running: isMoq && isGreigeRunningItem(item),    // 생지 러닝 아이템 — MOQ 없음 · 기본 단가 칸 = 2,000YD 단가 (칸 합침)
      sur: isMoq ? itemSurcharges(item, quote) : null,
      missing: cells.some(c => c.base === null),
      inversion: tierPriceInversion(item, quote),
      ownRate: !isLegacy && cells.some(c => Number(c.rate) !== getItemTierRate(null, quote, c.key)),   // 이 원단만 이익율을 따로 고침
    };
  });
  const missingN = rows.filter(r => r.missing).length;
  const warnN = rows.filter(r => (r.item.costWarnings || []).length > 0).length;
  const inversionN = rows.filter(r => r.inversion).length;
  const allOpen = rows.length > 0 && rows.every(r => openIds.has(r.key));

  const ids = rows.map(r => r.id);
  const sel = selected.filter(id => ids.includes(id));
  const toggleSel = (id) => setSelected(sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]);
  const allSel = rows.length > 0 && ids.every(id => sel.includes(id));

  // 넣으면 그 칸이 펼쳐짐 · 못 넣은 Article을 돌려받음
  const paste = (text) => { fold.setOpen(true); return handleGridPaste(text, 'standard'); };

  // ── 단가 조건 (모든 품목) ──
  const addBasis = getMarginAddCurrency(quote);       // YD당 정액은 원화로 적음 (예전 수출 견적만 $)
  const addSym = addBasis === 'USD' ? '$' : '₩';
  const fmtAdd = (v) => `${addSym}${addBasis === 'USD' ? usd(v) : num(v)}`;
  const showAddUsd = currency === 'USD' && addBasis === 'KRW';
  const addInUsd = (v) => `≈ $${usd(roundUsd(toQuoteCurrencyAdd(v, { ...quote, exchangeRate: quoteRate || quote.exchangeRate })))}`;
  const testFee = isMoq ? quoteTestFeePerColor(quote) : null;
  const feeText = testFee ? (testFee.currency === 'USD' ? `$${num(testFee.amount)}` : `₩${num(testFee.amount)}`) : '';
  const chemParts = isMoq ? chemIncludedParts(quote, 'ko') : '';
  const chemTitle = `누르면 기준 견적 모든 품목의 원가에서 시험성적서(이화학) 비용을 빼고, 견적서에 '시험성적서 비용 미포함' 한 줄이 나가요${testFee
    ? `\n지금: ${quote.excludeChem === true ? '단가에서 뺌' : `단가에 포함${chemParts ? ` (${chemParts})` : ''} · 추가 컬러는`} 컬러당 ${feeText} (우리만 봐요)` : ''}`;
  const condSummary = [
    `이익율 ${tierValuesText(Object.fromEntries(shownKeys.map(k => [k, getItemTierRate(null, quote, k)])), shownKeys)}%`,
    isWholesale ? '정액 없음 (도매상)' : `정액 ${tierValuesText(quote.marginAdd, shownKeys, fmtAdd)}`,
    shownTiers.length < tiers.length && `견적서에 ${shownTiers.map(tierName).join(' · ')}만`,
    isMoq && (quote.showSurchargeTable === true ? '서차지 표 넣음' : '서차지 표 안 넣음'),
    quote.excludeVisual === true && '외관검사 제외',
    quote.excludeChem === true && '시험성적서 제외',
  ].filter(Boolean).join(' · ');
  const tierGroups = (isMoq ? MOQ_TIER_GROUPS : QUOTE_TIER_GROUPS).filter(g => tiers.some(t => t.group === g.key));
  const condTh = 'px-2 py-1 text-left text-[11px] font-bold text-slate-600 whitespace-nowrap bg-slate-50';
  const condTd = 'px-1.5 py-1 align-top';

  const conditions = (
    <div className="mb-1.5 border border-slate-200 rounded">
      <div className={`px-2 py-1 ${condFold.open ? 'bg-slate-50 border-b border-slate-200' : 'hover:bg-slate-50'}`}>
        <FoldHead open={condFold.open} onToggle={condFold.toggle} className="!flex-nowrap overflow-hidden min-h-[22px]"
          titleCls="text-xs font-extrabold text-slate-700 whitespace-nowrap shrink-0" title="단가 조건"
          summary={<span className="text-[11px] font-bold text-slate-600 truncate min-w-0" title={condSummary}>{condSummary}</span>}
          right={<span className="text-[11px] text-slate-500 truncate">모든 품목에 똑같이 — 한 원단만 다르게는 아래 줄을 눌러요</span>} />
      </div>
      {condFold.open && (
        <div className="p-2 space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] table-fixed border-collapse border border-slate-200 [&_tr>*]:border [&_tr>*]:border-slate-200">
              <thead>
                {tierGroups.length > 1 && (
                  <tr>
                    <th className={`${condTh} w-[104px]`} />
                    {tierGroups.map(g => <th key={g.key} colSpan={tiers.filter(t => t.group === g.key).length} title={g.hint} className="py-0.5 text-[10px] font-bold text-slate-500 bg-slate-50">{g.label}</th>)}
                  </tr>
                )}
                <tr>
                  <th className={`${condTh} w-[104px]`}>구간</th>
                  {tiers.map(t => (
                    <th key={t.key} className="px-1 py-1 text-center text-[11px] font-extrabold text-slate-700 bg-slate-50 whitespace-nowrap" title={isMoq && t.key === MOQ_BASE_TIER_KEY ? `원단 MOQ ~ 1,999${unit} — 그보다 적으면 서차지` : undefined}>{tierName(t)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th className={condTh} title="체크한 구간만 아래 표와 바이어 견적서에 나와요">견적서에 넣기</th>
                  {tiers.map(t => (
                    <td key={t.key} className="p-0 text-center">
                      <label className="flex items-center justify-center h-7 cursor-pointer"><input type="checkbox" checked={shownKeys.includes(t.key)} onChange={() => handleToggleShownTier(t.key)} aria-label={`${tierName(t)} 견적서에 넣기`} className="w-3.5 h-3.5 accent-indigo-600" /></label>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className={condTh} title="판매가 = 기준원가 ÷ (1 − 이익율%) + YD당 정액. 바꾸면 모든 품목의 이 구간 이익율이 바뀌어요 (품목마다 따로 고친 값도)">이익율 (%)</th>
                  {tiers.map(t => (
                    <td key={t.key} className={condTd}>
                      <div className="relative">
                        <DraftNumberInput step="any" value={tierValue(quote.bulkMarginRate, t.key)} onValue={(v) => handleBulkMarginRateChange(t.key, v)} aria-label={`${tierName(t)} 이익율`} placeholder="0" className={rateInput} />
                        <span className="absolute right-1 top-1 text-[10px] text-slate-400 font-bold pointer-events-none">%</span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className={condTh} title={`YD당 금액으로 적어요${isM ? ' (M 견적서는 M 판매가에 환산돼 들어가요)' : ''}${showAddUsd ? ` · 수출 견적은 견적 환율 ₩${num(quoteRate)}로 나눠 $로 더해요` : ''}`}>
                    YD당 정액 ({addSym})
                    {isWholesale && <span className="block text-[10px] text-orange-600">도매상 — 안 더함</span>}
                    {addBasis === 'USD' && <span className="block text-[10px] text-amber-700">예전 수출 견적</span>}
                  </th>
                  {tiers.map(t => (
                    <td key={t.key} className={`${condTd} ${isWholesale ? 'opacity-40' : ''}`}>
                      <DraftNumberInput step="any" value={tierValue(quote.marginAdd, t.key)} onValue={(v) => handleQuoteMarginChange('add', t.key, v)} aria-label={`${tierName(t)} 정액`} placeholder="0"
                        disabled={isWholesale} title={isWholesale ? '도매상 견적 — 정액은 판매가에 안 더해요 (브랜드 직거래로 바꾸면 이 값이 다시 더해져요)' : undefined}
                        className="w-full h-6 bg-white border border-slate-200 rounded px-1.5 text-right text-[11px] font-mono font-bold text-slate-700 outline-none focus:border-indigo-400 disabled:bg-slate-100 disabled:cursor-not-allowed" />
                      {showAddUsd && <div className="text-[10px] font-mono text-slate-500 text-right mt-0.5">{addInUsd(quote.marginAdd?.[t.key])}</div>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {isMoq && (
              <ToggleButton tone="teal" on={quote.showSurchargeTable === true} onClick={() => handleQuoteSettingChange('showSurchargeTable', quote.showSurchargeTable !== true)}
                title={quote.showSurchargeTable === true ? '견적서에 품목마다 MOQ · MCQ 서차지 표와 예시 줄이 나가요' : "끄면 견적서에는 '소량은 요청 시 서차지로 견적' 한 줄만 — 바이어가 물어보면 켜고 다시 뽑아요"}>서차지 표 넣기</ToggleButton>
            )}
            <ToggleButton on={quote.excludeVisual === true} onClick={() => handleQuoteExcludeChange('excludeVisual', quote.excludeVisual !== true)}
              title="누르면 기준 견적 모든 품목의 원가에서 외관검사 비용을 빼고, 견적서에 '외관검사 비용 미포함' 한 줄이 나가요">외관검사 제외</ToggleButton>
            <ToggleButton on={quote.excludeChem === true} onClick={() => handleQuoteExcludeChange('excludeChem', quote.excludeChem !== true)} title={chemTitle}>시험성적서 제외</ToggleButton>
            <button type="button" onClick={handleResetTierDefaults} title="구간별 이익율 · 정액을 기본값으로" className={`${MINI_BTN} ${MINI_PLAIN} ml-auto`}><RotateCcw className="w-3 h-3" /> 기본값으로</button>
          </div>
        </div>
      )}
    </div>
  );

  // ── 안내 한 줄 (예전 방식 견적) ──
  const tierUpgrade = describeTierUpgrade(quote);   // '800YD → 700YD' (예전 구간 견적이 아니면 '')
  const customRateChanges = tierUpgrade ? describeCustomRateChanges(quote) : '';
  const toMoqTip = '지금 방식(소량은 서차지)으로 바꾸려면 [복제] → [확인]을 눌러요.';
  const notice = (tone, children) => (
    <div className={`mb-1.5 flex items-start gap-1.5 rounded border px-2 py-1 text-[11px] leading-relaxed ${tone === 'amber' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-sky-50 border-sky-200 text-sky-900'}`}>
      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span>{children}</span>
    </div>
  );
  const notices = isLegacy
    ? notice('amber', <><b>아주 옛날 방식 견적</b>이라 단가를 고칠 수 없어요 (보낸 그대로 보이고 PDF · 엑셀은 뽑을 수 있어요). 새 단가는 새 견적서로 만들어 주세요.</>)
    : (
      <>
        {tierUpgrade && notice('sky', <><b>예전 구간으로 만든 견적이에요 ({tierUpgrade}).</b> 바이어에게 보낸 그대로 보여요. [현재 원가로 다시 계산]을 누르면 지금 구간으로 바뀌어요.{customRateChanges && ` 단, ${customRateChanges}.`} {toMoqTip}</>)}
        {!isMoq && !tierUpgrade && notice('sky', <><b>예전 6구간 견적이에요.</b> 6구간 그대로 보이고 고쳐져요. {toMoqTip}</>)}
      </>
    );

  // ── 줄 부품 ──
  const flags = (r) => (
    <>
      {r.item.sourceType === DEV_QUOTE_SOURCE && <DevSourceBadge />}
      {r.running && <GreigeRunningBadge />}
      <CostWarningBadge warnings={r.item.costWarnings} className="!py-0.5" />
      {r.missing && <span className={`${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`} title="예전에 넣은 품목이라 단가가 없는 구간이 있어요. [현재 원가로 다시 계산]을 누르면 채워져요 (지워진 원단은 안 채워져요)">다시 계산 필요</span>}
      {r.inversion && <span className={`${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`} title={`수량이 많은데 더 비싸요: ${r.inversion}`}><AlertTriangle className="w-3 h-3" /> 단가 뒤집힘</span>}
      {r.ownRate && <span className={`${QUOTE_TAG} bg-sky-50 border-sky-200 text-sky-800`} title={r.cells.map(c => `${tierName(c.tier)} ${c.rate}%`).join(' · ')}>이익율 따로</span>}
    </>
  );
  const priceTitle = (c) => [
    c.base === null ? '이 구간 단가가 없어요 — [현재 원가로 다시 계산]' : `원가 ${unitPrice(c.base)}${isLegacy ? '' : ` · 이익율 ${c.rate}%`}`,
    ydHint(c.price, '판매가'),
    c.anyQty && `생지 러닝 아이템 — 수량 상관없이 ${tierQtyLabel(c.tier, quote)} 단가 (견적서에 칸을 합쳐 '수량 무관')`,
  ].filter(Boolean).join('\n');
  const rateField = (r, c) => (isLegacy ? null : (
    <div className="relative">
      <DraftNumberInput step="any" value={c.rate} onValue={(v) => handleQuoteItemMarginChange(r.idx, c.key, v)} aria-label={`${r.item.article} ${tierName(c.tier)} 이익율`} placeholder="0" title="이 원단만의 이익율 (%)" className={rateInput} />
      <span className="absolute right-1 top-1 text-[10px] text-slate-400 font-bold pointer-events-none">%</span>
    </div>
  ));
  const moqText = (r) => (r.running ? '없음' : r.item.moqYd ? num(toUnitBreak(r.item.moqYd, quote)) : '—');
  const extra = (r) => (
    <div className="space-y-0.5 text-[11px] text-slate-600">
      {isMoq && <SurchargeLine sur={r.sur} currency={currency} unit={unit} warnings={r.item.smallLot?.warnings} testSeparate={quote.excludeChem !== true} />}
      {r.inversion && <div className="font-bold text-amber-700">수량이 많은데 더 비싸요: {r.inversion}</div>}
      {(r.item.costWarnings || []).length > 0 && <div className="font-bold text-red-600">{COST_WARNING_TITLE}: {r.item.costWarnings.join(' / ')}</div>}
    </div>
  );
  const removeBtn = (r) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); handleRemoveItemFromQuote(r.idx); }} title="빼기" aria-label={`${r.item.article} 빼기`} className={`${CT.icon} align-middle hover:text-red-600 hover:bg-red-50`}><X className="w-3.5 h-3.5" /></button>
  );
  const checkBox = (r) => (
    <label className="flex items-center justify-center h-full py-1 cursor-pointer" onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggleSel(r.id)} aria-label={`${r.item.article} 고르기`} className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer" />
    </label>
  );
  const leadCols = isMoq ? 9 : 8;                     // 체크 · ▸ · No · ARTICLE · 원단명 · 폭 · GSM · (MOQ) · MCQ

  // ── 제목 줄 (접혀 있어도 보임) ──
  const status = (
    <>
      {missingN > 0 && <span className={`${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`}>다시 계산 필요 {missingN}</span>}
      {warnN > 0 && <span className={`${QUOTE_TAG} bg-red-50 border-red-200 text-red-600`}>원가 확인 {warnN}</span>}
      {inversionN > 0 && <span className={`${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`}>단가 뒤집힘 {inversionN}</span>}
    </>
  );
  const summary = rows.map(r => `${r.item.article || '-'} ${unitPrice(r.cells[0]?.price ?? null)}`).join(' · ');

  return (
    <CounselSection fold={fold} title="기준 견적" count={items.length} status={status} summary={summary}
      actions={(
        <>
          {!isLegacy && <button type="button" onClick={() => { fold.setOpen(true); onOpenPicker(); }} title="원단 관리에서 찾아 줄마다 [추가]" className={`${MINI_BTN} ${MINI_MAIN}`}><Plus className="w-3 h-3" /> 원단 추가</button>}
          {items.length > 0 && <QuoteExportMenu quote={quote} kinds={['standard']} onPdf={onPdf} onExcel={onExcel} className={`${MINI_BTN} ${MINI_PLAIN}`} />}
        </>
      )}>
      {notices}
      {!isLegacy && conditions}
      {missingN > 0 && !isLegacy && (
        <div className="mb-1.5 flex flex-wrap items-center gap-2 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-900">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> 단가가 비어 있는 품목이 {missingN}개 있어요.
          <button type="button" onClick={handleRecalcQuote} className={`${MINI_BTN} bg-amber-600 text-white border-amber-600 hover:bg-amber-700`}><RefreshCw className="w-3 h-3" /> 현재 원가로 다시 계산</button>
        </div>
      )}

      <div className="mb-1.5 flex flex-wrap items-start gap-x-2 gap-y-1">
        {!isLegacy && <ArticlePaste onAdd={paste} ariaLabel="기준 견적 Article 붙여넣기" />}
        {items.length > 0 && (
          <span className="ml-auto flex items-center gap-1 h-7">
            {sel.length > 0 && <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">{sel.length}개 고름</span>}
            {!isLegacy && (
              <button type="button" disabled={!sel.length} onClick={() => { if (handleCopyToCustom(sel)) { setSelected([]); onCopied(); } }}
                title={sel.length ? '고른 원단을 별도 견적에도 넣어요 (수량 · 컬러를 바꿔 따로 계산)' : '줄 앞을 체크하면 누를 수 있어요'} className={`${MINI_BTN} ${MINI_PLAIN}`}><Copy className="w-3 h-3" /> 별도 견적으로 복사</button>
            )}
            <button type="button" disabled={!sel.length} onClick={() => { if (handleRemoveItemsFromQuote(sel)) setSelected([]); }} title={sel.length ? '고른 원단을 빼요' : '줄 앞을 체크하면 누를 수 있어요'}
              className={`${MINI_BTN} ${MINI_PLAIN} hover:!text-red-600`}><Trash2 className="w-3 h-3" /> 빼기</button>
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-3 px-2 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded">위 칸에 Article을 붙여넣거나 [+ 원단 추가]로 원단을 넣으면 단가가 바로 나와요.</div>
      ) : (
        <>
          {/* 휴대폰 — 품목마다 카드 (단가가 옆으로 밀려 안 보이지 않게) */}
          <div className="sm:hidden border border-slate-200 divide-y divide-slate-200">
            {rows.map(r => {
              const open = openIds.has(r.key);
              return (
                <div key={r.key} className={`p-2 space-y-1.5 ${sel.includes(r.id) ? 'bg-indigo-50/50' : ''}`}>
                  <div className="flex items-start gap-1" onClick={() => toggle(r.key)}>
                    <span className="w-5 shrink-0">{checkBox(r)}</span>
                    <ExpandButton open={open} name={r.item.article} hint="이익율 · 원가 · 서차지" onClick={(e) => { e.stopPropagation(); toggle(r.key); }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1"><b className="font-mono text-xs text-slate-800 uppercase">{r.item.article}</b>{flags(r)}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.item.itemName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{r.item.widthCut}/{r.item.widthFull}" · {r.item.gsm} GSM{isMoq && ` · MOQ ${moqText(r)}`} · MCQ {num(toUnitMcq(r.item.mcqYd, quote))}</div>
                    </div>
                    {removeBtn(r)}
                  </div>
                  <div className="grid grid-cols-3 min-[360px]:grid-cols-4 gap-1 text-center">
                    {r.cells.map(c => (
                      <span key={c.keys.join('_')} style={c.span > 1 ? { gridColumn: `span ${Math.min(c.span, 3)}` } : undefined}>
                        <span className="block text-[10px] text-slate-500">{c.anyQty ? '수량 무관' : tierName(c.tier)}</span>
                        <b className="font-mono text-xs text-emerald-800">{unitPrice(c.price)}</b>
                        {open && <span className="block mt-0.5">{rateField(r, c)}<span className="block text-[10px] text-slate-500">원가 {unitPrice(c.base)}</span></span>}
                      </span>
                    ))}
                  </div>
                  {open && extra(r)}
                </div>
              );
            })}
          </div>
          <div className="hidden sm:block overflow-x-auto border border-slate-200">
            <table className="w-full table-fixed text-left" style={{ minWidth: `${(isMoq ? 600 : 550) + shownTiers.length * 80}px` }}>
              <thead>
                <tr className={CT.headRow}>
                  <th className="p-0 w-[26px]">
                    <label className="flex items-center justify-center py-1 cursor-pointer" title="모두 고르기">
                      <input type="checkbox" checked={allSel} onChange={() => setSelected(allSel ? [] : ids)} aria-label="모두 고르기" ref={el => { if (el) el.indeterminate = sel.length > 0 && !allSel; }} className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer" />
                    </label>
                  </th>
                  <th className="p-0 w-[26px] text-center"><ExpandButton open={allOpen} name="모든 품목" hint="모두 펼치기 — 이익율 · 원가 · 서차지" onClick={() => setAll(allOpen ? [] : rows.map(r => r.key))} /></th>
                  <th className="px-1 py-1 w-7 text-center">No</th>
                  <th className="px-1.5 py-1 w-[112px]">ARTICLE</th>
                  <th className="px-1.5 py-1">원단명</th>
                  <th className="px-1.5 py-1 w-[72px] whitespace-nowrap">폭 (내/외)</th>
                  <th className="px-1.5 py-1 w-[46px] text-right">GSM</th>
                  {isMoq && <th className="px-1.5 py-1 w-[66px] text-right whitespace-nowrap" title={`원단 MOQ (총수량) — 이보다 적으면 MOQ 서차지${isM ? ' · 50M 단위로 올린 값' : ''}`}>MOQ ({unit})</th>}
                  <th className="px-1.5 py-1 w-[66px] text-right whitespace-nowrap" title={`${isMoq ? '원단 MCQ (컬러당) — 이보다 적으면 MCQ 서차지' : '컬러당 최소 수량'}${isM ? ` · ${isMoq ? 50 : 10}M 단위로 올린 값` : ''}`}>MCQ ({unit})</th>
                  {shownTiers.map(t => <th key={t.key} className="px-1.5 py-1 w-[80px] text-right whitespace-nowrap" title={`판매가 / ${unit}${isMoq && t.key === MOQ_BASE_TIER_KEY ? ` · 원단 MOQ ~ 1,999${unit}` : ''}${t.group === 'small' ? ' · 2컬러까지' : ''}`}>{tierName(t)}</th>)}
                  <th className="w-[28px]" />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const open = openIds.has(r.key);
                  return (
                    <React.Fragment key={r.key}>
                      <tr className={`${CT.row} ${sel.includes(r.id) ? 'bg-indigo-50/60' : open ? 'bg-indigo-50/40' : ''}`} onClick={() => toggle(r.key)} title={open ? undefined : '누르면 이익율 · 원가 · 서차지'}>
                        <td className="p-0">{checkBox(r)}</td>
                        <td className="p-0 text-center"><ExpandButton open={open} name={r.item.article} hint="이익율 · 원가 · 서차지" onClick={(e) => { e.stopPropagation(); toggle(r.key); }} /></td>
                        <td className="px-1 py-1 text-center font-mono text-[10px] text-slate-500">{r.idx + 1}</td>
                        <td className={CT.td}><div className="font-mono font-extrabold text-xs text-slate-800 uppercase truncate" title={r.item.article}>{r.item.article}</div></td>
                        <td className={CT.td}><div className="flex items-center gap-1 min-w-0 overflow-hidden"><span className="text-xs text-slate-700 truncate" title={r.item.itemName}>{r.item.itemName}</span>{flags(r)}</div></td>
                        <td className={`${CT.td} ${CT.mono}`}>{r.item.widthCut}/{r.item.widthFull}"</td>
                        <td className={`${CT.td} ${CT.mono} text-right`} title={`${num(toUnitWeight(r.item.gYd, quote))} g/${unit}`}>{r.item.gsm}</td>
                        {isMoq && <td className={`${CT.td} ${CT.mono} text-right`} title={r.running ? '생지 러닝 아이템 — MOQ 없음' : undefined}>{moqText(r)}</td>}
                        <td className={`${CT.td} ${CT.mono} text-right`}>{num(toUnitMcq(r.item.mcqYd, quote))}</td>
                        {r.cells.map(c => (
                          <td key={c.keys.join('_')} colSpan={c.span > 1 ? c.span : undefined} title={priceTitle(c)} className={`${CT.td} ${priceCls} ${c.span > 1 ? 'text-center' : 'text-right'}`}>
                            {unitPrice(c.price)}{c.anyQty && <span className="ml-1 text-[10px] font-sans font-bold text-teal-700">수량 무관</span>}
                          </td>
                        ))}
                        <td className="p-0 text-center">{removeBtn(r)}</td>
                      </tr>
                      {open && (
                        <>
                          {/* 이익율 · 원가 — 위 판매가 칸 바로 아래에 맞춰서 */}
                          <tr className="bg-slate-50/70">
                            <td colSpan={leadCols} className="px-1.5 pt-1.5 text-right text-[11px] text-slate-600 align-top">
                              {!isLegacy && <div className="h-6 flex items-center justify-end"><b>이 원단만 이익율 (%)</b></div>}
                              <div><span className="text-slate-500">중량 <span className="font-mono">{num(toUnitWeight(r.item.gYd, quote))} g/{unit}</span> · </span><b>원가</b></div>
                            </td>
                            {r.cells.map(c => (
                              <td key={c.keys.join('_')} colSpan={c.span > 1 ? c.span : undefined} className="px-1 pt-1.5 align-top">
                                {rateField(r, c)}
                                <div className="px-0.5 text-right text-[11px] font-mono text-slate-600 whitespace-nowrap" title={ydHint(c.base, '원가') || undefined}>{unitPrice(c.base)}</div>
                              </td>
                            ))}
                            <td />
                          </tr>
                          <tr className={CT.open}><td colSpan={leadCols + shownTiers.length + 1} className="pt-0.5 pb-1.5 pl-9 pr-3">{extra(r)}</td></tr>
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </CounselSection>
  );
};
