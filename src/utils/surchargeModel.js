// GRUBIG ERP - 소량 견적 서차지 (MOQ·MCQ) — 순수 함수 (React/Firestore 의존 없음)
//
// ■ 대표님 결정 2026-12-13 (docs/costing-model.md §5-E). 원가는 늘 원가 엔진(costModel의 수량 함수) 결과로만 —
//   여기서는 엔진 결과를 빼고 나누기만 함 (원가 계산식은 여기에 없음)
// ■ 판가 = (기본 원가 + MOQ 서차지 원가 + MCQ 서차지 원가) ÷ (1 − 이익율) + [브랜드 직거래면 YD당 정액]
//   · 기본 원가: 1,000YD 원가 (컬러마다 MCQ 충족 가정) — 원단 MOQ ~ 1,999YD. 2,000·3,000·5,000YD는 그 수량 원가
//     시험성적서(이화학)는 단가에서 빼고 '컬러당 금액'으로 따로 (견적서 한 줄)
//   · MOQ 서차지 원가 (총수량 q, YD당) = q 원가 − 1,000YD 원가 (둘 다 MCQ 충족 가정 · 이화학 뺌)
//       → 작은 수량에서 YD당 더 드는 편직 정액 · 편직 LOSS · 수입 원사 운반비 · 운임
//   · MCQ 서차지 원가 (컬러 수량 c, YD당) = 염색 최소 청구로 더 내는 염가공비 ÷ c
//       = max(0, 최소 kg − 컬러 완성 kg) × 염가공료 ÷ c (엔진의 dyeBillOf — c YD 한 컬러 염가공비 − MCQ 충족 염가공비)
// ■ 원단 MOQ = 생지 로트가 차는 첫 경계: 편직 쪽(재료비 · 편직비 — 편직 정액 · 편직 LOSS · 수입 운반비)만의 서차지가
//   (이익율 20% 적용 후) 올림 단위보다 작아지는 첫 경계 (300·500·700 중, 없으면 1,000YD). 두꺼울수록 작아짐
//   → MOQ ~ 999YD 오더의 운임 차이는 그루빅이 안고 감 (MOQ 이상 수량은 서차지 0)
//   원단 MCQ = MCQ 서차지(이익율 20% 적용 후)가 올림 단위보다 작아지는 첫 경계 (150·250·400 중, 없으면 맨 끝 + 경고)
// ■ 견적서 서차지 = 구간 맨 아래 수량의 서차지 원가 ÷ (1 − 견적 이익율) → 올림 (수출 $0.05 · 내수 ₩50, 그보다 작으면 0 '–')
//   원가는 수량이 늘면 줄기만 해서(운임도 구간을 이어 붙임) 구간 맨 아래 수량이 그 구간에서 가장 비쌈
// ■ 이 파일은 costModel을 부르지 않음 (costModel.calculateCostTiers가 이 파일을 부름 — 서로 부르지 않게).
//   엔진은 at(수량, 옵션) 함수로 받음

import { applyGrossMargin, num, fmtMan, usd } from './helpers';
import { SMALL_LOT_BASE_QTY } from '../constants/costing';
import { MOQ_QUOTE_TIERS, MOQ_BASE_TIER_KEY } from '../constants/quote';

const MARKETS = ['domestic', 'export'];
const toNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// 컴퓨터 소수 오차 정리 (예: 0.05 × 37 = 1.8500000000000003 → 1.85) — 올림이 한 칸 튀지 않게
const cleanFloat = (v) => Number(Number(v).toPrecision(12));

/** MOQ·MCQ를 정할 때 쓰는 이익율 (%) — 기본 단가 구간 기본 이익율 (20%). 견적마다 이익율이 달라도 원단 MOQ·MCQ는 같게 */
export const SMALL_LOT_DECISION_RATE = MOQ_QUOTE_TIERS.find(t => t.key === MOQ_BASE_TIER_KEY)?.defaultRate ?? 20;

/** 시장 → 통화 */
export const currencyOfMarket = (market) => (market === 'export' ? 'USD' : 'KRW');

/** 서차지 금액 글자 — '$1.85' · '₩2,300' (0은 '–') */
export const formatSurcharge = (v, currency) => {
  if (!(Number(v) > 0)) return '–';
  return currency === 'USD' ? `$${usd(v)}` : `₩${num(v)}`;
};

// ── 엔진 결과 읽기 (YD당, 그 시장 통화 — 내수 원 / 수출 $) ──
const lineSum = (tc, market, group, key) => (tc?.[market]?.lines?.[group] || [])
  .filter(l => !key || l.key === key)
  .reduce((s, l) => s + toNum(l.amt), 0);
// 이화학(시험성적서) 뺀 YD당 순원가 — 소량 견적 방식은 시험성적서를 컬러당 따로 받음
export const noChemCostYd = (tc, market) => toNum(tc?.[market]?.rawCostYd) - toNum(tc?.[market]?.chemYd);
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

/** 총수량이 속한 단가 구간 — 2,000YD 미만은 기본 단가 (1,000YD 원가), 그 위는 그 수량 이하 중 가장 큰 구간 */
export const priceTierForQty = (qty) => {
  const q = toNum(qty);
  let found = MOQ_QUOTE_TIERS.find(t => t.key === MOQ_BASE_TIER_KEY) || MOQ_QUOTE_TIERS[0];
  MOQ_QUOTE_TIERS.forEach(t => { if (q >= t.qty) found = t; });
  return found;
};

/**
 * 원단 한 개의 소량 견적 원가 (내수·수출 둘 다) — costModel.calculateCostTiers가 원가 표와 같이 계산해 calc.smallLot로 넘김
 * @param {(qty: number, opts: Object) => Object} at 수량 → 원가 엔진 결과 (같은 원단 준비값으로)
 * @param {Object} settings resolveCostSettings 결과 (smallLot · 염색 최소 청구)
 * @param {Object} known 이미 계산한 'MCQ 충족' 수량 원가 { [qty]: 결과 } (원가 표 1,000·3,000·5,000YD — 다시 안 돌리게)
 * @returns {{
 *   smallLot,                                    // 쓴 설정 (경계 · 소량 최소 · 올림 단위)
 *   tiers: { '1k', '2k', '3k', '5k' },          // 단가 구간 원가 (엔진 결과 — MCQ 충족 가정)
 *   moq: [{ qty, cost: {domestic, export}, lot: {domestic, export} }],  // 경계 수량의 MOQ 서차지 원가 (YD당) — lot = 편직 쪽만 (MOQ 판단)
 *   mcq: [{ qty, cost: {domestic, export}, shortKg }],                  // 경계 수량(컬러당)의 MCQ 서차지 원가 (YD당) — shortKg = 최소 청구로 더 내는 kg
 *   dye: { fee, minKg }, chemFeePerColorKrw
 * }}
 */
export const buildSmallLotCosts = (at, settings, known = {}) => {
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
  return {
    smallLot: sl,
    tiers,
    moq,
    mcq,
    dye: { fee: toNum(base?.dye?.fee), minKg: toNum(base?.dye?.minKg) },
    chemFeePerColorKrw: toNum(base?.chem?.feePerColor),
  };
};

/**
 * 한 시장의 소량 견적 정보 — 원단 MOQ · MCQ와 경계별 서차지 원가 (견적 품목에 이 모양 그대로 저장 — 넣을 때 값 보존)
 * @param {Object} costs buildSmallLotCosts 결과 (calc.smallLot)
 * @param {'domestic'|'export'} market
 * @returns {null|{
 *   market, currency, unit, baseQty, moqYd, mcqYd, mcqCapped(가장 큰 MCQ에서도 서차지가 남음), minTotalYd, minColorYd,
 *   moq: [{ qty, cost }], mcq: [{ qty, cost }], mcqLossKrw(가장 큰 MCQ에서 컬러당 최소 청구로 더 내는 원),
 *   chemFeePerColorKrw(시험성적서 컬러당 원), warnings: string[]
 * }}
 */
export const smallLotOf = (costs, market) => {
  if (!costs) return null;
  const currency = currencyOfMarket(market);
  const sl = costs.smallLot;
  const unit = currency === 'USD' ? sl.roundUsd : sl.roundKrw;
  const isZero = (cost) => surchargePrice(cost, SMALL_LOT_DECISION_RATE, currency, unit) === 0;
  const moqHit = costs.moq.find(b => isZero(b.lot[market]));
  const mcqHit = costs.mcq.find(b => isZero(b.cost[market]));
  const lastMcq = costs.mcq[costs.mcq.length - 1] || null;
  const snap = {
    market, currency, unit,
    baseQty: SMALL_LOT_BASE_QTY,
    moqYd: moqHit ? moqHit.qty : SMALL_LOT_BASE_QTY,
    mcqYd: mcqHit ? mcqHit.qty : (lastMcq?.qty || 0),
    mcqCapped: !mcqHit && !!lastMcq,
    minTotalYd: sl.minTotalYd,
    minColorYd: sl.minColorYd,
    moq: costs.moq.map(b => ({ qty: b.qty, cost: b.cost[market] })),
    mcq: costs.mcq.map(b => ({ qty: b.qty, cost: b.cost[market] })),
    mcqLossKrw: lastMcq ? lastMcq.shortKg * costs.dye.fee : 0,
    chemFeePerColorKrw: costs.chemFeePerColorKrw,   // 시험성적서(이화학) 컬러당 원 — 견적서에 '컬러당 금액' 한 줄 (단가에서 뺌)
  };
  return { ...snap, warnings: smallLotWarnings(snap, costs) };
};

/**
 * 견적서 서차지 표 — 구간(from ~ to YD)마다 서차지 (견적 통화)
 *  · MOQ: 경계 ~ 다음 경계 − 1 (마지막은 999YD). 원단 MOQ 이상 구간은 0
 *  · MCQ: 경계 ~ 다음 경계 − 1 (마지막 경계 = 가장 큰 MCQ라 그 위 구간은 없음). 원단 MCQ 이상 구간은 0
 * @param {Object} snap smallLotOf 결과 (견적 품목에 저장된 값)
 * @param {{ rate?: number, factor?: number }} opts rate: 이익율(%) — 견적의 기본 단가 이익율, factor: M 견적서면 1.0936
 * @returns {{ moq: [{ from, to, cost, price }], mcq: [{ from, to, cost, price }] }}
 */
export const smallLotBrackets = (snap, { rate = SMALL_LOT_DECISION_RATE, factor = 1 } = {}) => {
  if (!snap) return { moq: [], mcq: [] };
  const price = (cost) => surchargePrice(cost, rate, snap.currency, snap.unit, factor);
  const moqList = snap.moq || [];
  const mcqList = snap.mcq || [];
  return {
    moq: moqList.map((b, i) => ({
      from: b.qty,
      to: (moqList[i + 1]?.qty ?? snap.baseQty) - 1,
      cost: b.cost,
      price: b.qty >= snap.moqYd ? 0 : price(b.cost),
    })),
    mcq: mcqList.slice(0, -1).map((b, i) => ({
      from: b.qty,
      to: mcqList[i + 1].qty - 1,
      cost: b.cost,
      price: b.qty >= snap.mcqYd ? 0 : price(b.cost),
    })),
  };
};

// 경고 — ① 가장 큰 MCQ(400y/컬러)에서도 염색 최소 미달 ② 적은 수량 구간이 더 쌈 (서차지 · 단가 구간)
const smallLotWarnings = (snap, costs) => {
  const out = [];
  const money = (v) => (snap.currency === 'USD' ? `$${usd(v)}` : `₩${num(v)}`);
  const lastMcq = snap.mcq[snap.mcq.length - 1];
  if (lastMcq && snap.mcqLossKrw > 0) {
    out.push(`${num(lastMcq.qty)}y/컬러에서도 염색 최소 미달 — 컬러당 약 ${fmtMan(Math.round(snap.mcqLossKrw / 1000) * 1000)}원 손실`);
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
 *  · 단가 구간 = 총수량이 속한 구간 (2,000YD 미만 = 기본 단가)
 * @param {(qty: number, opts: Object) => Object} at 수량 → 원가 엔진 결과 (견적 환율로)
 * @param {number[]} colorQtys 컬러별 수량 (YD)
 * @param {Object} snap smallLotOf 결과 (그 원단 · 그 시장)
 * @returns {{ total, tierKey, moqCost, colors: [{ qty, mcqCost }] }}
 */
export const smallLotExact = (at, colorQtys, snap) => {
  const qtys = (Array.isArray(colorQtys) ? colorQtys : []).map(q => Math.round(toNum(q))).filter(q => q > 0);
  const total = qtys.reduce((s, q) => s + q, 0);
  const tierKey = priceTierForQty(total).key;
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
