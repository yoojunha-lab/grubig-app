// GRUBIG ERP (GRP) - 원단기타견적 (고객 상담 안 견적) 계산 — 순수 함수 (React/Firestore 의존 없음)
//
// ■ 대표님 요청 2026-12-28 — 가설계서를 없애고 고객 상담 '견적' 자리에 넣음 (docs/counsel.md · docs/costing-model.md §5-D)
//   · 기존 원단(아티클)을 불러와 원사 단가 · 편직비 · 염가공료 등을 세부 조정하거나, 폭 · 중량 · 원사를 바꿔서 견적
//   · 또는 새 스펙을 넣어 코스팅해서 견적 (수기 견적). 설계(편직 사양 · 조직도)는 여기서 안 함
//   · 고친 값은 이 견적에만 — 원단 관리 · 설계서 · 원사 라이브러리 · 원가 설정은 그대로
// ■ 계산은 견적서와 같은 함수 — 원가 엔진(costModel.calculateCostTiers) → 판매가(quoteModel.calcQuotePrice) · 서차지(surchargeModel)
//   같은 아티클을 그대로 불러오면 영업 ▾ 견적서와 같은 단가
//   · LOSS · 편직 정액 · 운임 · 검사비를 직접 넣으면 원가 설정을 '이 줄만' 바꿔서 엔진에 넘김 (applyEtcAdjust — 원가 엔진은 안 고침)
// ■ 저장한 단가는 고정 (견적서와 같은 원칙) — 줄마다 priced에 원가 조각을 적어 두고, [현재 원가로 다시 계산] · 줄 고치기 때만 바뀜
// ■ Article 표시 (대표님 결정 2026-12-28): 스펙(원사 · 비율 · 폭 · GSM)을 바꾸면 'PW1060 (수정)' / 수출 'PW1060 (MOD)',
//   단가만 바꾸면 'PW1060' 그대로, 기존에 없는 Article(수기 견적)은 원단명. 직접 고치면 그 글자
// ■ kg 견적서: 품목마다 기준 수량(kg) 하나 → kg당 단가 하나 (quoteModel 6-A절)
// ■ 단일단가 (대표님 요청 2026-12-30 'MOQ MCQ 컬러 수를 직접 써서 그걸 토대로 원단가'): 견적의 priceMode 'single' — 품목마다 단가 하나 (quoteModel 6-B절, YD · M)
//   MOQ 수량 원가(편직 정액 · LOSS · 운임 · 운반비) + 컬러 수만큼 시험성적서 + 염색 최소 청구까지 모두 단가 안에
//   염색은 '한 컬러만 나머지, 다른 컬러는 모두 MCQ만큼'으로 (1,000 · 300 · 3컬러 = 300+300+400) — 최소 청구가 가장 많은 나눔이라 어떻게 나눠도 안전
//   비운 칸은 원단 MOQ · MCQ · 원가 설정 컬러 수에서 자동 (etcSingleSpec — 자동 값끼리는 늘 맞게)
// ■ 판매가 조건은 품목마다 (대표님 결정 2026-12-29): 매출이익율 · YD당 정액 · 견적서에 넣을 구간을 줄마다 적음 (예전엔 견적 전체에 하나)
//   새로 넣는 줄은 바로 앞 줄의 조건을 이어받음(inheritEtcCond) · [모든 품목에 똑같이]로 한 번에(applyEtcCondToAll)
//   견적서 칸 = 줄들이 고른 구간을 모은 것, 안 고른 줄은 그 칸이 '—' (quoteModel.itemShowsTier)
//   예전에 저장한 견적(견적 전체 조건)은 읽을 때 그 값을 줄마다 넣음 → 단가 그대로 (normalizeEtcQuote)
//   서차지 표 · 외관검사/시험성적서 제외는 견적서 한 장에 한 번 나가는 말이라 견적 전체에 하나
// ■ 생지 러닝은 안 씀 (대표님 결정 2026-12-29 '별도 견적이라 상관없어'): 생지 러닝 원단을 불러와도 일반 원단처럼 MOQ · 기본 단가부터
//   (그 전에 고정해 둔 단가는 그대로 — 줄을 고치거나 다시 계산하면 바뀜)

import { todayLocalISO, rateForMarket, safeFilePart, num, calculateGYd } from './helpers';
import {
  calculateCostTiers, computeCostAtQty, findKnitGrade, findProcessType, findVisualInspector,
  isYarnRatioComplete, sumYarnRatio, normalizeYarnSlots, buildMaterialLines, resolveCostSettings, isImportSupplier, findImportCountry,
  defaultSupplierOf, resolveOrderColors,
} from './costModel';
import { makeInitialCostFields, pickItemCostFields, pickItemLotFields } from './costFields';
import { costListChange, defaultedCostValue, sameCostValue } from './sheetHistory';
import {
  partsFromCost, computeBaseFromParts, calcQuotePrice, calcKgPrice, calcKgBase, getBasePrice, quotePriceTierKey,
  makeDefaultTierRates, makeDefaultTierAdds, isKgQuote, itemShowsTier,
  isSinglePriceQuote, calcSingleBase, calcSinglePrice,
} from './quoteModel';
import { smallLotOf, priceTierForQty } from './surchargeModel';
import {
  MOQ_BASE_TIER_KEY, MOQ_QUOTE_TIERS, DEFAULT_MOQ_SHOWN_TIERS, PRICE_MODEL_MOQ, PRICE_MODE_SINGLE, SALES_CHANNEL_BRAND, SALES_CHANNEL_WHOLESALE,
} from '../constants/quote';

const str = (v) => String(v ?? '').trim();
const isBlank = (v) => v === undefined || v === null || v === '';
const isYmd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(str(v));
const toNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const TIER_KEYS = MOQ_QUOTE_TIERS.map(t => t.key);

/** 견적 단위 — kg 견적서는 원단기타견적에만 있음 */
export const ETC_UNITS = ['YD', 'M', 'KG'];
/** kg 견적 기준 수량 처음 값 (EZ-TEX에서 쓰던 kg 견적이 대부분 MOQ 3,000kg — 줄마다 고침) */
export const ETC_DEFAULT_QTY_KG = 3000;

/** 단가 방식 — 구간 단가(기본 · 2,000 · 3,000 · 5,000YD) / 단일단가(MOQ · MCQ · 컬러 수 → 하나). kg 견적은 원래 단가 하나라 안 씀 */
export const ETC_PRICE_MODES = [{ key: 'tiers', label: '구간 단가' }, { key: PRICE_MODE_SINGLE, label: '단일단가' }];
/** 단일단가 컬러 수 칸 최대 */
export const ETC_MAX_COLORS = 50;

export const etcMarketOf = (m) => (m === 'export' ? 'export' : 'domestic');
const currencyOf = (market) => (market === 'export' ? 'USD' : 'KRW');

// ----------------------------------------------------------------------
// 1. 견적 줄 모양
//  { id, source: 'fabric'(아티클) | 'new'(새 스펙) | 'temp'(예전 가설계서), fabricId, article, name(원단명), articleText · specText(직접 고친 견적서 글자),
//    cost(폭 · GSM · 원가 칸), yarns, adjust(LOSS · 정액 · 운임 · 검사비 직접 넣은 값), origin(불러왔을 때 cost · yarns), autoReset(자동으로 되돌린 칸),
//    marginRate · marginAdd(구간마다 매출이익율 % · YD당 정액 원화), shownTiers(견적서에 넣을 구간), qtyKg · mcqKg(kg 견적) · kgRate · kgAdd(kg 견적 이익율 · 정액 — 비면 그 수량 구간 값),
//    single(단일단가 — moq · mcq(YD) · colors · rate · add, '' = 자동), priced(고정한 단가), memo }
// ----------------------------------------------------------------------

/** 직접 넣는 원가 조건 (비우면 원가 설정대로) */
export const ETC_ADJUST_FIELDS = [
  { key: 'knitLossPct', label: '편직 LOSS', unit: '%', max: 99 },
  { key: 'processLossPct', label: '염가공 LOSS', unit: '%', max: 99 },
  { key: 'knitFixedFee', label: '편직 정액', unit: '원/오더' },
  { key: 'freight', label: '운임', unit: '원/오더' },
  { key: 'visualPerYd', label: '외관검사', unit: '원/yd' },
  { key: 'chemFee', label: '시험성적서', unit: '원/컬러' },
];
const blankAdjust = () => Object.fromEntries(ETC_ADJUST_FIELDS.map(f => [f.key, '']));
const blankMargins = () => Object.fromEntries(TIER_KEYS.map(k => [k, '']));

/** 원단 · 가설계서 costInput · 저장된 줄 → 이 견적이 쓰는 원가 칸만 */
const pickCost = (src) => ({
  widthCut: src?.widthCut ?? '',
  widthFull: src?.widthFull ?? '',
  gsm: src?.gsm ?? '',
  costGYd: src?.costGYd ?? '',
  dyeingFee: src?.dyeingFee ?? '',
  ...pickItemCostFields(src),
  riskMarginPct: src?.riskMarginPct ?? 0,
  ...pickItemLotFields(src),
  greigeRunning: false,   // 생지 러닝은 여기서 안 씀 (2026-12-29)
});

const pickYarns = (yarns) => normalizeYarnSlots(yarns).map(y => ({
  yarnId: str(y?.yarnId),
  ratio: y?.ratio ?? '',
  priceOverride: y?.priceOverride ?? '',
  tempName: str(y?.tempName),
}));

let lineSeq = 0;
const newLineId = () => { lineSeq += 1; return `eq_${Date.now()}_${lineSeq}_${Math.random().toString(36).slice(2, 6)}`; };

// 판매가 조건 — 구간마다 값 (비었거나 없는 칸은 def)
const tierValuesOf = (v, def) => Object.fromEntries(TIER_KEYS.map(k => [k, isBlank(v?.[k]) ? def[k] : Math.max(0, toNum(v[k]))]));
const shownTiersOf = (v, def) => {
  const shown = TIER_KEYS.filter(k => (Array.isArray(v) ? v : def).includes(k));
  return shown.length ? shown : def;   // 1개 이상은 늘 켜 둠
};

// 단일단가 칸 — 수량은 YD로 저장 (M 견적은 화면에서 M로 넣고 바꿔 둠)
const SINGLE_KEYS = ['moq', 'mcq', 'colors', 'rate', 'add'];
const singleOf = (v) => Object.fromEntries(SINGLE_KEYS.map(k => [k, v?.[k] ?? '']));
const blankSingle = () => singleOf(null);

/** 판매가 조건 처음 값 (영업 ▾ 견적서 기본값과 같음) */
export const defaultEtcCond = () => ({
  marginRate: makeDefaultTierRates(TIER_KEYS), marginAdd: makeDefaultTierAdds('KRW', undefined, TIER_KEYS), shownTiers: [...DEFAULT_MOQ_SHOWN_TIERS],
  kgRate: '', kgAdd: '', single: blankSingle(),
});
const COND_KEYS = Object.keys(defaultEtcCond());

/** 줄에서 판매가 조건만 */
export const etcCondOf = (line) => Object.fromEntries(COND_KEYS.map(k => [k, line[k]]));

/** 새로 넣는 줄 — 바로 앞 줄(맨 아래 줄)의 조건을 이어받음, 첫 줄이면 기본값. 예전 가설계서처럼 이미 적혀 있는 이익율은 그대로 */
export const inheritEtcCond = (q, line) => {
  const base = etcCondOf((q?.items || []).at(-1) || defaultEtcCond());
  return { ...line, ...base, marginRate: tierValuesOf(line.marginRate, base.marginRate) };
};

/**
 * 이 줄의 조건을 모든 줄에 똑같이 (이익율 · 정액 · 견적서에 넣을 구간)
 *  단일단가 견적이면 MOQ · MCQ · 컬러 수도 — 원가가 바뀌는 값이라 다른 줄을 지금 원가로 다시 고정.
 *  구간 · kg 견적은 고정한 단가 그대로 (단일단가 칸은 안 건드림 — 고정해 둔 단일단가와 어긋나지 않게)
 */
export const applyEtcCondToAll = (q, line, pricing, ctx) => {
  const single = isSinglePriceQuote(q);
  return {
    ...q,
    items: (q.items || []).map(l => {
      if (l.id === line.id) return l;
      const next = { ...l, ...etcCondOf(line) };
      return single ? priceEtcLine(next, pricing, ctx) : { ...next, single: l.single };
    }),
  };
};

const makeLine = (v) => ({
  id: newLineId(), source: 'new', fabricId: '', article: '', name: '', articleText: '', specText: '',
  cost: pickCost(makeInitialCostFields()), yarns: pickYarns([{ yarnId: '', ratio: 100 }]),
  adjust: blankAdjust(), origin: null, autoReset: [], ...defaultEtcCond(), marginRate: blankMargins(),   // 이익율 빈칸은 넣을 때 앞 줄 값으로 (inheritEtcCond)
  qtyKg: ETC_DEFAULT_QTY_KG, mcqKg: '', memo: '', priced: null, ...v,
});

/** 새 스펙으로 — 폭 · GSM은 빈칸 (새 설계서와 같음 — 기본값이 그대로 나가지 않게) */
export const makeBlankEtcLine = () => makeLine({});

/** 아티클 불러오기 — 원단 값을 복사 (원단은 안 바뀜). 불러온 값은 origin에 */
export const etcLineFromFabric = (fabric) => {
  const cost = pickCost(fabric);
  const yarns = pickYarns(fabric?.yarns);
  return makeLine({
    source: 'fabric', fabricId: str(fabric?.id), article: str(fabric?.article).toUpperCase(), name: str(fabric?.itemName),
    cost, yarns, origin: { cost, yarns },
  });
};

/** 예전 가설계서 불러오기 — 저장 안 된 원가 칸은 가설계서 화면이 쓰던 기본값 (염가공료 8,800 · 폭 58/56 · 300gsm) */
export const etcLineFromTemp = (sheet) => {
  const ci = sheet?.costInput || {};
  const cost = pickCost({ widthFull: 58, widthCut: 56, gsm: 300, ...makeInitialCostFields(), ...ci });
  const yarns = pickYarns(sheet?.yarns);
  const rate = sheet?.quoteMarginRate && typeof sheet.quoteMarginRate === 'object' ? sheet.quoteMarginRate : {};
  return makeLine({
    source: 'temp', name: str(sheet?.fabricName), specText: str(sheet?.quoteSpec),
    cost, yarns, origin: { cost, yarns },
    marginRate: Object.fromEntries(TIER_KEYS.map(k => [k, rate[k] ?? ''])),
  });
};

/** 같은 줄 하나 더 (조건만 바꿔 비교 견적) */
export const duplicateEtcLine = (line) => ({ ...line, id: newLineId() });

// cond: 조건을 줄마다 적기 전(2026-12-29 전)에 저장한 견적의 견적 전체 조건 — 줄에 값이 없으면 이 값
const normalizeLine = (raw, cond) => {
  const origin = raw?.origin ? { cost: pickCost(raw.origin.cost), yarns: pickYarns(raw.origin.yarns) } : null;
  return {
    id: str(raw?.id) || newLineId(),
    source: ['fabric', 'temp'].includes(raw?.source) ? raw.source : 'new',
    fabricId: str(raw?.fabricId),
    article: str(raw?.article).toUpperCase(),
    name: str(raw?.name),
    articleText: str(raw?.articleText),
    specText: str(raw?.specText),
    cost: pickCost(raw?.cost),
    yarns: pickYarns(raw?.yarns),
    adjust: Object.fromEntries(ETC_ADJUST_FIELDS.map(f => [f.key, raw?.adjust?.[f.key] ?? ''])),
    origin,
    autoReset: (Array.isArray(raw?.autoReset) ? raw.autoReset : []).map(str).filter(Boolean),
    marginRate: tierValuesOf(raw?.marginRate, cond.marginRate),
    marginAdd: tierValuesOf(raw?.marginAdd, cond.marginAdd),
    shownTiers: shownTiersOf(raw?.shownTiers, cond.shownTiers),
    qtyKg: raw?.qtyKg ?? ETC_DEFAULT_QTY_KG,
    mcqKg: raw?.mcqKg ?? '',
    kgRate: raw?.kgRate ?? '',
    kgAdd: raw?.kgAdd ?? '',
    single: singleOf(raw?.single),
    memo: str(raw?.memo),
    priced: raw?.priced || null,
  };
};

// ----------------------------------------------------------------------
// 2. 상담의 원단기타견적 모양 (counsel.etcQuote)
// ----------------------------------------------------------------------

export const blankEtcQuote = () => ({
  date: '', validityOption: '2weeks', attention: '', done: false, note: '',
  priceUnit: 'YD', priceMode: 'tiers', salesChannel: SALES_CHANNEL_BRAND, showSurchargeTable: false,
  excludeVisual: false, excludeChem: false,
  exchangeRate: null,   // 견적 환율 — 첫 줄을 넣을 때 그 시장의 환율, [현재 원가로 다시 계산] 때 바뀜 (견적서와 같음)
  items: [],
});

/** 저장된 값 → 화면 모양 (여러 번 거쳐도 같은 값) */
export const normalizeEtcQuote = (raw) => {
  const b = blankEtcQuote();
  if (!raw || typeof raw !== 'object') return b;
  // 견적 전체 조건 (2026-12-29 전에 저장한 견적에만 있음) → 줄마다
  const d = defaultEtcCond();
  const cond = { marginRate: tierValuesOf(raw.marginRate, d.marginRate), marginAdd: tierValuesOf(raw.marginAdd, d.marginAdd), shownTiers: shownTiersOf(raw.shownTiers, d.shownTiers) };
  return {
    date: isYmd(raw.date) ? str(raw.date) : '',
    validityOption: str(raw.validityOption) || b.validityOption,
    attention: str(raw.attention),
    done: raw.done === true,
    note: String(raw.note ?? '').replace(/\s+$/, ''),
    priceUnit: ETC_UNITS.includes(raw.priceUnit) ? raw.priceUnit : 'YD',
    priceMode: raw.priceMode === PRICE_MODE_SINGLE ? PRICE_MODE_SINGLE : 'tiers',
    salesChannel: raw.salesChannel === SALES_CHANNEL_WHOLESALE ? SALES_CHANNEL_WHOLESALE : SALES_CHANNEL_BRAND,
    showSurchargeTable: raw.showSurchargeTable === true,
    excludeVisual: raw.excludeVisual === true,
    excludeChem: raw.excludeChem === true,
    exchangeRate: Number(raw.exchangeRate) > 0 ? Number(raw.exchangeRate) : null,
    items: (Array.isArray(raw.items) ? raw.items : []).map(l => normalizeLine(l, cond)),
  };
};

/** 견적 칸에 적은 것이 있는지 (줄 · 견적일 · 비고) */
export const hasEtcQuote = (q) => !!((q?.items || []).length || q?.done || str(q?.date) || str(q?.note));

// ----------------------------------------------------------------------
// 3. 고치기 — 스펙이 바뀌면 그 스펙에서 나온 값은 자동으로
// ----------------------------------------------------------------------

const usedYarns = (yarns) => (yarns || []).filter(y => toNum(y?.ratio) > 0);
// 원사 구성 — 어떤 원사가 몇 %인지 (공급처 · 단가는 스펙이 아님)
const yarnKey = (yarns) => usedYarns(yarns).map(y => `${baseYarnId(y) || str(y.tempName).toUpperCase()}:${toNum(y.ratio)}`).sort().join('|');
const weightKey = (cost) => `${toNum(cost?.widthFull)}|${toNum(cost?.gsm)}`;

/** 불러온 스펙(원사 · 비율 · 폭 · GSM)을 바꿨는지 — 견적서 Article '(수정)' 표시. 단가만 바꾼 것은 아님 */
export const etcSpecChanged = (line) => {
  const o = line?.origin;
  if (!o) return false;
  return weightKey(line.cost) !== weightKey(o.cost)
    || toNum(line.cost?.widthCut) !== toNum(o.cost?.widthCut)
    || yarnKey(line.yarns) !== yarnKey(o.yarns);
};

/** 자동으로 되돌린 칸 이름 (창 안내 글) */
export const ETC_AUTO_RESET_LABELS = { costGYd: '생산 G/YD', moqYd: 'MOQ', mcqYd: 'MCQ' };

/**
 * 불러온 원단에 직접 적혀 있던 값 중 '그 스펙에서만 맞는 값'을 자동으로 되돌림 (줄을 고칠 때마다)
 *  · 외폭 · GSM이 바뀌면 → 생산 G/YD · MCQ (안 되돌리면 폭 · 중량을 바꿔도 원가가 그대로)
 *  · 외폭 · GSM · 원사가 바뀌면 → MOQ (그 생지가 아니라서 새로 짜야 함)
 *  스펙을 원래대로 돌리면 값도 원래대로. 되돌린 뒤 직접 다시 적은 값은 그대로 둠
 */
export const settleEtcLine = (line) => {
  const o = line?.origin;
  if (!o) return line;
  const sameWeight = weightKey(line.cost) === weightKey(o.cost);
  const sameGreige = sameWeight && yarnKey(line.yarns) === yarnKey(o.yarns);
  const cost = { ...line.cost };
  const reset = new Set(line.autoReset || []);
  const settle = (key, same) => {
    if (!(toNum(o.cost[key]) > 0)) return;
    if (!same && !reset.has(key)) {
      if (String(cost[key]) === String(o.cost[key])) cost[key] = '';
      reset.add(key);
    } else if (same && reset.has(key)) {
      if (cost[key] === '') cost[key] = o.cost[key];
      reset.delete(key);
    }
  };
  settle('costGYd', sameWeight);
  settle('mcqYd', sameWeight);
  settle('moqYd', sameGreige);
  return { ...line, cost, autoReset: [...reset] };
};

// ----------------------------------------------------------------------
// 4. 원가 계산 · 단가 고정
//  ctx = { yarnLibrary, exchangeRates: { domestic, export }, costSettings(원가 설정) }
// ----------------------------------------------------------------------

/** 직접 넣은 LOSS · 정액 · 운임 · 검사비 → 이 줄만 쓰는 원가 설정 (원래 설정은 안 바뀜) */
export const applyEtcAdjust = (settings, cost, adjust) => {
  const s = settings || resolveCostSettings(null);
  const val = (key) => (isBlank(adjust?.[key]) || !Number.isFinite(Number(adjust[key])) ? null : Math.max(0, Number(adjust[key])));
  const pct = (key) => { const v = val(key); return v === null ? null : Math.min(99, v); };
  const swap = (list, id, patch) => list.map(x => (x.id === id ? { ...x, ...patch } : x));
  const next = { ...s };
  if (pct('knitLossPct') !== null) next.knitLossBrackets = [{ max: null, pct: pct('knitLossPct') }];
  if (pct('processLossPct') !== null) next.processTypes = swap(s.processTypes, findProcessType(s, cost?.processType).id, { lossPct: pct('processLossPct') });
  if (val('knitFixedFee') !== null) next.knitGrades = swap(s.knitGrades, findKnitGrade(s, cost?.knitGrade).id, { fixedFee: val('knitFixedFee') });
  if (val('freight') !== null) next.freightBrackets = [{ max: null, amount: val('freight') }];
  if (val('visualPerYd') !== null) next.visualInspectors = swap(s.visualInspectors, findVisualInspector(s, cost?.visualInspector).id, { perYd: val('visualPerYd') });
  if (val('chemFee') !== null) next.chemTest = { ...s.chemTest, feePerColor: val('chemFee') };
  return next;
};

/** 직접 넣는 원가 조건 칸의 자동 값 글자 (원가 설정 값 — 수량 구간마다 다르면 '3~8') */
export const etcAdjustAutoText = (settings, cost) => {
  const s = settings || resolveCostSettings(null);
  const range = (list, key) => {
    const v = (list || []).map(b => toNum(b?.[key]));
    if (!v.length) return '';
    const [lo, hi] = [Math.min(...v), Math.max(...v)];
    return lo === hi ? num(lo) : `${num(lo)}~${num(hi)}`;
  };
  return {
    knitLossPct: range(s.knitLossBrackets, 'pct'),
    processLossPct: `${toNum(findProcessType(s, cost?.processType).lossPct)}`,
    knitFixedFee: num(toNum(findKnitGrade(s, cost?.knitGrade).fixedFee)),
    freight: range(s.freightBrackets, 'amount'),
    visualPerYd: num(toNum(findVisualInspector(s, cost?.visualInspector).perYd)),
    chemFee: num(toNum(s.chemTest?.feePerColor)),
  };
};

// 원가 엔진에 넘길 환율 — 견적서와 같음: 그 시장은 견적 환율, 다른 시장은 지금 환율 (원단 MOQ 자동값이 내수 원가로 정해져서)
const engineRates = (ctx, market, rate) => {
  const now = { domestic: rateForMarket(ctx?.exchangeRates, 'domestic'), export: rateForMarket(ctx?.exchangeRates, 'export') };
  return Number(rate) > 0 ? { ...now, [etcMarketOf(market)]: Number(rate) } : now;
};

const baseYarnId = (y) => str(y?.yarnId).split('::')[0];
const findYarn = (yarnLibrary, y) => (yarnLibrary || []).find(l => String(l.id) === baseYarnId(y)) || null;

/**
 * 직접 적은 원사 단가 → 그 원사의 '단가만' 바꾼 원사로 (이 계산 안에서만 — 원사 라이브러리는 그대로)
 *  적은 값 = 칸에 보이던 자동 단가 자리(내수는 관세 포함). 수입 원사 운반비(kg 구간)는 그대로 따로 붙음
 *  (엔진의 priceOverride는 운반비까지 든 최종 단가라, 수입 원사 단가를 올렸는데 원가가 내려가던 것 — 2026-12-28)
 *  라이브러리에 없는 원사 · 이름만 적은 원사는 엔진 그대로 (적은 값이 최종 단가)
 */
const withYarnPrices = (yarns, yarnLibrary) => {
  const extra = [];
  const slots = (yarns || []).map((y, i) => {
    const price = toNum(y?.priceOverride);
    const yarn = price > 0 ? findYarn(yarnLibrary, y) : null;
    const sup = defaultSupplierOf(yarn);
    if (!sup) return y;
    const id = `${yarn.id}__etc${i}`;
    extra.push({ ...yarn, id, suppliers: [{ ...sup, isDefault: true, currency: 'KRW', price, tariff: 0, freight: 0 }] });
    return { ...y, yarnId: id, priceOverride: '' };
  });
  return { yarns: slots, yarnLibrary: extra.length ? [...(yarnLibrary || []), ...extra] : yarnLibrary || [] };
};

const engineOf = (part, settings, rates, ctx) => {
  const priced = withYarnPrices(part.yarns, ctx?.yarnLibrary);
  const fabric = { ...part.cost, yarns: priced.yarns };
  const engineCtx = { yarnLibrary: priced.yarnLibrary, exchangeRate: rates, settings };
  return { calc: calculateCostTiers(fabric, engineCtx), at: (qty, opts) => computeCostAtQty(fabric, qty, engineCtx, opts) };
};

/**
 * 줄의 원가 — 지금 값(now) · 불러왔을 때 값(origin, 없으면 null)
 * @returns {{ now: { calc, at }, origin: null|{ calc, at }, settings(직접 넣은 조건이 들어간 설정), baseSettings }}
 */
export const calcEtcLine = (line, { market, rate } = {}, ctx = {}) => {
  const baseSettings = resolveCostSettings(ctx.costSettings);
  const settings = applyEtcAdjust(baseSettings, line.cost, line.adjust);
  const rates = engineRates(ctx, market, rate);
  return {
    now: engineOf(line, settings, rates, ctx),
    origin: line.origin ? engineOf(line.origin, baseSettings, rates, ctx) : null,
    settings, baseSettings,
  };
};

// kg 견적 — 기준 수량(kg)을 YD로 바꿔 그 수량 원가 (MCQ 이상 오더 기준 — 기준 수량이 염색 최소 kg보다 적으면 한 컬러로 최소 청구까지)
const kgSnapshot = (engine, qtyKg, market) => {
  const gYd = toNum(engine.calc?.effectiveGYd);
  const kg = toNum(qtyKg);
  if (!(gYd > 0) || !(kg > 0)) return null;
  const qtyYd = (kg * 1000) / gYd;
  const enough = kg >= toNum(engine.calc?.smallLot?.dye?.minKg);
  const tc = engine.at(qtyYd, enough ? { assumeMcq: true } : { colors: 1 });
  return {
    qtyKg: kg, qtyYd: Math.round(qtyYd), gYd,
    parts: partsFromCost(tc?.[market]), riskPct: toNum(tc?.riskPct),
    tierKey: priceTierForQty(qtyYd).key,
  };
};

const wholeQty = (v) => Math.max(0, Math.round(toNum(v)));

/**
 * 단일단가 오더 조건 — 비운 칸은 자동 (자동 값끼리는 늘 MCQ × 컬러 수 ≤ MOQ)
 *  · MCQ 자동 = 원단 MCQ (MOQ를 적었는데 그 수량에 안 들어가면 MOQ ÷ 컬러 수, 10YD 내림)
 *  · MOQ 자동 = 원단 MOQ (MCQ × 컬러 수가 더 많으면 그 수량)
 *  · 컬러 수 자동 = 원가 설정의 그 수량 컬러 수 (구간 단가와 같은 가정 — MOQ에 들어가는 만큼까지)
 *  · colorQtys: 한 컬러만 나머지, 다른 컬러는 모두 MCQ — 염색 최소 청구가 가장 많은 나눔
 *  · needMoqYd: MCQ × 컬러 수가 MOQ보다 많으면 필요한 MOQ (맞으면 0). M로 넣어 YD로 바꾼 반올림 차이(컬러마다 0.5YD)는 봐줌
 * @returns {null|{ moqYd, mcqYd, colors, colorQtys, needMoqYd }} 원사가 없어 원가를 못 내면 null
 */
export const etcSingleSpec = (single, calc, settings) => {
  const lot = calc?.smallLot;
  if (!lot || !(toNum(calc.effectiveGYd) > 0)) return null;
  const [moq, mcq] = [wholeQty(single?.moq), wholeQty(single?.mcq)];
  const typedColors = Math.min(ETC_MAX_COLORS, wholeQty(single?.colors));
  const share = Math.floor(moq / (typedColors || 1));
  const mcqYd = mcq || (moq ? Math.max(1, Math.min(lot.mcqYd, Math.floor(share / 10) * 10 || share)) : lot.mcqYd);
  const moqYd = moq || Math.max(lot.moqYd, mcqYd * (typedColors || 1));
  const fits = (n) => mcqYd * n - moqYd <= (n + 1) / 2;
  const room = Math.floor(moqYd / mcqYd);
  const colors = typedColors || Math.max(1, Math.min(resolveOrderColors(settings, moqYd), fits(room + 1) ? room + 1 : room));
  const last = moqYd - mcqYd * (colors - 1);
  const ok = fits(colors) && last > 0;
  return { moqYd, mcqYd, colors, colorQtys: ok ? [...Array(colors - 1).fill(mcqYd), last] : [], needMoqYd: ok ? 0 : mcqYd * colors };
};

/** 단일단가 오더의 원가 (엔진 결과) — 조건이 안 맞거나 없으면 null */
export const etcSingleCost = (engine, spec) => (engine && spec && !spec.needMoqYd ? engine.at(spec.moqYd, { colorQtys: spec.colorQtys }) : null);

const singleSnapshot = (engine, spec, market) => {
  const tc = etcSingleCost(engine, spec);
  if (!tc) return null;
  return {
    moqYd: spec.moqYd, mcqYd: spec.mcqYd, colors: spec.colors,
    parts: partsFromCost(tc[market]), riskPct: toNum(tc.riskPct), tierKey: priceTierForQty(spec.moqYd).key,
  };
};

// 엔진 결과 → 고정해 둘 값 (견적서 품목과 같은 원가 조각). spec: 단일단가 조건 — 원래 값(origin)도 지금 조건으로 견줌
const costSnapshot = (engine, qtyKg, spec, market) => {
  const { calc } = engine;
  const lot = smallLotOf(calc?.smallLot, market);
  const costParts = {};
  let riskPct = 0;
  MOQ_QUOTE_TIERS.forEach(t => {
    const tc = (t.costKey && calc?.[t.costKey]) || calc?.smallLot?.tiers?.[t.key];
    costParts[t.key] = partsFromCost(tc?.[market]);
    riskPct = toNum(tc?.riskPct) || riskPct;
  });
  return { costParts, riskPct, smallLot: lot, kg: kgSnapshot(engine, qtyKg, market), single: singleSnapshot(engine, spec, market) };
};

/** MCQ(YD) → kg (10kg 단위 올림) — kg 견적서 MCQ 칸 자동값 */
export const autoMcqKg = (mcqYd, gYd) => (toNum(mcqYd) > 0 && toNum(gYd) > 0 ? Math.ceil(Number(((mcqYd * gYd) / 10000).toPrecision(12))) * 10 : 0);

/**
 * 줄의 단가를 지금 원가로 고정 (줄 넣기 · 고치기 · [현재 원가로 다시 계산])
 * @param {Object} calcs 이미 계산해 둔 calcEtcLine 결과 (없으면 여기서 계산)
 */
export const priceEtcLine = (line, { market, rate, today = todayLocalISO() } = {}, ctx = {}, calcs = null) => {
  const m = etcMarketOf(market);
  const { now, origin, settings } = calcs || calcEtcLine(line, { market: m, rate }, ctx);
  const spec = etcSingleSpec(line.single, now.calc, settings);
  const snap = costSnapshot(now, line.qtyKg, spec, m);
  const mcqYd = snap.smallLot ? snap.smallLot.mcqYd : toNum(now.calc?.mcq?.yd);
  return {
    ...line,
    priced: {
      market: m, at: today, rate: engineRates(ctx, m, rate)[m],
      gYd: toNum(now.calc?.theoreticalGYd), effGYd: toNum(now.calc?.effectiveGYd), mcqYd,
      ...snap,
      costWarnings: now.calc?.costWarnings || [],
      origin: origin ? costSnapshot(origin, line.qtyKg, spec, m) : null,
    },
  };
};

// ----------------------------------------------------------------------
// 5. 견적서 모양 — PDF · 엑셀 · 판매가 계산(quoteModel)이 그대로 읽음
// ----------------------------------------------------------------------

/** 스펙을 바꾼 표시 — 내수 '(수정)' · 수출 '(MOD)' */
export const etcModMark = (market) => (etcMarketOf(market) === 'export' ? '(MOD)' : '(수정)');

/** 견적서 Article 자동 글자 — 아티클이 있으면 Article(+ 수정 표시), 없으면(수기 견적) 원단명 */
export const etcAutoArticle = (line, market) => {
  if (!line?.article) return str(line?.name);
  return etcSpecChanged(line) ? `${line.article} ${etcModMark(market)}` : line.article;
};
export const etcArticleLabel = (line, market) => str(line?.articleText) || etcAutoArticle(line, market);
/** 견적서 Spec 칸 — 직접 적은 글자, 없으면 아티클 견적은 원단명 (수기 견적은 원단명이 Article 칸에 나가서 빈칸) */
export const etcAutoSpec = (line) => (line?.article ? str(line?.name) : '');
export const etcSpecLabel = (line) => str(line?.specText) || etcAutoSpec(line);

// 고정한 값 → 견적서 품목 (snap: priced 또는 priced.origin)
const itemFromSnapshot = (snap, exclude, currency) => ({
  costParts: snap.costParts,
  riskPct: snap.riskPct,
  ...Object.fromEntries(TIER_KEYS.map(k => [`basePrice${k}`, snap.costParts?.[k] ? computeBaseFromParts(snap.costParts[k], snap.riskPct, exclude, currency) : null])),
  ...(snap.smallLot ? { smallLot: snap.smallLot, moqYd: snap.smallLot.moqYd, ...(snap.smallLot.greigeRunning ? { greigeRunning: true } : {}) } : {}),
});

const itemOf = (line, q, market) => {
  const currency = currencyOf(market);
  const p = line.priced?.market === market ? line.priced : null;   // 다른 시장으로 고정한 단가는 안 씀 (다시 계산해야 함)
  const kg = p?.kg;
  return {
    lineId: line.id,
    fabricId: line.fabricId,
    sourceType: 'counselEtc',
    article: etcArticleLabel(line, market),
    itemName: etcSpecLabel(line),
    widthCut: line.cost.widthCut, widthFull: line.cost.widthFull, gsm: line.cost.gsm,
    gYd: p ? p.gYd : calculateGYd(toNum(line.cost.gsm), toNum(line.cost.widthFull)),
    mcqYd: p?.mcqYd || 0,
    marginRate: line.marginRate, marginAdd: line.marginAdd, shownTiers: line.shownTiers,   // 판매가 조건 — 줄마다
    ...(p ? itemFromSnapshot(p, q, currency) : {}),
    ...(kg ? { kg: { ...kg, mcqKg: toNum(line.mcqKg) > 0 ? toNum(line.mcqKg) : autoMcqKg(p.mcqYd, p.effGYd), rate: line.kgRate, add: line.kgAdd } } : {}),
    ...(p?.single ? { single: { ...p.single, rate: line.single.rate, add: line.single.add } } : {}),
    costWarnings: p?.costWarnings || [],
  };
};

/** 견적서 '받는 사람'(ATTN) — 견적 칸에 직접 적은 글자, 비우면 상담 담당자 (2026-12-29) */
export const etcAttention = (counsel) => str(counsel?.etcQuote?.attention) || str(counsel?.contact);

/** 견적서에 나가는 구간 칸 — 줄들이 고른 구간을 모은 것 (안 고른 줄은 그 칸이 '—'). 줄이 없으면 기본 */
export const etcShownTiers = (q) => {
  const lines = q?.items || [];
  return lines.length ? TIER_KEYS.filter(k => lines.some(l => l.shownTiers.includes(k))) : [...DEFAULT_MOQ_SHOWN_TIERS];
};

/** 상담 → 견적서 모양 (id가 있어야 출력 함수가 '편집 중인 견적서' 대신 이 견적을 씀) */
export const buildEtcQuote = (counsel) => {
  const q = normalizeEtcQuote(counsel?.etcQuote);
  const market = etcMarketOf(counsel?.marketType);
  const d = defaultEtcCond();
  return {
    id: `etc_${counsel?.id || 'new'}`,
    sourceType: 'counselEtc',
    buyerName: str(counsel?.buyerName),
    attention: etcAttention(counsel),
    marketType: market,
    currency: currencyOf(market),
    exchangeRate: q.exchangeRate,
    priceModel: PRICE_MODEL_MOQ,
    salesChannel: q.salesChannel,
    priceMode: q.priceMode,
    showSurchargeTable: q.showSurchargeTable && q.priceUnit !== 'KG' && !isSinglePriceQuote(q),
    date: q.date || todayLocalISO(),
    validityOption: q.validityOption,
    bulkMarginRate: d.marginRate,   // 이익율 · 정액은 품목에 적힌 값을 씀 (이 값은 견적서 모양을 맞추는 기본값)
    marginAdd: d.marginAdd,
    marginAddCurrency: 'KRW',
    shownTiers: etcShownTiers(q),
    excludeVisual: q.excludeVisual,
    excludeChem: q.excludeChem,
    priceUnit: q.priceUnit,
    items: q.items.map(line => itemOf(line, q, market)),
    customItems: [],
  };
};

/**
 * 줄의 구간별 [원래 기준원가 → 지금 기준원가 · 판매가] (kg 견적은 칸 하나 'kg' · 단일단가는 칸 하나 'single')
 * @param {Object} item buildEtcQuote 품목 · @param {Object} quote 그 견적서 · @param {Object} line 견적 줄
 * @returns {[{ key, base, originBase, price, shown(견적서에 넣는 구간인지) }]}
 */
export const etcPriceCells = (item, quote, line) => {
  const cur = quote.currency;
  const snap = line?.priced?.market === quote.marketType ? line.priced.origin : null;
  const origin = snap ? { ...itemFromSnapshot(snap, quote, cur), ...(snap.kg ? { kg: snap.kg } : {}), ...(snap.single ? { single: snap.single } : {}) } : null;
  if (isKgQuote(quote)) {
    return [{ key: 'kg', base: calcKgBase(item, quote, cur), originBase: origin ? calcKgBase(origin, quote, cur) : null, price: calcKgPrice(item, quote, cur), shown: true }];
  }
  if (isSinglePriceQuote(quote)) {
    return [{ key: 'single', base: calcSingleBase(item, quote, cur), originBase: origin ? calcSingleBase(origin, quote, cur) : null, price: calcSinglePrice(item, quote, cur), shown: true }];
  }
  return MOQ_QUOTE_TIERS.map(t => ({
    key: t.key,
    base: getBasePrice(item, quotePriceTierKey(item, t.key, quote)),
    originBase: origin ? getBasePrice(origin, quotePriceTierKey(origin, t.key, quote)) : null,
    price: calcQuotePrice(item, t.key, quote, cur),
    shown: itemShowsTier(item, t.key),
  }));
};

/**
 * 줄을 대표하는 단가 하나 — 상담 목록 · 접힌 제목 줄. 견적서에 나가는 첫 구간 (기본 단가를 안 넣은 줄이면 그다음 구간 — 바이어가 못 본 단가를 보여 주지 않게)
 * @returns {{ price, tierLabel(기본 단가가 아닌 구간이면 '3,000 YD', 아니면 '') }}
 */
export const etcHeadPrice = (cells) => {
  const cell = cells.find(x => x.shown) || cells[0] || {};
  const tier = MOQ_QUOTE_TIERS.find(t => t.key === cell.key);
  return { price: cell.price ?? null, tierLabel: tier && tier.key !== MOQ_BASE_TIER_KEY ? tier.label : '' };
};

/** 다시 계산해야 하는 줄 — 단가를 고정한 시장이 지금 상담 시장과 다르거나 아직 없음 · 단일단가를 넣기 전(2026-12-30)에 고정한 줄을 단일단가로 바꿈 */
export const etcLinesToPrice = (counsel) => (counsel?.etcQuote?.items || []).filter(l => l.priced?.market !== etcMarketOf(counsel?.marketType)
  || (isSinglePriceQuote(counsel.etcQuote) && l.priced.single === undefined));

/** 모든 줄을 지금 원가 · 지금 환율로 다시 고정 (이익율 · 정액은 그대로) */
export const repriceEtcQuote = (q, market, ctx) => {
  const m = etcMarketOf(market);
  const rate = rateForMarket(ctx?.exchangeRates, m);
  return { ...q, exchangeRate: rate, items: (q.items || []).map(l => priceEtcLine(l, { market: m, rate }, ctx)) };
};

/** 견적에 쓸 환율 — 정해진 견적 환율, 아직 없으면(첫 줄) 그 시장의 지금 환율 */
export const etcQuoteRate = (q, market, exchangeRates) => q?.exchangeRate || rateForMarket(exchangeRates, etcMarketOf(market));

/** 아직 견적에 없는 원단만 — 상담 원단을 견적에 넣을 때 (체크해서 · [견적 넣기 ▾] 같은 규칙) */
export const fabricsNotInQuote = (q, fabrics) => {
  const has = new Set((q?.items || []).map(l => l.fabricId).filter(Boolean));
  return (fabrics || []).filter(f => f && !has.has(String(f.id)));
};

/** 줄 넣기 · 고치기 (같은 id면 그 자리에) — 견적일 · 견적 환율이 비어 있으면 같이 채움 */
export const putEtcLine = (q, line, rate) => {
  const items = q.items || [];
  const at = items.findIndex(l => l.id === line.id);
  return {
    ...q,
    date: q.date || todayLocalISO(),
    exchangeRate: q.exchangeRate || rate || null,
    items: at < 0 ? [...items, line] : items.map((l, i) => (i === at ? line : l)),
  };
};

/** 새 줄 여러 개 넣기 — 앞 줄의 판매가 조건을 이어받고 지금 원가로 단가를 고정. rate: 견적 환율 */
export const appendEtcLines = (q, lines, { market, rate }, ctx) =>
  lines.reduce((acc, l) => putEtcLine(acc, priceEtcLine(inheritEtcCond(acc, l), { market, rate }, ctx), rate), q);

/** 줄 빼기 — 줄이 하나도 안 남으면 견적 환율도 비움 (다음에 넣을 때 그때 환율로) */
export const removeEtcLine = (q, id) => {
  const items = (q.items || []).filter(l => l.id !== id);
  return { ...q, items, ...(items.length ? {} : { exchangeRate: null }) };
};

/** 줄 순서 — 한 칸 위로 (견적서에 이 순서대로 나감) */
export const moveEtcLineUp = (q, id) => {
  const items = [...(q.items || [])];
  const at = items.findIndex(l => l.id === id);
  if (at > 0) [items[at - 1], items[at]] = [items[at], items[at - 1]];
  return { ...q, items };
};

// ----------------------------------------------------------------------
// 6. 바꾼 것 — 원래 → 지금 (창 · 상담 목록 줄)
// ----------------------------------------------------------------------

export const etcYarnName = (y, yarnLibrary) => findYarn(yarnLibrary, y)?.name || str(y?.tempName) || (baseYarnId(y) ? `(지운 원사 ${baseYarnId(y)})` : '');
/** 원사 구성 글자 — 'WOOL 60% / NYLON 40%' */
export const etcYarnText = (yarns, yarnLibrary) => usedYarns(yarns).map(y => `${etcYarnName(y, yarnLibrary) || '원사 안 고름'} ${toNum(y.ratio)}%`).join(' / ');

/** 원사 라이브러리 단가 (원/kg — 내수는 관세 · 운반비 포함, 수입 원사 운반비는 수량별이라 빠짐). 없으면 0 */
export const etcYarnAutoPrice = (y, { market, rate } = {}, ctx = {}) => {
  if (!baseYarnId(y)) return 0;
  const m = buildMaterialLines([{ yarnId: y.yarnId, ratio: 100 }], ctx.yarnLibrary, engineRates(ctx, market, rate));
  return Math.round(etcMarketOf(market) === 'export' ? m.perKgExport : m.perKgDomestic);
};

/** 수입 원사면 수입 국가 이름 ('중국') — 단가 칸 아래 '+ 중국 운반비' (운반비는 원사 kg 구간이라 단가에 안 들어 있음) */
export const etcYarnImportCountry = (y, { yarnLibrary = [], costSettings = null } = {}) => {
  const sup = defaultSupplierOf(findYarn(yarnLibrary, y));
  return isImportSupplier(sup) ? findImportCountry(costSettings, sup.importCountry).name : '';
};

const COST_LABELS = [
  { key: 'costGYd', label: '생산 G/YD', auto: true },
  { key: 'knitGrade', label: '편직 난이도', name: findKnitGrade },
  { key: 'knitKgRate', label: '편직 단가', unit: '원/kg' },
  { key: 'knitKgRateTiers', label: '편직 단가 구간', list: true },
  { key: 'processType', label: '가공 유형', name: findProcessType },
  { key: 'dyeingFee', label: '염가공료', unit: '원/kg' },
  { key: 'finishing', label: '후가공', list: true },
  { key: 'etcCosts', label: '추가비용', list: true },
  { key: 'visualInspector', label: '외관검사 검사소', name: findVisualInspector },
  { key: 'riskMarginPct', label: '위험 마진', unit: '%' },
  { key: 'moqYd', label: 'MOQ', unit: 'YD', auto: true },
  { key: 'mcqYd', label: 'MCQ', unit: 'YD', auto: true },
];

/**
 * 불러온 값에서 바꾼 것 — [{ key, label, from, to, spec }] (spec: 스펙이 바뀐 것 — '(수정)' 표시 대상)
 *  새 스펙(origin 없음)은 직접 넣은 원가 조건 · 원사 단가만
 */
export const etcChanges = (line, { yarnLibrary = [], costSettings = null } = {}) => {
  const out = [];
  const o = line?.origin;
  const add = (key, label, from, to, spec = false) => out.push({ key, label, from, to, spec });
  if (o) {
    [['widthCut', '내폭', '"'], ['widthFull', '외폭', '"'], ['gsm', 'GSM', '']].forEach(([key, label, unit]) => {
      if (toNum(line.cost[key]) !== toNum(o.cost[key])) add(key, label, `${str(o.cost[key]) || '-'}${unit}`, `${str(line.cost[key]) || '-'}${unit}`, true);
    });
    if (yarnKey(line.yarns) !== yarnKey(o.yarns)) add('yarns', '원사', etcYarnText(o.yarns, yarnLibrary) || '(없음)', etcYarnText(line.yarns, yarnLibrary) || '(없음)', true);
    COST_LABELS.forEach(f => {
      if (f.list) {
        const c = costListChange(f.key, o.cost[f.key], line.cost[f.key]);
        if (c) add(f.key, f.label, c.from, c.to);
        return;
      }
      const a = defaultedCostValue(o.cost, f.key);
      const b = defaultedCostValue(line.cost, f.key);
      if (sameCostValue(f.key, a, b)) return;
      const text = (v) => {
        if (f.name) return f.name(costSettings, v)?.name || str(v);
        if (f.auto && !(toNum(v) > 0)) return '자동';
        return str(v) === '' ? '(비어있음)' : `${num(v)}${f.unit || ''}`;
      };
      add(f.key, f.label, text(a), text(b));
    });
  }
  // 원사 단가 — 같은 원사가 원래 직접 단가였으면 그 값에서. 라이브러리에 없는(이름만 적은) 원사는 견줄 단가가 없어
  //  새 스펙이면 안 적고, 불러온 견적에 새로 넣었으면 '새 원사'에서
  //  같은 원사가 두 칸이면 앞에서부터 하나씩 짝지음 (한 칸만 직접 단가인 원단을 그대로 불러와도 '바꾼 것'이 뜨던 것 — 2026-12-30)
  const sameYarn = (x, y) => yarnKey([{ ...x, ratio: 1 }]) === yarnKey([{ ...y, ratio: 1 }]);
  const rest = o ? [...usedYarns(o.yarns)] : [];
  usedYarns(line?.yarns).forEach((y, i) => {
    const at = rest.findIndex(x => sameYarn(x, y));
    const before = at < 0 ? null : rest.splice(at, 1)[0];
    const was = toNum(before?.priceOverride);
    const now = toNum(y.priceOverride);
    const typed = !baseYarnId(y);
    if (typed && !before && !o) return;
    if (was !== now) add(`price${i}`, `원사 단가 ${etcYarnName(y, yarnLibrary)}`.trim(), was > 0 ? `${num(was)}원` : typed ? '새 원사' : '라이브러리', now > 0 ? `${num(now)}원` : '라이브러리');
  });
  ETC_ADJUST_FIELDS.forEach(f => {
    if (!isBlank(line?.adjust?.[f.key])) add(`adjust.${f.key}`, f.label, '자동', `${Number(line.adjust[f.key]).toLocaleString()}${f.unit}`);
  });
  return out;
};

/**
 * 원가 비교 표 (창) — 그 구간의 원가 묶음마다 원래 · 지금 (YD당, 그 시장 통화 — 원래가 없으면 null)
 *  spec: 단일단가 견적이면 구간 대신 그 오더 조건(etcSingleSpec)의 원가
 */
export const etcCostGroups = (calcs, tierKey, market, spec = null) => {
  const tier = MOQ_QUOTE_TIERS.find(t => t.key === tierKey) || MOQ_QUOTE_TIERS[0];
  const costOf = (e) => (spec ? etcSingleCost(e, spec) : (tier.costKey && e.calc?.[tier.costKey]) || e.calc?.smallLot?.tiers?.[tier.key]);
  const pick = (e) => (e ? costOf(e)?.[etcMarketOf(market)] || null : null);
  const now = pick(calcs?.now);
  const origin = pick(calcs?.origin);
  return [
    { key: 'yarnCostYd', label: '원사' },
    { key: 'knitCostYd', label: '편직' },
    { key: 'dyeCostYd', label: '염가공 · 후가공' },
    { key: 'extraFeeYd', label: '검사 · 운임 · 기타' },
    { key: 'riskAmtYd', label: '위험 마진' },
    { key: 'finalCostYd', label: '영업 기준원가', strong: true },
  ].map(r => ({ ...r, now: toNum(now?.[r.key]), origin: origin ? toNum(origin[r.key]) : null }));
};

// ----------------------------------------------------------------------
// 7. 확인 · 파일 이름 · 쓰는 곳
// ----------------------------------------------------------------------

/** 줄을 넣기 전 확인 — 막는 사유 (없으면 []). spec: 단일단가 견적이면 그 오더 조건 */
export const validateEtcLine = (line, spec = null) => {
  const errors = [];
  if (!line.article && !str(line.name) && !str(line.articleText)) errors.push('원단명을 넣어 주세요 (견적서 Article 칸에 나가요)');
  if (!isYarnRatioComplete(line.yarns)) errors.push(`원사 비율 합계가 100%가 아니에요 (지금 ${sumYarnRatio(line.yarns)}%)`);
  const loose = usedYarns(line.yarns).filter(y => !baseYarnId(y) && !(toNum(y.priceOverride) > 0));
  if (loose.some(y => !str(y.tempName))) errors.push('원사를 고르거나 이름과 단가를 적어 주세요');
  else if (loose.length) errors.push('직접 적은 원사는 단가(원/kg)를 넣어 주세요');
  if (!(toNum(line.cost.widthFull) > 0) || !(toNum(line.cost.gsm) > 0)) errors.push('외폭과 GSM을 넣어 주세요');
  if (toNum(line.cost.widthCut) > toNum(line.cost.widthFull)) errors.push('내폭이 외폭보다 커요');
  if (spec?.needMoqYd) errors.push('MCQ × 컬러 수가 MOQ보다 많아요');
  return errors;
};

/** 견적서 파일 이름 — Quotation(_M · _KG)_바이어_Article(여럿이면 '외 N')_날짜 */
export const etcQuoteFileName = (quote) => {
  const [first, ...rest] = quote?.items || [];
  return [`Quotation${['M', 'KG'].includes(quote?.priceUnit) ? `_${quote.priceUnit}` : ''}`, safeFilePart(quote?.buyerName), safeFilePart(`${first?.article || ''}${rest.length ? ` 외 ${rest.length}` : ''}`), quote?.date].filter(Boolean).join('_');
};

/**
 * 상담들에 든 견적 줄 — 원사 삭제 · 원가 설정 등급 삭제 전 '쓰는 곳' 확인
 *  open: 아직 안 끝난 견적(앞으로 다시 계산할 수 있어 막음) · done: 보낸 견적(단가가 고정돼 있어 막지 않고 알려만 줌)
 */
export const etcLinesOfCounsels = (counsels) => {
  const out = { open: [], done: [] };
  (counsels || []).forEach(c => (Array.isArray(c?.etcQuote?.items) ? c.etcQuote.items : []).forEach(line => out[c.etcQuote.done ? 'done' : 'open'].push(line)));
  return out;
};
