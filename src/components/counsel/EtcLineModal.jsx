import React, { useMemo, useState } from 'react';
import { X, Check, Calculator, RotateCcw, Plus } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { FoldHead } from '../common/FoldHead';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { useFoldPref } from '../../hooks/useFoldPref';
import { Th, Td, TInput, SectionBar, SectionEn, AutoLegend } from '../design-sheet/SheetCells';
import { HEAD_BTN, HEAD_BTN_PLAIN } from '../design-sheet/sheetCellStyle';
import { autoGapText, autoFillOn, AUTO_FILL, AUTO_BORDER, AUTO_LABEL, AUTO_LABEL_PILL } from '../common/autoCellStyle';
import { NumCell } from '../analysis/AnalysisParts';
import { YarnPickField } from '../yarn/YarnPickerModal';
import { CostBreakdownTable } from '../cost/CostBreakdownTable';
import { FabricLotQtyInputs } from '../fabric/FabricLotQtyInputs';
import { num, clampNum, calculateGYd } from '../../utils/helpers';
import { sumYarnRatio, isYarnRatioComplete } from '../../utils/costModel';
import { MOQ_BASE_TIER_KEY, MOQ_QUOTE_TIERS } from '../../constants/quote';
import {
  formatQuotePrice, fromUnitQty, getKgRate, getSingleRate, getTierAddRaw, isSinglePriceQuote, isWholesaleQuote, quoteUnit, singleMinWarning, splitToUnit, toUnitPrice, toUnitQty,
} from '../../utils/quoteModel';
import { ToggleButton } from '../quote/QuoteParts';
import {
  buildEtcQuote, calcEtcLine, priceEtcLine, settleEtcLine, etcPriceCells, etcChanges, etcCostGroups, etcAdjustAutoText, etcYarnAutoPrice, etcYarnImportCountry,
  etcAutoArticle, etcAutoSpec, etcSingleSpec, validateEtcLine, autoMcqKg, defaultEtcCond, ETC_ADJUST_FIELDS, ETC_AUTO_RESET_LABELS, ETC_MAX_COLORS,
} from '../../utils/etcQuoteModel';
import { MarketBadge } from './CounselParts';
import { COUNSEL_FOLD_KEYS, MINI_BTN, MINI_PLAIN } from './counselTableStyle';
import { EtcPriceTable, EtcPriceRow, EtcShownRow, EtcMarginRows, EtcChangeChips } from './EtcQuoteParts';

// ============================================================
// 원단기타견적 — 견적 줄 고치기 창 (2026-12-28 대표님 요청)
//  불러온 아티클의 폭 · 중량 · 원사 · 원사 단가 · 편직비 · 염가공료 · 후가공 · LOSS · 운임 · 검사비를 이 견적에만 바꿔서 단가를 냄 (또는 새 스펙)
//  왼쪽 = 고치는 칸 (스펙 · 원사 / 원가 조건 — 설계서 '단가' 탭과 같은 표 CostBreakdownTable) | 오른쪽 = 결과 (원가 원래 → 지금 · 판매가 — 넓은 화면은 따라다님)
//  고친 값은 이 견적에만 — 원단 관리 · 설계서 · 원사 라이브러리 · 원가 설정은 그대로. 설계(편직 사양 · 조직도)는 여기서 안 함
//  2026-12-29 컴팩트: 원사는 채운 줄 + 빈 줄 하나만 ([원사 추가]로 더) · LOSS · 정액 · 운임 · 검사비 · MOQ · MCQ는 접는 칸 (직접 넣은 값은 접혀도 보임)
//  [견적에 넣기] = 상담 화면 값에만 (실제 저장은 상담 [저장]) · 닫을 때 '저장할까요?' (useGuardedModal)
//  2026-12-29: 판매가 조건(매출이익율 · YD당 정액 · 견적서에 넣을 구간)도 이 창에서 품목마다 (예전엔 창 밖 '판매가 조건' 칸에서 견적 전체에 하나).
//   [모든 품목에 똑같이]를 켜고 넣으면 다른 품목 조건도 이 값으로 · 새 품목은 앞 품목 조건을 이어받음 · 생지 러닝 체크는 뺌
//  2026-12-30 단일단가 견적(q.priceMode 'single'): 구간 표 대신 MOQ · MCQ · 컬러 수 · 이익율 · 정액 → 단가 하나 (kg 견적과 같은 초록 상자).
//   비운 칸은 자동 · MCQ × 컬러 수가 MOQ보다 많으면 막고 [MOQ를 …으로 맞추기] · M 견적은 M로 넣음 (저장은 YD)
//  계산은 utils/etcQuoteModel — 스펙을 바꾸면 그 스펙에서만 맞던 값(생산 G/YD · MOQ · MCQ)은 자동으로 되돌림 (settleEtcLine)
// ============================================================

const Card = ({ title, en, className = '', children }) => (
  <section className={`bg-white border border-slate-200 rounded-lg p-2.5 min-w-0 ${className}`}>
    <h3 className="text-[13px] font-extrabold text-slate-800 mb-1.5 flex items-center gap-1.5 flex-wrap"><SectionBar /> {title} <SectionEn>{en}</SectionEn></h3>
    {children}
  </section>
);

const inputCls = 'w-full h-7 px-1.5 text-xs font-mono font-bold text-right border rounded outline-none focus:ring-1 ring-blue-400';
const autoCls = (value, auto) => (autoFillOn(value, auto) ? `${AUTO_BORDER} ${AUTO_FILL}` : 'border-slate-300 bg-white placeholder-slate-400 placeholder:font-normal');

// 단가가 하나인 견적(kg · 단일단가)의 숫자 칸 — 이름 | 칸 | 설명 한 줄. auto: 비우면 자동(파랑)
const OneField = ({ label, auto = false, value, onValue, hint, ...props }) => (
  <label className="block min-w-0">
    <span className={`inline-block text-[11px] font-bold mb-0.5 whitespace-nowrap ${auto ? AUTO_LABEL_PILL : 'text-slate-600'}`}>{label}</span>
    <input type="number" min="0" step="any" value={value} onChange={e => onValue(e.target.value)} {...props}
      className={`${inputCls} ${auto ? autoCls(value, 'x') : 'border-slate-300 bg-white'} disabled:bg-slate-100`} />
    <span className="block text-[10px] text-slate-500 mt-0.5 leading-tight">{hint}</span>
  </label>
);

const isBlankYarnRow = (y) => !y.yarnId && !y.tempName && !(Number(y.ratio) > 0) && !(Number(y.priceOverride) > 0);

const sourceLabel = { fabric: '아티클', new: '새 스펙', temp: '예전 가설계서' };

export const EtcLineModal = ({ initial, isNew, counsel, q, rate, ctx, runningFabric = false, onApply, onClose }) => {
  const [line, setLineRaw] = useState(initial);
  const [toAll, setToAll] = useState(false);   // 넣을 때 이 품목의 판매가 조건을 다른 품목에도
  const [tried, setTried] = useState(false); // [견적에 넣기]를 눌러 본 뒤 — 남은 것만 머리판에 계속 (치는 중에 사라지면 화면이 밀려 옆 칸이 눌림)
  const [tierKey, setTierKey] = useState('3k');
  const [yarnMin, setYarnMin] = useState(1);     // [원사 추가]로 더 보이게 한 줄 수
  const extraFold = useFoldPref(COUNSEL_FOLD_KEYS.lineExtra);
  const setLine = (fn) => setLineRaw(prev => settleEtcLine(fn(prev)));
  const set = (p) => setLine(prev => ({ ...prev, ...p }));
  const setCost = (fn) => setLine(prev => ({ ...prev, cost: fn(prev.cost) }));
  const setCostField = (key, value) => setCost(cost => ({ ...cost, [key]: value }));
  const setYarn = (i, p) => setLine(prev => ({ ...prev, yarns: prev.yarns.map((y, j) => (j === i ? { ...y, ...p } : y)) }));

  const market = counsel.marketType === 'export' ? 'export' : 'domestic';
  const isKg = q.priceUnit === 'KG';
  const wholesale = isWholesaleQuote(q);
  const others = q.items.filter(l => l.id !== line.id).length;
  const { yarnLibrary } = ctx;
  const pricing = useMemo(() => ({ market, rate }), [market, rate]);
  const calcs = useMemo(() => calcEtcLine(line, pricing, ctx), [line, pricing, ctx]);
  const priced = useMemo(() => priceEtcLine(line, pricing, ctx, calcs), [line, pricing, ctx, calcs]);
  // 견적 환율은 첫 줄을 넣을 때 정해져서 아직 비어 있을 수 있음 → 넣을 환율로 (안 그러면 수출 첫 줄은 창 안 단가와 넣은 뒤 단가가 달랐음 — 2026-12-30)
  const quote = buildEtcQuote({ ...counsel, etcQuote: { ...q, exchangeRate: rate, items: [priced] } });
  const item = quote.items[0];
  const cells = etcPriceCells(item, quote, priced);
  const cellOf = (key) => cells.find(x => x.key === key) || {};
  // 단일단가 — MOQ · MCQ · 컬러 수 (비운 칸은 자동). 칸은 견적서 단위(YD · M)로 보여 주고 YD로 적어 둠
  const isSingle = isSinglePriceQuote(quote);
  const unit = quoteUnit(quote);
  const spec = isSingle ? etcSingleSpec(line.single, calcs.now.calc, calcs.settings) : null;
  const setSingle = (p) => set({ single: { ...line.single, ...p } });
  const qtyShown = (yd) => (yd === '' ? '' : toUnitQty(yd, quote));
  const setSingleQty = (key, v) => setSingle({ [key]: Number(v) > 0 ? fromUnitQty(Math.round(Number(v)), quote) : '' });
  const needQty = spec ? toUnitQty(spec.mcqYd, quote) * spec.colors : 0;   // 맞출 MOQ (견적서 단위)
  const splitText = (() => {
    if (!spec?.colorQtys.length) return '';
    const each = splitToUnit(spec.colorQtys, quote).map(num);   // M는 합계가 MOQ와 맞게 (300 + 300 + 400)
    return each.length <= 4 ? each.join(' + ') : `${each[0]} × ${each.length - 1}컬러 + ${each.at(-1)}`;
  })();
  const underMin = isSingle ? singleMinWarning(item, quote) : '';
  // 단가가 하나인 견적(kg · 단일단가)의 이익율 · 정액 칸 — 비우면 그 수량이 속한 구간 값
  const oneOf = (rate, add, part, getRate, put) => ({
    rate, add, set: put, rateAuto: getRate({ ...item, [part]: { ...item[part], rate: '' } }, quote), addAuto: getTierAddRaw({ marginAdd: line.marginAdd }, item[part]?.tierKey || MOQ_BASE_TIER_KEY),
  });
  const one = isKg ? oneOf(line.kgRate, line.kgAdd, 'kg', getKgRate, p => set({ ...('rate' in p ? { kgRate: p.rate } : {}), ...('add' in p ? { kgAdd: p.add } : {}) }))
    : isSingle ? oneOf(line.single.rate, line.single.add, 'single', getSingleRate, setSingle) : null;
  const errors = validateEtcLine(line, spec);
  const money = (v) => (errors.length ? '—' : formatQuotePrice(v, quote.currency)); // 덜 채운 스펙으로 나온 값은 안 보여 줌
  const calc = calcs.now.calc;
  const changes = etcChanges(line, { yarnLibrary, costSettings: calcs.baseSettings });
  const hasOrigin = !!line.origin;

  const { doSave, requestClose, dialogProps } = useGuardedModal({ line, toAll }, {
    initial: isNew ? null : { line: initial, toAll: false },
    onSave: () => {
      setTried(true);
      if (errors.length) return false;
      onApply(priced, toAll && others > 0);
      return true;
    },
    onClose,
  });
  const apply = async () => { if (await doSave()) onClose(); };

  const theoreticalGYd = calculateGYd(Number(line.cost.gsm) || 0, Number(line.cost.widthFull) || 0);
  const ratioSum = sumYarnRatio(line.yarns);
  const adjustAuto = etcAdjustAutoText(calcs.baseSettings, line.cost);
  const groups = etcCostGroups(calcs, tierKey, market, spec);
  const mcqKgAuto = autoMcqKg(priced.priced.mcqYd, priced.priced.effGYd);
  // 원사 줄 — 채운 줄 + 빈 줄 하나만 보임 (칸은 늘 4개 이상 있어서 빈 줄이 자리를 차지하던 것)
  const yarnRowsShown = Math.min(line.yarns.length, Math.max(yarnMin, line.yarns.reduce((last, y, i) => (isBlankYarnRow(y) ? last : i), -1) + 2));
  const addYarnRow = () => {
    if (yarnRowsShown >= line.yarns.length) setLine(prev => ({ ...prev, yarns: [...prev.yarns, { yarnId: '', ratio: '', priceOverride: '', tempName: '' }] }));
    setYarnMin(yarnRowsShown + 1);
  };
  // 접는 칸에 직접 넣은 값 — 접혀 있어도 보이게
  const extraTyped = [
    ...ETC_ADJUST_FIELDS.filter(f => line.adjust[f.key] !== '' && line.adjust[f.key] !== undefined).map(f => `${f.label} ${num(line.adjust[f.key])}${f.unit}`),
    !isSingle && Number(line.cost.moqYd) > 0 && `MOQ ${num(line.cost.moqYd)}YD`,
    !isSingle && Number(line.cost.mcqYd) > 0 && `MCQ ${num(line.cost.mcqYd)}YD`,
  ].filter(Boolean);
  const resetNames = line.autoReset.map(k => ETC_AUTO_RESET_LABELS[k]).filter(Boolean);
  const extraTitle = `LOSS · 정액 · 운임 · 검사비${isSingle ? '' : ' · MOQ · MCQ'}`;   // 단일단가는 오른쪽 판매가 칸에서 MOQ · MCQ를 정함

  return (
    <ModalBackdrop className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-2 md:p-4" onClose={requestClose}>
      <div className="bg-slate-50 rounded-xl w-full max-w-[1200px] shadow-2xl my-auto" onClick={e => e.stopPropagation()}>
        {/* 머리판 */}
        <div className="md:sticky md:top-0 z-20 bg-white rounded-t-xl border-b border-slate-200 px-3 py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Calculator className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-black text-slate-800">원단기타견적</h2>
          <span className="font-mono text-sm font-bold text-slate-700">{item.article || '새 스펙'}</span>
          <span className="text-[10px] font-extrabold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-px">{sourceLabel[line.source]}</span>
          <MarketBadge market={market} />
          <span className="text-[11px] text-slate-600">고친 값은 <b>이 견적에만</b> 써요</span>
          <AutoLegend />
          <div className="ml-auto flex items-center gap-1.5 whitespace-nowrap">
            {hasOrigin && changes.length > 0 && (
              <button type="button" onClick={() => setLine(prev => ({ ...prev, cost: prev.origin.cost, yarns: prev.origin.yarns, adjust: Object.fromEntries(ETC_ADJUST_FIELDS.map(f => [f.key, ''])), autoReset: [] }))}
                className={`${HEAD_BTN} !h-7 !px-2.5 ${HEAD_BTN_PLAIN}`} title="바꾼 스펙 · 원가를 불러온 값으로 모두 되돌려요 (이익율 · 정액은 그대로)">
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" /> 불러온 값으로
              </button>
            )}
            <button type="button" onClick={requestClose} className={`${HEAD_BTN} !h-7 !px-2.5 ${HEAD_BTN_PLAIN}`}>닫기</button>
            <button type="button" onClick={apply} className={`${HEAD_BTN} !h-7 !px-2.5 bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 shadow-sm`}>
              <Check className="w-3.5 h-3.5" /> 견적에 넣기
            </button>
            <button type="button" onClick={requestClose} className="p-1 hover:bg-slate-100 rounded" aria-label="닫기"><X className="w-4 h-4 text-slate-500" /></button>
          </div>
          {tried && (
            <div role="alert" className={`basis-full rounded border px-2 py-1 text-xs font-bold ${errors.length ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
              {errors.length ? errors.join(' · ') : '다 채웠어요 — [견적에 넣기]를 누르세요.'}
            </div>
          )}
        </div>

        <div className="p-2">
          <div className="grid lg:grid-cols-2 gap-2 items-start">
            <div className="space-y-2 min-w-0">
            {/* 스펙 · 원사 */}
            <Card title="스펙 · 원사" en="SPEC">
              <div className="border-t border-l border-slate-200 grid grid-cols-4">
                <Th>원단명{!line.article && <span className="text-red-500 ml-0.5">*</span>}</Th>
                <Td span={3} sm={3}><TInput value={line.name} onChange={e => set({ name: e.target.value })} placeholder="예: COTTON SPAN SINGLE" /></Td>
                <Th auto title="견적서 Article 칸 — 비우면 자동: 아티클 번호(스펙을 바꾸면 '(수정)' · 수출 '(MOD)'), 없으면 원단명">견적서 Article</Th>
                <Td><TInput auto value={line.articleText} onChange={e => set({ articleText: e.target.value })} placeholder={etcAutoArticle(line, market) ? `= ${etcAutoArticle(line, market)}` : '원단명'} /></Td>
                <Th auto title="견적서 Spec 칸 — 비우면 자동: 아티클 견적은 원단명, 새 스펙은 빈칸">견적서 Spec</Th>
                <Td><TInput auto={!!etcAutoSpec(line)} value={line.specText} onChange={e => set({ specText: e.target.value })} placeholder={etcAutoSpec(line) ? `= ${etcAutoSpec(line)}` : '선택'} /></Td>
                <Th>내폭 (inch)</Th>
                <Td><TInput type="number" min="0" step="any" value={line.cost.widthCut} onChange={e => setCostField('widthCut', e.target.value)} className="font-mono text-center" /></Td>
                <Th>외폭 (inch)<span className="text-red-500 ml-0.5">*</span></Th>
                <Td><TInput type="number" min="0" step="any" value={line.cost.widthFull} onChange={e => setCostField('widthFull', e.target.value)} className="font-mono text-center" /></Td>
                <Th>GSM<span className="text-red-500 ml-0.5">*</span></Th>
                <Td><TInput type="number" min="0" step="any" value={line.cost.gsm} onChange={e => setCostField('gsm', e.target.value)} className="font-mono text-center" /></Td>
                <Th auto title="원가에 쓰는 g/YD — 비우면 GSM × 외폭으로 계산한 값">생산 G/YD</Th>
                <Td><TInput type="number" min="0" step="any" auto={theoreticalGYd > 0} value={line.cost.costGYd} onChange={e => setCostField('costGYd', e.target.value)} className="font-mono text-center"
                  placeholder={theoreticalGYd > 0 ? `= ${num(theoreticalGYd)}` : '자동'} autoGap={theoreticalGYd > 0 ? autoGapText(line.cost.costGYd, theoreticalGYd, num(theoreticalGYd)) : ''} /></Td>
              </div>

              <div className="mt-2 overflow-x-auto">
                <div className="sm:min-w-[440px]">
                  <div className="grid grid-cols-[22px_minmax(0,1fr)_112px] sm:grid-cols-[22px_minmax(0,1fr)_64px_104px] gap-1.5 text-[11px] font-bold text-slate-600 mb-1 items-center">
                    <span /><span className="hidden sm:block">원사</span><span className="text-center">비율 %</span>
                    <span className={`text-center rounded py-0.5 ${AUTO_LABEL}`} title="비우면 원사 라이브러리 단가 (내수는 관세 포함). 적으면 그 값으로 바꿔 계산해요 — 수입 원사 운반비는 원사 kg에 따라 따로 붙어요">단가 (원/kg)</span>
                  </div>
                  {line.yarns.slice(0, yarnRowsShown).map((y, i) => {
                    const auto = etcYarnAutoPrice(y, pricing, ctx);
                    const country = etcYarnImportCountry(y, ctx);
                    return (
                      <div key={i} className="grid grid-cols-[22px_minmax(0,1fr)_112px] sm:grid-cols-[22px_minmax(0,1fr)_64px_104px] gap-1.5 items-center mb-2.5 sm:mb-1">
                        <span className="text-[11px] font-mono font-bold text-slate-400 text-center">{i + 1}</span>
                        <div className="col-span-2 sm:col-span-1 min-w-0"><YarnPickField yarns={yarnLibrary} value={y.yarnId} typed={y.yarnId ? '' : y.tempName} missingName={y.tempName} showSupplier placeholder="원사 이름 직접"
                          onPick={(yarn) => setYarn(i, { yarnId: yarn ? String(yarn.id) : '', tempName: '', priceOverride: '' })}
                          onTyped={(name) => setYarn(i, { yarnId: '', tempName: name })} /></div>
                        <span className="sm:hidden" />
                        <NumCell value={y.ratio || ''} onChange={v => setYarn(i, { ratio: v === '' ? '' : clampNum(v, 0, 100) })} placeholder="0" className="!text-center" title="원사 비율" />
                        <div className="relative">
                          <input type="number" min="0" step="any" value={y.priceOverride} onChange={e => setYarn(i, { priceOverride: e.target.value })} aria-label={`원사 ${i + 1} 단가`}
                            placeholder={auto > 0 ? `= ${num(auto)}` : (y.tempName || y.yarnId ? '단가 필요' : '')} className={`${inputCls} ${autoCls(y.priceOverride, auto > 0 ? auto : '')}`} />
                          {country && <span className="block text-[10px] font-bold text-emerald-700 text-right leading-tight" title="수입 원사 운반비 — 원사 kg 구간 단가라 수량마다 따로 붙어요 (원가 설정 ⑧)">+ {country} 운반비</span>}
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between mt-1">
                    <button type="button" onClick={addYarnRow}
                      className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"><Plus className="w-3 h-3" /> 원사 추가</button>
                    <span className={`text-xs font-bold ${isYarnRatioComplete(line.yarns) ? 'text-slate-600' : 'text-red-600'}`}>합계 <span className="font-mono">{ratioSum}%</span>{!isYarnRatioComplete(line.yarns) && ' — 100%가 되어야 해요'}</span>
                  </div>
                </div>
              </div>
              {resetNames.length > 0 && (
                <p className="mt-1.5 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] text-amber-900">
                  스펙이 바뀌어서 아티클에 직접 적혀 있던 <b>{resetNames.join(' · ')}</b> 값은 자동 계산으로 바꿨어요. (스펙을 되돌리면 원래 값으로)
                </p>
              )}
            </Card>

              {/* 원가 조건 — 설계서 '단가' 탭과 같은 표 */}
              <Card title="원가 조건" en="COSTING">
                <CostBreakdownTable cost={line.cost} yarns={line.yarns} calc={calc} viewMode={market} yarnLibrary={yarnLibrary} exchangeRates={ctx.exchangeRates}
                  costSettings={calcs.settings} setCost={setCost} showMaterial={false} showResult={false} compact
                  inputsExtra={(
                    <div>
                      <FoldHead open={extraFold.open} onToggle={extraFold.toggle} title={extraTitle} titleCls="text-[11px] font-extrabold text-slate-600"
                        summary={<span className="text-[11px] text-slate-500">{extraTyped.length ? <b className="text-slate-700">직접: {extraTyped.join(' · ')}</b> : '원가 설정대로'}</span>}
                        right={<span className="text-[10px] font-semibold text-slate-500">비우면 원가 설정대로</span>} />
                      {extraFold.open && (
                        <div className="space-y-2 mt-1.5">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {ETC_ADJUST_FIELDS.map(f => (
                              <label key={f.key} className="block">
                                <span className="block text-[10px] font-bold mb-0.5"><span className={AUTO_LABEL_PILL}>{f.label} ({f.unit})</span></span>
                                <input type="number" min="0" max={f.max} step="any" value={line.adjust[f.key]} aria-label={f.label}
                                  onChange={e => set({ adjust: { ...line.adjust, [f.key]: e.target.value === '' ? '' : clampNum(e.target.value, 0, f.max ?? Infinity) } })}
                                  placeholder={`= ${adjustAuto[f.key]}`} className={`${inputCls} ${autoCls(line.adjust[f.key], 'x')}`} />
                              </label>
                            ))}
                          </div>
                          {!isSingle && <FabricLotQtyInputs moqYd={line.cost.moqYd} mcqYd={line.cost.mcqYd} calc={calc} onChange={setCostField} />}
                        </div>
                      )}
                    </div>
                  )} />
              </Card>
            </div>

            {/* 원가 비교 · 판매가 — 고치면서 바로 보이게 따라다님 */}
            <Card title="원가 비교 · 판매가" en="PRICE" className="lg:sticky lg:top-[48px]">
              {one ? (
                <div className="rounded border border-emerald-200 bg-emerald-50/50 p-2 space-y-2">
                  <div className={`grid gap-2 ${isSingle ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
                    {isKg ? (
                      <>
                        <OneField label="기준 수량 (kg)" value={line.qtyKg} onValue={qtyKg => set({ qtyKg })} hint={item.kg ? `≈ ${num(item.kg.qtyYd)} YD · 견적서 MOQ 칸` : '수량을 넣어 주세요'} />
                        <OneField auto label="MCQ (kg)" value={line.mcqKg} onValue={mcqKg => set({ mcqKg })} placeholder={mcqKgAuto > 0 ? `= ${num(mcqKgAuto)}` : '자동'} hint="컬러당 최소" />
                      </>
                    ) : (
                      <>
                        <OneField auto label={`MOQ (${unit})`} value={qtyShown(line.single.moq)} onValue={v => setSingleQty('moq', v)} placeholder={spec ? `= ${num(toUnitQty(spec.moqYd, quote))}` : '자동'} hint="원단 총수량" />
                        <OneField auto label={`MCQ (${unit})`} value={qtyShown(line.single.mcq)} onValue={v => setSingleQty('mcq', v)} placeholder={spec ? `= ${num(toUnitQty(spec.mcqYd, quote))}` : '자동'} hint="컬러당 최소" />
                        <OneField auto label="컬러 수" value={line.single.colors} max={ETC_MAX_COLORS} onValue={v => setSingle({ colors: Number(v) > 0 ? clampNum(Math.round(Number(v)), 1, ETC_MAX_COLORS) : '' })} placeholder={spec ? `= ${spec.colors}` : '자동'} hint="이 컬러 수까지" />
                      </>
                    )}
                    <OneField auto label="매출이익율 (%)" value={one.rate} max={99} onValue={v => one.set({ rate: v === '' ? '' : clampNum(v, 0, 99) })} placeholder={`= ${one.rateAuto}`} hint="비우면 그 수량 이익율" />
                    <OneField auto label="YD당 정액 (₩)" value={wholesale ? '' : one.add} disabled={wholesale} onValue={v => one.set({ add: v === '' ? '' : Math.max(0, Number(v) || 0) })}
                      placeholder={wholesale ? '안 더함' : `= ${num(one.addAuto)}`} hint={wholesale ? '도매상' : isKg ? 'kg으로 환산해 더해요' : market === 'export' ? '환율로 환산해 더해요' : '비우면 그 수량 정액'} />
                  </div>
                  {isSingle && spec && (spec.needMoqYd ? (
                    <div role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded bg-red-50 border border-red-200 px-2 py-1 text-[11px] font-bold text-red-700">
                      <span>MCQ {num(toUnitQty(spec.mcqYd, quote))} × {spec.colors}컬러 = {num(needQty)}{unit} — MOQ {num(toUnitQty(spec.moqYd, quote))}{unit}보다 많아요.</span>
                      <button type="button" onClick={() => setSingleQty('moq', needQty)} className={`${MINI_BTN} bg-red-600 text-white border-red-600 hover:bg-red-700`}>MOQ를 {num(needQty)}으로 맞추기</button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-600 leading-snug" title="한 컬러만 나머지, 다른 컬러는 모두 MCQ만큼 — 염색 최소 비용이 가장 많이 드는 나눔이라, MCQ를 지키면 어떻게 나눠도 이 단가로 괜찮아요">
                      염색은 <b className="font-mono text-slate-700">{splitText}</b>{unit}로 나눠 계산했어요{q.excludeChem ? '' : ` · 시험성적서 ${spec.colors}컬러 포함`}.
                      {underMin && <b className="block text-amber-700">소량 최소보다 적어요: {underMin}</b>}
                    </p>
                  ))}
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-emerald-200 pt-2">
                    <span className="text-xs text-slate-600">기준원가 {hasOrigin && cells[0].originBase !== cells[0].base && <><span className="font-mono text-slate-500 line-through">{money(cells[0].originBase)}</span> → </>}<b className="font-mono text-slate-800">{money(cells[0].base)}</b> / {isKg ? 'kg' : 'yd'}</span>
                    <span className="text-sm font-extrabold text-emerald-800">판매가 <span className="font-mono text-xl">{money(cells[0].price)}</span> / {isKg ? 'kg' : 'yd'}
                      {isSingle && unit === 'M' && <span className="block text-right text-xs">견적서 <span className="font-mono">{money(toUnitPrice(cells[0].price, quote, quote.currency))}</span> / M</span>}</span>
                  </div>
                </div>
              ) : (
                <EtcPriceTable>
                  <EtcShownRow shownTiers={line.shownTiers} onChange={shownTiers => set({ shownTiers })} />
                  {hasOrigin && <EtcPriceRow label="원래 기준원가" sub="불러온 값 그대로">{(t) => <span className="font-mono text-slate-500">{money(cellOf(t.key).originBase)}</span>}</EtcPriceRow>}
                  <EtcPriceRow label={hasOrigin ? '지금 기준원가' : '영업 기준원가'}>
                    {(t) => {
                      const { base, originBase } = cellOf(t.key);
                      const moved = hasOrigin && base !== null && originBase !== null && base !== originBase;
                      return <span className={`font-mono font-bold ${moved ? (base > originBase ? 'text-red-600' : 'text-blue-700') : 'text-slate-700'}`}>{money(base)}</span>;
                    }}
                  </EtcPriceRow>
                  <EtcMarginRows line={line} wholesale={wholesale} isExport={market === 'export'} rate={rate} onPatch={set} />
                  <EtcPriceRow label="판매가 / yd" strong>{(t) => <span className={`font-mono ${line.shownTiers.includes(t.key) ? '' : 'opacity-40'}`} title={line.shownTiers.includes(t.key) ? undefined : '견적서에는 안 나가는 구간'}>{money(cellOf(t.key).price)}</span>}</EtcPriceRow>
                </EtcPriceTable>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="flex-1 min-w-[150px] text-[11px] text-slate-500 leading-snug" title="견적서에는 단가만 나가요">판매가 = 기준원가 ÷ (1 − 이익율) + 정액</span>
                <button type="button" onClick={() => (one ? one.set({ rate: '', add: '' }) : set({ marginRate: defaultEtcCond().marginRate, marginAdd: defaultEtcCond().marginAdd }))}
                  title={one ? '이익율 · 정액을 비워 그 수량 구간 값으로' : '매출이익율 · YD당 정액을 견적서 기본값으로'} className={`${MINI_BTN} ${MINI_PLAIN}`}><RotateCcw className="w-3 h-3" /> 기본값으로</button>
                {others > 0 && (
                  <ToggleButton compact tone="teal" on={toAll} onClick={() => setToAll(v => !v)} title={isSingle ? '켜고 [견적에 넣기]를 누르면 이 품목의 MOQ · MCQ · 컬러 수 · 이익율 · 정액을 다른 품목에도 똑같이 넣고, 다른 품목 단가도 지금 원가로 다시 계산해요'
                    : '켜고 [견적에 넣기]를 누르면 이 품목의 이익율 · 정액 · 견적서에 넣을 구간을 다른 품목에도 똑같이 넣어요 (원가는 품목마다 그대로)'}>
                    모든 품목에 똑같이 ({others + 1}개)
                  </ToggleButton>
                )}
              </div>

              {/* 원가 묶음 — 어디서 달라졌는지 */}
              <div className="mt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-extrabold text-slate-600">원가 내역 <span className="font-semibold text-slate-500">YD당 · 바이어 견적서에는 안 나가요</span></span>
                  {isSingle ? spec && <span className="text-[11px] font-bold text-slate-600">MOQ {num(toUnitQty(spec.moqYd, quote))}{unit} · {spec.colors}컬러</span> : <select value={tierKey} onChange={e => setTierKey(e.target.value)} aria-label="원가 내역 구간" className="border border-slate-200 rounded px-1 py-0.5 text-[11px] font-bold text-slate-600 bg-white outline-none focus:ring-1 ring-blue-400">
                    {MOQ_QUOTE_TIERS.map(t => <option key={t.key} value={t.key}>{t.key === '1k' ? '기본 단가' : t.label}</option>)}
                  </select>}
                </div>
                <table className="w-full text-xs border border-slate-200">
                  <thead><tr className="bg-slate-50 text-[11px] font-extrabold text-slate-500">
                    <th className="py-1 px-2 text-left">항목</th>{hasOrigin && <th className="py-1 px-2 text-right">원래</th>}<th className="py-1 px-2 text-right">지금</th>{hasOrigin && <th className="py-1 px-2 text-right">차이</th>}
                  </tr></thead>
                  <tbody>
                    {groups.map(g => {
                      const digits = (v) => (errors.length || market === 'export' ? money(v) : `￦${num(Math.round(v))}`);
                      const diff = hasOrigin ? g.now - g.origin : 0;
                      const moved = Math.abs(diff) >= (market === 'export' ? 0.005 : 0.5);
                      return (
                        <tr key={g.key} className={`border-t border-slate-100 ${g.strong ? 'bg-slate-50 font-extrabold' : ''}`}>
                          <td className="py-0.5 px-2 text-slate-700">{g.label}</td>
                          {hasOrigin && <td className="py-0.5 px-2 text-right font-mono text-slate-500">{digits(g.origin)}</td>}
                          <td className="py-0.5 px-2 text-right font-mono text-slate-800">{digits(g.now)}</td>
                          {hasOrigin && <td className={`py-0.5 px-2 text-right font-mono ${!moved ? 'text-slate-400' : diff > 0 ? 'text-red-600' : 'text-blue-700'}`}>{moved ? `${diff > 0 ? '+' : '−'}${digits(Math.abs(diff))}` : '–'}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-2">
                <div className="text-[11px] font-extrabold text-slate-600 mb-1">바꾼 것 <span className="font-mono text-slate-500">{changes.length}</span></div>
                {changes.length ? <EtcChangeChips changes={changes} />
                  : <p className="text-[11px] text-slate-500">{hasOrigin ? '아직 바꾼 것이 없어요 — 불러온 스펙 · 원가 그대로예요.' : '새 스펙이라 비교할 원래 값이 없어요.'}</p>}
              </div>
              {runningFabric && <p className="mt-1 text-[11px] text-slate-600">생지 러닝 아이템이지만 여기서는 일반 원단처럼 MOQ · 기본 단가부터 계산해요 (영업 ▾ 견적서와 단가가 달라요).</p>}
              <label className="flex items-center gap-2 mt-2"><span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">이 줄 메모 <span className="font-medium text-slate-500">우리만 봐요</span></span>
                <input value={line.memo} onChange={e => set({ memo: e.target.value })} placeholder="예) 원사 단가 네고 전제" className="flex-1 min-w-0 h-7 border border-slate-200 rounded px-2 text-xs outline-none focus:ring-1 focus:ring-indigo-500 bg-white" /></label>
            </Card>
          </div>
        </div>
        <UnsavedChangesDialog {...dialogProps} message="고친 견적 내용을 넣지 않았어요. 견적에 넣을까요?" />
      </div>
    </ModalBackdrop>
  );
};
