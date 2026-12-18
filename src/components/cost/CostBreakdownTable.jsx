import React from 'react';
import { Plus, Trash2, Settings, AlertTriangle } from 'lucide-react';
import { SearchableSelect } from '../common/SearchableSelect';
import { num, calculateGYd, clampNum, fmtMan as man, rateForMarket } from '../../utils/helpers';
import { normalizeExtraCosts, normalizeKnitRateTiers, findKnitGrade, findProcessType, findVisualInspector, isImportSupplier, findImportCountry, finishingUnitOf } from '../../utils/costModel';
import { COST_TABLE_TIERS, COST_TABLE_GROUPS, DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID, KNIT_FEE_MODE_LABEL, FINISHING_UNITS, DEFAULT_FINISHING_UNIT } from '../../constants/costing';
import { COST_WARNING_TITLE } from './CostWarnings';
import { FoldHead } from '../common/FoldHead';
import { useFoldPref } from '../../hooks/useFoldPref';
import { smallLotOf, smallLotBrackets, formatSurcharge, SMALL_LOT_DECISION_RATE } from '../../utils/surchargeModel';
import { GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX } from '../../constants/quote';

/**
 * 원가 분해 표 — 견적서 단가 구간과 같은 4구간: 기본 단가(1,000YD 원가) · 2,000 · 3,000 · 5,000YD (MCQ 충족 기준 — 2026-12-13).
 *  그보다 적은 수량은 '소량 견적' 칸 (원단 MOQ·MCQ 서차지). 예전 300·500·700YD는 원가 엔진만 계산 (예전 6구간 견적 다시 계산용)
 * 원단 계산기 / 설계서 / 가설계서 공유. 계산식은 utils/costModel.js (docs/costing-model.md):
 * · 생지 kg = 가공지 kg × (1 + 가공 LOSS%) → 편직 LOSS% = 생지 kg 구간 → 원사 kg = 생지 kg × (1 + 편직 LOSS%)
 * · 재료비 = 원사 kg × 원사 단가,  편직비 = max(난이도 정액, 생지 kg × kg단가)
 * · 염가공 = 생지 청구 kg × 원/kg (MCQ 충족 기준이라 최소 청구 없음 — 적은 수량의 최소 청구는 MCQ 서차지),
 *   후가공 = 줄마다 단위를 고름 — 원/kg: 가공지 kg × 단가 / 원/yd: 수량 × 단가 (단위 없는 예전 줄은 kg)
 * · 이화학·운임 = 오더 총액 ÷ 수량,  외관검사 = 고른 검사소의 YD당 단가 (검사소 목록은 원가 설정)
 * · 수입 원사 운반비 = 그 원사 kg × 수입 국가 kg 구간 단가 → 재료비에 포함 (③ 표에 적용 구간 표시)
 * · 판매마진/Brand 없음(영업/견적에서 결정). '위험 마진(%)'만 가산 → 영업 기준원가. 반올림은 최종에서만.
 * · 소량 견적 칸 (2026-12-13): 원단 MOQ · MCQ와 견적서 서차지 (이익율 20% 기준 — calc.smallLot, utils/surchargeModel.js)
 *
 * props: cost, yarns, calc, viewMode, yarnSelectOptions, yarnLibrary, exchangeRates({ domestic, export }), setCost(fn), setYarns(fn),
 *        costSettings(원가 설정), onOpenCostSettings(⚙ 원가 설정 열기), inputsExtra(왼쪽 '바꾸는 칸' 아래에 더 넣을 것 — 설계서: MOQ · MCQ · 생지 러닝)
 *
 * 칸 배치 (2026-12-18 대표님 '단가쪽도 칸 배정 · 가시성'):
 *  맨 위 = 영업 기준원가 카드 4칸 (/yd 큰 글자 · /m · /kg) — 예전 맨 아래 '④ 납품 단위' 표
 *  가운데 = 왼쪽 '바꾸는 칸'(② 편직 · 가공 조건 · 위험 마진 · inputsExtra) | 오른쪽 ① 재료비 (보기 — 넓은 화면만 나란히, 좁으면 위아래)
 *  아래 = ③ 구간별 산출 (접힘) · 소량 견적 (접힘)
 */
const TIERS = COST_TABLE_TIERS;

// 구간 이름 — 기본 단가는 아래에 '1,000YD 원가'를 작게 (견적서 '기본 단가 (MOQ~1,999YD)'와 같은 구간)
const TierName = ({ t }) => (
  <div className="leading-tight">{t.label}{t.sub && <span className="block text-[10px] font-semibold text-slate-500">{t.sub}</span>}</div>
);

// 드롭다운에서 고른 값이 원가 설정 목록에 없을 때 맨 위에 보일 글자 — 편직 난이도 · 가공 유형 · 외관검사 검사소 같은 규칙 (2026-12-09)
//  · 비었거나 기본 id(A · 일반 · vi_default — 새 원단이 처음 갖는 값) → '기본 → ○○' (그 줄을 지웠으면 첫 줄로 계산 — 경고 아님)
//  · 그 밖의 지운 id → '⚠ 삭제된 ○○ → ○○로 계산'
const missingPickText = (value, defaultId, kind, usedName) =>
  (!value || value === defaultId) ? `기본 → ${usedName}` : `⚠ 삭제된 ${kind} → ${usedName}로 계산`;

export const CostBreakdownTable = ({
  cost, yarns, calc, viewMode = 'domestic',
  yarnSelectOptions = [], yarnLibrary = [], exchangeRates = null,
  setCost, setYarns,
  //  ① 재료비 칸: true = 원사 고르기 · 비율 고치기 (예전 원가 계산기) / 'view' = 보기만 (설계서 '단가' 탭 — 원사 · 비율은 '설계서' 탭
  //  원사 배합, 원사 단가는 원사 라이브러리 한 곳 — 2026-12-18 대표님 "그 원사 단가를 바꾸면 그 원사를 쓰는 모든 아이템이 바뀌어") / false = 숨김
  showMaterial = true,
  compact = false,     // 설계서 압축 — 패딩·폰트 축소
  costSettings = null, onOpenCostSettings,
  inputsExtra = null,
}) => {
  // ③ 구간별 산출 접기 — 처음엔 접힘, 이 컴퓨터에 기억 (설계서 · 가설계서 같은 기억 — 2026-12-13)
  const tierFold = useFoldPref('grubig.cost.tiers.open', false);
  const isExport = viewMode === 'export';
  const sym = isExport ? '$' : '₩';
  // 표시는 정수(내수)/2자리(수출). 내부 계산은 정확값 — 반올림은 최종원가에서만.
  const fmt = (v) => num(v, viewMode);
  // 보기에 맞는 공통 환율 — 내수 보기 = 내수 환율(달러 원사 → 원화), 수출 보기 = 수출 환율 (원가 엔진과 같은 규칙)
  const rate = rateForMarket(exchangeRates, viewMode);

  const gYd = calc?.effectiveGYd || calculateGYd(Number(cost.gsm || 0), Number(cost.widthFull || 0));
  const weightYd = gYd / 1000;

  const hasOverride = (slot) => {
    const ov = Number(slot?.priceOverride);
    return slot?.priceOverride !== '' && slot?.priceOverride != null && Number.isFinite(ov) && ov > 0;
  };
  // 원사 슬롯 → 라이브러리 원사의 대표 공급처 (단가 직접입력이면 null)
  const slotSupplier = (slot) => {
    if (!slot || hasOverride(slot)) return null;
    const id = String(slot.yarnId || '').split('::')[0];
    const yarn = (yarnLibrary || []).find(y => String(y.id) === String(id));
    return yarn?.suppliers?.find(s => s.isDefault) || yarn?.suppliers?.[0] || null;
  };
  const unitLandedKRW = (slot) => {
    if (!slot) return 0;
    if (hasOverride(slot)) return Number(slot.priceOverride);
    const sup = slotSupplier(slot);
    if (!sup) return 0;
    const priceKRW = sup.currency === 'USD' ? Number(sup.price || 0) * rate : Number(sup.price || 0);
    const tariff = isExport ? 0 : priceKRW * ((Number(sup.tariff) || 0) / 100);
    // 수입사 원사는 운반비가 원사 kg 구간이라 여기선 빼고, ③ 구간별 표(재료비)에서 수량별로 더함
    const freight = isImportSupplier(sup) ? 0 : (Number(sup.freight) || 0);
    return priceKRW + tariff + freight;
  };
  // 수입사 원사면 수입 국가 이름, 아니면 ''
  const slotImportCountry = (slot) => {
    const sup = slotSupplier(slot);
    return sup && isImportSupplier(sup) ? findImportCountry(costSettings, sup.importCountry).name : '';
  };
  const hasImportSlot = (yarns || []).some(slot => Number(slot?.ratio) > 0 && slotImportCountry(slot));
  const toView = (krw) => isExport ? (krw / rate) : krw;
  // 혼용 금액/kg = 단가 × 혼용률 (LOSS 전). 수량별 LOSS는 아래 구간별 표에서 원사 kg로 반영
  const rowAmt = (slot) => toView(unitLandedKRW(slot) * (Number(slot?.ratio) || 0) / 100);

  // ---- mutators ----
  const addYarn = () => setYarns(prev => [...(prev || []), { yarnId: '', ratio: 0 }]);
  const removeYarn = (i) => setYarns(prev => (prev || []).filter((_, idx) => idx !== i));
  // [입력 검증] 혼용률 0~100. (음수/100 초과 차단)
  const setYarn = (i, field, value) => setYarns(prev => (prev || []).map((y, idx) => idx === i ? { ...y, [field]: field === 'ratio' ? clampNum(value, 0, 100) : value } : y));

  // [입력 검증] kg단가/염가공료/위험마진(%) 등은 음수 차단(0 이상).
  //  칸을 비우면 ''로 둠 (예전엔 0이 강제로 들어가 지울 수 없었고, kg단가가 0으로 저장돼 편직비가 정액만 잡혔음)
  //  → kg단가 빈칸 = 기본값(예전 편직료 → 2,000원), 염가공료 빈칸 = '원가 확인 필요' 경고
  const numOrBlank = (value, min = 0, max = Infinity) => (value === '' || value === null || value === undefined ? '' : clampNum(value, min, max));
  const setField = (name, value) => setCost(prev => ({ ...prev, [name]: numOrBlank(value, 0) }));
  const setChoice = (name, value) => setCost(prev => ({ ...prev, [name]: value }));

  // 편직 kg단가 구간 (품목별, 선택) — 예: 1,000kg 이상 1,800원
  const knitTiers = Array.isArray(cost.knitKgRateTiers) ? cost.knitKgRateTiers : [];
  const baseKgRate = cost.knitKgRate ?? calc?.knitKgRate ?? '';
  const addKnitTier = () => setCost(prev => {
    const list = Array.isArray(prev.knitKgRateTiers) ? prev.knitKgRateTiers : [];
    const lastKg = Number(list[list.length - 1]?.fromKg) || 0;
    return { ...prev, knitKgRateTiers: [...list, { fromKg: lastKg > 0 ? lastKg * 2 : 1000, rate: Number(prev.knitKgRate ?? calc?.knitKgRate) || 0 }] };
  });
  const removeKnitTier = (i) => setCost(prev => ({ ...prev, knitKgRateTiers: (prev.knitKgRateTiers || []).filter((_, idx) => idx !== i) }));
  const setKnitTier = (i, field, value) => setCost(prev => ({ ...prev, knitKgRateTiers: (prev.knitKgRateTiers || []).map((t, idx) => idx === i ? { ...t, [field]: numOrBlank(value, 0) } : t) }));

  const finishing = Array.isArray(cost.finishing) ? cost.finishing : [];
  // 줄 id는 지웠다 다시 넣어도 겹치지 않게 (예전: 개수로 만들어 삭제 후 추가하면 같은 id → 줄이 엉킴)
  const addFinishing = () => setCost(prev => ({ ...prev, finishing: [...(prev.finishing || []), { id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: '', fee: 0, unit: DEFAULT_FINISHING_UNIT, lossPct: 0 }] }));
  const removeFinishing = (i) => setCost(prev => ({ ...prev, finishing: (prev.finishing || []).filter((_, idx) => idx !== i) }));
  // [입력 검증] 후가공 fee 0 이상, lossPct 0~99. 단위(unit)는 'kg' | 'yd' 그대로
  const setFinishing = (i, field, value) => setCost(prev => ({ ...prev, finishing: (prev.finishing || []).map((f, idx) => idx === i ? { ...f, [field]: (field === 'name' || field === 'unit') ? value : (field === 'lossPct' ? numOrBlank(value, 0, 99) : numOrBlank(value, 0)) } : f) }));

  // 품목별 추가비용 (YD당) — 예전 외관검사·이화학·운임 기본 3항목은 원가 설정으로 옮겨져 여기선 제외
  const extras = normalizeExtraCosts(cost.etcCosts);
  const addExtra = () => setCost(prev => ({ ...prev, etcCosts: [...normalizeExtraCosts(prev.etcCosts), { id: `etc_${Date.now()}`, name: '', perYd: 0 }] }));
  const removeExtra = (i) => setCost(prev => ({ ...prev, etcCosts: normalizeExtraCosts(prev.etcCosts).filter((_, idx) => idx !== i) }));
  // [입력 검증] 추가비용 원/yd 0 이상
  const setExtra = (i, field, value) => setCost(prev => ({ ...prev, etcCosts: normalizeExtraCosts(prev.etcCosts).map((e, idx) => idx === i ? { ...e, [field]: field === 'name' ? value : numOrBlank(value, 0) } : e) }));

  // ---- 설정 (편직 난이도 / 가공 유형) ----
  const grades = costSettings?.knitGrades || [];
  const types = costSettings?.processTypes || [];
  const gradeId = cost.knitGrade || DEFAULT_KNIT_GRADE_ID;
  const typeId = cost.processType || DEFAULT_PROCESS_TYPE_ID;
  const grade = findKnitGrade(costSettings, gradeId);
  const ptype = findProcessType(costSettings, typeId);
  const gradeKnown = grades.some(g => g.id === gradeId);
  const typeKnown = types.some(t => t.id === typeId);
  // 외관검사 검사소 — 지운 검사소면 기본 검사소로 계산 (가공 유형과 같은 규칙)
  const inspectors = costSettings?.visualInspectors || [];
  const inspectorId = cost.visualInspector || DEFAULT_VISUAL_INSPECTOR_ID;
  const inspector = findVisualInspector(costSettings, inspectorId);
  const inspectorKnown = inspectors.some(v => v.id === inspectorId);
  // kg단가 칸을 비우면 엔진이 기본값(예전 편직료 → 2,000원)으로 계산 → 안내·전환점도 그 단가로
  const kgRateBlank = String(baseKgRate ?? '').trim() === '';
  const effKgRate = kgRateBlank ? (Number(calc?.knitKgRate) || 0) : (Number(baseKgRate) || 0);
  // 정액 → kg 계산으로 바뀌는 생지 kg — kg단가 구간까지 반영 (구간마다 그 구간 단가로 정액을 넘는 첫 지점)
  const crossKg = (() => {
    const fixed = Number(grade.fixedFee) || 0;
    const steps = [{ fromKg: 0, rate: effKgRate }, ...normalizeKnitRateTiers(cost.knitKgRateTiers)];
    for (let i = 0; i < steps.length; i++) {
      if (!(steps[i].rate > 0)) continue;
      const end = i + 1 < steps.length ? steps[i + 1].fromKg : Infinity;
      const kg = Math.max(steps[i].fromKg, fixed / steps[i].rate);
      if (kg < end) return kg;
    }
    return 0;
  })();

  // ---- 계산 결과 읽기 ----
  const tier = (tk) => calc?.[tk] || {};
  const tv = (tk) => tier(tk)[viewMode] || {};
  const lineSum = (tk, group, key) => (tv(tk).lines?.[group] || []).filter(l => l.key === key).reduce((s, l) => s + (l.amt || 0), 0);
  const perKgYarn = (yarns || []).reduce((s, slot) => s + rowAmt(slot), 0);

  const inCls = compact
    ? "w-full text-center bg-white border border-slate-300 rounded px-1 py-0.5 text-[11px] font-mono focus:ring-1 ring-blue-400 outline-none"
    : "w-full text-center bg-white border border-slate-300 rounded px-1.5 py-1.5 text-sm font-mono focus:ring-1 ring-blue-400 outline-none";
  const selCls = compact
    ? "w-full bg-white border border-slate-300 rounded px-1 py-0.5 text-[11px] font-bold outline-none focus:ring-1 ring-blue-400"
    : "w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-sm font-bold outline-none focus:ring-1 ring-blue-400";
  // 후가공 단위(원/kg · 원/yd) 드롭다운 — 위 드롭다운과 같은 모양, 폭만 글자에 맞춤
  const unitSelCls = selCls.replace('w-full', 'w-auto shrink-0').replace('px-2', 'px-1');
  // 밀도 제어 (compact=설계서 A4 압축)
  const secP = compact ? 'px-3 py-1' : 'px-4 py-3';         // 섹션 패딩
  const cellP = compact ? 'px-2 py-0' : 'px-2.5 py-1.5';    // 값 셀 패딩
  const lblF = compact ? 'text-[11px]' : 'text-[13px]';     // 행 라벨 폰트
  const valF = compact ? 'text-[11px]' : 'text-sm';         // 값 폰트
  const subLbl = `${compact ? 'text-[10px]' : 'text-[11px]'} font-bold text-slate-500 mb-0.5`;
  const addBtn = "flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded border print:hidden";

  // 구간 칸 수에 맞춘 열 너비 (항목 칸 + 구간 칸 N개). 표 최소 너비 — 폰에서는 옆으로 밀어 보기
  const colStyle = (labelFr) => ({ gridTemplateColumns: `${labelFr} repeat(${TIERS.length}, minmax(0, 1fr))` });
  const minTableW = 'min-w-[560px]';
  // 묶음 머리 — 지금은 '단가 구간' 한 묶음 (묶음이 바뀌는 첫 칸에 굵은 왼쪽 선 — 묶음이 늘면 그대로 동작)
  const groups = COST_TABLE_GROUPS
    .map(g => ({ ...g, count: TIERS.filter(t => t.group === g.key).length }))
    .filter(g => g.count > 0);
  const groupEdge = (i) => (i > 0 && TIERS[i - 1].group !== TIERS[i].group ? 'border-l-2 border-slate-300' : '');
  const dyeMinKg = costSettings?.dyeMinKgPerColor ?? 100;

  const Head = () => (
    <>
      <div className="grid bg-slate-100 text-[11px] font-extrabold" style={colStyle('1.6fr')}>
        <div />
        {groups.map((g, gi) => (
          <div key={g.key} title={g.hint} style={{ gridColumn: `span ${g.count}` }} className={`${compact ? 'py-0.5' : 'py-1'} text-center ${gi > 0 ? 'border-l-2 border-slate-300' : ''} ${g.key === 'mcq' ? 'text-blue-700' : 'text-amber-700'}`}>
            {g.label}
          </div>
        ))}
      </div>
      <div className="grid bg-slate-200 text-xs font-extrabold text-slate-600" style={colStyle('1.6fr')}>
        <div className={`${compact ? 'p-1.5' : 'p-2.5'} text-left`}>항목 / 구간</div>
        {TIERS.map((t, i) => (
          <div key={t.key} className={`${compact ? 'p-1' : 'p-2'} text-center ${groupEdge(i)} ${t.main ? 'text-blue-700 bg-blue-100/70' : ''}`}>
            <TierName t={t} />
            <div className="text-[10px] font-normal text-slate-400">가공지 ≈ {num(tier(t.key).kg?.finished)} kg</div>
          </div>
        ))}
      </div>
    </>
  );
  // 값 행. render(tk) → 셀 내용, sub(tk) → 작은 보조문구, title(tk) → 마우스오버 설명
  const ValueRow = ({ label, get, strong, accent, info, render, sub, title }) => (
    <div className={`grid items-center border-t border-slate-100 ${strong ? 'bg-slate-100' : accent ? 'bg-indigo-50/40' : info ? 'bg-white' : 'bg-slate-50/50'}`} style={colStyle('1.6fr')}>
      <div className={`${cellP} text-left ${lblF} ${strong ? 'font-extrabold text-slate-800' : info ? 'font-semibold text-slate-400' : 'font-bold text-slate-500'}`}>{label}</div>
      {TIERS.map((t, i) => (
        <div key={t.key} title={title ? title(t.key, t) : undefined} className={`${cellP} text-center ${valF} font-mono ${groupEdge(i)} ${t.main ? (strong ? 'bg-blue-100/70 font-extrabold text-blue-800' : 'bg-blue-50/40 font-bold text-slate-700') : (info ? 'text-slate-500' : 'text-slate-700')}`}>
          {render ? render(t.key, t) : <>{sym}{fmt(get(t.key))}</>}
          {sub && !compact && <div className="text-[10px] font-sans font-semibold text-slate-400 leading-tight">{sub(t.key, t)}</div>}
        </div>
      ))}
    </div>
  );

  const finSum = (tk) => lineSum(tk, 'proc', 'fin');
  const extraSum = (tk) => lineSum(tk, 'etc', 'custom');
  const lossLabel = `생지 kg (가공 LOSS ${calc?.processLossPct ?? ptype.lossPct}%${calc?.finishingLossPct ? ` + 후가공 ${calc.finishingLossPct}%` : ''})`;

  // ① 재료비 칸 — 보기만('view') / 고치기(true) / 없음(false)
  const materialBlock = showMaterial === 'view' ? (() => {
    // ① 재료비 — 보기만 (설계서 '단가' 탭: 원사 · 비율은 '설계서' 탭 원사 배합, 단가는 원사 라이브러리 — 2026-12-18)
    const used = (yarns || []).map((slot, i) => ({ slot, i })).filter(({ slot }) => String(slot?.yarnId || '').trim() || Number(slot?.ratio) > 0);
    const nameOf = (slot) => {
      const id = String(slot?.yarnId || '').split('::')[0];
      if (!id) return '';
      return (yarnSelectOptions || []).find(o => String(o.id) === id)?.name
        || (yarnLibrary || []).find(y => String(y.id) === id)?.name
        || `(지운 원사 ${id})`;
    };
    const gridCls = 'grid grid-cols-[0.6fr_2.4fr_0.7fr_1.1fr_1.1fr] gap-2';
    return (
      <div className={secP}>
        <div className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold text-slate-700 mb-1`}>① 재료비 (원사) <span className="font-semibold text-slate-500">— 보기만</span></div>
        {used.length === 0 ? (
          <p className="text-[11px] text-slate-500 py-1">원사가 없어요 — '설계서' 탭 원사 배합에서 골라 주세요.</p>
        ) : (
          <>
            <div className={`${gridCls} text-[11px] font-bold text-slate-500 px-1 mb-0.5`}>
              <div>No.</div><div>원사 (공급처)</div><div className="text-center">혼용%</div><div className="text-right">단가/kg</div><div className="text-right">혼용 금액/kg</div>
            </div>
            {used.map(({ slot, i }) => (
              <div key={i} className={`${gridCls} items-center px-1 py-0.5 border-t border-slate-100 ${valF}`}>
                <div className="font-mono text-[11px] font-bold text-slate-500">Yarn #{i + 1}</div>
                <div className="font-bold text-slate-800 truncate" title={nameOf(slot)}>{nameOf(slot) || <span className="text-slate-400 font-normal">원사 안 고름</span>}</div>
                <div className="text-center font-mono text-slate-700">{(Number(slot?.ratio) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}%</div>
                <div className="text-right font-mono text-slate-600">
                  {sym}{fmt(toView(unitLandedKRW(slot)))}
                  {hasOverride(slot) && <span className="ml-1 text-[10px] font-sans font-bold text-amber-700">직접</span>}
                  {slotImportCountry(slot) && <div className="text-[10px] font-sans font-bold text-emerald-600 leading-tight">+ {slotImportCountry(slot)} 운반비 (kg 구간)</div>}
                </div>
                <div className="text-right font-mono font-bold text-slate-800">{sym}{fmt(rowAmt(slot))}</div>
              </div>
            ))}
            <div className={`flex justify-end items-baseline gap-2 ${valF} font-bold text-slate-600 mt-1 px-1 border-t border-slate-200 pt-1`}>
              원사 단가 (혼용 가중): <span className="font-mono text-slate-900">{sym}{fmt(perKgYarn)} / kg</span>
            </div>
          </>
        )}
        <p className="text-[11px] text-slate-500 mt-1 px-1 leading-snug">
          원사 · 비율은 '설계서' 탭 원사 배합에서, 원사 단가는 개발 ▾ 원사 라이브러리에서 고쳐요 (그 원사를 쓰는 모든 아이템 원가가 같이 바뀌어요).
          {hasImportSlot ? ' LOSS · 수입 원사 운반비는 아래 ③ 표에서 수량별로.' : ' LOSS는 아래 ③ 표에서 수량별로.'}
        </p>
      </div>
    );
  })() : showMaterial === true ? (
    // ① 재료비 (원사 — 자동 단가) — 원사 고르기 · 비율 고치기 (예전 원가 계산기 모양)
    <div className="px-4 py-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-extrabold text-slate-700">① 재료비 (원사 · 단가 자동)</span>
        <button type="button" onClick={addYarn} className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"><Plus className="w-3.5 h-3.5" /> 원사추가</button>
      </div>
      <div className="grid grid-cols-[2.4fr_0.8fr_1.1fr_1.1fr_0.3fr] gap-2 text-xs font-bold text-slate-400 px-1 mb-1.5">
        <div>원사 (공급내역)</div><div className="text-center">혼용%</div><div className="text-right">단가/kg</div><div className="text-right">혼용 금액/kg</div><div></div>
      </div>
      {(yarns || []).map((slot, i) => (
        <div key={i} className="grid grid-cols-[2.4fr_0.8fr_1.1fr_1.1fr_0.3fr] gap-2 items-center mb-1.5">
          <SearchableSelect value={slot?.yarnId || ''} options={yarnSelectOptions} onChange={(id) => setYarn(i, 'yarnId', id)} placeholder="원사 검색..." />
          <input type="number" value={slot?.ratio || ''} onChange={(e) => setYarn(i, 'ratio', e.target.value)} className={inCls} placeholder="0" />
          <div className="text-right text-sm font-mono text-slate-500">
            {sym}{fmt(toView(unitLandedKRW(slot)))}
            {slotImportCountry(slot) && <div className="text-[10px] font-sans font-bold text-emerald-600 leading-tight">+ {slotImportCountry(slot)} 운반비 (kg 구간)</div>}
          </div>
          <div className="text-right text-sm font-mono font-bold text-slate-800">{sym}{fmt(rowAmt(slot))}</div>
          <div className="text-center">{(yarns || []).length > 1 && <button type="button" onClick={() => removeYarn(i)} className="text-slate-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>}</div>
        </div>
      ))}
      <div className="flex justify-end items-baseline gap-2 text-sm font-bold text-slate-600 mt-1.5 pr-9">
        원사 단가 (혼용 가중): <span className="font-mono text-slate-900 text-base">{sym}{fmt(perKgYarn)} / kg</span>
      </div>
      <div className="text-right text-[11px] text-slate-400 pr-9">
        {hasImportSlot
          ? 'LOSS와 수입 원사 운반비(원사 kg 구간)는 아래 표에서 수량별로 반영돼요'
          : 'LOSS는 아래 표에서 수량별 원사 투입 kg로 반영돼요'}
      </div>
    </div>
  ) : null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* 머리 줄 (2026-12-18 — 파란 띠 → 흰 머리판, 설계서 창 머리판과 같은 모양) */}
      <div className={`bg-slate-50 border-b border-slate-200 ${secP} flex items-center justify-between gap-2 flex-wrap`}>
        <h3 className={`${compact ? 'text-sm' : 'text-base'} font-extrabold text-slate-800`}>원가 분해 <span className="text-[11px] font-semibold text-slate-500">· 견적서 단가 구간 {TIERS.length}칸</span></h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 rounded px-1.5 py-0.5">{isExport ? '수출($) · 관세제외' : '내수(₩) · 관세포함'}</span>
          {onOpenCostSettings && (
            <button type="button" onClick={onOpenCostSettings} className="print:hidden flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded shadow-sm">
              <Settings className="w-3.5 h-3.5" /> 원가 설정
            </button>
          )}
        </div>
      </div>

      {/* 원가 확인 필요 — 혼용률·원사·단가·중량 문제로 원가가 덜 잡히거나 틀릴 수 있을 때 (화면에만, 인쇄 제외) */}
      {(calc?.costWarnings || []).length > 0 && (
        <div className={`${secP} bg-red-50 border-b border-red-200 text-red-700 print:hidden`}>
          <div className={`${compact ? 'text-[11px]' : 'text-xs'} font-extrabold flex items-center gap-1`}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {COST_WARNING_TITLE}
          </div>
          <ul className={`${compact ? 'text-[10px]' : 'text-[11px]'} mt-0.5 pl-5 list-disc space-y-0.5`}>
            {calc.costWarnings.map(w => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}

      {/* 결과 — 견적서 단가 구간 칸마다 영업 기준원가 /yd (큰 글자) · /m · /kg (2026-12-18 맨 위로 — 예전엔 맨 아래 '④ 납품 단위' 표) */}
      <div className={`${compact ? 'px-3 py-2' : 'px-4 py-3'} border-b border-slate-200`}>
        <div className="flex items-baseline justify-between gap-x-3 gap-y-0.5 flex-wrap mb-1.5">
          <span className="text-xs font-extrabold text-slate-700">영업 기준원가 <span className="font-semibold text-slate-500">— 순원가 + 위험 마진 {Number(cost.riskMarginPct || 0)}% (판매 마진은 견적서에서)</span></span>
          <span className="text-[11px] text-slate-500">
            가공폭 <b className="font-mono text-slate-700">{cost.widthCut || '-'}/{cost.widthFull || '-'}"</b>
            {' · '}가공중량 <b className="font-mono text-slate-700">{num(gYd)}</b> g/yd
            {' · '}길이 <b className="font-mono text-slate-700">{weightYd > 0 ? (1 / weightYd).toFixed(2) : '-'}</b> yd/kg
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {TIERS.map(t => (
            <div key={t.key} className={`rounded-lg border px-3 py-2 ${t.main ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
              <div className={`text-[11px] font-bold ${t.main ? 'text-emerald-800' : 'text-slate-600'}`}><TierName t={t} /></div>
              <div className={`font-mono font-extrabold ${compact ? 'text-base' : 'text-lg'} ${t.main ? 'text-emerald-700' : 'text-slate-800'}`}>
                {sym}{fmt(tv(t.key).finalCostYd)}<span className="text-[10px] font-sans font-bold text-slate-500 ml-0.5">/yd</span>
              </div>
              <div className="text-[10px] font-mono text-slate-600">m {sym}{fmt(tv(t.key).pricePerM)} · kg {sym}{fmt(tv(t.key).pricePerKg)}</div>
              <div className="text-[10px] text-slate-500">가공지 ≈ {num(tier(t.key).kg?.finished)} kg</div>
            </div>
          ))}
        </div>
      </div>

      {/* 왼쪽: 바꾸는 칸 (② 편직 · 가공 조건 · 위험 마진 + 아래 칸 — 설계서는 원단 MOQ · MCQ · 생지 러닝) / 오른쪽: ① 재료비 (보기) — 2026-12-18 칸 배치 */}
      <div className={`grid ${materialBlock ? 'lg:grid-cols-2 lg:divide-x divide-slate-200' : ''} border-b border-slate-200`}>
      <div className={`${secP} ${compact ? 'py-2' : 'py-3'} space-y-2 min-w-0`}>
        <div className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold text-slate-700`}>② 편직 · 가공 조건 <span className="font-semibold text-slate-500">— 바꾸는 칸</span></div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2' : 'gap-3'}`}>
          <div>
            <div className={subLbl}>편직 난이도</div>
            <select value={gradeId} onChange={(e) => setChoice('knitGrade', e.target.value)} className={selCls}>
              {!gradeKnown && <option value={gradeId}>{missingPickText(cost.knitGrade, DEFAULT_KNIT_GRADE_ID, '등급', grade.name)}</option>}
              {grades.map(g => <option key={g.id} value={g.id}>{g.name} · 정액 {man(g.fixedFee)}원</option>)}
            </select>
            {!compact && grade.desc && <div className="text-[10px] text-slate-400 mt-0.5 truncate">{grade.desc}</div>}
          </div>
          <div>
            <div className={subLbl}>편직 kg단가 (원/kg)</div>
            <input type="number" value={baseKgRate} onChange={(e) => setField('knitKgRate', e.target.value)} className={inCls} placeholder={String(effKgRate || 2000)}
              title={crossKg > 0 ? `${kgRateBlank ? `빈칸이라 기본 ${num(effKgRate)}원 · ` : ''}생지 ${num(crossKg)}kg 넘으면 kg 계산 (그 아래는 정액)` : undefined} />
            {!compact && crossKg > 0 && <div className="text-[10px] text-slate-400 mt-0.5">{kgRateBlank ? `빈칸이라 기본 ${num(effKgRate)}원 · ` : ''}생지 {num(crossKg)}kg 넘으면 kg 계산 (아래는 정액)</div>}
          </div>
          <div>
            <div className={subLbl}>가공 유형</div>
            <select value={typeId} onChange={(e) => setChoice('processType', e.target.value)} className={selCls}>
              {!typeKnown && <option value={typeId}>{missingPickText(cost.processType, DEFAULT_PROCESS_TYPE_ID, '유형', ptype.name)}</option>}
              {types.map(t => <option key={t.id} value={t.id}>{t.name} · LOSS {t.lossPct}%</option>)}
            </select>
          </div>
          <div>
            <div className={subLbl}>염가공료 (원/kg, 생지 기준)</div>
            <input type="number" value={cost.dyeingFee ?? ''} onChange={(e) => setField('dyeingFee', e.target.value)} className={inCls} placeholder="예: 8800" />
          </div>
          <div>
            <div className={subLbl}>외관검사 검사소</div>
            <select value={inspectorId} onChange={(e) => setChoice('visualInspector', e.target.value)} className={selCls}>
              {!inspectorKnown && <option value={inspectorId}>{missingPickText(cost.visualInspector, DEFAULT_VISUAL_INSPECTOR_ID, '검사소', inspector.name)}</option>}
              {inspectors.map(v => <option key={v.id} value={v.id}>{v.name} · {num(v.perYd)}원/yd</option>)}
            </select>
          </div>
          {/* 위험 마진 — 예전 맨 아래 붉은 띠 (2026-12-18 바꾸는 칸으로) */}
          <div title="메인 전 · 위험 원단 추가 마진 → 순원가에 가산 (판매 마진은 견적서에서)">
            <div className={`${subLbl} !text-rose-700`}>위험 마진 (%)</div>
            <input type="number" value={cost.riskMarginPct ?? ''} onChange={(e) => setField('riskMarginPct', e.target.value)} className={`${inCls} !border-rose-300 text-rose-700 font-bold`} placeholder="0" />
          </div>
        </div>

        {/* 편직 kg단가 구간 (선택) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {knitTiers.map((t, i) => (
            <div key={i} className="flex items-center gap-1 bg-indigo-50/60 border border-indigo-100 rounded px-1.5 py-0.5">
              <input type="number" value={t.fromKg ?? ''} onChange={(e) => setKnitTier(i, 'fromKg', e.target.value)} className={`${inCls} w-20`} />
              <span className="text-[11px] text-slate-500 whitespace-nowrap">kg 이상 →</span>
              <input type="number" value={t.rate ?? ''} onChange={(e) => setKnitTier(i, 'rate', e.target.value)} className={`${inCls} w-20`} />
              <span className="text-[11px] text-slate-500 whitespace-nowrap">원/kg{!(Number(t.fromKg) > 0) ? ' (kg 입력 필요)' : ''}</span>
              <button type="button" onClick={() => removeKnitTier(i)} className="text-slate-300 hover:text-red-500 print:hidden"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          <button type="button" onClick={addKnitTier} className={`${addBtn} text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100`}><Plus className="w-3 h-3" /> kg단가 구간</button>
          {knitTiers.length > 0 && !compact && <span className="text-[10px] text-slate-400">구간이 바뀌어 단가가 내려가도 편직비 총액은 줄지 않아요 (직전 구간 끝 금액 유지)</span>}
        </div>

        {/* 후가공 (선택) */}
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-extrabold text-slate-600`}>후가공 (선택)</span>
            <button type="button" onClick={addFinishing} className={`${addBtn} text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100`}><Plus className="w-3 h-3" /> 후가공추가</button>
            {finishing.length === 0 && <span className="text-[11px] text-slate-400">후가공 없음</span>}
          </div>
          {finishing.map((f, i) => (
            <div key={f.id || i} className="grid grid-cols-[1.2fr_2fr_1.1fr_0.3fr] sm:grid-cols-[2fr_1.6fr_1.1fr_0.3fr] gap-1.5 items-center mb-1">
              <input type="text" value={f.name} onChange={(e) => setFinishing(i, 'name', e.target.value)} className={`w-full bg-white border border-amber-200 rounded px-2 ${compact ? 'py-0.5 text-[11px]' : 'py-1.5 text-sm'} outline-none`} placeholder="후가공명" />
              {/* 단가 + 단위 — 원/kg = 가공지 kg × 단가, 원/yd = 수량 × 단가 (단위 없는 예전 줄은 원/kg) */}
              <div className="flex items-center gap-1">
                <input type="number" value={f.fee ?? ''} onChange={(e) => setFinishing(i, 'fee', e.target.value)} className={`${inCls} min-w-[3.5rem]`} placeholder={finishingUnitOf(f) === 'yd' ? '300' : '500'} />
                <select value={finishingUnitOf(f)} onChange={(e) => setFinishing(i, 'unit', e.target.value)} className={unitSelCls} title="원/kg = 가공지 kg × 단가 · 원/yd = 수량(YD) × 단가">
                  {FINISHING_UNITS.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-1"><input type="number" value={f.lossPct ?? ''} onChange={(e) => setFinishing(i, 'lossPct', e.target.value)} className={`${inCls} text-red-500`} placeholder="1" /><span className="text-[10px] text-slate-400">LOSS%</span></div>
              <button type="button" onClick={() => removeFinishing(i)} className="text-slate-300 hover:text-red-500 justify-self-center print:hidden"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>

        {/* 품목별 추가비용 (선택, YD당) */}
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-extrabold text-slate-600`}>품목별 추가비용 (선택, 원/yd)</span>
            <button type="button" onClick={addExtra} className={`${addBtn} text-slate-600 bg-white border-slate-300 hover:bg-slate-100`}><Plus className="w-3 h-3" /> 항목</button>
            {!compact && <span className="text-[11px] text-slate-400">이화학·운임은 원가 설정에서 공통으로, 외관검사는 위에서 고른 검사소 단가로 계산돼요</span>}
          </div>
          {extras.map((e, i) => (
            <div key={e.id || i} className="grid grid-cols-[2fr_1.1fr_0.3fr] gap-1.5 items-center mb-1 max-w-md">
              <input type="text" value={e.name} onChange={(ev) => setExtra(i, 'name', ev.target.value)} className={`w-full bg-white border border-slate-200 rounded px-2 ${compact ? 'py-0.5 text-[11px]' : 'py-1.5 text-sm'} outline-none`} placeholder="항목명 (예: 특수 포장)" />
              <div className="flex items-center gap-1"><input type="number" value={e.perYd ?? ''} onChange={(ev) => setExtra(i, 'perYd', ev.target.value)} className={inCls} placeholder="0" /><span className="text-[10px] text-slate-400">원/yd</span></div>
              <button type="button" onClick={() => removeExtra(i)} className="text-slate-300 hover:text-red-500 justify-self-center print:hidden"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>

        {/* 바꾸는 칸 더 — 설계서: 원단 MOQ · MCQ · [생지 러닝] (DesignSheetPage 가 넘김) */}
        {inputsExtra && <div className="pt-2 border-t border-slate-200">{inputsExtra}</div>}
      </div>
      {materialBlock && <div className="min-w-0 border-t lg:border-t-0 border-slate-200">{materialBlock}</div>}
      </div>

      {/* ③ 구간별 산출 (모두 자동 계산) — 처음엔 접힘 (대표님 2026-12-13 '긴 건 눌러야 보이게'). 결과는 맨 위 영업 기준원가 칸에 늘 보임
          접힘 · 펼침은 이 컴퓨터에 기억 (useFoldPref). 인쇄는 늘 펼친 내용 */}
      <div className={secP}>
        <div className={`hidden print:block ${compact ? 'text-xs mb-1' : 'text-sm mb-2'} font-extrabold text-slate-700`}>③ 구간별 산출 (자동 계산)</div>
        <FoldHead
          open={tierFold.open}
          onToggle={tierFold.toggle}
          title="③ 구간별 산출 (자동 계산)"
          titleCls={`${compact ? 'text-xs' : 'text-sm'} font-extrabold text-slate-700`}
          className={tierFold.open ? (compact ? 'mb-1' : 'mb-2') : ''}
          summary={<span className="text-[11px] text-slate-600">
            <span className="font-bold text-slate-500">순원가</span>{' '}
            {TIERS.map((t, i) => (
              <span key={t.key} className={t.main ? 'font-bold text-blue-700' : ''}>
                {i > 0 && <span className="text-slate-400"> · </span>}{t.short} <span className="font-mono">{sym}{fmt(tv(t.key).totalCostYd)}</span>
              </span>
            ))}
          </span>}
          right={<span className="sm:hidden text-[10px] font-semibold text-slate-400">← 옆으로 밀어서 보기 →</span>}
        />
        <div className={tierFold.open ? '' : 'hidden print:block'}>
        {/* 폰에서는 칸이 좁아짐 → 최소 너비를 두고 옆으로 밀어 보게 함 (PC·설계서 A4는 그대로) */}
        <div className="border border-slate-300 rounded-lg overflow-x-auto">
          <div className={minTableW}>
          {Head()}
          {/* kg 흐름: 가공지 → 생지 → 원사 */}
          {ValueRow({ label: lossLabel, info: true, render: (tk) => <>{num(tier(tk).kg?.greige)} kg</> })}
          {ValueRow({ label: '편직 LOSS (생지 kg 구간)', info: true, render: (tk) => <>{tier(tk).kg?.knitLossPct ?? 0}%</> })}
          {!compact && ValueRow({ label: '원사 투입 kg', info: true, render: (tk) => <>{num(tier(tk).kg?.yarn)} kg</> })}

          {ValueRow({ label: '재료비 / yd (LOSS 포함)', get: (tk) => tv(tk).yarnCostYd, accent: true })}
          {/* 수입 원사 운반비 — 재료비에 이미 포함. 수량마다 그 원사 kg로 정해진 구간 단가를 보여줌 */}
          {calc?.hasImportFreight && ValueRow({
            label: compact ? '└ 수입 원사 운반비 (원/kg)' : '└ 수입 원사 운반비 (원/kg · 재료비 포함)', info: true,
            render: (tk) => {
              const lines = tier(tk).importFreight?.lines || [];
              if (lines.length === 0) return <span className="text-slate-300">-</span>;
              return <>{lines.map(l => num(l.perKg)).join(' · ')}</>;
            },
            // 수입 원사가 하나면 '중국 · 원사 450kg', 여러 개면 원사 이름으로 구분 ('2/48 WOOL 280kg / POLY 75D 187kg')
            sub: (tk) => {
              const lines = tier(tk).importFreight?.lines || [];
              return lines.length > 1
                ? lines.map(l => `${l.name} ${num(l.kg)}kg`).join(' / ')
                : lines.map(l => `${l.countryName} · 원사 ${num(l.kg)}kg`).join('');
            },
            title: (tk, t) => (tier(tk).importFreight?.lines || [])
              .map(l => `${l.name}${l.supplierName ? ` [${l.supplierName}]` : ''} · ${l.countryName}: 원사 ${num(l.kg)}kg → ${num(l.perKg)}원/kg = ${num(l.total)}원 (YD당 ${num(l.total / t.qty)}원)`)
              .join('\n'),
          })}
          {ValueRow({
            label: '편직비 / yd', get: (tk) => tv(tk).knitCostYd, accent: true,
            sub: (tk) => `${KNIT_FEE_MODE_LABEL[tier(tk).knit?.mode] || ''} · ${man(tier(tk).knit?.total)}`,
            title: (tk) => {
              const k = tier(tk).knit || {};
              const kgTxt = `생지 ${num(tier(tk).kg?.greige)}kg × ${num(k.rate)}원 = ${num(k.byKg)}원`;
              return `오더 편직비 ${num(k.total)}원 — ${k.mode === 'fixed' ? `정액 ${num(k.fixedFee)}원 적용 (${kgTxt})` : k.mode === 'floor' ? `구간하한 ${num(k.floor)}원 적용 (${kgTxt})` : kgTxt}`;
            },
          })}
          {ValueRow({
            label: '염가공비 / yd', get: (tk) => lineSum(tk, 'proc', 'dye'), accent: true,
            // 컬러당 완성 kg가 최소 청구 kg보다 적으면 '컬러당 +57kg 청구' (모자란 kg — MCQ 충족 기준 구간은 해당 없음)
            sub: (tk) => {
              const d = tier(tk).dye || {};
              return d.minApplied ? `컬러당 +${num((d.shortKg || 0) / (d.colors || 1))}kg 청구` : '';
            },
            title: (tk, t) => {
              const d = tier(tk).dye || {};
              const fee = num(cost.dyeingFee);
              if (d.minApplied) return `${d.colors}컬러 × 컬러당 완성 ${num(d.perColorFinishedKg)}kg — 최소 ${num(d.minKg)}kg보다 ${num((d.shortKg || 0) / (d.colors || 1))}kg 모자라 더 청구\n생지 ${num(tier(tk).kg?.greige)}kg + ${num(d.shortKg)}kg = ${num(d.billedKg)}kg × ${fee}원 = ${num(d.total)}원 ÷ ${num(t.qty)}YD`;
              const why = d.assumeMcq ? 'MCQ 충족 기준 — 최소 청구 없음'
                : !(Number(d.minKg) > 0) ? '염색 최소 청구 없음 (원가 설정 0kg)'
                : `컬러당 완성 ${num(d.perColorFinishedKg)}kg라 최소 ${num(d.minKg)}kg 이상`;
              return `생지 ${num(d.billedKg)}kg × ${fee}원 = ${num(d.total)}원 ÷ ${num(t.qty)}YD (${why})`;
            },
          })}
          {finishing.length > 0 && ValueRow({
            label: '후가공 / yd', get: finSum, accent: true,
            // 줄마다 단위대로 — '기모 500원/kg × 가공지 369kg = 184,500원' / '워셔 300원/yd × 1,000YD = 300,000원'
            title: (tk, t) => {
              const lines = tier(tk).finishing || [];
              const total = lines.reduce((s, f) => s + (f.total || 0), 0);
              return [
                ...lines.map(f => f.unit === 'yd'
                  ? `${f.name} ${num(f.fee)}원/yd × ${num(f.base)}YD = ${num(f.total)}원`
                  : `${f.name} ${num(f.fee)}원/kg × 가공지 ${num(f.base)}kg = ${num(f.total)}원`),
                `합계 ${num(total)}원 ÷ ${num(t.qty)}YD`,
              ].join('\n');
            },
          })}
          {ValueRow({
            label: '이화학검사 / yd', get: (tk) => lineSum(tk, 'etc', 'chem'),
            sub: (tk) => `${tier(tk).chem?.colors ?? 0}컬러 · ${man(tier(tk).chem?.total)}`,
            title: (tk, t) => `${tier(tk).chem?.colors ?? 0}컬러 × ${num(tier(tk).chem?.feePerColor)}원 = ${num(tier(tk).chem?.total)}원 ÷ ${num(t.qty)}YD`,
          })}
          {ValueRow({
            label: '운임 / yd', get: (tk) => lineSum(tk, 'etc', 'freight'),
            sub: (tk) => `오더 ${man(tier(tk).freight?.total)}`,
            title: (tk, t) => `오더 운임 ${num(tier(tk).freight?.total)}원 ÷ ${num(t.qty)}YD`,
          })}
          {ValueRow({
            label: `외관검사 / yd · ${inspector.name}`, get: (tk) => lineSum(tk, 'etc', 'visual'),
            title: (tk, t) => `${tier(tk).visual?.inspectorName || '검사소'} YD당 ${num(tier(tk).visual?.perYd)}원 × ${num(t.qty)}YD = ${num(tier(tk).visual?.total)}원`,
          })}
          {extras.length > 0 && ValueRow({ label: '추가비용 / yd', get: extraSum })}

          {/* 합계 */}
          {ValueRow({ label: '순원가 / yd', get: (tk) => tv(tk).totalCostYd, strong: true })}
          {ValueRow({ label: `위험마진 (${Number(cost.riskMarginPct || 0)}%)`, get: (tk) => tv(tk).riskAmtYd })}
          {ValueRow({ label: '영업 기준원가 / yd', get: (tk) => tv(tk).finalCostYd, strong: true })}
          </div>
        </div>
        {!compact && (
          <div className="text-[10px] text-slate-400 mt-1 space-y-0.5">
            <div>
              <b className="text-blue-700">단가 구간</b> (견적서와 같음 — 기본 단가 = 1,000YD 원가로 원단 MOQ ~ 1,999YD): 컬러마다 MCQ를 맞췄다고 보고 염색 최소 청구가 없어요.
              {' '}그보다 적은 수량은 아래 <b className="text-teal-700">소량 견적</b> 칸의 MOQ·MCQ 서차지{Number(dyeMinKg) > 0 ? ` (MCQ = 한 컬러 완성 ${num(dyeMinKg)}kg)` : ''}.
            </div>
            <div>편직비·이화학·운임은 오더 총액을 수량으로 나눈 값이에요. 칸에 마우스를 올리면 계산 과정이 보여요.</div>
          </div>
        )}
        </div>
      </div>

      {/* 소량 견적 — 원단 MOQ · MCQ와 견적서 서차지 (대표님 결정 2026-12-13, utils/surchargeModel.js) — 화면에만 */}
      <SmallLotBox calc={calc} viewMode={viewMode} compact={compact} secP={secP} />
    </div>
  );
};

/**
 * 소량 견적 칸 — 지금 보기(내수/수출)의 원단 MOQ · MCQ, 견적서 서차지 표, 경고 (단가 구간 원가는 ③ 표 — 2026-12-13)
 *  인쇄할 때는 칸 대신 한 줄 (원단 MOQ · MCQ · 서차지)
 *  서차지는 이익율 20%(기본 단가 기본 이익율) 기준 — 견적서에서는 그 견적의 이익율로 다시 계산돼요
 *  시험성적서는 새 견적 기본(단가 포함 — 2026-12-13 2차)으로: MOQ 서차지에 이화학 차이 포함
 *  ([시험성적서 제외] 견적은 MOQ 서차지가 그 차이만큼 작아요)
 */
// 원단 MOQ·MCQ 값 옆 표시 — 직접 넣은 값이면 '직접 (자동 N)', 아니면 '자동' (설계서 '단가' 탭 MOQ·MCQ 칸 — 2026-12-13)
const QtySourceTag = ({ manual, autoYd }) => (manual
  ? <span className="text-[10px] font-bold text-indigo-600 ml-1" title="설계서 '단가' 탭 MOQ·MCQ 칸에 직접 넣은 값">직접 <span className="font-normal text-slate-500">(자동 {num(autoYd)})</span></span>
  : <span className="text-[10px] font-bold text-slate-400 ml-1">자동</span>);

const SmallLotBox = ({ calc, viewMode, compact, secP }) => {
  // 처음엔 접힘 — 접힌 줄에 MOQ · MCQ 요약 (대표님 2026-12-13 '긴 건 눌러야 보이게'), 이 컴퓨터에 기억
  const fold = useFoldPref('grubig.cost.smallLot.open', false);
  const snap = smallLotOf(calc?.smallLot, viewMode);
  if (!snap) return null;
  const dyeMinKg = Number(calc?.smallLot?.dye?.minKg) || 100;
  const br = smallLotBrackets(snap, { chem: true });   // 시험성적서 포함 (새 견적 기본)
  const cur = snap.currency;
  const money = (v) => (cur === 'USD' ? `$${num(v, 'export')}` : `₩${num(v)}`);
  const unitTxt = cur === 'USD' ? `$${snap.unit}` : `₩${num(snap.unit)}`;
  const range = (b, unit = 'YD') => `${num(b.from)}–${num(b.to)} ${unit}`;
  const cell = compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  const sumLine = (list, unit) => list.filter(b => b.price > 0).map(b => `${num(b.from)}–${num(b.to)}${unit} +${formatSurcharge(b.price, cur)}`).join(' · ');
  // 생지 러닝 아이템 (설계서 '단가' 탭 [생지 러닝] 체크 — 2026-12-13 7차, 체크 자리 2026-12-18): MOQ 없음 · 수량 상관없이 2,000YD 단가 · MCQ 서차지만
  const running = snap.greigeRunning === true;
  const moqText = running ? 'MOQ 없음 (생지 러닝)' : `MOQ ${num(snap.moqYd)} YD`;
  const runningPrice = `수량 상관없이 ${num(GREIGE_RUNNING_START_QTY)}YD 단가`;
  return (
    <>
    {/* 인쇄용 한 줄 — 화면 칸은 인쇄 안 함 (설계서 인쇄본에도 소량 정보가 남게 — 2026-12-13) */}
    <div className={`hidden print:block ${secP} border-t border-slate-200 text-[11px] text-slate-700`}>
      <b>소량 견적</b> — 원단 {moqText} · MCQ {num(snap.mcqYd)} YD/컬러 — {running ? `${runningPrice} · 컬러당 MCQ보다 적으면 MCQ 서차지` : '그보다 적으면 서차지'} (이익율 {SMALL_LOT_DECISION_RATE}% 기준)
      {sumLine(br.moq, '') && <> · MOQ {sumLine(br.moq, '')}</>}
      {sumLine(br.mcq, '/컬러') && <> · MCQ {sumLine(br.mcq, '/컬러')}</>}
    </div>
    <div className={`${secP} border-t border-slate-200 bg-teal-50/40 print:hidden`}>
      <FoldHead
        open={fold.open}
        onToggle={fold.toggle}
        title="소량 견적 — 원단 MOQ · MCQ와 서차지"
        titleCls={`${compact ? 'text-xs' : 'text-sm'} font-extrabold text-teal-800`}
        summary={<>
          <span className="text-[11px] font-bold font-mono text-slate-700">{moqText} · MCQ {num(snap.mcqYd)} YD/컬러</span>
          <span className="text-[11px] text-slate-500">{running ? `— ${runningPrice} · MCQ 서차지만` : '— 그보다 적으면 서차지'}</span>
          {snap.warnings.length > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700"><AlertTriangle className="w-3.5 h-3.5" /> 확인 {snap.warnings.length}</span>}
        </>}
        right={<span className="text-[10px] font-normal text-slate-500">견적서 서차지 = 서차지 원가 ÷ (1 − 이익율 {SMALL_LOT_DECISION_RATE}%) → {unitTxt} 올림 (견적마다 그 견적 이익율로)</span>}
      />
      {fold.open && <>
      <div className={`grid sm:grid-cols-2 gap-2 ${compact ? 'mt-1' : 'mt-2'}`}>
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-baseline justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
            <span className="text-[11px] font-bold text-slate-500" title="자동: 편직 쪽(원사·편직 정액·편직 LOSS·수입 운반비) 서차지가 올림 단위보다 작아지는 첫 경계 — 생지 로트가 차는 수량 (내수 원가로 한 번 — 내수·수출 같은 값). 설계서 '단가' 탭 MOQ 칸에 넣으면 그 값">원단 MOQ (총수량)</span>
            {running
              ? <span className={`${compact ? 'text-sm' : 'text-base'} font-extrabold text-teal-700`} title="설계서 '단가' 탭 MOQ · MCQ 옆 [생지 러닝 아이템] 체크">없음 <span className="text-[10px] font-bold">생지 러닝</span></span>
              : <span className={`${compact ? 'text-sm' : 'text-base'} font-extrabold font-mono text-slate-800`}>{num(snap.moqYd)} YD<QtySourceTag manual={snap.moqManual} autoYd={snap.moqAutoYd} /></span>}
          </div>
          {running && (
            <div className={`text-slate-600 leading-snug ${cell}`}>
              생지를 크게 짜 두고 파는 아이템 — 견적서는 수량 상관없이 <b>{num(GREIGE_RUNNING_START_QTY)}YD 단가</b> (기본 · {num(GREIGE_RUNNING_START_QTY)} 칸을 합쳐 '수량 무관'), MOQ 서차지 없음.
              <span className="block text-[10px] text-slate-500 mt-0.5">{num(GREIGE_RUNNING_TEST_SEPARATE_MAX)}YD 이하 오더는 시험성적서 비용 별도 (견적서 한 줄) · 적은 오더의 운임 차이는 그루빅 부담 · 생지 로트 기준 MOQ였다면 {num(snap.moqAutoYd)} YD</span>
            </div>
          )}
          {!running && br.moq.map(b => (
            <div key={b.from} className={`flex justify-between border-t border-slate-100 first:border-t-0 ${cell}`} title={`서차지 원가 ${money(b.cost)}/yd (${num(b.from)}YD − 1,000YD 원가 · 시험성적서 포함 견적 기준 — 제외 견적은 이화학 차이만큼 작아요)`}>
              <span className="text-slate-500">{range(b)}</span>
              <span className={`font-mono font-bold ${b.price > 0 ? 'text-teal-700' : 'text-slate-400'}`}>{b.price > 0 ? `+${formatSurcharge(b.price, cur)}` : '–'}</span>
            </div>
          ))}
          {!running && br.moq.length === 0 && <div className={`text-slate-400 ${cell}`}>서차지 없음</div>}
          {!running && <div className={`text-[10px] text-slate-400 border-t border-slate-100 ${compact ? 'px-2 py-0.5' : 'px-2.5 py-1'}`}>{num(snap.moqYd)} ~ 1,999 YD는 기본 단가 · {num(snap.minTotalYd)} YD 미만은 소량 견적으로</div>}
        </div>
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-baseline justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
            <span className="text-[11px] font-bold text-slate-500" title={`자동: 한 컬러 완성 ${num(dyeMinKg)}kg(염색 최소 청구 — 원가 설정 ④)가 되는 YD → 100YD 단위 올림 · 최소 300YD (내수·수출 같은 값). 설계서 '단가' 탭 MCQ 칸에 넣으면 그 값`}>원단 MCQ (컬러당)</span>
            <span className={`${compact ? 'text-sm' : 'text-base'} font-extrabold font-mono text-slate-800`}>{num(snap.mcqYd)} YD<QtySourceTag manual={snap.mcqManual} autoYd={snap.mcqAutoYd} /></span>
          </div>
          {br.mcq.map(b => (
            <div key={b.from} className={`flex justify-between border-t border-slate-100 first:border-t-0 ${cell}`} title={`서차지 원가 ${money(b.cost)}/yd (${num(b.from)}YD 한 컬러 염색 최소 청구분)`}>
              <span className="text-slate-500">{range(b)} / 컬러</span>
              <span className={`font-mono font-bold ${b.price > 0 ? 'text-teal-700' : 'text-slate-400'}`}>{b.price > 0 ? `+${formatSurcharge(b.price, cur)}` : '–'}</span>
            </div>
          ))}
          {br.mcq.length === 0 && <div className={`text-slate-400 ${cell}`}>서차지 없음</div>}
          <div className={`text-[10px] text-slate-400 border-t border-slate-100 ${compact ? 'px-2 py-0.5' : 'px-2.5 py-1'}`}>컬러당 {num(snap.mcqYd)} YD부터 서차지 없음 · {num(snap.minColorYd)} YD 미만은 소량 견적으로</div>
        </div>
      </div>
      {snap.warnings.length > 0 && (
        <div className="mt-1.5 space-y-0.5">
          {snap.warnings.map(w => (
            <div key={w} className="flex items-start gap-1 text-[11px] font-bold text-amber-700"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" /> {w}</div>
          ))}
        </div>
      )}
      </>}
    </div>
    </>
  );
};
