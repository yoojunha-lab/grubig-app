import React, { useState } from 'react';
import { AlertTriangle, Layers, Pencil, Plus, Trash2, Warehouse, X } from 'lucide-react';
import { CounselSection } from '../counsel/CounselParts';
import { CT, MINI_BTN, MINI_MAIN, MINI_PLAIN } from '../counsel/counselTableStyle';
import { DropMenu } from '../common/DropMenu';
import { ExpandButton } from '../common/ExpandButton';
import { CostWarningBadge, COST_WARNING_TITLE } from '../cost/CostWarnings';
import { QuoteExportMenu } from './QuoteExportMenu';
import { QUOTE_TAG } from './quoteTableStyle';
import { ArticlePaste, DevSourceBadge, GreigeRunningBadge, RunningGreigeBadge, SmallLotBadge, ToggleButton } from './QuoteParts';
import { useOpenRows } from '../../hooks/useOpenRows';
import { num, roundUsd, usd } from '../../utils/helpers';
import { DEV_QUOTE_SOURCE, MOQ_BASE_TIER_KEY } from '../../constants/quote';
import {
  calcCustomQuotePrice, calcUnitAmount, formatColorSplit, formatQuotePrice, formatUnitPrice, fromUnitQty, getCustomRowAddRaw, getCustomRowRate, getItemTierRate, getMarginAddCurrency,
  getTierAddRaw, isGreigeRunningItem, isMoqQuote, isNewMarginModel, isSmallLotRow, isWholesaleQuote, normalizeRunning, quoteUnit, rowUnitQty, rowUnitSplit, smallLotMinWarning,
  smallLotRowPricing, toQuoteCurrencyAdd, toUnitBreak, toUnitMcq, toUnitQty,
} from '../../utils/quoteModel';

// ============================================================
// 견적서 — '별도 견적' 칸 (2026-12-30 기준 견적과 같은 모양으로 — 예전 QuotationPage의 별도 견적 칸)
//  수량 · 컬러를 바꿔 원가부터 다시 계산하는 줄 (예: 300YD 3컬러). 바이어에게는 기준 견적서와 따로 나감
//  줄 하나 = 한 줄 — 수량 · 컬러 · 이익율 · 정액은 그 자리에서 고침. ▸는 컬러별 수량 · 원가 · 염색 최소 청구
//  [+ 견적 넣기 ▾]: 원단 고르기 · 소량 견적(컬러마다 기본 + MOQ · MCQ 서차지 — SmallLotModal) · 러닝 생지 견적(미리 짜 둔 생지 — RunningGreigeModal)
//   소량 견적 · 러닝 생지 줄의 수량 · 컬러는 [고치기] 창에서
//  M 견적서면 수량을 M로 넣고 YD로 바꿔 계산 (1,000M → 1,094YD). 계산은 utils/quoteModel · hooks/domains/useQuotation
// ============================================================

const isEmpty = (v) => v === null || v === undefined;
const numInput = 'w-full h-6 bg-white border rounded px-1 text-right text-xs font-mono font-bold outline-none';

export const QuoteCustomSection = ({ quotation, fold, quoteRate, onOpenPicker, onOpenSmall, onOpenRunning, onPdf, onExcel }) => {
  const { quoteInput: quote, handleCustomItemChange, handleRemoveCustomItems, handleCustomExcludeChange, handleGridPaste } = quotation;
  const { openIds, toggle, setAll } = useOpenRows();
  const [selected, setSelected] = useState([]);   // 체크한 줄 id

  const list = quote.customItems || [];
  const currency = quote.currency;
  const isUsd = currency === 'USD';
  const isLegacy = (quote.items || []).length > 0 && !isNewMarginModel(quote);
  const isMoq = isMoqQuote(quote);
  const isWholesale = isWholesaleQuote(quote);
  const unit = quoteUnit(quote);
  const isM = unit === 'M';
  const unitPrice = (yd) => formatUnitPrice(yd, quote, currency);
  const money = (v) => (isEmpty(v) ? '—' : isUsd ? `$${usd(v)}` : `￦${num(v)}`);
  const ydHint = (yd, what) => (isM && !isEmpty(yd) ? `YD ${what} ${formatQuotePrice(yd, currency)} × 1.0936 (1M = 1.0936YD)` : '');
  const addBasis = getMarginAddCurrency(quote);
  const showAddUsd = isUsd && addBasis === 'KRW';
  const addInUsd = (v) => `≈ $${usd(roundUsd(toQuoteCurrencyAdd(v, { ...quote, exchangeRate: quoteRate || quote.exchangeRate })))}`;

  // ── 줄 (PC 표 · 휴대폰 카드가 같이 씀) ──
  const rows = list.map((row, i) => {
    const running = normalizeRunning(row.running);               // 러닝 생지 줄 — 수량 · 컬러는 창에서
    const small = isSmallLotRow(row);                            // 소량 견적 줄 — 컬러마다 단가
    const pricing = small ? smallLotRowPricing(row, quote, currency) : null;   // 견적서 단위 (M 견적서는 M당)
    const price = small ? null : calcCustomQuotePrice(row, quote, currency);
    const qty = Number(row.qty) || 0;                            // 저장 · 원가 계산 수량 (늘 YD)
    const colors = Number(row.colors) || 0;
    const unitQty = rowUnitQty(row, quote);                      // 견적서 단위 수량 (M 견적서는 넣은 M)
    const mcq = Number(row.mcqYd) > 0 ? toUnitMcq(Number(row.mcqYd), quote) : 0;
    const perColor = unitQty > 0 && colors > 0 ? Math.round(unitQty / colors) : 0;
    // MCQ 미달 — 견적서에 나가는 단위끼리 비교. 러닝 생지 줄은 컬러마다 실제 수량으로 셈 · 소량 견적 줄은 서차지로 이미 들어감
    const underColors = running && mcq > 0 ? rowUnitSplit(row, quote).filter(q => q < mcq).length : 0;
    const underMcq = small ? '' : running ? (underColors > 0 ? `MCQ 미달 ${underColors}컬러` : '') : (perColor > 0 && mcq > 0 && perColor < mcq ? 'MCQ 미달' : '');
    const tierKey = row.smallCalc?.tierKey || MOQ_BASE_TIER_KEY;
    const prices = pricing ? pricing.lines.map(l => l.price) : [];
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    return {
      row, i, id: row.id, running, small, pricing, price, qty, colors, unitQty, mcq, perColor, underMcq,
      split: running || small ? formatColorSplit(row, { quote }) : '',
      priceText: small ? (pricing ? (lo === hi ? formatQuotePrice(lo, currency) : `${formatQuotePrice(lo, currency)}~${isUsd ? usd(hi) : num(hi)}`) : '—') : unitPrice(price),
      // 총액 = 판매가 × 수량 (소량 견적 줄은 컬러별 단가 × 컬러별 수량 합계). 화면에서만 보임
      amount: small ? (pricing ? pricing.total : null) : calcUnitAmount(price, unitQty, quote, currency),
      // 비워 두면 쓰는 값 — 이익율은 수량이 속한 구간 값, 정액은 0 (소량 견적 줄은 그 단가 구간 값)
      rateDefault: small ? getItemTierRate(null, quote, tierKey) : getCustomRowRate({ ...row, marginRate: null }, quote),
      addDefault: small ? (isWholesale ? 0 : getTierAddRaw(quote, tierKey)) : getCustomRowAddRaw({ ...row, marginAdd: null }, quote),
      smallWarn: small ? smallLotMinWarning(row, quote) : '',
      greige: isGreigeRunningItem(row),
    };
  });
  const ids = rows.map(r => r.id);
  const sel = selected.filter(id => ids.includes(id));
  const toggleSel = (id) => setSelected(sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]);
  const allSel = rows.length > 0 && sel.length === rows.length;
  const allOpen = rows.length > 0 && rows.every(r => openIds.has(r.id));
  const paste = (text) => { fold.setOpen(true); return handleGridPaste(text, 'custom'); };

  const dyeText = (dye) => (Array.isArray(dye.perColorKgs)
    ? `컬러별 생지 ${dye.perColorKgs.map(kg => num(kg)).join(' / ')}kg — 완성 kg가 ${num(dye.minKg)}kg보다 적은 컬러는 모자란 kg만큼 더 청구`
    : !isEmpty(dye.perColorFinishedKg)
      ? `컬러당 완성 ${num(dye.perColorFinishedKg)}kg — ${num(dye.minKg)}kg보다 적어 모자란 kg만큼 더 청구`
      : `컬러당 생지 ${num(dye.perColorKg)}kg → ${num(dye.minKg)}kg로 청구`);

  // ── 줄 부품 ──
  const amber = `${QUOTE_TAG} bg-amber-50 border-amber-200 text-amber-800`;
  const flags = (r) => (
    <>
      {r.row.sourceType === DEV_QUOTE_SOURCE && <DevSourceBadge />}
      {r.running && <RunningGreigeBadge greigeQty={r.running.greigeQty} />}
      {r.small && <SmallLotBadge />}
      {r.greige && <GreigeRunningBadge />}
      <CostWarningBadge warnings={r.row.costWarnings} className="!py-0.5" />
      {r.underMcq && <span className={amber} title={`원단 MCQ ${num(r.mcq)}${unit}/컬러 — 이보다 적어요`}>{r.underMcq}</span>}
      {r.smallWarn && <span className={amber} title={r.smallWarn}><AlertTriangle className="w-3 h-3" /> 소량 최소 미달</span>}
      {r.row.dye?.minApplied && <span className={`${QUOTE_TAG} bg-rose-50 border-rose-200 text-rose-700`} title={`염색 최소 청구가 원가에 들어 있어요 — ${dyeText(r.row.dye)}`}>염색 최소 청구</span>}
    </>
  );
  // M 견적서는 M로 넣은 값을 YD로 바꿔 저장 (1,000M → 1,094YD)
  const qtyField = (r) => {
    if (r.running || r.small) return <span className="font-mono font-bold text-xs text-slate-800" title={`컬러별 ${r.split} ${unit} — [고치기] 창에서 바꿔요`}>{num(r.unitQty)}</span>;
    const blank = r.row.qty === '' || isEmpty(r.row.qty);
    return (
      <input type="number" min="1" step="1" value={isM ? (blank ? '' : toUnitQty(r.row.qty, quote)) : (r.row.qty ?? '')} placeholder={unit} aria-label={`${r.row.article} 수량`}
        onChange={e => { const v = e.target.value; handleCustomItemChange(r.id, { qty: isM && v.trim() !== '' ? fromUnitQty(v, quote) : v }); }}
        title={`오더 총수량 (${unit})${isM ? ` — 원가는 YD로 바꿔서 계산해요${r.qty > 0 ? ` (지금 ${num(r.qty)}YD)` : ''}` : ''}${r.perColor > 0 ? ` · 컬러당 ${num(r.perColor)}${unit}` : ''}`}
        className={`${numInput} focus:border-amber-500 ${r.qty > 0 ? 'border-slate-300 text-slate-800' : 'border-red-300 text-red-600'}`} />
    );
  };
  const colorsField = (r) => (r.running || r.small ? <span className="font-mono font-bold text-xs text-slate-800">{num(r.colors)}</span> : (
    <input type="number" min="1" step="1" value={r.row.colors ?? ''} onChange={e => handleCustomItemChange(r.id, { colors: e.target.value })} placeholder="컬러" aria-label={`${r.row.article} 컬러 수`} title="컬러 수 — 시험성적서 · 염색을 컬러마다 따로 계산해요"
      className={`${numInput} focus:border-amber-500 ${r.colors > 0 ? 'border-slate-300 text-slate-800' : 'border-red-300 text-red-600'}`} />
  ));
  const rateField = (r) => (
    <input type="number" step="any" value={r.row.marginRate ?? ''} onChange={e => handleCustomItemChange(r.id, { marginRate: e.target.value })} placeholder={String(r.rateDefault)} aria-label={`${r.row.article} 이익율`} title={`비워 두면 수량 구간 기본값 ${r.rateDefault}%`}
      className={`${numInput} border-indigo-200 text-indigo-700 focus:border-indigo-500 placeholder-slate-400`} />
  );
  // 도매상 견적은 정액 없음 — 칸 잠금 (넣어 둔 값은 남아 있어서 브랜드 직거래로 바꾸면 다시 씀)
  const addField = (r) => (
    <input type="number" step="any" value={isWholesale ? '' : (r.row.marginAdd ?? '')} disabled={isWholesale} onChange={e => handleCustomItemChange(r.id, { marginAdd: e.target.value })} aria-label={`${r.row.article} 정액`}
      placeholder={isWholesale ? '안 더함' : addBasis === 'USD' ? usd(r.addDefault) : num(r.addDefault)}
      title={isWholesale ? '도매상 견적 — YD당 정액은 안 더해요' : `${r.small ? '비워 두면 그 단가 구간의 정액 (서차지에는 안 붙음)' : '비워 두면 0'}${showAddUsd && Number(r.row.marginAdd) > 0 ? ` · ${addInUsd(r.row.marginAdd)}` : ''}`}
      className={`${numInput} border-slate-200 text-slate-700 focus:border-indigo-400 placeholder-slate-400 disabled:bg-slate-100 disabled:cursor-not-allowed`} />
  );
  const showBox = (r) => (
    <input type="checkbox" checked={r.row.show !== false} onChange={e => handleCustomItemChange(r.id, { show: e.target.checked })} aria-label={`${r.row.article} 견적서에 넣기`} title="바이어 견적서에 이 줄을 넣기" className="w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
  );
  const actions = (r) => (
    <span className="inline-flex items-center justify-end gap-0.5 align-middle">
      {(r.small || r.running) && (
        <button type="button" onClick={() => (r.small ? onOpenSmall : onOpenRunning)(r.id)} title={r.small ? '컬러별 수량 · 이익율 고치기' : '생지 짠 수량 · 컬러별 수량 · 이익율 고치기'}
          className="h-5 px-1.5 text-[11px] font-bold rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 inline-flex items-center gap-0.5 whitespace-nowrap"><Pencil className="w-3 h-3" /> 고치기</button>
      )}
      <button type="button" onClick={() => handleRemoveCustomItems([r.id])} title="이 줄 빼기" aria-label={`${r.row.article} 빼기`} className={`${CT.icon} align-middle hover:text-red-600 hover:bg-red-50`}><X className="w-3.5 h-3.5" /></button>
    </span>
  );
  const priceTitle = (r) => [
    r.small ? r.pricing?.lines.map((l, i) => `컬러 ${i + 1} ${formatQuotePrice(l.price, currency)}`).join('\n') : ydHint(r.price, '판매가'),
    `원가 ${unitPrice(r.row.basePrice ?? null)}`,
  ].filter(Boolean).join('\n');
  // 펼친 내용
  const detail = (r) => (
    <div className="space-y-0.5 text-[11px] text-slate-600">
      <div className="flex flex-wrap gap-x-4 gap-y-0.5">
        <span><b className="text-slate-500">규격</b> <span className="font-mono">{r.row.widthCut}/{r.row.widthFull}" · {r.row.gsm} GSM</span> · 원단 MCQ <span className="font-mono">{num(r.mcq)}{unit}</span>/컬러</span>
        {r.split
          ? <span title={isM ? `원가는 YD로 바꿔서 계산해요 — ${formatColorSplit(r.row)}YD` : undefined}><b className="text-slate-500">컬러별 수량</b> <span className="font-mono">{r.split} {unit}</span>{r.running && <span title="편직처 기록이라 M 견적서에서도 YD예요"> · 생지 짠 수량 <span className="font-mono">{num(r.running.greigeQty)}YD</span></span>}</span>
          : r.perColor > 0 && <span><b className="text-slate-500">컬러당</b> <span className="font-mono">{num(r.perColor)}{unit}</span></span>}
        <span title={ydHint(r.row.basePrice ?? null, '원가') || undefined}><b className="text-slate-500">원가</b> <span className="font-mono">{unitPrice(r.row.basePrice ?? null)}</span></span>
      </div>
      {r.pricing && r.pricing.lines.map((l, i) => (
        <div key={i}><b className="text-slate-500">컬러 {i + 1}</b> <b className="font-mono text-emerald-800">{formatQuotePrice(l.price, currency)}</b> <span className="text-slate-500">= 기본 {formatQuotePrice(r.pricing.base, currency)}{r.greige ? '' : ` + MOQ ${formatQuotePrice(r.pricing.moqSur, currency)}`} + MCQ {formatQuotePrice(l.mcqSur, currency)}</span></div>
      ))}
      {r.pricing && r.pricing.moqSur > 0 && <div>원단 MOQ <span className="font-mono">{num(toUnitBreak(r.row.smallLot?.moqYd, quote))}{unit}</span>보다 적어서 MOQ 서차지가 붙어요</div>}
      {r.row.dye?.minApplied && <div className="font-bold text-rose-700">염색 최소 청구 포함 — {dyeText(r.row.dye)}</div>}
      {r.smallWarn && <div className="font-bold text-amber-700">소량 최소 미달 · {r.smallWarn}</div>}
      {(r.row.costWarnings || []).length > 0 && <div className="font-bold text-red-600">{COST_WARNING_TITLE}: {r.row.costWarnings.join(' / ')}</div>}
    </div>
  );
  const checkBox = (r) => (
    <label className="flex items-center justify-center py-1 cursor-pointer">
      <input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggleSel(r.id)} aria-label={`${r.row.article} 고르기`} className="w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
    </label>
  );

  const addItems = [
    { key: 'fabric', icon: Plus, tone: 'text-indigo-700', label: '원단 고르기', desc: '원단 관리에서 찾아 넣고, 수량 · 컬러를 바꿔요', onPick: () => { fold.setOpen(true); onOpenPicker(); } },
    isMoq && { key: 'small', icon: Layers, tone: 'text-orange-700', label: '소량 견적', desc: '컬러별 수량을 넣으면 컬러마다 단가 (기본 + MOQ · MCQ 서차지)', onPick: () => onOpenSmall(null) },
    { key: 'running', icon: Warehouse, tone: 'text-teal-700', label: '러닝 생지 견적', desc: '미리 짜 둔 생지로 받는 오더 — 생지 짠 수량 · 컬러별 수량으로 계산', onPick: () => onOpenRunning(null) },
  ];
  const warnN = rows.filter(r => (r.row.costWarnings || []).length > 0).length;
  const summary = rows.length
    ? rows.map(r => `${r.row.article || '-'} ${num(r.unitQty)}${unit} ${r.priceText}`).join(' · ')
    : `수량 · 컬러를 정해 따로 계산하는 견적 (예: 300${unit} 3컬러)`;

  return (
    <CounselSection fold={fold} title="별도 견적" count={list.length} summary={summary}
      status={warnN > 0 ? <span className={`${QUOTE_TAG} bg-red-50 border-red-200 text-red-600`}>원가 확인 {warnN}</span> : null}
      actions={(
        <>
          {!isLegacy && <DropMenu items={addItems} title="별도 견적 넣기" width={300} className={`${MINI_BTN} ${MINI_MAIN}`}><Plus className="w-3 h-3" /> 견적 넣기</DropMenu>}
          {list.length > 0 && <QuoteExportMenu quote={quote} kinds={['special']} onPdf={onPdf} onExcel={onExcel} className={`${MINI_BTN} ${MINI_PLAIN}`} />}
        </>
      )}>
      {!isLegacy && (
        <div className="mb-1.5 flex flex-wrap items-start gap-x-2 gap-y-1">
          <ArticlePaste onAdd={paste} ariaLabel="별도 견적 Article 붙여넣기" />
          {list.length > 0 && (
            <span className="ml-auto flex flex-wrap items-center gap-1 min-h-[28px]">
              <ToggleButton on={quote.customExcludeVisual === true} onClick={() => handleCustomExcludeChange('excludeVisual', quote.customExcludeVisual !== true)}
                title="누르면 별도 견적 모든 줄의 원가에서 외관검사 비용을 빼고, 별도 견적서에 '외관검사 비용 미포함' 한 줄이 나가요">외관검사 제외</ToggleButton>
              <ToggleButton on={quote.customExcludeChem === true} onClick={() => handleCustomExcludeChange('excludeChem', quote.customExcludeChem !== true)}
                title={`누르면 별도 견적 모든 줄의 원가에서 시험성적서(이화학) 비용을 빼고, 별도 견적서에 '시험성적서 비용 미포함' 한 줄이 나가요${isMoq ? '\n안 누르면 소량 견적 줄은 실제 컬러 수만큼 들어가요' : ''}`}>시험성적서 제외</ToggleButton>
              {sel.length > 0 && <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap ml-1">{sel.length}줄 고름</span>}
              <button type="button" disabled={!sel.length} onClick={() => { if (handleRemoveCustomItems(sel)) setSelected([]); }} title={sel.length ? '고른 줄을 빼요' : '줄 앞을 체크하면 누를 수 있어요'}
                className={`${MINI_BTN} ${MINI_PLAIN} hover:!text-red-600`}><Trash2 className="w-3 h-3" /> 빼기</button>
            </span>
          )}
        </div>
      )}

      {list.length === 0 ? (
        <div className="py-3 px-2 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded">
          {isLegacy ? '아주 옛날 방식 견적에는 별도 견적을 넣을 수 없어요.' : '수량 · 컬러를 정해 따로 견적할 때 써요. Article을 붙여넣거나 [+ 견적 넣기 ▾], 또는 기준 견적에서 체크하고 [별도 견적으로 복사]를 눌러요.'}
        </div>
      ) : (
        <>
          {/* 휴대폰 — 줄마다 카드 */}
          <div className="sm:hidden border border-slate-200 divide-y divide-slate-200">
            {rows.map(r => {
              const open = openIds.has(r.id);
              return (
                <div key={r.id} className={`p-2 space-y-1.5 ${sel.includes(r.id) ? 'bg-amber-50/60' : ''} ${r.row.show === false ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-1">
                    <span className="w-5 shrink-0">{checkBox(r)}</span>
                    <ExpandButton open={open} name={r.row.article} hint="컬러별 수량 · 원가" onClick={() => toggle(r.id)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1"><b className="font-mono text-xs text-slate-800 uppercase">{r.row.article}</b>{flags(r)}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.row.itemName}</div>
                    </div>
                    {actions(r)}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    {[[`수량 (${unit})`, qtyField(r)], ['컬러', colorsField(r)], ['이익율 %', rateField(r)], ['정액', addField(r)]].map(([label, field]) => (
                      <span key={label}><span className="block text-[10px] text-slate-500">{label}</span>{field}</span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-600">
                    <span>판매가 <b className="font-mono text-xs text-emerald-800">{r.priceText}</b>/{unit}</span>
                    <span>총액 <b className="font-mono">{money(r.amount)}</b></span>
                    <label className="ml-auto flex items-center gap-1 font-bold">{showBox(r)} 견적서</label>
                  </div>
                  {open && detail(r)}
                </div>
              );
            })}
          </div>
          <div className="hidden sm:block overflow-x-auto border border-slate-200">
            <table className="w-full table-fixed text-left min-w-[930px]">
              <thead>
                <tr className={CT.headRow}>
                  <th className="p-0 w-[26px]">
                    <label className="flex items-center justify-center py-1 cursor-pointer" title="모두 고르기">
                      <input type="checkbox" checked={allSel} onChange={() => setSelected(allSel ? [] : ids)} aria-label="모두 고르기" ref={el => { if (el) el.indeterminate = sel.length > 0 && !allSel; }} className="w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
                    </label>
                  </th>
                  <th className="p-0 w-[26px] text-center"><ExpandButton open={allOpen} name="모든 줄" hint="모두 펼치기 — 컬러별 수량 · 원가" onClick={() => setAll(allOpen ? [] : ids)} /></th>
                  <th className="px-1.5 py-1 w-[112px]">ARTICLE</th>
                  <th className="px-1.5 py-1">원단명</th>
                  <th className="px-1.5 py-1 w-[84px] text-right whitespace-nowrap" title={isM ? '수량은 M로 넣어요 (원가는 YD로 바꿔서 계산)' : undefined}>수량 ({unit})</th>
                  <th className="px-1.5 py-1 w-[50px] text-right">컬러</th>
                  <th className="px-1.5 py-1 w-[64px] text-right whitespace-nowrap">이익율 %</th>
                  <th className="px-1.5 py-1 w-[80px] text-right whitespace-nowrap" title={`YD당 정액${isWholesale ? ' — 도매상 견적은 안 더해요' : ''}`}>정액 ({addBasis === 'USD' ? '$' : '₩'})</th>
                  <th className="px-1.5 py-1 w-[124px] text-right whitespace-nowrap">판매가 / {unit}</th>
                  <th className="px-1.5 py-1 w-[100px] text-right" title="판매가 × 수량 — 우리 화면에서만 보여요">총액</th>
                  <th className="px-1 py-1 w-[46px] text-center" title="체크한 줄만 바이어 견적서에 나가요">견적서</th>
                  <th className="w-[86px]" />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const open = openIds.has(r.id);
                  return (
                    <React.Fragment key={r.id}>
                      <tr className={`border-b border-slate-100 hover:bg-slate-50 ${sel.includes(r.id) ? 'bg-amber-50/60' : open ? 'bg-indigo-50/40' : ''} ${r.row.show === false ? 'opacity-60' : ''}`}>
                        <td className="p-0">{checkBox(r)}</td>
                        <td className="p-0 text-center"><ExpandButton open={open} name={r.row.article} hint="컬러별 수량 · 원가" onClick={() => toggle(r.id)} /></td>
                        <td className={CT.td}><div className="font-mono font-extrabold text-xs text-slate-800 uppercase truncate" title={r.row.article}>{r.row.article}</div></td>
                        <td className={CT.td}><div className="flex items-center gap-1 min-w-0 overflow-hidden"><span className="text-xs text-slate-700 truncate" title={r.row.itemName}>{r.row.itemName}</span>{flags(r)}</div></td>
                        <td className="px-1.5 py-0.5 text-right">{qtyField(r)}</td>
                        <td className="px-1 py-0.5 text-right">{colorsField(r)}</td>
                        <td className="px-1 py-0.5 text-right">{rateField(r)}</td>
                        <td className="px-1 py-0.5 text-right">{addField(r)}</td>
                        <td className={`${CT.td} text-right font-mono font-extrabold text-xs text-emerald-800 whitespace-nowrap`} title={priceTitle(r)}>{r.priceText}</td>
                        <td className={`${CT.td} ${CT.mono} text-right`}>{money(r.amount)}</td>
                        <td className="p-0 text-center">{showBox(r)}</td>
                        <td className="px-1 py-0 text-right">{actions(r)}</td>
                      </tr>
                      {open && <tr className={CT.open}><td colSpan={12} className="py-1.5 pl-9 pr-3">{detail(r)}</td></tr>}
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
