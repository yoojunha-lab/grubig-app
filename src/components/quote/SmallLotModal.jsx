import React, { useMemo, useRef, useState } from 'react';
import { X, Plus, Layers, AlertTriangle, RotateCcw, Save } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { CostWarningBadge } from '../cost/CostWarnings';
import { GreigeRunningBadge } from './QuoteParts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { num, usd } from '../../utils/helpers';
import { MOQ_QUOTE_TIERS, MOQ_BASE_TIER_KEY, GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';
import {
  normalizeSmallOrder, isSmallLotRow, normalizeRunning, formatQuotePrice, getItemTierRate, getTierAddRaw,
  getMarginAddCurrency, quoteUnit, fromUnitQty, toUnitBreak, rowUnitQty, rowUnitSplit, isWholesaleQuote, getCustomExclude, tierScreenName,
} from '../../utils/quoteModel';

/**
 * 소량 견적 창 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E)
 *  원단 하나 · 컬러별 수량을 넣으면 컬러마다 단가 = 기본 단가(그 수량의 단가 구간) + MOQ 서차지 + MCQ 서차지 (정확한 수량으로)
 *  [별도 견적에 넣기]로 별도 견적 줄로 넣음 (같은 원단은 한 줄만 — 일반 줄·러닝 생지 줄이 있으면 그 줄이 소량 견적 줄로 바뀜)
 *  ① 원단 (원단 MOQ·MCQ)  ② 컬러별 수량 (최소 미달은 경고만)  ③ 컬러별 단가  ④ 이익율 · YD당 정액 (비우면 그 단가 구간 값 — 기준 견적과 같음)
 *  계산: useQuotation.previewSmallLotRow (별도 견적 줄과 같은 계산) · 모양: RunningGreigeModal과 같음
 *  M 견적서: 컬러별 수량은 M로 넣고 YD로 바꿔 계산 (넣은 M는 smallOrder.colorQtysM — 견적서에 그대로), 단가도 M당
 *  생지 러닝 아이템 (2026-12-13 7차): MOQ 없음 · 단가 구간 2,000YD부터 · MCQ 서차지만. 시험성적서는 2,000YD 단가 몫 그대로
 *   (1,000YD 이하면 견적서에 '시험성적서 비용 별도' — quoteModel 7-B절)
 */

const BLANK_FORM = { rowId: null, fabricId: '', colorQtys: ['', ''], colorNames: ['', ''], marginRate: '', marginAdd: '' };
const NO_ROWS = [];
const isBlank = (v) => v === undefined || v === null || v === '';
const toInput = (v) => (isBlank(v) ? '' : String(v));
const isFormEmpty = (f) => f.colorQtys.every(v => isBlank(String(v).trim())) && f.colorNames.every(v => isBlank(String(v).trim()))
  && isBlank(String(f.marginRate).trim()) && isBlank(String(f.marginAdd).trim());
const tierOf = (key) => MOQ_QUOTE_TIERS.find(t => t.key === key) || MOQ_QUOTE_TIERS.find(t => t.key === MOQ_BASE_TIER_KEY);

// 별도 견적 줄 → 창 입력값. 소량 견적 줄이면 그 조건(견적서 단위), 러닝 생지 줄이면 컬러별 수량, 일반 줄이면 수량을 컬러수로 고르게 나눈 칸
const formFromRow = (row, quote) => {
  const small = normalizeSmallOrder(row?.smallOrder);
  const split = small || normalizeRunning(row?.running);
  const qty = Math.round(rowUnitQty(row, quote));
  const colors = Math.round(Number(row?.colors) || 0);
  const even = qty > 0 && colors > 0
    ? Array.from({ length: colors }, (_, i) => String(Math.floor(qty / colors) + (i < qty % colors ? 1 : 0)))
    : ['', ''];
  const colorQtys = split ? rowUnitSplit(row, quote).map(String) : even;
  return {
    rowId: row.id,
    fabricId: String(row.fabricId ?? ''),
    colorQtys,
    colorNames: colorQtys.map((_, i) => small?.colorNames?.[i] || ''),
    marginRate: toInput(row.marginRate),
    marginAdd: toInput(row.marginAdd),
  };
};

export const SmallLotModal = ({
  initialRowId = null,   // 고칠 별도 견적 줄 id (없으면 새로 — 원단부터 고름)
  quote,                 // 작성 중인 견적
  fabrics = [],          // 원단 리스트
  preview,               // (draft) => useQuotation.previewSmallLotRow 결과
  onSave,                // (draft) => 넣었으면 true
  onRelease,             // (rowId) => 일반 별도 견적 줄로 되돌렸으면 true
  onClose,
}) => {
  const customItems = quote?.customItems || NO_ROWS;
  const [form, setForm] = useState(() => {
    const row = initialRowId ? customItems.find(r => r.id === initialRowId) : null;
    return row ? formFromRow(row, quote) : BLANK_FORM;
  });
  const [leavePending, setLeavePending] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const savingRef = useRef(false);   // 처리 중 잠금 — 빠르게 두 번 눌러도 한 번만 (팝업 규약)

  // 저장 안 한 변경 확인 — 새로 넣을 때는 빈 양식 기준, 고칠 때는 열 때 값 기준 (팝업 규약)
  const [guardInitial] = useState(() => (initialRowId ? null : BLANK_FORM));
  const guard = useUnsavedGuard(form, true, { initial: guardInitial });

  const isEdit = !!initialRowId;
  const targetRow = form.rowId ? customItems.find(r => r.id === form.rowId) || null : null;
  const targetIsSmall = isSmallLotRow(targetRow);
  const targetIsRunning = !!normalizeRunning(targetRow?.running);
  const currency = quote?.currency === 'USD' ? 'USD' : 'KRW';
  const isUsd = currency === 'USD';
  const fmt = (v) => (isUsd ? `$${usd(v)}` : `₩${num(v)}`);
  const unit = quoteUnit(quote);
  const isM = unit === 'M';
  const wholesale = isWholesaleQuote(quote);
  const chemOut = getCustomExclude(quote).excludeChem;   // 별도 견적 [시험성적서 제외] — 켜면 단가에서 빼고 견적서에 '시험성적서 비용 미포함' 한 줄

  // ── 입력 확인 ── (막는 것: 원단 · 빈 컬러 칸. 최소 미달은 경고만 — 대표님 결정)
  const colorNums = form.colorQtys.map(v => Math.round(Number(v) || 0));   // 넣은 값 (견적서 단위)
  const badColors = colorNums.map(q => !(q > 0));
  const total = colorNums.reduce((sum, q) => sum + Math.max(0, q), 0);
  const problems = [];
  if (!form.fabricId) problems.push('원단을 골라 주세요.');
  if (colorNums.length === 0) problems.push('컬러를 1개 이상 넣어 주세요.');
  else if (badColors.some(Boolean)) problems.push('비어 있는 컬러 칸이 있어요. (안 쓰는 칸은 ✕로 지워 주세요)');
  const ready = problems.length === 0;

  // ── 계산 — 입력이 다 채워졌을 때만 ──
  const draft = useMemo(() => ({
    rowId: form.rowId,
    fabricId: form.fabricId,
    smallOrder: isM
      ? { colorQtys: form.colorQtys.map(v => (isBlank(String(v).trim()) ? '' : String(fromUnitQty(v, quote)))), colorQtysM: form.colorQtys, colorNames: form.colorNames }
      : { colorQtys: form.colorQtys, colorNames: form.colorNames },
    marginRate: form.marginRate,
    marginAdd: form.marginAdd,
  }), [form, isM, quote]);
  const pv = useMemo(() => (ready && preview ? preview(draft) : null), [ready, preview, draft]);
  const row = pv?.row || null;
  const snap = row?.smallLot || null;
  const pricing = pv?.pricing || null;
  const fabricMissing = ready && !pv;
  const tier = tierOf(row?.smallCalc?.tierKey);
  // 단가 구간 이름 — 기본 단가(1,000YD 원가)는 '기본 단가', 나머지는 견적서 단위 ('2,000 YD' / '2,000 M' — 견적서 화면과 같은 말, quoteModel.tierScreenName)
  const tierName = tierScreenName(tier, quote);

  // 원단 MOQ·MCQ · 소량 최소 (견적서 단위 — M는 50M 올림, quoteModel.toUnitBreak)
  const moqUnit = snap ? toUnitBreak(snap.moqYd, quote) : null;
  const greigeRunning = snap?.greigeRunning === true;   // 생지 러닝 아이템 — MOQ 없음 · 2,000YD 단가부터
  const testSeparate = greigeRunning && !chemOut && total > 0 && total <= GREIGE_RUNNING_TEST_SEPARATE_MAX;   // 1,000 이하 — 견적서에 '시험성적서 비용 별도'
  const mcqUnit = snap ? toUnitBreak(snap.mcqYd, quote) : null;
  const minTotalUnit = toUnitBreak(snap?.minTotalYd ?? 300, quote);
  const minColorUnit = toUnitBreak(snap?.minColorYd ?? 150, quote);
  const totalShort = total > 0 && total < minTotalUnit;
  const colorShort = colorNums.map(q => q > 0 && q < minColorUnit);

  // ④ 이익율·정액 기본값 — 그 단가 구간 값 (기준 견적과 같음)
  const tierKey = row?.smallCalc?.tierKey || tier.key;
  const rateDefault = getItemTierRate(null, quote, tierKey);
  const surRateDefault = getItemTierRate(null, quote, MOQ_BASE_TIER_KEY);   // 비웠을 때 서차지 이익율 = 기본 단가 이익율 (smallLotRowPricing surRate)
  const addDefaultRaw = getTierAddRaw(quote, tierKey);
  const addSym = getMarginAddCurrency(quote) === 'USD' ? '$' : '₩';

  // ── 원단 고르기 (새로 넣을 때) — 별도 견적에 이미 있는 원단은 그 줄을 고침 ──
  const fabricOptions = useMemo(() => {
    const inCustom = new Map(customItems.map(r => [String(r.fabricId), r]));
    return (fabrics || []).map(f => {
      const r = inCustom.get(String(f.id));
      const tag = !r ? '' : isSmallLotRow(r) ? '  (별도 견적에 있음 · 소량 견적)' : normalizeRunning(r.running) ? '  (별도 견적에 있음 · 러닝 생지)' : '  (별도 견적에 있음)';
      return { id: String(f.id), name: `${f.article || ''} · ${f.itemName || ''}${tag}` };
    });
  }, [fabrics, customItems]);

  const lastFabricRef = useRef(form.fabricId);
  const selectFabric = (fabricId) => {
    const id = String(fabricId || '');
    if (!id) { setForm(prev => ({ ...prev, fabricId: '', rowId: null })); return; }
    if (id === String(form.fabricId || '')) return; // 고른 원단을 다시 누름 — 적은 값을 저장된 값으로 덮어쓰지 않게
    const switching = !!lastFabricRef.current && lastFabricRef.current !== id;
    lastFabricRef.current = id;
    const base = switching ? BLANK_FORM : form;
    const existing = customItems.find(r => String(r.fabricId) === id) || null;
    const isSmall = isSmallLotRow(existing);
    if (!existing) {
      setForm({ ...base, fabricId: id, rowId: null });
    } else if (isSmall) {
      setForm(formFromRow(existing, quote));   // 이미 있는 소량 견적 줄 — 그 조건을 불러옴
    } else {
      // 일반 줄 · 러닝 생지 줄 — 비어 있는 칸만 그 줄 값으로
      const fromRow = formFromRow(existing, quote);
      setForm({
        ...base,
        fabricId: id,
        rowId: existing.id,
        ...(base.colorQtys.every(v => isBlank(v)) ? { colorQtys: fromRow.colorQtys, colorNames: fromRow.colorNames } : {}),
        marginRate: isBlank(base.marginRate) ? fromRow.marginRate : base.marginRate,
        marginAdd: isBlank(base.marginAdd) ? fromRow.marginAdd : base.marginAdd,
      });
    }
    if (isSmall || isFormEmpty(base)) guard.rebase();
  };

  const setField = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const setColor = (i, value) => setForm(prev => ({ ...prev, colorQtys: prev.colorQtys.map((v, idx) => (idx === i ? value : v)) }));
  const setColorName = (i, value) => setForm(prev => ({ ...prev, colorNames: prev.colorQtys.map((_, idx) => (idx === i ? value : (prev.colorNames[idx] || ''))) }));
  const addColor = () => setForm(prev => ({ ...prev, colorQtys: [...prev.colorQtys, ''], colorNames: [...prev.colorQtys.map((_, idx) => prev.colorNames[idx] || ''), ''] }));
  const removeColor = (i) => setForm(prev => ({
    ...prev,
    colorQtys: prev.colorQtys.filter((_, idx) => idx !== i),
    colorNames: prev.colorQtys.map((_, idx) => prev.colorNames[idx] || '').filter((_, idx) => idx !== i),
  }));

  // ── 넣기 · 닫기 · 해제 ──
  const save = () => {
    if (savingRef.current) return false;
    if (!ready) { setShowErrors(true); return false; }
    savingRef.current = true;
    const ok = onSave(draft) === true;
    if (!ok) savingRef.current = false;
    return ok;
  };
  const handleSave = () => { if (save()) onClose(); };
  const requestClose = () => { if (guard.isDirty()) setLeavePending(true); else onClose(); };
  const saveAndClose = () => { setLeavePending(false); if (save()) onClose(); };
  const handleRelease = () => {
    if (!targetRow || savingRef.current) return;
    if (!window.confirm(
      `소량 견적 조건을 빼고 일반 별도 견적 줄로 되돌릴까요?\n\n` +
      `수량·컬러수(${num(rowUnitQty(targetRow, quote))}${unit} · ${num(targetRow.colors)}컬러)는 그대로 두고, 컬러별로 고르게 나눈 기준으로 다시 계산해요.`
    )) return;
    if (onRelease(targetRow.id)) onClose();
  };

  const saveLabel = form.rowId ? '저장' : '별도 견적에 넣기';
  const sectionCls = 'bg-white border border-slate-200 rounded-xl p-3 md:p-4';

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[9990] bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto px-2 md:px-6" onClose={requestClose}>
        <div className="w-full max-w-3xl bg-slate-50 rounded-2xl shadow-2xl my-2 md:my-6" onClick={e => e.stopPropagation()}>

          {/* 머리줄 */}
          <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 rounded-t-2xl px-4 md:px-5 py-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-extrabold text-slate-800 flex items-center gap-2">
                <span className="bg-orange-500 text-white p-1.5 rounded-lg shadow-sm"><Layers className="w-4 h-4" /></span>
                소량 견적
                {isEdit && targetRow && <span className="font-mono text-sm text-orange-700 uppercase">{targetRow.article}</span>}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                원단 하나 · 컬러별 수량으로 — 컬러마다 단가 = <b>기본 단가</b> + <b>MOQ 서차지</b>(총수량이 원단 MOQ보다 적을 때) + <b>MCQ 서차지</b>(그 컬러가 원단 MCQ보다 적을 때)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline text-[11px] text-slate-400 whitespace-nowrap">
                {isUsd ? '수출 $' : '내수 ₩'}{wholesale ? ' · 도매상' : ''}
              </span>
              <button type="button" onClick={requestClose} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg" title="닫기"><X className="w-5 h-5" /></button>
            </div>
          </div>

          <div className="p-3 md:p-5 space-y-3">
            {/* ① 원단 */}
            <section className={sectionCls}>
              <h3 className="text-sm font-extrabold text-slate-700 mb-2">① 원단</h3>
              {isEdit ? (
                <div className="text-sm font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                  <span className="uppercase">{targetRow?.article}</span>
                  <span className="text-slate-500 font-medium">{targetRow?.itemName}</span>
                  <CostWarningBadge warnings={row?.costWarnings || targetRow?.costWarnings} />
                </div>
              ) : (
                <SearchableSelect value={form.fabricId} options={fabricOptions} onChange={selectFabric} placeholder="Article·원단명으로 검색" />
              )}
              {row && (
                <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1.5 flex-wrap">
                  <span>{row.widthCut}/{row.widthFull}" · {row.gsm}g</span>
                  {snap && (greigeRunning
                    ? <><GreigeRunningBadge /><span className="font-bold text-teal-700">MOQ 없음 · MCQ {num(mcqUnit)}{unit}/컬러 · 수량 상관없이 {num(GREIGE_RUNNING_START_QTY)}{unit} 단가</span></>
                    : <span className="font-bold text-orange-700">원단 MOQ {num(moqUnit)}{unit} · MCQ {num(mcqUnit)}{unit}/컬러</span>
                  )}
                  {!isEdit && <CostWarningBadge warnings={row.costWarnings} />}
                </div>
              )}
              {form.rowId && targetRow && !targetIsSmall && (
                <div className="mt-2 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                  이 원단은 별도 견적에 {targetIsRunning ? '러닝 생지 줄' : '일반 줄'}({num(rowUnitQty(targetRow, quote))}{unit} · {num(targetRow.colors)}컬러)로 있어요. [{saveLabel}] 버튼을 누르면 그 줄이 소량 견적으로 바뀌어요. (같은 원단은 한 줄만)
                </div>
              )}
              {!isEdit && form.rowId && targetIsSmall && (
                <div className="mt-2 text-[11px] font-bold text-orange-800 bg-orange-50 border border-orange-200 rounded-lg px-3 py-1.5">
                  이 원단은 이미 소량 견적 줄로 있어서 그 조건을 불러왔어요. 저장하면 그 줄을 고쳐요.
                </div>
              )}
              {fabricMissing && (
                <div className="mt-2 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">원단이 삭제되어 다시 계산할 수 없어요.</div>
              )}
              {row && !snap && (
                <div className="mt-2 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                  이 원단은 소량 견적 서차지를 계산하지 못했어요 (원가 설정 ⑨ 소량 견적 확인).
                </div>
              )}
            </section>

            {/* ② 컬러별 수량 */}
            <section className={sectionCls}>
              <h3 className="text-sm font-extrabold text-slate-700 mb-2">
                ② 컬러별 수량 <span className="text-red-400">*</span>
                <span className="font-medium text-slate-400 text-xs"> — 소량 최소: 원단당 {num(minTotalUnit)}{unit} · 컬러당 {num(minColorUnit)}{unit} (모자라도 넣을 수 있어요 — 확인만)</span>
              </h3>
              {isM && (
                <div className="text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1 mb-1.5">
                  M 견적서 — 컬러별 수량은 M로 넣어요. 원가는 YD로 바꿔서 계산해요 (1,000M = 1,094YD).
                </div>
              )}
              <div className="flex flex-wrap items-start gap-2">
                {form.colorQtys.map((v, i) => {
                  const line = pricing?.lines?.[i];
                  return (
                    <div key={i} className="w-[104px]">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-0.5">
                        <span>컬러 {i + 1}</span>
                        {form.colorQtys.length > 1 && (
                          <button type="button" onClick={() => removeColor(i)} title="이 컬러 칸 지우기" className="text-slate-400 hover:text-red-500"><X className="w-3 h-3" /></button>
                        )}
                      </div>
                      <input type="text" value={form.colorNames[i] || ''} onChange={e => setColorName(i, e.target.value)} placeholder="이름 (선택)" maxLength={40}
                        title="견적서에 나갈 컬러 이름 (예: BLACK) — 비우면 COLOR 1, 2 …"
                        className="w-full mb-1 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold uppercase text-slate-700 outline-none focus:ring-2 ring-orange-200 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400" />
                      <div className="relative">
                        <input type="number" min="1" step="1" value={v} onChange={e => setColor(i, e.target.value)} placeholder="수량"
                          className={`w-full border rounded-lg pl-2 pr-7 py-1.5 text-right text-sm font-mono font-bold outline-none focus:ring-2 ring-orange-200 ${badColors[i] && showErrors ? 'border-red-300 bg-red-50 text-red-600' : colorShort[i] ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-300 text-slate-800'}`} />
                        <span className={`absolute right-2 top-2 text-[11px] pointer-events-none ${isM ? 'font-bold text-teal-600' : 'text-slate-400'}`}>{unit}</span>
                      </div>
                      {isM && colorNums[i] > 0 && <div className="text-[11px] text-slate-400 mt-0.5 leading-tight">= {num(fromUnitQty(colorNums[i], quote))}YD</div>}
                      {colorShort[i] && <div className="text-[11px] text-amber-700 font-bold mt-0.5 leading-tight">최소 {num(minColorUnit)}{unit} 미달</div>}
                      {line && line.mcqSur > 0 && <div className="text-[11px] text-orange-700 mt-0.5 leading-tight">MCQ +{fmt(line.mcqSur)}</div>}
                    </div>
                  );
                })}
                <button type="button" onClick={addColor}
                  className="mt-[47px] h-[34px] px-2.5 rounded-lg border border-dashed border-orange-300 text-orange-700 text-xs font-bold hover:bg-orange-50 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> 컬러
                </button>
              </div>
              <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
                <span>합계 <b className="font-mono text-slate-800">{num(total)}{unit} · {colorNums.length}컬러</b></span>
                {row?.smallCalc && <span className="text-slate-500">단가 구간 <b className="text-slate-700">{tierName}{tier.key === MOQ_BASE_TIER_KEY ? ` (MOQ ~ 1,999${unit})` : ''}</b></span>}
                {snap && total > 0 && greigeRunning && (
                  <span className="text-teal-700 font-bold">생지 러닝 — MOQ 서차지 없음{testSeparate ? ` · ${num(GREIGE_RUNNING_TEST_SEPARATE_MAX)}${unit} 이하라 견적서에 '시험성적서 비용 별도'` : ''}</span>
                )}
                {snap && total > 0 && !greigeRunning && (
                  pricing?.moqSur > 0
                    ? <span className="font-bold text-orange-700">원단 MOQ {num(moqUnit)}{unit}보다 적어 MOQ 서차지 +{fmt(pricing.moqSur)}</span>
                    // 서차지가 0인데 적힌 원단 MOQ보다는 적은 수량 — '○○ 이상'이라고 틀리게 말하지 않게 (2026-12-22)
                    //  M 견적서는 원단 MOQ를 50M 올려 적어서(1,000YD → 950M) 그 바로 아래(915~949M)는 실제로는 MOQ 이상 (서차지는 넣은 수량 그대로 계산)
                    : total < moqUnit
                      ? <span className="text-slate-500" title={isM ? `견적서에는 원단 MOQ를 50M 단위로 올려 ${num(moqUnit)}M로 적어요 (실제 ${num(snap.moqYd)}YD). 서차지는 넣은 수량 그대로 계산해요.` : undefined}>MOQ 서차지 없음</span>
                      : <span className="text-slate-500">원단 MOQ {num(moqUnit)}{unit} 이상 — MOQ 서차지 없음</span>
                )}
              </div>
              {(totalShort || colorShort.some(Boolean)) && (
                <div className="mt-2 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  소량 최소 미달 — {[totalShort ? `총 ${num(total)}${unit} < ${num(minTotalUnit)}${unit}` : '', colorShort.some(Boolean) ? `${colorShort.filter(Boolean).length}컬러가 ${num(minColorUnit)}${unit} 미만` : ''].filter(Boolean).join(' · ')}. 넣을 수는 있지만 견적서 약관의 최소 오더보다 적어요.
                </div>
              )}
            </section>

            {/* ③ 컬러별 단가 */}
            <section className={sectionCls}>
              <h3 className="text-sm font-extrabold text-slate-700 mb-2">③ 컬러별 단가 <span className="font-medium text-slate-400 text-xs">— {unit}당 ({isUsd ? '$' : '₩'}) · 견적서에 컬러마다 한 줄</span></h3>
              {!pricing ? (
                <p className="text-xs text-slate-400 py-3 text-center">원단·컬러별 수량을 넣으면 계산돼요.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-[11px] text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 text-left font-bold">컬러</th>
                        <th className="py-1.5 text-right font-bold">수량</th>
                        <th className="py-1.5 text-right font-bold">기본 단가</th>
                        <th className="py-1.5 text-right font-bold text-orange-700">MOQ 서차지</th>
                        <th className="py-1.5 text-right font-bold text-orange-700">MCQ 서차지</th>
                        <th className="py-1.5 text-right font-extrabold text-slate-700">단가</th>
                        <th className="py-1.5 text-right font-bold">금액</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pricing.lines.map((l, i) => (
                        <tr key={i}>
                          <td className="py-1.5 font-bold text-slate-600 uppercase">{form.colorNames[i]?.trim() || `컬러 ${i + 1}`}</td>
                          <td className="py-1.5 text-right font-mono">{num(l.qty)}{unit}</td>
                          <td className="py-1.5 text-right font-mono text-slate-600">{formatQuotePrice(pricing.base, currency)}</td>
                          <td className="py-1.5 text-right font-mono text-orange-700">{pricing.moqSur > 0 ? `+${fmt(pricing.moqSur)}` : '–'}</td>
                          <td className="py-1.5 text-right font-mono text-orange-700">{l.mcqSur > 0 ? `+${fmt(l.mcqSur)}` : '–'}</td>
                          <td className="py-1.5 text-right font-mono font-extrabold text-orange-800 text-sm">{formatQuotePrice(l.price, currency)}</td>
                          <td className="py-1.5 text-right font-mono text-slate-600">{fmt(l.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-200">
                      <tr>
                        <td className="py-1.5 font-extrabold text-slate-700">합계</td>
                        <td className="py-1.5 text-right font-mono font-bold">{num(pricing.totalQty)}{unit}</td>
                        <td colSpan={4} className="py-1.5 text-right text-[11px] text-slate-500">평균 {pricing.totalQty > 0 ? formatQuotePrice(pricing.total / pricing.totalQty, currency) : '—'}/{unit}</td>
                        <td className="py-1.5 text-right font-mono font-extrabold text-slate-800">{fmt(pricing.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                  <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                    원가 — 기본 {formatQuotePrice(row?.basePrice ?? null, currency)}/YD ({tier.key === MOQ_BASE_TIER_KEY ? '1,000YD' : tier.label} 원가 · {chemOut ? '시험성적서 뺌 — 견적서에 \'시험성적서 비용 미포함\'' : greigeRunning ? `시험성적서는 ${tier.label} 단가 몫만${testSeparate ? ' — 견적서에 \'시험성적서 비용 별도\'' : ''}` : `시험성적서 ${pricing.lines.length}컬러 포함`} · 위험마진 포함)
                    · MOQ 서차지 원가 {fmt(row?.smallCalc?.moqCost || 0)}/YD · 서차지는 이익율만 적용(정액 없음)하고 {fmt(snap?.unit || (isUsd ? 0.05 : 50))} 단위로 올려요. 금액은 화면에서만 보여요.
                  </p>
                </div>
              )}
            </section>

            {/* ④ 이익율 · YD당 정액 */}
            <section className={sectionCls}>
              <h3 className="text-sm font-extrabold text-slate-700 mb-2">④ 이익율 · YD당 정액 <span className="font-medium text-slate-400 text-xs">— 비우면 그 단가 구간 값 (기준 견적과 같음)</span></h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-start">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">이익율 (%)</label>
                  <input type="number" step="any" value={form.marginRate} onChange={e => setField('marginRate', e.target.value)} placeholder={String(rateDefault)}
                    className="w-full bg-white border border-indigo-200 rounded-lg px-2 py-1.5 text-right text-sm font-bold text-indigo-700 outline-none focus:border-indigo-500 placeholder:text-slate-400 placeholder:font-normal" />
                  <p className="text-[11px] text-slate-400 mt-0.5">비우면 {tierName} {rateDefault}% · {tierKey === MOQ_BASE_TIER_KEY ? '서차지에도 같은 이익율' : `서차지는 기본 단가 ${surRateDefault}%`} (넣으면 서차지도 그 값)</p>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">YD당 정액 ({addSym})</label>
                  <input type="number" step="any" value={wholesale ? '' : form.marginAdd} disabled={wholesale} onChange={e => setField('marginAdd', e.target.value)}
                    placeholder={wholesale ? '도매상 — 안 더함' : String(addDefaultRaw)}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-right text-sm font-bold text-slate-700 outline-none focus:border-indigo-400 placeholder:text-slate-400 placeholder:font-normal disabled:bg-slate-100" />
                  <p className="text-[11px] text-slate-400 mt-0.5">{wholesale ? '도매상 견적은 정액 없이 (이익율만)' : `비우면 ${tierName} ${addSym}${num(addDefaultRaw)} · 서차지에는 안 붙음`}</p>
                </div>
                <div className="md:col-span-2 text-right">
                  <div className="text-[11px] font-bold text-slate-500">기본 단가 / {unit}</div>
                  <div className="font-mono text-xl font-extrabold text-orange-800">{formatQuotePrice(pricing?.base ?? null, currency)}</div>
                  <div className="text-[11px] text-slate-400">+ 서차지 → 컬러별 단가 (③)</div>
                </div>
              </div>
            </section>
          </div>

          {/* 아래 버튼줄 */}
          <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 rounded-b-2xl px-4 md:px-5 py-3">
            {showErrors && problems.length > 0 && (
              <div className="mb-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 text-red-700">
                <div className="text-[11px] font-extrabold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> 아래를 채워야 넣을 수 있어요</div>
                <ul className="text-[11px] pl-5 list-disc">{problems.map(p => <li key={p}>{p}</li>)}</ul>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {isEdit && targetIsSmall && (
                <button type="button" onClick={handleRelease}
                  title="소량 견적 조건을 빼고 일반 별도 견적 줄로 (수량·컬러수 그대로, 컬러별로 고르게 나눈 기준)"
                  className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-slate-500 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
                  <RotateCcw className="w-3.5 h-3.5" /> 소량 견적 해제
                </button>
              )}
              <p className="text-[11px] text-slate-400 leading-snug mr-auto max-w-sm">
                별도 견적서에는 컬러마다 한 줄(수량 · 단가)로 나가고, '이 수량·컬러 구성에만 적용' 약관이 붙어요.
              </p>
              <button type="button" onClick={requestClose} className="px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200">닫기</button>
              <button type="button" onClick={handleSave} disabled={fabricMissing}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-600 rounded-lg hover:bg-orange-700 shadow-sm disabled:opacity-50">
                <Save className="w-3.5 h-3.5" /> {saveLabel}
              </button>
            </div>
          </div>
        </div>
      </ModalBackdrop>

      <UnsavedChangesDialog
        open={leavePending}
        message="소량 견적에 넣지 않은 변경사항이 있어요. 별도 견적에 넣고 나갈까요?"
        onSave={saveAndClose}
        onDiscard={onClose}
        onKeepEditing={() => setLeavePending(false)}
      />
    </>
  );
};
