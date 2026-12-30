// GRUBIG ERP - 소량 견적 서차지 (MOQ·MCQ) — 순수 함수 (React/Firestore 의존 없음)
//
// ■ 대표님 결정 2026-12-13 (docs/costing-model.md §5-E). 원가는 늘 원가 엔진(costModel의 수량 함수) 결과로만 —
//   여기서는 엔진 결과를 빼고 나누기만 함 (원가 계산식은 여기에 없음)
// ■ 판가 = (기본 원가 + MOQ 서차지 원가 + MCQ 서차지 원가) ÷ (1 − 이익율) + [브랜드 직거래면 YD당 정액]
//   · 기본 원가: 1,000YD 원가 (컬러마다 MCQ 충족 가정) — 원단 MOQ ~ 1,999YD. 2,000·3,000·5,000YD는 그 수량 원가
//     시험성적서(이화학)는 견적마다 [시험성적서 제외]로 고름 (2026-12-13 2차 — 기본 포함): 포함이면 그 구간 컬러수(원가 설정
//     이화학 컬러수 — 기본 단가 2 · 2,000·3,000YD 4 · 5,000YD 6컬러)만큼 단가에, 제외면 '컬러당 금액'으로 따로 (견적서 한 줄)
//   · MOQ 서차지 원가 (총수량 q, YD당) = q 원가 − 1,000YD 원가 (둘 다 MCQ 충족 가정 · 이화학 뺌)
//       → 작은 수량에서 YD당 더 드는 편직 정액 · 편직 LOSS · 수입 원사 운반비 · 운임
//       + 시험성적서를 단가에 넣는 견적이면 이화학 차이 (q YD와 1,000YD의 YD당 이화학 차이 — 경계마다 chem으로 따로 둠)
//   · MCQ 서차지 원가 (컬러 수량 c, YD당) = 염색 최소 청구로 더 내는 염가공비 ÷ c
//       = max(0, 최소 kg − 컬러 완성 kg) × 염가공료 ÷ c (엔진의 dyeBillOf — c YD 한 컬러 염가공비 − MCQ 충족 염가공비)
// ■ 원단 MOQ · MCQ는 원단마다 한 값 — 내수·수출 · 견적 방식 상관없이 같은 숫자 (대표님 "수출이랑 내수 동일한 시스템", 2026-12-13)
//   원단 원가 계산기에 직접 넣은 값(fabric.moqYd · fabric.mcqYd)이 있으면 그 값, 없으면 자동:
//   · MOQ = 생지 로트가 차는 첫 경계: 편직 쪽(재료비 · 편직비 — 편직 정액 · 편직 LOSS · 수입 운반비)만의 서차지가
//     (이익율 20% 적용 후) ₩50보다 작아지는 첫 경계 (300·500·700 중, 없으면 1,000YD — 내수 원가 기준으로 한 번만). 두꺼울수록 작아짐
//     → MOQ ~ 999YD 오더의 운임 차이는 그루빅이 안고 감 (MOQ 이상 수량은 서차지 0)
//   · MCQ = 100kg 기준 — 한 컬러 완성 kg가 염색 최소 청구 kg가 되는 YD, 100YD 단위 올림 · 최소 300YD (autoMcqYd)
//     원가 설정 ⑨ MCQ 경계(150·250·400)는 MCQ 서차지 구간을 나누는 곳 (구간은 원단 MCQ에서 끝남 — 150–249 · 250–299)
// ■ 견적서 서차지 = 구간 맨 아래 수량의 서차지 원가 ÷ (1 − 견적 이익율) → 올림 (수출 $0.05 · 내수 ₩50, 그보다 작으면 0 '–')
//   원가는 수량이 늘면 줄기만 해서(운임도 구간을 이어 붙임) 구간 맨 아래 수량이 그 구간에서 가장 비쌈
// ■ 생지 러닝 아이템 (2026-12-13 7차 — fabric.greigeRunning, 설계서 '단가' 탭 [생지 러닝 아이템] 체크): 원단 MOQ 없음(0) · 단가 구간은 2,000YD부터
//   (priceTierForQty(…, true) — 기본 단가 자리 = 2,000YD 단가) · MOQ 서차지 없음 · MCQ 서차지는 그대로 · 소량 최소는 컬러당만(원단당 = 컬러당)
// ■ 이 파일은 costModel을 부르지 않음 (costModel.calculateCostTiers가 이 파일을 부름 — 서로 부르지 않게).
//   엔진은 at(수량, 옵션) 함수로 받음

import { applyGrossMargin, num, usd } from './helpers';
import { SMALL_LOT_BASE_QTY, MCQ_ROUND_YD, MCQ_MIN_YD, DEFAULT_COST_SETTINGS } from '../constants/costing';
import { MOQ_QUOTE_TIERS, MOQ_BASE_TIER_KEY, GREIGE_RUNNING_START_TIER_KEY } from '../constants/quote';

const MARKETS = ['domestic', 'export'];
const toNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// 컴퓨터 소수 오차 정리 (예: 0.05 × 37 = 1.8500000000000003 → 1.85) — 올림이 한 칸 튀지 않게
const cleanFloat = (v) => Number(Number(v).toPrecision(12));

/** MOQ·MCQ를 정할 때 쓰는 이익율 (%) — 기본 단가 구간 기본 이익율 (20%). 견적마다 이익율이 달라도 원단 MOQ·MCQ는 같게 */
export const SMALL_LOT_DECISION_RATE = MOQ_QUOTE_TIERS.find(t => t.key === MOQ_BASE_TIER_KEY)?.defaultRate ?? 20;

/** 시장 → 통화 */
export const currencyOfMarket = (market) => (market === 'export' ? 'USD' : 'KRW');

/** 직접 넣은 MOQ·MCQ (원단 원가 계산기 칸) — 0보다 큰 정수 YD, 비었거나 0이면 0 (= 자동) */
export const manualQtyOf = (v) => {
  const n = Math.round(toNum(v));
  return n > 0 ? n : 0;
};

/**
 * 원단 MCQ 자동값 (YD) — 100kg 기준: 한 컬러 완성 kg가 염색 최소 청구 kg가 되는 수량을 100YD 단위로 올림, 최소 300YD
 *  (최소 청구가 모자란지는 완성 kg로 판단 — costModel.dyeBillOf와 같은 기준 → 이 수량 이상이면 MCQ 서차지 0)
 *  예) 350 g/YD · 100kg → 285.7 → 300YD / 190 g/YD → 526 → 600YD. 중량을 모르면 300YD
 * @param {number} gYd 완성 G/YD (원가 엔진 effectiveGYd — 생산 G/YD, 없으면 이론값)
 * @param {number} minKg 염색 최소 청구 kg (원가 설정 ④)
 */
export const autoMcqYd = (gYd, minKg) => {
  const g = toNum(gYd);
  const kg = toNum(minKg);
  if (!(g > 0) || !(kg > 0)) return MCQ_MIN_YD;
  return Math.max(MCQ_MIN_YD, Math.ceil(cleanFloat((kg * 1000) / g / MCQ_ROUND_YD)) * MCQ_ROUND_YD);
};

/** 원단 MCQ — { autoYd(100kg 기준), manualYd(직접 넣은 값, 없으면 0), yd(쓰는 값) } (내수·수출·견적 방식 상관없이 한 값) */
export const fabricMcqInfo = (fabric, gYd, minKg) => {
  const autoYd = autoMcqYd(gYd, minKg);
  const manualYd = manualQtyOf(fabric?.mcqYd);
  return { autoYd, manualYd, yd: manualYd || autoYd };
};

/** 서차지 금액 글자 — '$1.85' · '₩2,300' (0은 '–') */
export const formatSurcharge = (v, currency) => {
  if (!(Number(v) > 0)) return '–';
  return currency === 'USD' ? `$${usd(v)}` : `₩${num(v)}`;
};

// ── 엔진 결과 읽기 (YD당, 그 시장 통화 — 내수 원 / 수출 $) ──
const lineSum = (tc, market, group, key) => (tc?.[market]?.lines?.[group] || [])
  .filter(l => !key || l.key === key)
  .reduce((s, l) => s + toNum(l.amt), 0);
// 이화학(시험성적서) 뺀 YD당 순원가 — 서차지는 이화학을 따로 (시험성적서를 단가에 넣는 견적만 더함 — chemYdOf)
export const noChemCostYd = (tc, market) => toNum(tc?.[market]?.rawCostYd) - toNum(tc?.[market]?.chemYd);
// YD당 이화학(시험성적서) 원가
const chemYdOf = (tc, market) => toNum(tc?.[market]?.chemYd);
// 생지 로트 원가 (YD당) — 재료비(수입 원사 운반비 포함) + 편직비 → MOQ 판단
const lotCostYd = (tc, market) => lineSum(tc, market, 'material') + lineSum(tc, market, 'knit');
const dyeCostYd = (tc, market) => lineSum(tc, market, 'proc', 'dye');
const byMarket = (fn) => Object.fromEntries(MARKETS.map(m => [m, fn(m)]));

/**
 * 서차지 원가(YD당, 견적 통화) → 견적서 서차지: 이익율 적용(÷(1 − 이익율)) → 올림 단위로 올림.
 *  올림 단위보다 작으면 0 ('–' — 그루빅이 안고 감)
 * @param {number} cost 서차지 원가 (YD당)
 * @param {number} rate 이익율 (%)
 * @param {'KRW'|'USD'} currency
 * @param {number} unit 올림 단위 (수출 0.05 · 내수 50 — 원가 설정 ⑨)
 * @param {number} factor M 견적서면 1.0936 (M당으로 바꾼 뒤 올림)
 */
export const surchargePrice = (cost, rate, currency, unit, factor = 1) => {
  const u = toNum(unit) > 0 ? toNum(unit) : (currency === 'USD' ? 0.05 : 50);
  const v = cleanFloat(applyGrossMargin(Math.max(0, toNum(cost)), toNum(rate)) * (toNum(factor) || 1));
  if (!(v >= u)) return 0;
  return cleanFloat(Math.ceil(cleanFloat(v / u)) * u);
};

/**
 * 총수량이 속한 단가 구간 — 2,000YD 미만은 기본 단가 (1,000YD 원가), 그 위는 그 수량 이하 중 가장 큰 구간
 *  greigeRunning: 생지 러닝 아이템이면 2,000YD 미만도 2,000YD 단가 (2026-12-13 7차)
 */
export const priceTierForQty = (qty, greigeRunning = false) => {
  const q = toNum(qty);
  const startKey = greigeRunning ? GREIGE_RUNNING_START_TIER_KEY : MOQ_BASE_TIER_KEY;
  let found = MOQ_QUOTE_TIERS.find(t => t.key === startKey) || MOQ_QUOTE_TIERS[0];
  MOQ_QUOTE_TIERS.forEach(t => { if (q >= t.qty && t.qty > found.qty) found = t; });
  return found;
};

/**
 * 원단 한 개의 소량 견적 원가 (내수·수출 둘 다) — costModel.calculateCostTiers가 원가 표와 같이 계산해 calc.smallLot로 넘김
 * @param {(qty: number, opts: Object) => Object} at 수량 → 원가 엔진 결과 (같은 원단 준비값으로)
 * @param {Object} settings resolveCostSettings 결과 (smallLot · 염색 최소 청구)
 * @param {Object} known 이미 계산한 'MCQ 충족' 수량 원가 { [qty]: 결과 } (원가 표 1,000·3,000·5,000YD — 다시 안 돌리게)
 * @param {{ mcq?: Object, moqManualYd?: number, greigeRunning?: boolean }} fixed mcq: fabricMcqInfo 결과 (원단 MCQ) · moqManualYd: 직접 넣은 MOQ
 *   · greigeRunning: 생지 러닝 아이템 (원단 관리 체크) — 원단 MOQ 0(없음), 자동·직접 값은 참고로만 남김
 * @returns {{
 *   smallLot,                                    // 쓴 설정 (경계 · 소량 최소 · 올림 단위)
 *   tiers: { '1k', '2k', '3k', '5k' },          // 단가 구간 원가 (엔진 결과 — MCQ 충족 가정)
 *   moq: [{ qty, cost: {domestic, export}, chem: {domestic, export}, lot: {domestic, export} }],
 *        // 경계 수량의 MOQ 서차지 원가 (YD당, 이화학 뺌) · chem = 이화학 차이 (시험성적서를 단가에 넣는 견적만 더함) · lot = 편직 쪽만 (MOQ 판단)
 *   mcq: [{ qty, cost: {domestic, export}, shortKg }],                  // 경계 수량(컬러당)의 MCQ 서차지 원가 (YD당) — shortKg = 최소 청구로 더 내는 kg
 *   dye: { fee, minKg }, chemFeePerColorKrw, chemColors: { '1k': 2, '2k': 4, … },   // 단가 구간마다 단가에 넣는 이화학 컬러수
 *   riskPct,                                     // 원단 위험마진(%) — 서차지 원가에도 곱함
 *   moqYd, moqAutoYd, moqManualYd, mcqYd, mcqAutoYd, mcqManualYd,  // 원단 MOQ·MCQ (내수·수출 같은 값 — 생지 러닝이면 moqYd 0)
 *   greigeRunning                               // 생지 러닝 아이템 (MOQ 없음 · 2,000YD 단가부터)
 * }}
 */
export const buildSmallLotCosts = (at, settings, known = {}, fixed = {}) => {
  const sl = settings?.smallLot;
  if (!sl) return null;
  const mcqAt = (q) => known[q] || at(q, { assumeMcq: true });
  const base = mcqAt(SMALL_LOT_BASE_QTY);
  const tiers = Object.fromEntries(MOQ_QUOTE_TIERS.map(t => [t.key, mcqAt(t.qty)]));
  const moq = sl.moqBreaks.map(q => {
    const tc = mcqAt(q);
    return {
      qty: q,
      cost: byMarket(m => Math.max(0, noChemCostYd(tc, m) - noChemCostYd(base, m))),
      chem: byMarket(m => Math.max(0, chemYdOf(tc, m) - chemYdOf(base, m))),
      lot: byMarket(m => Math.max(0, lotCostYd(tc, m) - lotCostYd(base, m))),
    };
  });
  const mcq = sl.mcqBreaks.map(c => {
    const tc = at(c, { colorQtys: [c] }); // c YD 한 컬러 — 염색 최소 청구 그대로
    return {
      qty: c,
      cost: byMarket(m => Math.max(0, dyeCostYd(tc, m) - dyeCostYd(base, m))),
      shortKg: toNum(tc?.dye?.perColor?.[0]?.shortKg),
    };
  });
  // 원단 MOQ — 자동은 내수 원가(원)로 한 번만 정함 (₩50 올림 단위 — 내수·수출 같은 값, 관세 포함이라 조금 보수적)
  //  서차지와 같은 원가로 판단 — 원단 위험마진도 곱함 (서차지 = 원가 × (1 + 위험마진%) — 2026-12-13 검토)
  const lotRisk = surchargeRiskFactor({ riskPct: base?.riskPct });
  const moqHit = moq.find(b => surchargePrice(cleanFloat(b.lot.domestic * lotRisk), SMALL_LOT_DECISION_RATE, 'KRW', sl.roundKrw) === 0);
  const moqAutoYd = moqHit ? moqHit.qty : SMALL_LOT_BASE_QTY;
  // 직접 넣은 MOQ는 1,000YD까지 (1,000YD부터는 기본 단가 — 그 위 MOQ는 서차지 구간이 없어 1,000YD로 봄 · 2026-12-13 2차)
  const moqManualYd = Math.min(SMALL_LOT_BASE_QTY, manualQtyOf(fixed.moqManualYd));
  // 원단 MCQ — 100kg 기준 (fixed.mcq 없으면 중량 모름 → 최소값)
  const mcqInfo = fixed.mcq || { autoYd: autoMcqYd(0, 0), manualYd: 0, yd: autoMcqYd(0, 0) };
  const greigeRunning = fixed.greigeRunning === true;
  return {
    smallLot: sl,
    tiers,
    moq,
    mcq,
    dye: { fee: toNum(base?.dye?.fee), minKg: toNum(base?.dye?.minKg) },
    chemFeePerColorKrw: toNum(base?.chem?.feePerColor),
    chemColors: Object.fromEntries(MOQ_QUOTE_TIERS.map(t => [t.key, toNum(tiers[t.key]?.chem?.colors)])),
    riskPct: toNum(base?.riskPct),   // 원단 위험마진(%) — 서차지 원가에도 곱함 (기준원가와 같음 — 2026-12-13 2차)
    moqYd: greigeRunning ? 0 : (moqManualYd || moqAutoYd), moqAutoYd, moqManualYd,
    mcqYd: mcqInfo.yd, mcqAutoYd: mcqInfo.autoYd, mcqManualYd: mcqInfo.manualYd,
    ...(greigeRunning ? { greigeRunning: true } : {}),
  };
};

/**
 * 한 시장의 소량 견적 정보 — 원단 MOQ · MCQ와 경계별 서차지 원가 (견적 품목에 이 모양 그대로 저장 — 넣을 때 값 보존)
 * @param {Object} costs buildSmallLotCosts 결과 (calc.smallLot)
 * @param {'domestic'|'export'} market
 * @returns {null|{
 *   market, currency, unit, baseQty, moqYd, moqAutoYd, moqManual, mcqYd, mcqAutoYd, mcqManual, minTotalYd, minColorYd,
 *   moq: [{ qty, cost, chem }], mcq: [{ qty, cost }], chemFeePerColorKrw(시험성적서 컬러당 원), chemColors(단가 구간별 이화학 컬러수),
 *   riskPct(원단 위험마진 % — 서차지에도), greigeRunning(생지 러닝 아이템 — 있을 때만 true), warnings: string[]
 * }}
 *  원단 MOQ·MCQ는 시장과 상관없이 같은 값 (buildSmallLotCosts에서 정함) — 서차지 원가·통화·올림 단위만 시장마다
 *  생지 러닝 아이템: moqYd 0 (MOQ 서차지 구간 없음) · 소량 최소 원단당 = 컬러당 (원단당 300YD 최소 없음)
 */
export const smallLotOf = (costs, market) => {
  if (!costs) return null;
  const currency = currencyOfMarket(market);
  const sl = costs.smallLot;
  const unit = currency === 'USD' ? sl.roundUsd : sl.roundKrw;
  const running = costs.greigeRunning === true;
  const snap = {
    market, currency, unit,
    baseQty: SMALL_LOT_BASE_QTY,
    moqYd: running ? 0 : (toNum(costs.moqYd) || SMALL_LOT_BASE_QTY),
    moqAutoYd: toNum(costs.moqAutoYd) || SMALL_LOT_BASE_QTY,
    moqManual: !running && toNum(costs.moqManualYd) > 0,
    mcqYd: toNum(costs.mcqYd) || MCQ_MIN_YD,
    mcqAutoYd: toNum(costs.mcqAutoYd) || MCQ_MIN_YD,
    mcqManual: toNum(costs.mcqManualYd) > 0,
    minTotalYd: running ? sl.minColorYd : sl.minTotalYd,
    minColorYd: sl.minColorYd,
    // 생지 러닝 아이템은 MOQ 서차지 원가를 담지 않음 (moqYd 0이라 어차피 안 쓰지만 — 나중에 다른 곳이 그대로 읽지 않게, 2026-12-14 검토)
    moq: running ? [] : costs.moq.map(b => ({ qty: b.qty, cost: b.cost[market], chem: toNum(b.chem?.[market]) })),
    mcq: costs.mcq.map(b => ({ qty: b.qty, cost: b.cost[market] })),
    chemFeePerColorKrw: costs.chemFeePerColorKrw,   // 시험성적서(이화학) 컬러당 원 — 제외면 '컬러당 금액' 한 줄 · 포함이면 '추가 컬러는 컬러당'
    chemColors: { ...(costs.chemColors || {}) },    // 단가 구간마다 단가에 넣는 이화학 컬러수 (포함일 때 견적서 약관 줄)
    riskPct: toNum(costs.riskPct),                  // 원단 위험마진(%) — 서차지 원가에도 곱함 (surchargeRiskFactor)
    ...(running ? { greigeRunning: true } : {}),    // 생지 러닝 아이템 — MOQ 없음 · 2,000YD 단가부터 (2026-12-13 7차)
  };
  return { ...snap, warnings: smallLotWarnings(snap, costs) };
};

/**
 * 견적서 서차지 표 — 원단 MOQ·MCQ보다 적은 구간(from ~ to YD)마다 서차지 (견적 통화)
 *  · 구간 = 경계 ~ 다음 경계 − 1, 단 원단 MOQ·MCQ에서 끝남 (MCQ 300 → 150–249 · 250–299 / MCQ 600 → … · 400–599)
 *    MOQ 구간은 1,000YD(기본 단가 수량)를 넘지 않음. 원단 MOQ·MCQ 이상 수량은 서차지 없음 (구간 없음)
 *  · 서차지 = 구간 맨 아래 수량의 서차지 원가로 (그 구간에서 가장 비쌈)
 *  · chem: 시험성적서를 단가에 넣는 견적이면 true — MOQ 서차지에 이화학 차이를 더함 (예전 품목처럼 chem 값이 없으면 0)
 *  · 서차지 원가 × (1 + 원단 위험마진%) — 기준원가에 위험마진을 곱하는 것과 같게 (cost는 곱한 값)
 * @param {Object} snap smallLotOf 결과 (견적 품목에 저장된 값 — 예전 품목도 같은 규칙)
 * @param {{ rate?: number, factor?: number, chem?: boolean }} opts rate: 이익율(%) — 견적의 기본 단가 이익율, factor: M 견적서면 1.0936
 * @returns {{ moq: [{ from, to, cost, price }], mcq: [{ from, to, cost, price }] }}
 */
export const smallLotBrackets = (snap, { rate = SMALL_LOT_DECISION_RATE, factor = 1, chem = false } = {}) => {
  if (!snap) return { moq: [], mcq: [] };
  const price = (cost) => surchargePrice(cost, rate, snap.currency, snap.unit, factor);
  const risk = surchargeRiskFactor(snap);
  const below = (list, limit, lastEnd, costOf) => list
    .map((b, i) => ({ b, next: list[i + 1]?.qty ?? lastEnd }))
    .filter(({ b }) => b.qty < limit)
    .map(({ b, next }) => {
      const cost = cleanFloat(costOf(b) * risk);
      return { from: b.qty, to: Math.min(next, limit) - 1, cost, price: price(cost) };
    });
  return {
    moq: below(snap.moq || [], Math.min(toNum(snap.moqYd), snap.baseQty), snap.baseQty, (b) => cleanFloat(toNum(b.cost) + (chem ? toNum(b.chem) : 0))),
    mcq: below(snap.mcq || [], toNum(snap.mcqYd), Infinity, (b) => toNum(b.cost)),
  };
};

/** 서차지 원가에 곱하는 위험마진 — 1 + 원단 위험마진% (스냅샷에 없으면 1 — 예전 품목) */
export const surchargeRiskFactor = (snap) => 1 + Math.max(0, toNum(snap?.riskPct)) / 100;

/**
 * 원단이 삭제된 품목·줄의 소량 견적 값을 다른 통화로 (시장 구분을 바꿀 때 — 2026-12-13 2차: 예전엔 옛 통화로 남아 '+$850'처럼 찍힘)
 *  서차지 원가만 환율로 바꾸고 원단 MOQ·MCQ·경계는 그대로. 올림 단위는 그 통화 기본값 (원가 설정을 모름)
 * @param {Object} snap smallLotOf 결과 · @param {boolean} toUsd 원 → $ (false = $ → 원) · @param {number} rate 환율
 */
export const convertSmallLotSnap = (snap, toUsd, rate) => {
  const r = toNum(rate);
  if (!snap || !(r > 0)) return snap;
  const market = toUsd ? 'export' : 'domestic';
  if (snap.market === market) return snap;
  const cv = (v) => cleanFloat(toUsd ? toNum(v) / r : toNum(v) * r);
  return {
    ...snap,
    market,
    currency: currencyOfMarket(market),
    unit: toUsd ? DEFAULT_COST_SETTINGS.smallLot.roundUsd : DEFAULT_COST_SETTINGS.smallLot.roundKrw,
    moq: (snap.moq || []).map(b => ({ ...b, cost: cv(b.cost), chem: cv(b.chem) })),
    mcq: (snap.mcq || []).map(b => ({ ...b, cost: cv(b.cost) })),
  };
};

/** 소량 견적 줄의 정확한 서차지 원가(smallCalc)를 다른 통화로 — convertSmallLotSnap과 같이 */
export const convertSmallCalc = (sc, toUsd, rate) => {
  const r = toNum(rate);
  if (!sc || !(r > 0)) return sc;
  const cv = (v) => cleanFloat(toUsd ? toNum(v) / r : toNum(v) * r);
  return { ...sc, moqCost: cv(sc.moqCost), colors: (sc.colors || []).map(c => ({ ...c, mcqCost: cv(c.mcqCost) })) };
};

// 경고 — ① 직접 넣은 MOQ·MCQ가 자동보다 작음(그 사이는 그루빅 부담) ② 적은 수량 구간이 더 쌈 (서차지 · 단가 구간)
const smallLotWarnings = (snap, costs) => {
  const out = [];
  const money = (v) => (snap.currency === 'USD' ? `$${usd(v)}` : `₩${num(v)}`);
  if (snap.mcqManual && snap.mcqYd < snap.mcqAutoYd) {
    out.push(`직접 넣은 MCQ ${num(snap.mcqYd)}YD가 ${num(costs?.dye?.minKg || 100)}kg 기준 ${num(snap.mcqAutoYd)}YD보다 작아요 — 그 사이 컬러는 염색 최소 청구분을 그루빅이 부담`);
  }
  if (snap.moqManual && snap.moqYd < snap.moqAutoYd) {
    out.push(`직접 넣은 MOQ ${num(snap.moqYd)}YD가 자동 ${num(snap.moqAutoYd)}YD보다 작아요 — 그 사이 수량의 편직 정액·LOSS·운임 차이를 그루빅이 부담`);
  }
  const br = smallLotBrackets(snap);
  const checkDown = (list, label) => {
    for (let i = 1; i < list.length; i++) {
      if (list[i - 1].price < list[i].price) {
        out.push(`적은 수량 구간이 더 싸요 — ${label} ${num(list[i - 1].from)}–${num(list[i - 1].to)}y ${money(list[i - 1].price)} < ${num(list[i].from)}–${num(list[i].to)}y ${money(list[i].price)}`);
      }
    }
  };
  checkDown(br.moq, 'MOQ 서차지');
  checkDown(br.mcq, 'MCQ 서차지');
  // 단가 구간 원가 (이화학 뺀 YD당) — 수량이 많은 구간이 더 비싸면
  const tiers = MOQ_QUOTE_TIERS.map(t => ({ t, cost: noChemCostYd(costs.tiers?.[t.key], snap.market) }));
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].cost > tiers[i - 1].cost + 1e-9) {
      out.push(`많은 수량 단가 원가가 더 비싸요 — ${tiers[i - 1].t.label} ${money(tiers[i - 1].cost)} < ${tiers[i].t.label} ${money(tiers[i].cost)}`);
    }
  }
  return out;
};

/**
 * 소량 견적 — 정확한 수량(컬러별 수량)의 서차지 원가 (YD당, 시장 통화)
 *  · 총수량 ≥ 원단 MOQ면 MOQ 서차지 0, 아니면 그 총수량 원가 − 1,000YD 원가 (MCQ 충족 · 이화학 뺌)
 *  · 컬러 수량 ≥ 원단 MCQ면 MCQ 서차지 0, 아니면 그 컬러 수량의 염색 최소 청구분
 *  · 단가 구간 = 총수량이 속한 구간 (2,000YD 미만 = 기본 단가 — 생지 러닝 아이템은 2,000YD 단가, MOQ 없음)
 * @param {(qty: number, opts: Object) => Object} at 수량 → 원가 엔진 결과 (견적 환율로)
 * @param {number[]} colorQtys 컬러별 수량 (YD)
 * @param {Object} snap smallLotOf 결과 (그 원단 · 그 시장)
 * @returns {{ total, tierKey, moqCost, colors: [{ qty, mcqCost }] }}
 */
export const smallLotExact = (at, colorQtys, snap) => {
  const qtys = (Array.isArray(colorQtys) ? colorQtys : []).map(q => Math.round(toNum(q))).filter(q => q > 0);
  const total = qtys.reduce((s, q) => s + q, 0);
  const tierKey = priceTierForQty(total, snap?.greigeRunning === true).key;
  if (!snap || total === 0) return { total, tierKey, moqCost: 0, colors: qtys.map(qty => ({ qty, mcqCost: 0 })) };
  const m = snap.market;
  const needMoq = total < snap.moqYd;
  const needMcq = qtys.some(q => q < snap.mcqYd);
  const base = (needMoq || needMcq) ? at(snap.baseQty, { assumeMcq: true }) : null;
  const moqCost = needMoq ? Math.max(0, noChemCostYd(at(total, { assumeMcq: true }), m) - noChemCostYd(base, m)) : 0;
  const colors = qtys.map(qty => ({
    qty,
    mcqCost: qty < snap.mcqYd ? Math.max(0, dyeCostYd(at(qty, { colorQtys: [qty] }), m) - dyeCostYd(base, m)) : 0,
  }));
  return { total, tierKey, moqCost, colors };
};
