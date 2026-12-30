// GRUBIG ERP - 원단 원가 모델 (순수 함수 — React/Firestore 의존 없음)
//
// ■ 핵심: 수량(YD)을 넣으면 그 수량으로 오더 1건을 만들 때의 원가를 계산한다 → computeCostAtQty()
//   원가 표는 300·500·700YD(2컬러 기준) + 1,000·3,000·5,000YD(MCQ 충족 기준)를 넣은 결과를 보여준다
//   → calculateCostTiers() (구간 정의는 constants/costing.js의 COST_DISPLAY_TIERS)
//   나중에 임의 수량(예: 15,000YD) 칸을 만들 때도 computeCostAtQty 만 부르면 된다 (컬러수·MCQ 가정은 옵션).
//
// ■ 계산 순서 (오더 전체 금액으로 계산 → 마지막에 ÷ 수량 = YD당)
//   1) 가공지 kg   = 수량 × G/YD ÷ 1000
//   2) 생지 kg    = 가공지 kg × (1 + (가공 LOSS% + 후가공 LOSS%) ÷ 100)   ← 가공 LOSS는 가공 유형별(설정)
//   3) 편직 LOSS% = 생지 kg가 속한 구간의 % (설정, 'N kg 이하' 구간)
//   4) 원사 kg    = 생지 kg × (1 + 편직 LOSS% ÷ 100)
//   5) 재료비     = 원사 kg × 원사 단가(혼용 가중. 내수=관세포함 / 수출=관세제외)
//                  + 수입 원사 운반비 = 그 원사 kg(원사 kg × 혼용률) × 수입 국가 kg 구간의 kg당 금액 (설정)
//   6) 편직비     = max(난이도 정액, 생지 kg × kg단가)   ← 택시 기본요금 방식
//   7) 염가공비   = 청구 kg × 염가공료 — 생지 kg 기준 (염색소에 들어가는 원단. 대표님 지정: 보수적으로 생지).
//                  컬러마다 따로 염색 → 컬러당 완성(가공지) kg가 최소 청구 kg(설정, 기본 100kg)보다 적으면
//                  모자란 kg만큼 더 청구: 청구 kg = 생지 kg + max(0, 최소 kg − 완성 kg) (대표님 결정 2026-12-13 — dyeBillOf).
//                  'MCQ 충족' 가정이면 최소 청구 없음 (청구 kg = 생지 kg).
//                  후가공비 = 줄마다 단위를 고름 — 원/kg: 가공지 kg × 단가 / 원/yd: 수량 × 단가 (단위 없는 예전 줄은 kg, 2026-12-09)
//   8) 이화학     = 컬러수 × 1컬러당 검사비 (컬러수 = 구간 가정, 없으면 수량 구간),
//                  운임 = 오더당 금액 — 수량 구간 경계 사이는 직선으로 이어 붙임 (2026-12-13 — getFreightAmount),
//                  외관검사 = 품목이 고른 검사소의 YD당 단가 × 수량 (검사소 목록은 설정, 2026-12-09)
//   9) 품목별 추가비용 = YD당 금액 × 수량
//   → 순원가/YD = 합계 ÷ 수량,  영업 기준원가 = 순원가 × (1 + 위험마진%)  (반올림은 마지막에만)
//
// ■ settings 인자는 항상 resolveCostSettings() 결과(빈 칸이 기본값으로 채워진 설정)를 넘긴다.
//
// ■ 러닝 생지 견적 (2026-10-07 — 미리 짜 둔 생지로 소량·여러 컬러 오더를 받을 때, docs/costing-model.md §5-B)
//   computeCostAtQty(…, { greigeQty, colorQtys }) — 원사·편직은 '생지 짠 수량'(greigeQty)으로 짠 원가 중 이 오더 몫
//   (편직 정액·편직 LOSS·수입 원사 운반비 구간 모두 생지를 짤 때의 kg), 염색은 '컬러별 수량'(colorQtys)마다 실제 kg로
//   최소 청구. 이화학·운임·외관검사·후가공·추가비용은 이 오더 수량. 옵션을 안 넣으면 지금과 똑같이 계산
//
// ■ 환율 (ctx.exchangeRate — 2026-10-07 내수 환율·수출 환율 분리)
//   · { domestic, export } = 화면 위 공통 환율 두 칸 → 내수 원가는 내수 환율, 수출 원가는 수출 환율
//     - 내수: 달러 원사 단가 × 내수 환율 (원화 원가는 그대로)
//     - 수출: 달러 원사 단가 × 수출 환율 → 원화 합계 ÷ 수출 환율 (달러 원사는 달러 단가 그대로가 됨)
//   · 숫자 하나 = 내수·수출 같은 환율 (견적 환율처럼 한 시장만 쓰는 곳)

import { calculateGYd, smartRound, num, DEFAULT_EXCHANGE_RATE, rateForMarket } from './helpers';
import {
  DEFAULT_COST_SETTINGS, DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_KNIT_KG_RATE,
  DEFAULT_IMPORT_COUNTRY_ID, DEFAULT_VISUAL_INSPECTOR_ID, COST_DISPLAY_TIERS, COST_TABLE_TIERS, LEGACY_ETC_IDS, LEGACY_ETC_NAMES,
  FINISHING_UNITS, DEFAULT_FINISHING_UNIT, SMALL_LOT_BASE_QTY,
} from '../constants/costing';
import { buildSmallLotCosts, fabricMcqInfo } from './surchargeModel';

const toNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
const isBlank = (v) => v === undefined || v === null || v === '';

// ----------------------------------------------------------------------
// 1. 설정 정리
// ----------------------------------------------------------------------

/**
 * 구간 목록 정리: 경계값 숫자화 → 오름차순 정렬 → 같은 경계 중복 제거 → 마지막은 '초과' 구간(max=null)
 * @param {Array} list      [{ max, [valueKey] }]
 * @param {string} valueKey 'pct' | 'colors' | 'amount'
 * @param {Object} opts     maxValue: 값 상한 (LOSS%는 99), integer: 정수로 반올림
 */
export const normalizeBrackets = (list, valueKey, { maxValue = Infinity, integer = false } = {}) => {
  const fix = (v) => {
    const n = clamp(toNum(v), 0, maxValue);
    return integer ? Math.round(n) : n;
  };
  const rows = (Array.isArray(list) ? list : []).map(b => ({
    max: isBlank(b?.max) ? null : Number(b.max),
    value: fix(b?.[valueKey]),
  }));
  const bounded = rows
    .filter(r => r.max !== null && Number.isFinite(r.max) && r.max > 0)
    .sort((a, b) => a.max - b.max)
    .filter((r, i, arr) => i === 0 || r.max !== arr[i - 1].max);
  const opens = rows.filter(r => r.max === null);
  const openValue = opens.length
    ? opens[opens.length - 1].value
    : (bounded.length ? bounded[bounded.length - 1].value : 0);
  return [
    ...bounded.map(r => ({ max: r.max, [valueKey]: r.value })),
    { max: null, [valueKey]: openValue },
  ];
};

// 같은 id 중복 제거 (앞의 것 유지)
const uniqById = (list) => list.filter((x, i, arr) => arr.findIndex(y => y.id === x.id) === i);

/**
 * 소량 견적(MOQ·MCQ) 설정 정리 — 빈 칸·이상한 값은 기본값 (2026-12-13)
 *  · 경계: 0보다 큰 정수, 오름차순·중복 제거. MOQ 경계는 기본 단가 수량(1,000YD)보다 작은 것만. 하나도 없으면 기본 경계
 *  · 소량 최소: 0 이상 정수 · 올림 단위: 0보다 큰 값 (아니면 기본값)
 */
export const normalizeSmallLot = (raw) => {
  const d = DEFAULT_COST_SETTINGS.smallLot;
  const r = (raw && typeof raw === 'object') ? raw : {};
  const breaks = (list, fallback, max = Infinity) => {
    const out = (Array.isArray(list) ? list : [])
      .map(v => Math.round(toNum(v)))
      .filter(v => v > 0 && v < max)
      .sort((a, b) => a - b)
      .filter((v, i, arr) => i === 0 || v !== arr[i - 1]);
    return out.length ? out : [...fallback];
  };
  const count = (v, fallback) => (isBlank(v) || !(toNum(v, -1) >= 0) ? fallback : Math.round(toNum(v)));
  const unit = (v, fallback) => (toNum(v) > 0 ? toNum(v) : fallback);
  return {
    moqBreaks: breaks(r.moqBreaks, d.moqBreaks, SMALL_LOT_BASE_QTY),
    mcqBreaks: breaks(r.mcqBreaks, d.mcqBreaks),
    minTotalYd: count(r.minTotalYd, d.minTotalYd),
    minColorYd: count(r.minColorYd, d.minColorYd),
    roundKrw: unit(r.roundKrw, d.roundKrw),
    roundUsd: unit(r.roundUsd, d.roundUsd),
  };
};

// 검사소 목록이 없던 예전 설정 → 기본 검사소 한 줄 (금액 = 예전 '외관검사 YD당 단가', 그것도 없으면 기본값)
const legacyVisualInspectors = (r) => {
  const base = DEFAULT_COST_SETTINGS.visualInspectors[0];
  return [{ ...base, perYd: isBlank(r.visualInspectionPerYd) ? base.perYd : toNum(r.visualInspectionPerYd) }];
};

/**
 * Firestore에 저장된 원가 설정(없거나 일부 빠져도 됨)을 계산에 바로 쓸 수 있는 완전한 설정으로 정리.
 * 항목이 비어 있으면 DEFAULT_COST_SETTINGS 로 채운다.
 */
export const resolveCostSettings = (raw) => {
  const r = (raw && typeof raw === 'object') ? raw : {};
  const d = DEFAULT_COST_SETTINGS;
  const pickList = (v, fallback) => (Array.isArray(v) && v.length ? v : fallback);
  const chem = (r.chemTest && typeof r.chemTest === 'object') ? r.chemTest : {};
  const defaultImportBrackets = d.importCountries[0].brackets;

  return {
    knitGrades: uniqById(pickList(r.knitGrades, d.knitGrades).map((g, i) => {
      const id = String(g?.id || `grade_${i}`);
      return {
        id,
        name: String(g?.name ?? '').trim() || id,
        fixedFee: Math.max(0, toNum(g?.fixedFee)),
        desc: String(g?.desc || ''),
      };
    })),
    knitLossBrackets: normalizeBrackets(pickList(r.knitLossBrackets, d.knitLossBrackets), 'pct', { maxValue: 99 }),
    processTypes: uniqById(pickList(r.processTypes, d.processTypes).map((t, i) => {
      const id = String(t?.id || `ptype_${i}`);
      return {
        id,
        name: String(t?.name ?? '').trim() || id,
        lossPct: clamp(toNum(t?.lossPct), 0, 99),
      };
    })),
    chemTest: {
      feePerColor: Math.max(0, toNum(isBlank(chem.feePerColor) ? d.chemTest.feePerColor : chem.feePerColor)),
      colorBrackets: normalizeBrackets(pickList(chem.colorBrackets, d.chemTest.colorBrackets), 'colors', { integer: true }),
    },
    freightBrackets: normalizeBrackets(pickList(r.freightBrackets, d.freightBrackets), 'amount'),
    // 외관검사 검사소별 YD당 단가 (2026-12-09). 예전 설정(YD당 단가 하나)은 기본 검사소 한 줄로 옮김 → 예전 원가 그대로
    visualInspectors: uniqById(pickList(r.visualInspectors, legacyVisualInspectors(r)).map((v, i) => {
      const id = String(v?.id || `vi_${i}`);
      return {
        id,
        name: String(v?.name ?? '').trim() || id,
        perYd: Math.max(0, toNum(v?.perYd)),
      };
    })),
    dyeMinKgPerColor: Math.max(0, toNum(isBlank(r.dyeMinKgPerColor) ? d.dyeMinKgPerColor : r.dyeMinKgPerColor)),
    // 소량 견적 (MOQ·MCQ 서차지 경계·소량 최소·올림 단위 — 2026-12-13)
    smallLot: normalizeSmallLot(r.smallLot),
    // 수입 원사 운반비 — 국가별 kg 구간 ('N kg 미만'). 구간이 비면 기본(중국) 구간으로
    importCountries: uniqById(pickList(r.importCountries, d.importCountries).map((c, i) => {
      const id = String(c?.id || `ic_${i}`);
      return {
        id,
        name: String(c?.name ?? '').trim() || id,
        brackets: normalizeBrackets(pickList(c?.brackets, defaultImportBrackets), 'perKg'),
      };
    })),
    updatedAt: String(r.updatedAt || ''),
    updatedBy: String(r.updatedBy || ''),
  };
};

// ----------------------------------------------------------------------
// 2. 설정 조회 (구간 / 등급 / 유형)
// ----------------------------------------------------------------------

/**
 * 값이 속한 구간 ('max 이하' 규칙, 마지막 max=null 은 '초과' 구간). 목록이 비면 null
 *  · strict: true 면 'max 미만' 규칙 (마지막은 '이상' 구간) — 수입 원사 운반비
 */
export const pickBracket = (brackets, value, { strict = false } = {}) => {
  const list = Array.isArray(brackets) ? brackets : [];
  if (list.length === 0) return null;
  const v = toNum(value);
  return list.find(b => isBlank(b.max) || (strict ? v < Number(b.max) : v <= Number(b.max))) || list[list.length - 1];
};

/** 편직 난이도 — 없거나 삭제된 id면 기본(A) → 첫 번째 등급 */
export const findKnitGrade = (settings, gradeId) => {
  const list = settings?.knitGrades || [];
  const want = String(gradeId || DEFAULT_KNIT_GRADE_ID);
  return list.find(g => g.id === want)
    || list.find(g => g.id === DEFAULT_KNIT_GRADE_ID)
    || list[0]
    || { id: DEFAULT_KNIT_GRADE_ID, name: DEFAULT_KNIT_GRADE_ID, fixedFee: 0, desc: '' };
};

/** 가공 유형 — 없거나 삭제된 id면 기본(일반) → 첫 번째 유형 */
export const findProcessType = (settings, typeId) => {
  const list = settings?.processTypes || [];
  const want = String(typeId || DEFAULT_PROCESS_TYPE_ID);
  return list.find(t => t.id === want)
    || list.find(t => t.id === DEFAULT_PROCESS_TYPE_ID)
    || list[0]
    || { id: DEFAULT_PROCESS_TYPE_ID, name: '일반', lossPct: 0 };
};

/** 외관검사 검사소 — 없거나 지운 id면 기본 검사소 → 첫 번째 검사소 (가공 유형과 같은 규칙) */
export const findVisualInspector = (settings, inspectorId) => {
  const list = settings?.visualInspectors || [];
  const want = String(inspectorId || DEFAULT_VISUAL_INSPECTOR_ID);
  return list.find(v => v.id === want)
    || list.find(v => v.id === DEFAULT_VISUAL_INSPECTOR_ID)
    || list[0]
    || DEFAULT_COST_SETTINGS.visualInspectors[0];
};

/** 편직 LOSS% — 오더 전체 생지 kg 기준 */
export const getKnitLossPct = (settings, greigeKg) => toNum(pickBracket(settings?.knitLossBrackets, greigeKg)?.pct);

/** 이화학 검사 컬러수 — 오더 수량(YD) 기준 */
export const getChemColors = (settings, qty) => toNum(pickBracket(settings?.chemTest?.colorBrackets, qty)?.colors);

/**
 * 오더 컬러수 — 구간이 정한 컬러수(예: 소량 2컬러)가 있으면 그 값, 없으면 이화학 수량 구간의 컬러수.
 * 이화학 검사 횟수와 염색(컬러마다 따로) 양쪽에 쓴다.
 */
export const resolveOrderColors = (settings, qty, colors) =>
  (isBlank(colors) ? getChemColors(settings, qty) : Math.max(0, Math.round(toNum(colors))));

/** 컬러별 수량(YD) 정리 — 0보다 큰 칸만 정수로 (러닝 생지 견적의 컬러별 수량. 빈 칸·0은 빠짐) */
export const normalizeColorQtys = (list) => (Array.isArray(list) ? list : [])
  .map(q => Math.round(toNum(q)))
  .filter(q => q > 0);

/**
 * 운임 오더 총액 — 오더 수량(YD) 기준. 구간 경계 사이는 직선으로 이어 붙임 (대표님 결정 2026-12-13)
 *  · 첫 경계 이하 = 첫 구간 금액 / 경계 A ~ 경계 B 사이 = A 금액 → B 금액 비례 / 마지막 경계 초과 = 마지막(초과) 구간 금액
 *  · 예) 500YD 30만 · 1,000YD 50만 · 3,000YD 90만 → 700YD 38만, 2,000YD 70만 (예전: 1,001YD가 되면 90만으로 뛰었음)
 */
export const getFreightAmount = (settings, qty) => {
  const list = Array.isArray(settings?.freightBrackets) ? settings.freightBrackets : [];
  if (list.length === 0) return 0;
  const q = toNum(qty);
  const bounded = list.filter(b => !isBlank(b.max)).map(b => ({ max: Number(b.max), amount: toNum(b.amount) }));
  if (bounded.length === 0 || q <= bounded[0].max) return toNum((bounded[0] || list[0]).amount);
  for (let i = 1; i < bounded.length; i++) {
    const a = bounded[i - 1];
    const b = bounded[i];
    if (q <= b.max) return a.amount + (b.amount - a.amount) * ((q - a.max) / (b.max - a.max));
  }
  return toNum(list[list.length - 1].amount);
};

/**
 * 염색 청구 kg (한 컬러) — 염가공비는 생지 kg로 내고, 최소 청구가 모자란지는 완성(가공지) kg로 판단
 *  (대표님 결정 2026-12-13 — 염색소는 완성 kg로 최소 청구). 원가 엔진·소량 견적 MCQ 서차지가 같이 씀
 *  청구 kg = 생지 kg + max(0, 최소 kg − 완성 kg). 'MCQ 충족' 가정이거나 최소 kg가 0이면 생지 kg 그대로
 * @returns {{ billedKg, shortKg, minApplied }} shortKg: 최소 청구 때문에 더 내는 kg
 */
export const dyeBillOf = ({ greigeKg = 0, finishedKg = 0, minKg = 0, assumeMcq = false } = {}) => {
  const shortKg = (!assumeMcq && toNum(minKg) > 0) ? Math.max(0, toNum(minKg) - toNum(finishedKg)) : 0;
  return { billedKg: toNum(greigeKg) + shortKg, shortKg, minApplied: shortKg > 0 };
};

/** 원사 공급처가 수입사인지 (원사 라이브러리 공급처 줄의 [수입] 체크) */
export const isImportSupplier = (sup) => sup?.isImport === true;

/** 원가 계산에 쓰는 대표 공급처 — 대표 표시가 없는 예전 원사는 첫 줄, 공급처가 없으면 null (화면 · 엑셀 · 견적이 모두 이 함수) */
export const defaultSupplierOf = (yarn) => yarn?.suppliers?.find(s => s?.isDefault) || yarn?.suppliers?.[0] || null;

/** 수입 국가 — 없거나 삭제된 id면 기본(중국) → 첫 번째 국가 */
export const findImportCountry = (settings, countryId) => {
  const list = settings?.importCountries || [];
  const want = String(countryId || DEFAULT_IMPORT_COUNTRY_ID);
  return list.find(c => c.id === want)
    || list.find(c => c.id === DEFAULT_IMPORT_COUNTRY_ID)
    || list[0]
    || DEFAULT_COST_SETTINGS.importCountries[0];
};

/** 수입 원사 운반비 (원/kg) — 그 원사의 오더 투입 kg가 속한 구간 ('N kg 미만' 규칙) */
export const getImportFreightPerKg = (settings, countryId, yarnKg) =>
  toNum(pickBracket(findImportCountry(settings, countryId).brackets, yarnKg, { strict: true })?.perKg);

/** 국가 구간의 kg당 운반비 최저·최고 — 원사 라이브러리 목록의 범위 표시용 */
export const getImportFreightRange = (settings, countryId) => {
  const values = (findImportCountry(settings, countryId).brackets || []).map(b => toNum(b.perKg));
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : { min: 0, max: 0 };
};

/** 국가 구간을 화면용 문구로 → [{ label: '300kg 미만' | '300~1,000kg' | '2,000kg 이상', perKg }] */
export const describeImportBrackets = (country) => {
  const list = Array.isArray(country?.brackets) ? country.brackets : [];
  return list.map((b, i) => {
    const prev = i > 0 ? list[i - 1].max : null;
    let label;
    if (isBlank(b.max)) label = isBlank(prev) ? '모든 kg' : `${num(prev)}kg 이상`;
    else if (isBlank(prev)) label = `${num(b.max)}kg 미만`;
    else label = `${num(prev)}~${num(b.max)}kg`;
    return { label, perKg: toNum(b.perKg) };
  });
};

// ----------------------------------------------------------------------
// 3. 품목 값 정리 (기존 품목 호환)
// ----------------------------------------------------------------------

/**
 * 품목의 기본 편직 kg단가.
 * 신규 필드(knitKgRate) 우선 → 없으면 기존 품목의 5,000YD → 3,000YD 편직료 → 그래도 없으면 기본값.
 */
export const resolveKnitKgRate = (item) => {
  const candidates = [item?.knitKgRate, item?.knittingFee5k, item?.knittingFee3k];
  const found = candidates.find(v => !isBlank(v) && Number.isFinite(Number(v)));
  return found === undefined ? DEFAULT_KNIT_KG_RATE : Math.max(0, Number(found));
};

/**
 * 편직 단가 '칸'에 담을 값 — 비워 둔 칸('')은 빈칸 그대로('원가 확인'으로 알림), 칸 자체가 없던 예전 문서는 지금까지 계산해 온 단가
 *  (설계서 열기 · 원단 ↔ 설계서 옮기기 · 변경 이력 · 엑셀 백업이 같은 규칙 — 계산은 늘 resolveKnitKgRate, 2026-12-30 한 곳으로)
 */
export const knitKgRateInput = (item) => (item?.knitKgRate === '' ? '' : resolveKnitKgRate(item));

/** 품목별 구간 단가 [{ fromKg, rate }] 정리 — fromKg 0 이하·단가 빈칸(작성 중인 칸)은 제외, kg 오름차순 */
export const normalizeKnitRateTiers = (tiers) => (Array.isArray(tiers) ? tiers : [])
  .filter(t => t && !isBlank(t.rate))
  .map(t => ({ fromKg: toNum(t?.fromKg), rate: Math.max(0, toNum(t?.rate)) }))
  .filter(t => t.fromKg > 0)
  .sort((a, b) => a.fromKg - b.fromKg)
  .filter((t, i, arr) => i === 0 || t.fromKg !== arr[i - 1].fromKg);

/**
 * 편직비 (오더 전체) = max(정액, 생지 kg × kg단가)
 *  · 품목별 구간 단가가 있으면 생지 kg가 속한 구간의 단가를 전체 kg에 적용
 *  · 구간이 바뀌며 단가가 내려가도 총액이 줄지 않게 '직전 구간 끝 금액'을 하한으로 둔다 (정액과 같은 원리)
 * @returns {{ total, rate, byKg, fixedFee, floor, mode }} mode: 'fixed'(정액) | 'kg'(kg 계산) | 'floor'(구간 하한)
 */
export const calcKnitFee = (item, greigeKg, fixedFee) => {
  const kg = Math.max(0, toNum(greigeKg));
  const steps = [{ fromKg: 0, rate: resolveKnitKgRate(item) }, ...normalizeKnitRateTiers(item?.knitKgRateTiers)];
  let idx = 0;
  steps.forEach((s, i) => { if (kg >= s.fromKg) idx = i; });
  const rate = steps[idx].rate;
  const byKg = kg * rate;
  let floor = 0;
  for (let i = 0; i < idx; i++) floor = Math.max(floor, steps[i + 1].fromKg * steps[i].rate);
  const fixed = Math.max(0, toNum(fixedFee));
  const total = Math.max(fixed, byKg, floor);
  const mode = (fixed >= byKg && fixed >= floor) ? 'fixed' : (byKg >= floor ? 'kg' : 'floor');
  return { total, rate, byKg, fixedFee: fixed, floor, mode };
};

// 레거시 기본 기타비용(외관검사·이화학·운임) — 이제 설정값으로 계산
const isLegacyDefaultEtc = (e) =>
  LEGACY_ETC_IDS.includes(e?.id) || (e?.vals && LEGACY_ETC_NAMES.includes(String(e?.name || '').trim()));

/**
 * 후가공 줄의 단가 단위 → 'kg' | 'yd' (2026-12-09)
 *  · 단위가 없거나 모르는 값인 예전 줄은 'kg' (예전 원가 그대로 — 단가 × 가공지 kg)
 */
export const finishingUnitOf = (f) => (FINISHING_UNITS.some(u => u.id === f?.unit) ? f.unit : DEFAULT_FINISHING_UNIT);
/** 후가공 단위 글자 — '원/kg' · '원/yd' */
export const finishingUnitLabel = (f) => FINISHING_UNITS.find(u => u.id === finishingUnitOf(f)).label;

/**
 * 품목별 추가비용(YD당) 정리 → [{ id, name, perYd }]
 *  · 레거시 기본 3항목(외관검사·이화학·운임)은 제외 (원가 설정에서 공통 계산)
 *  · 레거시 구간별 값(vals.tier1k/3k/5k)만 있는 항목은 3,000YD 값을 YD당 금액으로 사용
 */
export const normalizeExtraCosts = (etcCosts) => (Array.isArray(etcCosts) ? etcCosts : [])
  .filter(e => e && !isLegacyDefaultEtc(e))
  .map((e, i) => ({
    id: String(e.id || `etc_${i}`),
    name: String(e.name || ''),
    perYd: Math.max(0, toNum(isBlank(e.perYd) ? (e.vals?.tier3k ?? e.vals?.tier1k) : e.perYd)),
  }));

/**
 * 원사 칸 정리 — 빈 칸(null·건너뛴 칸)을 { yarnId:'', ratio:0 } 으로 채워 최소 minSlots 칸 유지.
 * (칸을 건너뛰어 입력하면 배열에 구멍이 생겨 null이 저장되고, 목록 화면이 멈출 수 있었음)
 */
export const normalizeYarnSlots = (yarns, minSlots = 4) => {
  const list = Array.isArray(yarns) ? yarns : [];
  return Array.from({ length: Math.max(minSlots, list.length) }, (_, i) => (
    list[i] && typeof list[i] === 'object' ? list[i] : { yarnId: '', ratio: 0 }
  ));
};

/** 혼용률 입력값 정리 — 숫자로, 0~100 (음수·100 초과 입력 막기) */
export const clampYarnRatio = (value) => Math.min(100, Math.max(0, Number(value) || 0));

/** 원사 혼용률 합계 (소수 둘째 자리 반올림 — 33.3+33.3+33.4 같은 경우도 100으로) */
export const sumYarnRatio = (yarns) =>
  Math.round((Array.isArray(yarns) ? yarns : []).reduce((s, y) => s + (Number(y?.ratio) || 0), 0) * 100) / 100;

/** 혼용률 합계가 100%인지 — 원단·설계서·고객 상담 견적 저장, 아이템화, 엑셀 등록 때 확인 (대표님 결정: 100% 아니면 저장 막기) */
export const isYarnRatioComplete = (yarns) => sumYarnRatio(yarns) === 100;

/**
 * 환율 → { domestic, export } (원/$).
 *  숫자 하나면 내수·수출 같은 값(견적 환율 등), { domestic, export }면 시장별 공통 환율. 빈 값·0은 기본 환율.
 */
export const resolveRates = (exchangeRate) => {
  if (exchangeRate && typeof exchangeRate === 'object') {
    return { domestic: rateForMarket(exchangeRate, 'domestic'), export: rateForMarket(exchangeRate, 'export') };
  }
  const r = Number(exchangeRate) > 0 ? Number(exchangeRate) : DEFAULT_EXCHANGE_RATE;
  return { domestic: r, export: r };
};

/**
 * 원사 배합 → 라인별 kg당 금액(단가 × 혼용률, 원화). 내수 = 관세포함, 수출 = 관세제외.
 * 달러 원사는 내수 = 내수 환율, 수출 = 수출 환율로 원화로 바꿈 (exchangeRate: 숫자 또는 { domestic, export })
 * priceOverride(직접 적은 최종 단가, 원/kg — 고객 상담 원단기타견적의 이름만 적은 원사)가 있으면 내수·수출 동일하게 그 값을 쓴다.
 * 수입사 원사(isImport)는 운반비를 빼고 담는다 — 운반비가 그 원사 kg 구간으로 정해져서 수량별로
 * costAtQty 에서 더함. 그래서 perKgDomestic/perKgExport 에도 수입 원사 운반비는 빠져 있다.
 */
export const buildMaterialLines = (yarns, yarnLibrary, exchangeRate) => {
  const rates = resolveRates(exchangeRate);
  const lines = [];
  const missingYarnIds = [];
  const missingYarnNames = []; // 경고 문구용 (엑셀 등록 때 못 찾은 원사는 tempName)
  const zeroPriceYarns = [];   // 대표 공급처 단가가 0원(빈칸)이거나 공급처가 없는 원사
  let unselectedRatio = 0;     // 혼용률은 있는데 원사를 고르지 않은 칸의 혼용률 합
  let perKgDomestic = 0;
  let perKgExport = 0;
  (Array.isArray(yarns) ? yarns : []).forEach(slot => {
    if (!slot) return;
    const ratio = Number(slot.ratio) / 100;
    if (!(ratio > 0)) return;

    const overrideNum = Number(slot.priceOverride);
    if (!isBlank(slot.priceOverride) && Number.isFinite(overrideNum) && overrideNum > 0) {
      const w = overrideNum * ratio;
      perKgDomestic += w; perKgExport += w;
      lines.push({ name: '단가 직접입력', supplierName: '', wDomestic: w, wExport: w, ratio, isImport: false, importCountry: '' });
      return;
    }
    if (!slot.yarnId) { unselectedRatio += Number(slot.ratio) || 0; return; }

    const realYarnId = String(slot.yarnId).split('::')[0];
    const yarn = (yarnLibrary || []).find(y => String(y.id) === String(realYarnId));
    if (!yarn) { // 라이브러리에서 사라진 사종 — 경고 배너용
      missingYarnIds.push(realYarnId);
      missingYarnNames.push(slot.tempName || realYarnId.replace(/^UNREGISTERED_/, ''));
      return;
    }
    const sup = defaultSupplierOf(yarn);
    if (!sup) { zeroPriceYarns.push(yarn.name || '원사'); return; }
    if (!(Number(sup.price) > 0)) zeroPriceYarns.push(yarn.name || '원사');
    const isImport = isImportSupplier(sup);
    const price = Number(sup.price || 0);
    const isUsd = sup.currency === 'USD';
    const priceDomKrw = isUsd ? price * rates.domestic : price; // 내수: 내수 환율
    const priceExpKrw = isUsd ? price * rates.export : price;   // 수출: 수출 환율 (나중에 수출 환율로 나눠 $ → 달러 단가 그대로)
    const tariffAmt = priceDomKrw * ((Number(sup.tariff) || 0) / 100);
    const freightAmt = isImport ? 0 : (Number(sup.freight) || 0); // 수입사는 kg 구간 운반비 (costAtQty)
    const wDom = (priceDomKrw + tariffAmt + freightAmt) * ratio; // 관세는 내수만
    const wExp = (priceExpKrw + freightAmt) * ratio;             // 수출은 관세 제외
    perKgDomestic += wDom; perKgExport += wExp;
    lines.push({
      name: yarn.name || '원사', supplierName: String(sup.name || ''), wDomestic: wDom, wExport: wExp,
      ratio, isImport, importCountry: isImport ? String(sup.importCountry || '') : '',
    });
  });
  return { lines, missingYarnIds, missingYarnNames, zeroPriceYarns, unselectedRatio, perKgDomestic, perKgExport };
};

/**
 * 원가가 아직 안 나오는 까닭 — 다 있으면 '' (설계서 '단가' 탭 · 원단기타견적 창 원가 표, 2026-12-30)
 *  원사를 안 골랐거나 중량이 없으면 정액 · 운임 · 검사비만 더한 값(예: ₩1,700)이 원가처럼 보여서, 화면은 금액 대신 이 글자를 보여 줌
 *  원사: 고른 원사(또는 단가를 직접 적은 원사)가 비율과 함께 한 줄 이상 · gYd: 원가에 쓰는 중량 (생산 G/YD 또는 GSM × 외폭)
 */
export const costMissingText = (yarns, gYd) => {
  const hasYarn = (yarns || []).some(y => toNum(y?.ratio) > 0 && (String(y?.yarnId || '').trim() || toNum(y?.priceOverride) > 0));
  const hasWeight = toNum(gYd) > 0;
  if (hasYarn) return hasWeight ? '' : '외폭 · GSM을 넣으면 나와요';
  return hasWeight ? '원사를 고르면 나와요' : '원사와 외폭 · GSM을 넣으면 나와요';
};

/**
 * '원가 확인 필요' 경고 — 원가가 덜 잡히거나 틀릴 수 있는 원단인지 (원가 표·원단 목록·견적서에 표시)
 *  혼용률 합계 ≠ 100% / 원사 미선택 칸 / 라이브러리에 없는 원사 / 단가 0원 원사 / 중량(G/YD) 0 /
 *  생산 G/YD가 계산값(GSM × 외폭)과 20% 넘게 다름 / 염가공료 빈칸 / 편직 단가 빈칸 · 0원 (2026-12-29)
 * @returns {string[]} 경고 문구 (없으면 빈 배열)
 */
const G_YD_GAP_MAX = 0.2; // 생산 G/YD ↔ 계산값 차이가 이보다 크면 오타일 수 있음 (실제 원단은 모두 10% 안 — 2026-12-29 확인)
const buildCostWarnings = (fabric, p) => {
  const warnings = [];
  const total = sumYarnRatio(fabric?.yarns);
  if (total !== 100) warnings.push(`혼용률 합계 ${total}% (100%가 아님)`);
  if (p.unselectedRatio > 0) warnings.push(`원사를 고르지 않은 칸 (혼용률 ${Math.round(p.unselectedRatio * 100) / 100}%)`);
  if (p.missingYarnNames.length > 0) warnings.push(`원사 라이브러리에 없는 원사: ${p.missingYarnNames.join(', ')}`);
  if (p.zeroPriceYarns.length > 0) warnings.push(`단가 0원 원사: ${p.zeroPriceYarns.join(', ')}`);
  if (!(p.effectiveGYd > 0)) warnings.push('중량(G/YD) 0 — GSM·외폭 또는 생산 G/YD 확인');
  const gap = toNum(fabric?.costGYd) > 0 && p.theoreticalGYd > 0 ? p.effectiveGYd / p.theoreticalGYd - 1 : 0;
  if (Math.abs(gap) > G_YD_GAP_MAX) {
    warnings.push(`생산 G/YD ${num(p.effectiveGYd)} — GSM × 외폭으로 계산한 값(${num(p.theoreticalGYd)})보다 ${Math.round(Math.abs(gap) * 100)}% ${gap > 0 ? '무거움' : '가벼움'}, GSM·외폭·생산 G/YD 확인`);
  }
  // 편직 단가 — 칸을 비웠거나 0원일 때 (칸 자체가 없던 예전 문서는 예전 편직료로 계산해 온 대로라 알리지 않음)
  if (fabric?.knitKgRate === '') warnings.push(`편직 단가가 비어 있음 (${num(p.knitKgRate)}원/kg으로 계산) — 편직 kg단가를 넣어 주세요`);
  else if (!(p.knitKgRate > 0)) warnings.push('편직 단가 0원 (난이도 정액만 계산) — 편직 kg단가 확인');
  const zeroTiers = normalizeKnitRateTiers(fabric?.knitKgRateTiers).filter(t => !(t.rate > 0));
  if (zeroTiers.length > 0) warnings.push(`편직 단가 구간 0원 (${zeroTiers.map(t => `${num(t.fromKg)}kg~`).join(', ')}) — 구간 단가 확인`);
  if (isBlank(fabric?.dyeingFee)) warnings.push('염가공료가 비어 있음 (0원으로 계산) — 염색이 없으면 0을 넣어 주세요');
  return warnings;
};

// ----------------------------------------------------------------------
// 4. 원가 계산
// ----------------------------------------------------------------------

// 수량과 무관한 값(원사 단가·중량·등급·유형 등)을 한 번만 준비
const prepareCost = (fabric, { yarnLibrary = [], exchangeRate = DEFAULT_EXCHANGE_RATE, settings } = {}) => {
  const s = settings || resolveCostSettings(null);
  const rates = resolveRates(exchangeRate); // { domestic, export } — 내수 원가·수출 원가에 각각
  const material = buildMaterialLines(fabric?.yarns, yarnLibrary, rates);
  const theoreticalGYd = calculateGYd(toNum(fabric?.gsm), toNum(fabric?.widthFull));
  const effectiveGYd = toNum(fabric?.costGYd) > 0 ? toNum(fabric.costGYd) : theoreticalGYd;
  const processType = findProcessType(s, fabric?.processType);
  const finishing = (Array.isArray(fabric?.finishing) ? fabric.finishing : []).map(f => ({
    name: f?.name || '후가공',
    fee: Math.max(0, toNum(f?.fee)),
    unit: finishingUnitOf(f), // 'kg' = 단가 × 가공지 kg / 'yd' = 단가 × 오더 수량 (없으면 kg)
    lossPct: clamp(toNum(f?.lossPct), 0, 99),
  }));
  return {
    fabric,
    settings: s,
    rates,
    ...material,
    theoreticalGYd,
    effectiveGYd,
    weightPerYdKg: (effectiveGYd || 0) / 1000,
    grade: findKnitGrade(s, fabric?.knitGrade),
    visualInspector: findVisualInspector(s, fabric?.visualInspector),
    processType,
    processLossPct: processType.lossPct,
    finishing,
    finishingLossPct: finishing.reduce((sum, f) => sum + f.lossPct, 0),
    dyeingFee: Math.max(0, toNum(fabric?.dyeingFee)),
    knitKgRate: resolveKnitKgRate(fabric),
    extraCosts: normalizeExtraCosts(fabric?.etcCosts),
    riskPct: Math.max(0, toNum(fabric?.riskMarginPct)),
  };
};

const emptyMode = () => ({
  yarnCostYd: 0, knitCostYd: 0, dyeCostYd: 0, extraFeeYd: 0, totalCostYd: 0, riskAmtYd: 0, finalCostYd: 0,
  priceConverter: 0, priceBrand: 0, pricePerM: 0, pricePerKg: 0,
  rawCostYd: 0, chemYd: 0, visualYd: 0,
  lines: { material: [], knit: [], proc: [], etc: [] },
});

const emptyTier = (qty = 0) => ({
  qty,
  kg: { finished: 0, greige: 0, yarn: 0, processLossPct: 0, finishingLossPct: 0, knitLossPct: 0 },
  knit: { total: 0, rate: 0, byKg: 0, fixedFee: 0, floor: 0, mode: 'fixed', gradeId: '', gradeName: '' },
  chem: { colors: 0, feePerColor: 0, total: 0 },
  dye: { colors: 0, perColorKg: 0, perColorFinishedKg: 0, minKg: 0, minApplied: false, assumeMcq: false, billedKg: 0, shortKg: 0, fee: 0, total: 0, perColor: null },
  freight: { total: 0 },
  visual: { perYd: 0, total: 0, inspectorId: '', inspectorName: '' },
  importFreight: { lines: [], total: 0 },
  finishing: [],
  running: null,
  domestic: emptyMode(),
  export: emptyMode(),
  riskPct: 0,
  requiredKg: 0,
});

// 준비된 값(prep)으로 수량 1개의 원가 계산
//  opts.colors: 컬러수 가정 (없으면 이화학 수량 구간), opts.assumeMcq: 컬러마다 MCQ 충족 → 염색 최소 청구 없음
//  opts.greigeQty: 러닝 생지 — 생지 짠 수량(YD). 원사·편직은 이 수량으로 짠 원가 중 이 오더 몫 (없으면 이 오더로 새로 짬)
//  opts.colorQtys: 컬러별 수량(YD) 예) [250, 182, 242] — 컬러수 = 칸 수, 염색 최소 청구를 컬러마다 실제 수량으로
//                  (qty는 컬러별 수량의 합계로 넘김)
//  opts.runningFromQty: 생지 러닝 아이템 (2026-12-13 7차 — 견적서 별도 견적 일반 줄) — 이 수량(2,000YD)보다 적은 오더도
//                  원사·편직은 이 수량으로 짠 원가, 운임·이화학은 이 수량 기준 YD당 (적은 오더의 운임은 그루빅 부담 ·
//                  1,000YD 이하 시험성적서는 견적서에 '별도'). 염색은 이 오더 그대로 (컬러마다 최소 청구)
const costAtQty = (p, qtyRaw, opts = {}) => {
  const qty = Math.max(0, toNum(qtyRaw));
  if (qty <= 0) return emptyTier(0);
  const s = p.settings;
  const lossFactor = 1 + (p.processLossPct + p.finishingLossPct) / 100; // 생지 kg = 가공지 kg × 이 값

  // ── kg 흐름: 가공지 → 생지(가공 LOSS) → 원사(편직 LOSS) ──
  const finishedKg = qty * p.weightPerYdKg;
  const greigeKg = finishedKg * lossFactor;

  // ── 러닝 생지(미리 짜 둔 생지): 원사·편직은 '생지 짠 수량'으로 짠 원가 → 이 오더 몫(수량 비율)만 ──
  //   편직 LOSS·편직비(정액·kg단가 구간)·수입 원사 운반비 구간 모두 생지를 짤 때의 kg로 정함.
  //   생지 짠 수량이 없거나 오더 수량 이하면 지금처럼 이 오더 수량으로 새로 짠다고 봄
  const runFromQty = toNum(opts.runningFromQty);
  const lotQty = Math.max(qty, toNum(opts.greigeQty), runFromQty);
  const isRunning = lotQty > qty;
  const lotGreigeKg = isRunning ? lotQty * p.weightPerYdKg * lossFactor : greigeKg;
  const knitLossPct = getKnitLossPct(s, lotGreigeKg);
  const yarnKg = greigeKg * (1 + knitLossPct / 100);                            // 이 오더에 들어가는 원사
  const lotYarnKg = isRunning ? lotGreigeKg * (1 + knitLossPct / 100) : yarnKg; // 생지를 짤 때 들어간 원사

  // ── 오더 총액 항목 ──
  const knitLot = calcKnitFee(p.fabric, lotGreigeKg, p.grade.fixedFee);
  const knit = isRunning ? { ...knitLot, total: knitLot.total * (qty / lotQty) } : knitLot;
  const colorQtys = normalizeColorQtys(opts.colorQtys);
  const colors = colorQtys.length > 0 ? colorQtys.length : resolveOrderColors(s, qty, opts.colors);
  // 생지 러닝 아이템: 운임 · 이화학은 runningFromQty 수량(2,000YD) 기준 YD당 몫만 (그 수량 가정 컬러수 — 단가 구간과 같음)
  const overheadQty = runFromQty > qty ? runFromQty : qty;
  const chemTotal = overheadQty > qty
    ? resolveOrderColors(s, overheadQty) * s.chemTest.feePerColor * (qty / overheadQty)
    : colors * s.chemTest.feePerColor;
  const freightTotal = overheadQty > qty ? getFreightAmount(s, overheadQty) * (qty / overheadQty) : getFreightAmount(s, qty);
  const visualTotal = p.visualInspector.perYd * qty; // 품목이 고른 검사소의 YD당 단가

  // ── 염색: 생지 kg 기준 청구. 컬러마다 따로 염색 → 한 컬러의 완성(가공지) kg가 최소 청구 kg(설정)보다 적으면
  //   모자란 kg만큼 더 청구 (dyeBillOf — 대표님 결정 2026-12-13, 예전엔 생지 kg가 모자라면 최소 kg로 청구) ──
  //   'MCQ 충족' 가정이면 컬러마다 MCQ 이상으로 보고 적용하지 않음
  //   컬러별 수량이 있으면 컬러마다 실제 수량으로, 없으면 컬러수로 고르게 나눈다고 봄
  const assumeMcq = opts.assumeMcq === true;
  const dyeColors = Math.max(1, colors);
  const perColorKg = greigeKg / dyeColors;
  const perColorFinishedKg = finishedKg / dyeColors;
  const dyeMinKg = s.dyeMinKgPerColor;
  const dyePerColor = colorQtys.length > 0
    ? colorQtys.map(q => {
      const fin = q * p.weightPerYdKg;
      const kg = fin * lossFactor;
      return { qty: q, kg, finishedKg: fin, ...dyeBillOf({ greigeKg: kg, finishedKg: fin, minKg: dyeMinKg, assumeMcq }) };
    })
    : null;
  const evenBill = dyeBillOf({ greigeKg: perColorKg, finishedKg: perColorFinishedKg, minKg: dyeMinKg, assumeMcq });
  const dyeMinApplied = dyePerColor ? dyePerColor.some(c => c.minApplied) : evenBill.minApplied;
  const dyeBilledKg = dyePerColor
    ? dyePerColor.reduce((sum, c) => sum + c.billedKg, 0)
    : evenBill.billedKg * dyeColors;
  const dyeShortKg = dyeBilledKg - greigeKg; // 최소 청구 때문에 더 내는 kg (오더 전체)
  const dyeTotal = p.dyeingFee * dyeBilledKg;

  // ── 수입 원사 운반비: 원사마다 그 원사 kg(원사 kg × 혼용률)가 속한 수입 국가 구간의 kg당 금액 ──
  //   수량이 바뀌면 kg가 바뀌어 구간도 바뀜 → 원가 표 모든 구간·임의 수량 모두 여기서 자동 반영
  //   러닝 생지는 구간을 생지 짤 때 실어 온 원사 kg로 정하고, 금액은 이 오더에 들어간 kg만
  const lineFreight = p.lines.map(m => {
    if (!m.isImport) return null;
    const kg = yarnKg * m.ratio;
    const country = findImportCountry(s, m.importCountry);
    const perKg = getImportFreightPerKg(s, country.id, lotYarnKg * m.ratio);
    return { name: m.name, supplierName: m.supplierName, countryId: country.id, countryName: country.name, kg, perKg, total: kg * perKg };
  });
  const importFreightLines = lineFreight.filter(Boolean);
  const importFreightTotal = importFreightLines.reduce((sum, f) => sum + f.total, 0);

  // ── 후가공: 줄마다 단위 — kg = 단가 × 가공지 kg, yd = 단가 × 오더 수량 (오더 총액, 원화) ──
  const finishingLines = p.finishing.map(f => ({
    name: f.name, unit: f.unit, fee: f.fee,
    base: f.unit === 'yd' ? qty : finishedKg, // 곱하는 양 (YD 또는 가공지 kg)
    total: f.fee * (f.unit === 'yd' ? qty : finishedKg),
  }));

  // 한 모드(내수/수출)의 YD당 라인 (원화). 중간 반올림 없음.
  const build = (useExport) => {
    const material = p.lines.map((m, i) => ({
      name: m.name,
      amt: ((useExport ? m.wExport : m.wDomestic) * yarnKg + (lineFreight[i]?.total || 0)) / qty,
    }));
    const knitLines = [{ key: 'knit', name: '편직비', amt: knit.total / qty }];
    const proc = [
      { key: 'dye', name: '염가공료', amt: dyeTotal / qty },
      ...finishingLines.map(f => ({ key: 'fin', name: f.name, unit: f.unit, amt: f.total / qty })),
    ];
    const etc = [
      { key: 'chem', name: '이화학검사', amt: chemTotal / qty },
      { key: 'freight', name: '운임', amt: freightTotal / qty },
      { key: 'visual', name: '외관검사', amt: visualTotal / qty },
      ...p.extraCosts.map(e => ({ key: 'custom', name: e.name || '추가비용', amt: e.perYd })),
    ];
    const sum = (arr) => arr.reduce((acc, l) => acc + l.amt, 0);
    const matSub = sum(material);
    const knitSub = sum(knitLines);
    const procSub = sum(proc);
    const etcSub = sum(etc);
    return { material, knit: knitLines, proc, etc, matSub, knitSub, procSub, etcSub, total: matSub + knitSub + procSub + etcSub };
  };

  const ydPerM = 1 / 0.9144;
  const perKgFactor = p.weightPerYdKg > 0 ? 1 / p.weightPerYdKg : 0; // /yd가 × (yd/kg) = /kg가
  const riskFactor = 1 + p.riskPct / 100;

  // [표시 일관성] 순원가도 영업 기준원가와 같은 단위(100원/센트)로 반올림하고 위험마진 = 둘의 차이로 역산
  const dom = build(false);
  const domTotal = smartRound(dom.total, 'KRW');
  const domFinal = smartRound(dom.total * riskFactor, 'KRW'); // 영업 기준원가

  const exp = build(true);
  const toUsd = (v) => v / p.rates.export; // 수출 원가는 수출 환율로 $
  const expUSDraw = toUsd(exp.total);
  const expTotal = smartRound(expUSDraw, 'USD');
  const expFinal = smartRound(expUSDraw * riskFactor, 'USD');
  const usdLines = (lines) => lines.map(l => ({ ...l, amt: toUsd(l.amt) }));

  return {
    qty,
    kg: { finished: finishedKg, greige: greigeKg, yarn: yarnKg, processLossPct: p.processLossPct, finishingLossPct: p.finishingLossPct, knitLossPct },
    knit: { ...knit, gradeId: p.grade.id, gradeName: p.grade.name },
    chem: { colors, feePerColor: s.chemTest.feePerColor, total: chemTotal },
    // 염색 청구 내역 (오더 총액, 원화) — 염가공비 줄의 설명·마우스오버용
    //  perColorKg: 컬러당 생지 kg, perColorFinishedKg: 컬러당 완성 kg (최소 청구 판단), shortKg: 최소 청구로 더 내는 kg, fee: 염가공료(원/kg)
    //  perColor: 컬러별 수량을 넣었을 때만 [{ qty, kg(생지), finishedKg, billedKg, shortKg, minApplied }] (러닝 생지·소량 견적)
    dye: { colors: dyeColors, perColorKg, perColorFinishedKg, minKg: dyeMinKg, minApplied: dyeMinApplied, assumeMcq, billedKg: dyeBilledKg, shortKg: dyeShortKg, fee: p.dyeingFee, total: dyeTotal, perColor: dyePerColor },
    freight: { total: freightTotal },
    visual: { perYd: p.visualInspector.perYd, total: visualTotal, inspectorId: p.visualInspector.id, inspectorName: p.visualInspector.name },
    // 수입 원사 운반비 (원화, 오더 총액) — 재료비에 이미 포함. 화면 표시용 내역
    importFreight: { lines: importFreightLines, total: importFreightTotal },
    // 후가공 내역 (원화, 오더 총액) — [{ name, unit('kg'|'yd'), fee, base(가공지 kg 또는 YD), total }] 화면 설명용
    finishing: finishingLines,
    // 러닝 생지 — 생지를 짤 때(생지 짠 수량) 기준 내역 (생지 짠 수량을 안 넣었으면 null). knit.total은 이 오더 몫
    running: toNum(opts.greigeQty) > 0
      ? { greigeQty: lotQty, greigeKg: lotGreigeKg, yarnKg: lotYarnKg, knitTotal: knitLot.total }
      : null,
    domestic: {
      yarnCostYd: dom.matSub, knitCostYd: dom.knitSub, dyeCostYd: dom.procSub, extraFeeYd: dom.etcSub,
      totalCostYd: domTotal, riskAmtYd: domFinal - domTotal, finalCostYd: domFinal,
      // 판매가가 아니라 '영업 기준원가'(판매마진은 견적에서 적용). 견적/리스트 호환 위해 필드명 유지.
      priceConverter: domFinal, priceBrand: domFinal,
      pricePerM: smartRound(domFinal * ydPerM, 'KRW'), pricePerKg: smartRound(domFinal * perKgFactor, 'KRW'),
      // 견적 '외관검사·시험성적서 제외'용 — 반올림·위험마진 전 YD당 순원가와 그중 이화학·외관검사 몫
      //  (기준원가 = 반올림((rawCostYd − 뺄 항목) × (1 + 위험마진%)) → 아무것도 안 빼면 finalCostYd와 같음)
      rawCostYd: dom.total, chemYd: chemTotal / qty, visualYd: visualTotal / qty,
      lines: { material: dom.material, knit: dom.knit, proc: dom.proc, etc: dom.etc },
    },
    export: {
      yarnCostYd: toUsd(exp.matSub), knitCostYd: toUsd(exp.knitSub), dyeCostYd: toUsd(exp.procSub), extraFeeYd: toUsd(exp.etcSub),
      totalCostYd: expTotal, riskAmtYd: smartRound(expFinal - expTotal, 'USD'), finalCostYd: expFinal,
      priceConverter: expFinal, priceBrand: expFinal,
      pricePerM: smartRound(expFinal * ydPerM, 'USD'), pricePerKg: smartRound(expFinal * perKgFactor, 'USD'),
      rawCostYd: expUSDraw, chemYd: toUsd(chemTotal / qty), visualYd: toUsd(visualTotal / qty),
      lines: { material: usdLines(exp.material), knit: usdLines(exp.knit), proc: usdLines(exp.proc), etc: usdLines(exp.etc) },
    },
    riskPct: p.riskPct, // 품목 위험마진(%) — 견적에서 뺄 항목을 반영해 기준원가를 다시 만들 때 사용
    requiredKg: Math.round(yarnKg), // 원사 투입 kg (LOSS 포함)
  };
};

/**
 * 임의 수량(YD) 1개의 원가.
 * @param {Object} fabric 원단(또는 설계서 costInput + yarns)
 * @param {number} qty    오더 수량 (YD)
 * @param {Object} ctx    { yarnLibrary, exchangeRate(숫자 = 내수·수출 같은 환율 / { domestic, export } = 시장별), settings(resolveCostSettings 결과) }
 * @param {Object} opts   { colors: 컬러수 가정(없으면 이화학 수량 구간), assumeMcq: 컬러마다 MCQ 충족 → 염색 최소 청구 없음,
 *                          greigeQty: 러닝 생지 — 생지 짠 수량(YD, 원사·편직은 이 수량으로 짠 원가),
 *                          colorQtys: 컬러별 수량(YD) 배열 — 넣으면 qty는 그 합계 }
 */
export const computeCostAtQty = (fabric, qty, ctx = {}, opts = {}) => {
  if (!fabric) return emptyTier(0);
  return costAtQty(prepareCost(fabric, ctx), qty, opts);
};

/**
 * 구간 원가 계산 — 화면 4구간(COST_TABLE_TIERS — 기본 단가 1,000 · 2,000 · 3,000 · 5,000YD)
 *  + 예전 6구간에만 있는 300·500·700YD(COST_DISPLAY_TIERS — 예전 견적 다시 계산용, 화면에는 안 보임).
 * 반환 모양은 기존 calculateCost와 같음 (tier1k/tier2k/tier3k/tier5k 의 domestic/export — 견적·원단 목록·원가 표가 읽음)
 * + 예전 소량 구간 tier300/tier500/tier700 + 새 정보(kg 흐름·편직비 방식·이화학 컬러수·염색 청구 등)
 * + smallLot: 소량 견적(MOQ·MCQ 서차지) 원가 — utils/surchargeModel.js buildSmallLotCosts (원사 정보가 없으면 null).
 * + mcq: 원단 MCQ { autoYd(100kg 기준), manualYd(원단에 직접 넣은 값), yd(쓰는 값) } — 견적 방식·내수/수출 상관없이 한 값 (2026-12-13)
 */
// 원가 엔진이 계산하는 구간 — 예전 6구간(COST_DISPLAY_TIERS — 예전 견적 다시 계산) + 화면 구간(COST_TABLE_TIERS)에만 있는 2,000YD
const ENGINE_TIERS = [...COST_DISPLAY_TIERS, ...COST_TABLE_TIERS.filter(t => !COST_DISPLAY_TIERS.some(d => d.key === t.key))];

export const calculateCostTiers = (fabric, ctx = {}) => {
  if (!fabric || !fabric.yarns) {
    // 원사 정보가 아예 없는 원단(옛·깨진 데이터)도 원가 0원으로 조용히 넘어가지 않게 '원가 확인 필요'로 표시
    const empty = { avgYarnCostDomestic: 0, avgYarnCostExport: 0, effectiveGYd: 0, theoreticalGYd: 0, ydPerKg: 0, missingYarnIds: [], processLossPct: 0, finishingLossPct: 0, knitKgRate: 0, hasImportFreight: false, costWarnings: fabric ? ['원사 정보가 없음 — 원단을 열어 원사를 넣어 주세요 (원가 0원)'] : [] };
    // 원단 목록 칸(난이도 · 가공 유형 · 외관검사 검사소)은 원사가 없어도 그 원단 값으로 보이게 (디버깅 2026-12-09 — 예전엔 이름이 빈칸)
    const s = ctx.settings || resolveCostSettings(null);
    Object.assign(empty, {
      knitGrade: findKnitGrade(s, fabric?.knitGrade),
      processType: findProcessType(s, fabric?.processType),
      visualInspector: findVisualInspector(s, fabric?.visualInspector),
    });
    ENGINE_TIERS.forEach(t => { empty[t.key] = emptyTier(t.qty); });
    empty.smallLot = null;
    empty.mcq = fabricMcqInfo(fabric, 0, s.dyeMinKgPerColor);
    return empty;
  }
  const p = prepareCost(fabric, ctx);
  const out = {
    // 원사 단가(혼용 가중) — 수입 원사 운반비(수량별 kg 구간)는 빠진 값
    avgYarnCostDomestic: Math.round(p.perKgDomestic), avgYarnCostExport: Math.round(p.perKgExport),
    effectiveGYd: p.effectiveGYd, theoreticalGYd: p.theoreticalGYd,
    ydPerKg: p.weightPerYdKg > 0 ? 1 / p.weightPerYdKg : 0,
    missingYarnIds: p.missingYarnIds,
    knitGrade: p.grade, processType: p.processType, visualInspector: p.visualInspector,
    processLossPct: p.processLossPct, finishingLossPct: p.finishingLossPct,
    knitKgRate: p.knitKgRate,
    hasImportFreight: p.lines.some(m => m.isImport),
    costWarnings: buildCostWarnings(fabric, p), // '원가 확인 필요' 문구 (없으면 [])
  };
  ENGINE_TIERS.forEach(t => { out[t.key] = costAtQty(p, t.qty, { colors: t.colors, assumeMcq: t.assumeMcq }); });
  // 소량 견적 (MOQ·MCQ 서차지) 원가 — 원가 표 '소량 견적' 칸 · 견적서 (utils/surchargeModel.js, 2026-12-13)
  //  같은 준비값(p)으로 계산하고, 'MCQ 충족' 구간(1,000·2,000·3,000·5,000YD)은 다시 안 돌림
  //  → 견적서 단가 구간 원가(smallLot.tiers)와 원가 표·원단 목록 칸(tier1k·tier2k·tier3k·tier5k)이 같은 값
  const known = Object.fromEntries(ENGINE_TIERS.filter(t => t.assumeMcq).map(t => [t.qty, out[t.key]]));
  //  원단 MOQ·MCQ — 원단에 직접 넣은 값(moqYd · mcqYd)이 있으면 그 값, MCQ 자동은 100kg 기준 (완성 G/YD)
  out.mcq = fabricMcqInfo(fabric, p.effectiveGYd, p.settings.dyeMinKgPerColor);
  //  생지 러닝 아이템(원단 관리 [생지 러닝] 체크 — fabric.greigeRunning)이면 MOQ 없음 · 2,000YD 단가부터 (2026-12-13 7차)
  out.smallLot = buildSmallLotCosts((q, o) => costAtQty(p, q, o), p.settings, known, { mcq: out.mcq, moqManualYd: fabric.moqYd, greigeRunning: fabric.greigeRunning === true });
  return out;
};
