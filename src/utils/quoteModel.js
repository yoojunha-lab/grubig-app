// GRUBIG ERP - 견적 계산 (순수 함수 — React/Firestore 의존 없음)
//
// ■ 기준 견적: 품목마다 구간별 영업 기준원가(basePrice{구간})를 넣을 때의 값으로 저장
//   판매가 = 기준원가 ÷ (1 − 매출이익율%) + YD당 정액 → 통화별 반올림 (원 100원 / $ 센트)
//   · 매출이익율: 품목 값 → 견적 일괄값 → 구간 기본값 순으로 찾음 (빈 구간이 0%가 되지 않게)
//   · YD당 정액: 항상 원화로 적음 (marginAddCurrency 'KRW', 대표님 요청 2026-10-05).
//     수출 견적은 판매가를 낼 때 견적 환율로 나눠 $로 더함. 예전 수출 견적은 $로 적혀 있어
//     (marginAddCurrency 없음 + 통화 USD) 그 값 그대로 씀 → 예전 견적 판매가는 바뀌지 않음
// ■ 별도 견적: 줄마다 수량·컬러수를 넣어 원가부터 다시 계산한 기준원가(basePrice)
//   이익율을 비워 두면 수량이 속한 기준 구간의 견적 일괄값, YD당 정액은 비워 두면 0 (대표님 지정 2026-10-05)
//   · 러닝 생지 견적 (2026-10-07): 별도 견적 줄의 한 종류 — row.running = { greigeQty(생지 짠 수량), colorQtys(컬러별 수량) }
//     원사·편직은 생지 짠 수량으로 짠 원가, 염색은 컬러별 실제 수량 (실비). 판매가는 일반 줄과 같은 이익율·정액 (4-A)
// ■ 외관검사·시험성적서(이화학) 제외: 기준 견적 전체(excludeVisual/excludeChem) · 별도 견적 전체
//   (customExcludeVisual/customExcludeChem — 2026-10-05 대표님 요청으로 줄마다 → 칸 전체).
//   원가 조각(costParts: 반올림·위험마진 전 YD당 순원가와 그중 이화학·외관검사 몫)을 같이 저장해 두고,
//   버튼을 바꾸면 조각으로 기준원가를 다시 만듦 (다른 원가는 그대로)
// ■ 견적마다 구간 (대표님 결정 2026-10-21 — 800YD → 700YD): 예전 800YD 견적은 보낸 그대로 800YD로 보고·출력하고,
//   [현재 원가로 다시 계산]·시장 구분 전환·복제(다시 계산) 때 700YD로 바꿈 (1-A. getQuoteTiers · upgradeQuoteTiers)
// ■ 견적서 단위 YD / M (대표님 요청 2026-11-16 — M로 견적을 원하는 바이어): 원가 계산은 늘 YD, 바이어 견적서(PDF·엑셀)와
//   견적서 화면 표(2026-12-22)는 M로 환산해서 보여 줌 (quote.priceUnit 'M' — 견적마다 저장, 없으면 YD).
//   구간 이름은 같은 숫자에 M (300 M = 300YD 단가 환산), 수량 경계(MOQ·MCQ·서차지 구간)는 50M 단위 올림 (6절)
// ■ kg 견적서 (대표님 2026-12-28 — 고객 상담 '원단기타견적'만, quote.priceUnit 'KG'): 품목마다 기준 수량(kg) 하나 → kg당 단가 하나 (6-A절)
// ■ 단일단가 견적서 (대표님 2026-12-30 — '원단기타견적'만, quote.priceMode 'single'): 품목마다 MOQ · MCQ · 컬러 수 → 단가 하나 (6-B절)
// ■ 견적 방식 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E): quote.priceModel
//   · 'tiers' 구간 방식 (값이 없는 예전 견적): 300~5,000YD 6구간 단가 — 6구간 그대로 보고·고침
//   · 'moq'   소량 견적 방식 (새 견적은 늘 — 내수·수출 같음, 고르는 칸 없음): 단가 = 기본(원단 MOQ ~ 1,999YD — 1,000YD 원가) ·
//     2,000 · 3,000 · 5,000YD, 소량은 구간 단가 대신 MOQ·MCQ 서차지 (품목에 원단 MOQ·MCQ와 서차지 원가 smallLot 저장 —
//     utils/surchargeModel.js). 서차지 표는 [서차지 표 넣기]를 켤 때만 바이어 견적서에 (7절)
//     시험성적서: [시험성적서 제외]로 고름 (기본 포함 — 단가 구간 컬러수만큼 단가·MOQ 서차지에. 제외면 '시험성적서 비용 미포함' 한 줄 — 2026-12-13)
//   · 거래 구분 quote.salesChannel: 'brand' 브랜드 직거래(기본 — YD당 정액 더함) / 'wholesale' 도매상(정액 없음) — 두 방식 모두
//   · 소량 견적 (별도 견적 줄의 한 종류 — row.smallOrder): 원단 하나 · 컬러별 수량 → 컬러마다 단가 + MOQ·MCQ 서차지 (7-A절)
//   · 생지 러닝 아이템 (2026-12-13 7차 — item.greigeRunning): MOQ 없음 · 기본 단가 칸 = 2,000YD 단가 (견적서는 두 칸 합침) ·
//     1,000YD 이하 오더는 시험성적서 비용 별도 (7-B절)

import { smartRound, roundUsd, applyGrossMargin, num, usd, getQuoteValidUntil } from './helpers';
import { normalizeColorQtys } from './costModel';
import { smallLotBrackets, surchargePrice, surchargeRiskFactor, priceTierForQty } from './surchargeModel';
import {
  QUOTE_TIERS, QUOTE_TIER_KEYS, LEGACY_TIER_KEYS, RETIRED_QUOTE_TIERS, DEFAULT_SHOWN_TIERS,
  MOQ_EXTRA_TIERS, MOQ_QUOTE_TIERS, MOQ_BASE_TIER_KEY, DEFAULT_MOQ_SHOWN_TIERS, PRICE_MODE_SINGLE, PRICE_MODEL_MOQ, PRICE_MODEL_TIERS,
  SALES_CHANNEL_WHOLESALE, GREIGE_RUNNING_START_TIER_KEY, GREIGE_RUNNING_START_QTY, GREIGE_RUNNING_TEST_SEPARATE_MAX,
  MARGIN_CHECK_MIN, MARGIN_CHECK_MAX,
} from '../constants/quote';

const isBlank = (v) => v === undefined || v === null || v === '';
const clampRate = (n) => Math.min(99, Math.max(0, Number(n) || 0));
const safeRate = (rate) => (Number(rate) > 0 ? Number(rate) : 1450);
const hasOwn = (obj, key) => !!obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);

/**
 * 지금 구간 + 소량 견적 방식 구간 + 예전 구간 (수량 순 — 300·500·700·800·1,000·2,000·3,000·5,000YD)
 *  예전 견적을 읽을 때도 구간 이름·기본값을 찾고, 저장된 예상가(개발 의뢰 snapshot)를 저장 때 구간 그대로 보여 줄 때 씀
 */
export const ALL_QUOTE_TIERS = [...QUOTE_TIERS, ...MOQ_EXTRA_TIERS, ...RETIRED_QUOTE_TIERS].sort((a, b) => a.qty - b.qty);
/** 지금 구간 + 예전 구간 키 — 품목에 남아 있는 구간 값을 빠짐없이 다룰 때 (원가 조각·통화 환산) */
export const ALL_QUOTE_TIER_KEYS = ALL_QUOTE_TIERS.map(t => t.key);

export const findQuoteTier = (key) => ALL_QUOTE_TIERS.find(t => t.key === key);

/** 견적 방식 — 'moq' 소량 견적 방식 / 'tiers' 구간 방식 (값이 없는 예전 견적) */
export const quotePriceModel = (quote) => (quote?.priceModel === PRICE_MODEL_MOQ ? PRICE_MODEL_MOQ : PRICE_MODEL_TIERS);
/** 소량 견적 방식(MOQ·MCQ 서차지) 견적인지 */
export const isMoqQuote = (quote) => quotePriceModel(quote) === PRICE_MODEL_MOQ;
/** 도매상 견적인지 (YD당 정액 없음 — 값이 없으면 브랜드 직거래) */
export const isWholesaleQuote = (quote) => quote?.salesChannel === SALES_CHANNEL_WHOLESALE;

// ----------------------------------------------------------------------
// 1. 기본값 · 정규화
// ----------------------------------------------------------------------

/** 구간 기본 매출이익율(%) */
export const defaultTierRate = (key) => findQuoteTier(key)?.defaultRate ?? 0;

/** 원 ↔ $ 환산 (원 → $ 센트, $ → 원 1원 단위) */
export const convertAmount = (value, toUsd, rate) => {
  const v = Number(value) || 0;
  const r = safeRate(rate);
  return toUsd ? roundUsd(v / r) : Math.round(v * r);
};

/** 구간 기본 YD당 정액 — 견적 통화로 (수출은 원화 기본값을 견적 환율로 환산) */
const defaultTierAdd = (key, currency, rate) => {
  const krw = findQuoteTier(key)?.defaultAddKrw || 0;
  return currency === 'USD' ? convertAmount(krw, true, rate) : krw;
};

/** 구간별 기본 매출이익율 { 구간: % } — keys: 그 견적의 구간 (기본: 지금 구간) */
export const makeDefaultTierRates = (keys = QUOTE_TIER_KEYS) => Object.fromEntries(keys.map(k => [k, defaultTierRate(k)]));
/** 구간별 기본 YD당 정액 { 구간: 금액 } — keys: 그 견적의 구간 (기본: 지금 구간) */
export const makeDefaultTierAdds = (currency = 'KRW', rate, keys = QUOTE_TIER_KEYS) =>
  Object.fromEntries(keys.map(k => [k, defaultTierAdd(k, currency, rate)]));

// 구간별 값 하나 꺼내기: 객체면 그 구간 값, 숫자(아주 예전 단일값)면 예전 3구간(1k/3k/5k)에만 적용
const pickTierValue = (val, key) => {
  if (val && typeof val === 'object') return val[key];
  return LEGACY_TIER_KEYS.includes(key) ? val : undefined;
};

/** 매출이익율 { 구간: % } 정규화 (0~99). 빈 구간은 fallback(key) — 기본: 구간 기본값. keys: 그 견적의 구간 (기본: 지금 구간) */
export const toQuoteTierRate = (val, fallback = defaultTierRate, keys = QUOTE_TIER_KEYS) =>
  Object.fromEntries(keys.map(k => {
    const v = pickTierValue(val, k);
    return [k, clampRate(isBlank(v) ? fallback(k) : v)];
  }));

/** YD당 정액 { 구간: 금액 } 정규화. 빈 구간은 fallback(key). keys: 그 견적의 구간 (기본: 지금 구간) */
const toQuoteTierAdd = (val, fallback, keys = QUOTE_TIER_KEYS) =>
  Object.fromEntries(keys.map(k => {
    const v = pickTierValue(val, k);
    return [k, Math.max(0, Number(isBlank(v) ? fallback(k) : v) || 0)];
  }));

/**
 * 예전 구간 키를 그 자리의 지금 구간 키로 옮김 (예: { '800': 22 } → { '700': 22 }) — 지금 구간 값이 이미 있으면 그 값 그대로.
 * 견적을 지금 구간으로 바꿀 때(upgradeQuoteTiers) 씀 (예전엔 개발 의뢰 원가 견적 이어받기에도 — 2026-11-29 원가 견적을 없앰)
 */
export const moveRetiredTierKeys = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  const next = { ...obj };
  RETIRED_QUOTE_TIERS.forEach(r => {
    if (!hasOwn(next, r.key)) return;
    if (isBlank(next[r.replacedBy])) next[r.replacedBy] = next[r.key];
    delete next[r.key];
  });
  return next;
};

/** 구간 기본값 요약 (확인 창 문구용) — 예: '300·500YD 25% · 2,000원 / 700YD 23% · 1,500원 / …'. tiers: 그 견적의 구간 */
export const describeTierDefaults = (tiers = QUOTE_TIERS) => {
  const groups = [];
  tiers.forEach(t => {
    const last = groups[groups.length - 1];
    const label = t.label.replace(' YD', '');
    if (last && last.rate === t.defaultRate && last.add === t.defaultAddKrw) last.labels.push(label);
    else groups.push({ labels: [label], rate: t.defaultRate, add: t.defaultAddKrw });
  });
  return groups.map(g => `${g.labels.join('·')}YD ${g.rate}% · ${num(g.add)}원`).join(' / ');
};

/** YD당 정액을 적어 둔 통화 — 'KRW'(2026-10-05부터 항상 원화) / 'USD'(예전 수출 견적: $로 적혀 있음) */
export const getMarginAddCurrency = (quote) =>
  quote?.marginAddCurrency || (quote?.currency === 'USD' ? 'USD' : 'KRW');

/**
 * 적어 둔 YD당 정액 → 견적 통화 금액 (반올림 전). 원화로 적은 정액을 수출 견적에서는 견적 환율로 나눔.
 * (예전 수출 견적의 $ 정액은 그대로)
 */
export const toQuoteCurrencyAdd = (value, quote) => {
  const v = Math.max(0, Number(value) || 0);
  const basis = getMarginAddCurrency(quote);
  const isUsdQuote = quote?.currency === 'USD';
  if (isUsdQuote && basis === 'KRW') return v / safeRate(quote?.exchangeRate);
  if (!isUsdQuote && basis === 'USD') return v * safeRate(quote?.exchangeRate); // 안전장치 (내수로 바꿀 때 원화로 바꿔 두므로 보통 없음)
  return v;
};

/**
 * 견적의 시장 — 'export'(수출, $) / 'domestic'(내수, ₩). 시장 구분이 없는 아주 예전 견적은 통화로 판단.
 * 견적 환율의 기준(내수 환율 / 수출 환율)을 고를 때 씀 (2026-10-07)
 */
export const quoteMarket = (quote) => {
  if (quote?.marketType === 'export' || quote?.marketType === 'domestic') return quote.marketType;
  return quote?.currency === 'USD' ? 'export' : 'domestic';
};

/** 견적이 지금 마진 방식(매출이익율·YD당 정액)인지 — 아니면 아주 옛날 extraMargin(마크업) 견적 */
export const isNewMarginModel = (quote) =>
  quote?.bulkMarginRate !== undefined ||
  quote?.marginAdd !== undefined ||
  (quote?.items || []).some(it => it && it.marginRate !== undefined);

/** 아주 옛날(추가 마크업) 견적 — 품목은 있는데 지금 마진 방식 값이 없음. 보낸 단가 그대로 두려고 고치기 · 다시 계산을 막음 (견적서 화면 · useQuotation 공용) */
export const isLegacyQuote = (quote) => (quote?.items || []).length > 0 && !isNewMarginModel(quote);

// ----------------------------------------------------------------------
// 1-A. 견적마다 구간 — 예전 800YD 견적 보존 (대표님 결정 2026-10-21)
//  · 800YD → 700YD로 바뀜. 예전 견적(800YD 값이 있고 700YD 값은 없는 견적)은 바이어에게 보낸 그대로
//    800YD로 보고·출력 (견적 목록·PDF·엑셀·수정 화면). 별도 견적 이익율 빈칸 규칙도 그 견적의 구간으로
//  · [현재 원가로 다시 계산]·시장 구분 전환·복제(다시 계산) 때 upgradeQuoteTiers로 700YD로 바꿈
//  · 판단은 견적 쪽 값(견적서 표시·구간 이익율·YD당 정액)으로 — 새 견적·바꾼 견적에는 늘 700YD 값이 있음
// ----------------------------------------------------------------------

/** 견적에 그 구간 값이 있는지 (견적서 표시 체크 · 구간 이익율 · YD당 정액) */
const quoteHasTier = (quote, key) =>
  (Array.isArray(quote?.shownTiers) && quote.shownTiers.includes(key))
  || hasOwn(quote?.bulkMarginRate, key)
  || hasOwn(quote?.marginAdd, key);

/** 이 견적이 아직 쓰는 예전 구간 (예: 800YD로 만든 견적이면 [800YD]) — 바꿀 구간(700YD) 값이 이미 있으면 안 씀. 소량 견적 방식은 없음 */
export const getRetiredTiersInUse = (quote) => (isMoqQuote(quote) ? [] :
  RETIRED_QUOTE_TIERS.filter(r => quoteHasTier(quote, r.key) && !quoteHasTier(quote, r.replacedBy)));

/** 예전 구간(800YD)으로 만든 견적인지 */
export const usesRetiredTiers = (quote) => getRetiredTiersInUse(quote).length > 0;

/** 이 견적의 구간 (수량 순) — 지금 구간, 예전 견적은 그 자리에 예전 구간 (700YD 자리에 800YD). 소량 견적 방식은 기본·2,000·3,000·5,000YD */
export const getQuoteTiers = (quote) => {
  if (isMoqQuote(quote)) return MOQ_QUOTE_TIERS;
  const retired = getRetiredTiersInUse(quote);
  if (retired.length === 0) return QUOTE_TIERS;
  return QUOTE_TIERS.map(t => retired.find(r => r.replacedBy === t.key) || t);
};

/** 이 견적의 구간 키 */
export const getQuoteTierKeys = (quote) => getQuoteTiers(quote).map(t => t.key);

/**
 * 예전 구간(800YD) 견적 → 지금 구간(700YD) — [현재 원가로 다시 계산]·시장 구분 전환·복제(다시 계산) 때, 다시 계산하기 전에
 *  · 견적서 표시·구간 이익율·YD당 정액·품목별 이익율: 예전 구간 값을 그 자리의 지금 구간으로 옮김 (예전 구간 키는 뺌)
 *  · 품목 기준원가는 옮기지 않음 (수량이 달라 원가가 다름) — 부르는 쪽이 지금 원가로 다시 계산.
 *    원단이 삭제돼 다시 계산할 수 없는 품목은 지금 구간 단가가 없어 '—' (다시 계산 필요 표시)
 *  예전 구간을 안 쓰는 견적은 그대로 돌려줌
 */
export const upgradeQuoteTiers = (quote) => {
  const retired = getRetiredTiersInUse(quote);
  if (retired.length === 0) return quote;
  const swapKey = (k) => retired.find(r => r.key === k)?.replacedBy || k;
  return {
    ...quote,
    bulkMarginRate: moveRetiredTierKeys(quote.bulkMarginRate),
    marginAdd: moveRetiredTierKeys(quote.marginAdd),
    ...(Array.isArray(quote.shownTiers) ? { shownTiers: [...new Set(quote.shownTiers.map(swapKey))] } : {}),
    items: (quote.items || []).map(it => ({ ...it, marginRate: moveRetiredTierKeys(it.marginRate) })),
  };
};

/** 바꿀 예전 구간 안내 문구 — 예: '800YD → 700YD' (예전 구간을 안 쓰는 견적은 '') */
export const describeTierUpgrade = (quote) => getRetiredTiersInUse(quote)
  .map(r => `${r.label.replace(' YD', 'YD')} → ${(findQuoteTier(r.replacedBy)?.label || r.replacedBy).replace(' YD', 'YD')}`)
  .join(', ');

/**
 * 예전 구간 견적을 지금 구간으로 바꾸면 이익율이 달라지는 별도 견적 줄 (확인 창·안내 띠에서 알려 주려고)
 *  이익율을 비워 둔 줄은 수량이 속한 구간의 이익율을 따름 → 구간이 바뀌면 따르는 구간이 달라질 수 있음
 *  (예: 750YD — 500YD 구간 25% → 700YD 구간 23%. 800~999YD 줄은 800 이익율이 700으로 옮겨 가서 그대로)
 * @returns {{ qty: number, from: number, to: number }[]} 이익율이 달라지는 줄 (예전 구간 견적이 아니면 [])
 */
export const customRateChangesOnUpgrade = (quote) => {
  if (!usesRetiredTiers(quote)) return [];
  return customRateChangesBetween(quote, upgradeQuoteTiers(quote));
};

/**
 * 견적이 바뀌면(구간·견적 방식) 이익율이 달라지는 별도 견적 줄 — 이익율을 비워 둔 줄만 (소량 견적 줄은 빼고)
 *  예: 6구간 → 소량 견적 방식이면 500YD 줄 25% → 기본 단가 20% (복제(다시 계산) 확인 창 — 2026-12-13 검토)
 */
export const customRateChangesBetween = (from, to) => (from?.customItems || [])
  .filter(r => r && isBlank(r.marginRate) && !isSmallLotRow(r))
  .map(r => ({ qty: Number(r.qty) || 0, from: getCustomRowRate(r, from), to: getCustomRowRate(r, to) }))
  .filter(c => c.from !== c.to);

/**
 * 위 줄들을 안내 한 줄로 — 예: '별도 견적 2줄은 이익율을 비워 둬서 새 구간 이익율을 따라요: 750YD 25% → 23%, 720YD 25% → 23%' ('' = 없음)
 *  next: 바꾼 뒤 견적 (없으면 예전 800YD → 700YD 구간 바꾸기)
 */
export const describeCustomRateChanges = (quote, next = null) => {
  const changes = next ? customRateChangesBetween(quote, next) : customRateChangesOnUpgrade(quote);
  if (changes.length === 0) return '';
  const examples = changes.slice(0, 3).map(c => `${num(c.qty)}YD ${c.from}% → ${c.to}%`).join(', ');
  return `별도 견적 ${changes.length}줄은 이익율을 비워 둬서 새 구간 이익율을 따라요: ${examples}${changes.length > 3 ? ' …' : ''}`;
};

/** 바이어 견적서에 보여줄 구간 (그 견적의 구간 순서). 저장값이 없으면 예전 견적 = 1,000/3,000/5,000 */
export const getShownTiers = (quote) => {
  const saved = Array.isArray(quote?.shownTiers) && quote.shownTiers.length ? quote.shownTiers : LEGACY_TIER_KEYS;
  const tiers = getQuoteTiers(quote);
  const shown = tiers.filter(t => saved.includes(t.key));
  // 안전장치: 표시 구간이 하나도 안 남으면(구간이 바뀐 뒤 남은 옛 키뿐) 예전 3구간 (소량 견적 방식은 단가 구간 넷 다) — 견적서에 단가 칸이 없어지지 않게
  if (shown.length) return shown;
  return isMoqQuote(quote) ? tiers : tiers.filter(t => LEGACY_TIER_KEYS.includes(t.key));
};

/**
 * 빈 2,000YD는 3,000YD 값을 따라감 (견적서 방식 바꾸기 — 2026-12-13)
 *  2,000YD는 소량 견적 방식에서 새로 생긴 구간이라 예전 값에는 없음 → 기본값(20%·₩900)이 들어가면 1,000·3,000YD 사이에서
 *  판가가 뒤집힘(3,000YD가 15%·₩300이면 2,000YD가 더 비쌈). 새 견적은 2,000YD 기본값을 미리 넣어 둬서 해당 없음
 * @param {*} raw 저장된 값 (구간 객체 · 아주 예전 단일 숫자 · 없음)
 * @param {Object} filled 다른 구간을 채운 객체 (3,000YD 값이 들어 있음)
 */
const twoKFollowsThreeK = (raw, filled) => {
  const src = raw && typeof raw === 'object' ? raw : null;
  if (src && !isBlank(src['2k'])) return filled;
  return filled?.['3k'] === undefined ? filled : { ...filled, '2k': filled['3k'] };
};

/**
 * 견적 방식 바꾸기 — 구간 방식 → 소량 견적 방식 (새 견적 · 복제(다시 계산) 때, 다시 계산하기 전에. 시장 구분 전환은 같은 방식 그대로)
 *  ([견적 방식] 고르는 칸은 2026-12-13 2차에 없앰 — 예전 6구간 견적은 6구간 그대로)
 *  · 견적서 표시: 그 방식의 기본 (구간 방식 500·700·1,000·3,000YD / 소량 견적 방식 넷 다)
 *  · 구간 이익율·YD당 정액·품목별 이익율: 새 방식 구간에 값이 없으면 기본값 (있던 값은 그대로 — 되돌리면 다시 씀)
 *  · 품목 기준원가는 부르는 쪽이 새 방식으로 다시 계산 (시험성적서는 포함/제외대로 · 원단 MOQ·MCQ를 같이 저장)
 */
export const withPriceModel = (quote, model) => {
  const priceModel = model === PRICE_MODEL_MOQ ? PRICE_MODEL_MOQ : PRICE_MODEL_TIERS;
  // 같은 방식이면 그대로 (값이 없는 예전 견적은 방식 이름만 적어 둠 — 견적서 표시·이익율은 건드리지 않음)
  if (quotePriceModel(quote) === priceModel) return quote?.priceModel === priceModel ? quote : { ...quote, priceModel };
  const next = { ...quote, priceModel };
  const keys = getQuoteTierKeys(next);
  const addBasis = getMarginAddCurrency(quote);
  // 빈 구간은 기본값 — 단 빈 2,000YD는 3,000YD 값을 따라감 (twoKFollowsThreeK)
  const fill = (obj, def) => {
    const o = obj && typeof obj === 'object' ? obj : {};
    const filled = { ...o, ...Object.fromEntries(keys.filter(k => isBlank(o[k])).map(k => [k, def(k)])) };
    return keys.includes('2k') ? twoKFollowsThreeK(obj, filled) : filled;
  };
  const bulk = fill(quote?.bulkMarginRate, defaultTierRate);
  return {
    ...next,
    bulkMarginRate: bulk,
    marginAdd: fill(quote?.marginAdd, (k) => defaultTierAdd(k, addBasis, quote?.exchangeRate)),
    shownTiers: priceModel === PRICE_MODEL_MOQ ? [...DEFAULT_MOQ_SHOWN_TIERS] : [...DEFAULT_SHOWN_TIERS],
    items: (quote?.items || []).map(it => ({ ...it, marginRate: fill(it.marginRate, (k) => bulk[k]) })),
  };
};

/**
 * 견적을 작성 화면으로 불러올 때 정규화 (작성·수정·복제).
 *  - 구간별 이익율·정액을 그 견적의 6구간 객체로 (빈 구간은 기본값 → 예전 견적에 새 구간을 켜도 이익율 0% 안 됨)
 *    예전 800YD 견적은 800YD 그대로 (보낸 그대로 보존 — 다시 계산할 때 700YD로)
 *  - 표시 구간·외관검사/시험성적서 빼기·별도 견적 기본값
 *  - 아주 옛날 extraMargin 견적은 가격 보존을 위해 마진은 손대지 않음
 */
export const normalizeQuote = (quote) => {
  if (!quote) return quote;
  const base = { ...quote, customItems: Array.isArray(quote.customItems) ? quote.customItems : [] };
  if (!isNewMarginModel(quote)) return base;
  const keys = getQuoteTierKeys(quote);
  const addBasis = getMarginAddCurrency(quote);
  const bulk = toQuoteTierRate(quote.bulkMarginRate, defaultTierRate, keys);
  return {
    ...base,
    bulkMarginRate: bulk,
    marginAddCurrency: addBasis,
    marginAdd: toQuoteTierAdd(quote.marginAdd, (k) => (LEGACY_TIER_KEYS.includes(k) ? 0 : defaultTierAdd(k, addBasis, quote.exchangeRate)), keys),
    shownTiers: getShownTiers(quote).map(t => t.key),
    excludeVisual: quote.excludeVisual === true,
    excludeChem: quote.excludeChem === true,
    customExcludeVisual: quote.customExcludeVisual === true,
    customExcludeChem: quote.customExcludeChem === true,
    items: (quote.items || []).map(it => ({ ...it, marginRate: toQuoteTierRate(it.marginRate, (k) => bulk[k], keys) })),
  };
};

/** 견적 YD당 정액(그 견적의 모든 구간)을 통화가 바뀔 때 견적 환율로 환산. keys: 그 견적의 구간 (기본: 지금 구간) */
export const convertMarginAdd = (marginAdd, toUsd, rate, keys = QUOTE_TIER_KEYS) =>
  Object.fromEntries(keys.map(k => [k, convertAmount(marginAdd?.[k], toUsd, rate)]));

/** 기준원가 환산 (원가 조각이 없는 품목·줄) — 원 → $ 센트, $ → 원 100원 단위 */
export const convertBasePrice = (value, toUsd, rate) => {
  const v = Number(value) || 0;
  const r = safeRate(rate);
  return toUsd ? smartRound(v / r, 'USD') : smartRound(v * r, 'KRW');
};

/** 원가 조각 환산 (원가 조각은 반올림 전 값이라 그대로 나누기/곱하기) */
export const convertCostParts = (parts, toUsd, rate) => {
  if (!parts) return parts;
  const r = safeRate(rate);
  const f = (v) => (toUsd ? (Number(v) || 0) / r : (Number(v) || 0) * r);
  return { raw: f(parts.raw), chem: f(parts.chem), visual: f(parts.visual) };
};

// ----------------------------------------------------------------------
// 2. 기준원가 (외관검사·시험성적서 빼기)
// ----------------------------------------------------------------------

/**
 * 원가 조각 → 영업 기준원가. 빼기 없으면 원가 엔진의 finalCostYd와 같은 값.
 * @param {{raw, chem, visual}} parts 반올림·위험마진 전 YD당 순원가와 그중 이화학·외관검사 몫 (견적 통화)
 * @param {number} riskPct 위험마진(%)
 * @param {{excludeVisual, excludeChem}} exclude
 * @param {string} currency 'KRW' | 'USD'
 */
export const computeBaseFromParts = (parts, riskPct, exclude = {}, currency) => {
  if (!parts) return null;
  const raw = (Number(parts.raw) || 0)
    - (exclude.excludeVisual ? Number(parts.visual) || 0 : 0)
    - (exclude.excludeChem ? Number(parts.chem) || 0 : 0);
  return smartRound(Math.max(0, raw) * (1 + (Number(riskPct) || 0) / 100), currency);
};

/** 원가 엔진 결과(한 구간·한 시장)에서 원가 조각 꺼내기 */
export const partsFromCost = (modeResult) => ({
  raw: Number(modeResult?.rawCostYd) || 0,
  chem: Number(modeResult?.chemYd) || 0,
  visual: Number(modeResult?.visualYd) || 0,
});

// ----------------------------------------------------------------------
// 3. 기준 견적 판매가
// ----------------------------------------------------------------------

/** 품목의 구간 기준원가 — 없으면 null (예전 견적에 새로 켠 구간 등) */
export const getBasePrice = (item, tier) => {
  const v = item?.[`basePrice${tier}`] ?? item?.[`price${tier}`];
  return isBlank(v) ? null : Number(v) || 0;
};

/** 품목·구간 매출이익율 — 품목 값 → 견적 일괄값 → 구간 기본값 */
export const getItemTierRate = (item, quote, tier) => {
  const fromItem = pickTierValue(item?.marginRate, tier);
  if (!isBlank(fromItem)) return clampRate(fromItem);
  const fromQuote = pickTierValue(quote?.bulkMarginRate, tier);
  if (!isBlank(fromQuote)) return clampRate(fromQuote);
  return defaultTierRate(tier);
};

/** 견적의 구간 YD당 정액 — 적어 둔 값 그대로 (원화 / 예전 수출 견적은 $). 없으면 예전 3구간 0, 새 구간 기본값 */
export const getTierAddRaw = (quote, tier) => {
  const v = quote?.marginAdd?.[tier];
  if (!isBlank(v)) return Math.max(0, Number(v) || 0);
  return LEGACY_TIER_KEYS.includes(tier) ? 0 : defaultTierAdd(tier, getMarginAddCurrency(quote), quote?.exchangeRate);
};

/**
 * 견적 통화로 바꾼 구간 YD당 정액 (판매가 계산용) — 도매상 견적은 0 (2026-12-13)
 *  item: 품목마다 정액을 따로 적는 견적(고객 상담 원단기타견적 — item.marginAdd[구간], 2026-12-29)이면 그 값이 먼저. 영업 ▾ 견적서 품목에는 없는 칸이라 견적 정액 그대로
 */
export const getTierAdd = (quote, tier, item = null) => {
  if (isWholesaleQuote(quote)) return 0;
  const own = item?.marginAdd?.[tier];
  return toQuoteCurrencyAdd(isBlank(own) ? getTierAddRaw(quote, tier) : Math.max(0, Number(own) || 0), quote);
};

/**
 * 이 품목이 그 구간 단가를 견적서에 보이는지 — 품목마다 구간을 따로 고르는 견적(원단기타견적 — item.shownTiers, 2026-12-29)만 거름
 *  견적서 칸 자체는 견적의 shownTiers(품목들이 고른 구간을 모은 것) · 안 고른 품목은 그 칸이 '—'
 */
export const itemShowsTier = (item, tierKey) => !Array.isArray(item?.shownTiers) || item.shownTiers.includes(tierKey);

/**
 * 기준 견적 판매가 (화면·PDF·엑셀·견적 목록 공통). 기준원가가 없으면 null ('—' 표시).
 * 아주 옛날 extraMargin 견적은 예전 마크업 방식으로 숫자 보존.
 */
export const calcQuotePrice = (item, tierKey, quote, currency) => {
  // 생지 러닝 아이템은 기본 단가 칸도 2,000YD 단가 (기준원가 · 이익율 · 정액 모두 2,000YD — 7-B절)
  const tier = quotePriceTierKey(item, tierKey, quote);
  const base = getBasePrice(item, tier);
  if (base === null) return null;
  const isNewModel =
    (quote && (quote.marginAdd !== undefined || quote.bulkMarginRate !== undefined)) ||
    (item && item.marginRate !== undefined);
  if (!isNewModel) {
    const markup = 1 + (Number(quote?.extraMargin) || 0) / 100;
    return smartRound(base * markup, currency);
  }
  return smartRound(applyGrossMargin(base, getItemTierRate(item, quote, tier)) + getTierAdd(quote, tier, item), currency);
};

/** 구간 값 이어 쓰기 — 모두 같으면 하나로 ('20'), 다르면 이어서 ('30 · 25 · 20 · 20') (견적서 '단가 조건' 요약 · 고객 상담 원단기타견적 공용) */
export const tierValuesText = (map, keys, fmt = (v) => v) => {
  const list = (keys || []).map(k => Number(map?.[k]) || 0);
  return list.every(v => v === list[0]) ? `${fmt(list[0] ?? 0)}` : list.map(fmt).join(' · ');
};

/** 견적 가격 표기 (￦/$). null 이면 '—' */
export const formatQuotePrice = (price, currency) => {
  if (price === null || price === undefined) return '—';
  return currency === 'USD' ? `$${usd(price)}` : `￦${num(price)}`;
};

// ----------------------------------------------------------------------
// 4. 별도 견적
// ----------------------------------------------------------------------

/**
 * 수량이 속한 기준 구간 (그 수량 이하 중 가장 큰 구간, 300YD 미만은 300YD 구간)
 *  tiers: 그 견적의 구간 (기본: 지금 구간 — 700~999YD는 700YD 구간. 예전 800YD 견적은 700~799YD가 500YD 구간 그대로)
 */
export const tierForQty = (qty, tiers = QUOTE_TIERS) => {
  const q = Number(qty) || 0;
  let found = tiers[0];
  tiers.forEach(t => { if (q >= t.qty) found = t; });
  return found;
};

/** 별도 견적 줄 매출이익율 — 줄에 넣은 값, 비었으면 수량 구간(그 견적의 구간)의 견적 일괄값 */
export const getCustomRowRate = (row, quote) =>
  (isBlank(row?.marginRate) ? getItemTierRate(null, quote, tierForQty(row?.qty, getQuoteTiers(quote)).key) : clampRate(row.marginRate));

/** 별도 견적 줄 YD당 정액 — 적어 둔 값 (줄에 넣은 값, 비었으면 0 — 대표님 지정 2026-10-05). 원화 / 예전 수출 견적은 $ */
export const getCustomRowAddRaw = (row, _quote) =>
  (isBlank(row?.marginAdd) ? 0 : Math.max(0, Number(row.marginAdd) || 0));

/** 견적 통화로 바꾼 별도 견적 줄 YD당 정액 (판매가 계산용) — 도매상 견적은 0 (2026-12-13) */
export const getCustomRowAdd = (row, quote) => (isWholesaleQuote(quote) ? 0 : toQuoteCurrencyAdd(getCustomRowAddRaw(row, quote), quote));

/**
 * 별도 견적 판매가 (YD당). 기준원가가 없으면(수량·컬러 미입력) null
 *  소량 견적 줄은 컬러마다 단가가 달라 평균 단가 (총액 ÷ 총수량) — 견적서·화면은 컬러별 단가(smallLotRowPricing)를 씀
 */
export const calcCustomQuotePrice = (row, quote, currency) => {
  if (isSmallLotRow(row)) {
    const p = smallLotRowPricing(row, quote, currency, { meter: false });
    return p && p.totalQty > 0 ? smartRound(p.total / p.totalQty, currency) : null;
  }
  if (isBlank(row?.basePrice)) return null;
  return smartRound(applyGrossMargin(Number(row.basePrice) || 0, getCustomRowRate(row, quote)) + getCustomRowAdd(row, quote), currency);
};

/** 바이어 별도 견적서에 나갈 줄 (견적서 표시 체크된 줄) */
export const getShownCustomItems = (quote) => (quote?.customItems || []).filter(r => r && r.show !== false);

/**
 * 별도 견적 전체 — 외관검사 / 시험성적서 제외 (두 방식 모두 버튼으로 — 기본 포함, 2026-12-13 2차)
 *  제외면 별도 견적서 약관에 '외관검사 비용 미포함' · '시험성적서 비용 미포함' 한 줄 (buildQuoteTerms)
 */
export const getCustomExclude = (quote) => ({
  excludeVisual: quote?.customExcludeVisual === true,
  excludeChem: quote?.customExcludeChem === true,
});

// ----------------------------------------------------------------------
// 4-A. 러닝 생지 견적 (대표님 요청 2026-10-07)
//  미리 짜 둔 생지(러닝 생지)로 소량·여러 컬러 오더를 받을 때의 별도 견적 줄 — row.running = { greigeQty, colorQtys }
//   · greigeQty: 생지 짠 수량 (YD — 원가 표 수량과 같은 가공지 기준) → 원사·편직은 이 수량으로 짠 원가
//     (편직 정액·편직 LOSS·수입 원사 운반비 구간 모두 생지를 짤 때의 kg)
//   · colorQtys: 컬러별 수량 (YD) → 줄의 수량 = 합계, 컬러 = 칸 수. 염색 최소 청구를 컬러마다 실제 수량으로
//   · 실비(원가)만 계산하고, 판매가는 일반 별도 견적 줄과 같은 이익율·YD당 정액 (대표님 지정)
//   · 같은 원단은 별도 견적에 한 줄만 — 일반 줄을 러닝 생지 줄로 바꾸거나, [러닝 생지 해제]로 되돌림
// ----------------------------------------------------------------------

/**
 * 러닝 생지 조건 정리 — 생지 짠 수량(정수 YD)과 컬러별 수량(0보다 큰 정수 YD). 컬러별 수량이 없으면 null (= 일반 줄)
 *  colorQtysM: M 견적서에서 M로 넣은 컬러별 수량 (2026-11-16) — 견적서에 넣은 숫자 그대로 내보내려고 같이 둠.
 *   YD 칸과 하나하나 맞을 때만 남김 (M ÷ 0.9144 반올림 = 그 컬러 YD). 맞지 않으면(YD로 다시 고친 예전 값) 버림
 */
export const normalizeRunning = (running) => {
  if (!running || typeof running !== 'object') return null;
  const colorQtys = normalizeColorQtys(running.colorQtys);
  if (colorQtys.length === 0) return null;
  const base = { greigeQty: Math.max(0, Math.round(Number(running.greigeQty) || 0)), colorQtys };
  const meters = normalizeColorQtys(running.colorQtysM);
  const matches = meters.length === colorQtys.length && meters.every((m, i) => meterToYd(m) === colorQtys[i]);
  return matches ? { ...base, colorQtysM: meters } : base;
};

/** 러닝 생지 줄인지 */
export const isRunningRow = (row) => normalizeRunning(row?.running) !== null;

/** 컬러별 수량 합계 (YD) */
export const sumColorQtys = (colorQtys) => normalizeColorQtys(colorQtys).reduce((sum, q) => sum + q, 0);

/** 별도 견적 줄 → 원가 엔진 옵션. 러닝 생지 줄은 생지 짠 수량·컬러별 수량, 일반 줄은 컬러수 (고르게 나눈다고 봄) */
export const customRowCostOpts = (row) => {
  const running = normalizeRunning(row?.running);
  return running
    ? { greigeQty: running.greigeQty, colorQtys: running.colorQtys }
    : { colors: Math.round(Number(row?.colors) || 0) };
};

/**
 * 컬러별 수량 글자 — '250/182/242' (러닝 생지 줄이 아니면 '') — 별도 견적서·견적 목록 표시
 *  wrap: true면 '/' 뒤에서 줄이 바뀔 수 있게 (보이지 않는 줄바꿈 자리) — 좁은 칸(PDF 수량 칸 등)에서 컬러가 많아도 옆 칸으로 넘치지 않게.
 *        엑셀처럼 글자를 그대로 쓰는 곳은 false
 *  quote: 주면 그 견적서 단위로 (M 견적서는 컬러별 M — 합계가 수량 칸의 M와 맞게 나눔, 6절 splitToUnit). 안 주면 YD 그대로
 */
export const formatColorSplit = (row, { wrap = false, quote = null } = {}) => {
  const split = rowColorSplit(row);
  return split ? (quote ? rowUnitSplit(row, quote) : split.colorQtys).map(q => num(q)).join(wrap ? '/\u200B' : '/') : '';
};

/** 컬러별 수량이 적힌 줄의 조건 — 러닝 생지(row.running) 또는 소량 견적(row.smallOrder). 둘 다 아니면 null */
export const rowColorSplit = (row) => normalizeRunning(row?.running) || normalizeSmallOrder(row?.smallOrder);

/**
 * 러닝 생지 조건 확인 — 막는 사유 문구 (없으면 null)
 *  컬러별 수량 없음 / 생지 짠 수량 없음 / 생지 짠 수량이 오더 수량(컬러별 합계)보다 적음
 */
export const validateRunning = (running) => {
  const r = normalizeRunning(running);
  if (!r) return '컬러별 수량을 넣어 주세요.';
  if (!(r.greigeQty > 0)) return '생지 짠 수량을 넣어 주세요.';
  const total = sumColorQtys(r.colorQtys);
  if (r.greigeQty < total) return `생지 짠 수량(${num(r.greigeQty)}YD)이 오더 수량(${num(total)}YD)보다 적어요.`;
  return null;
};

/**
 * 매출이익율이 이상하게 낮거나(10% 미만) 높은(60% 초과) 칸 — 견적서를 만들기 전에 물어볼 글자 목록 (2026-12-29)
 *  entries: [{ label: 'GB-2401 1,000 YD', rate }] — 판매가를 낼 때 실제로 쓰는 이익율 (직접 넣은 값 · 비우면 따라가는 값)
 *  정액(YD당)은 안 봄 — 화면에 보이는 '이익율 %' 그대로 판단
 */
const marginWarnings = (entries, listOf) => {
  const show = (list) => listOf([...new Set(list.map(e => `${e.label} ${e.rate}%`))], 6);
  const low = entries.filter(e => e.rate < MARGIN_CHECK_MIN);
  const high = entries.filter(e => e.rate > MARGIN_CHECK_MAX);
  return [
    low.length ? `매출이익율이 ${MARGIN_CHECK_MIN}%보다 낮아요: ${show(low)}` : '',
    high.length ? `매출이익율이 ${MARGIN_CHECK_MAX}%보다 높아요: ${show(high)}` : '',
  ].filter(Boolean);
};

/**
 * 기준 견적 품목에 쓰는 이익율 — 보이는 구간마다 + 서차지 표를 넣으면 서차지가 쓰는 기본 단가 이익율
 *  생지 러닝 아이템의 기본 단가 칸은 2,000YD 이익율로 팔고 서차지만 기본 단가 이익율 → '서차지'로 따로 봄 (디버깅 2026-12-30)
 */
const itemMargins = (item, quote, shownTiers) => {
  const article = String(item?.article || '');
  const cells = shownTiers.filter(t => itemShowsTier(item, t.key)).map(t => {
    const priced = quotePriceTierKey(item, t.key, quote);
    const name = isMoqQuote(quote) && priced === MOQ_BASE_TIER_KEY ? '기본 단가' : findQuoteTier(priced)?.label || t.label;
    return { tier: priced, label: `${article} ${name}`, rate: getItemTierRate(item, quote, priced) };
  });
  if (hasSurchargeTable(quote) && !cells.some(c => c.tier === MOQ_BASE_TIER_KEY)) {
    cells.push({ tier: MOQ_BASE_TIER_KEY, label: `${article} 서차지`, rate: getItemTierRate(item, quote, MOQ_BASE_TIER_KEY) });
  }
  // 모두 같은 이익율이면 품목마다 한 번만 ('GB-2401 5%')
  return cells.length > 1 && cells.every(c => c.rate === cells[0].rate) ? [{ label: article, rate: cells[0].rate }] : cells;
};

/** 별도 견적 줄에 쓰는 이익율 — 소량 견적 줄은 단가 이익율 + 서차지 이익율(다를 때). 수량은 견적서 단위(YD · M)로 */
const customRowMargins = (row, quote) => {
  const label = `${row.article || ''} ${num(rowUnitQty(row, quote))}${quoteUnit(quote)}`;
  if (!isSmallLotRow(row)) return [{ label, rate: getCustomRowRate(row, quote) }];
  if (!isBlank(row.marginRate)) return [{ label, rate: clampRate(row.marginRate) }];
  const rate = getItemTierRate(null, quote, row.smallCalc?.tierKey || MOQ_BASE_TIER_KEY);
  const surRate = getItemTierRate(null, quote, MOQ_BASE_TIER_KEY);
  return [{ label, rate }, ...(surRate !== rate ? [{ label: `${label} 서차지`, rate: surRate }] : [])];
};

/**
 * 바이어 견적서(PDF·엑셀)로 내보내기 전에 확인
 *  - errors: 하나라도 있으면 내보내지 않음 (바이어 이름 없음, 단가 '—' 칸, 수량·컬러 빈 별도 견적 줄 등)
 *  - warnings: 확인 창을 띄우고 진행 ('원가 확인 필요' 품목 · 매출이익율 10% 미만 · 60% 초과 등)
 * @param {'standard'|'special'} kind
 */
export const validateQuoteForExport = (quote, kind = 'standard') => {
  const errors = [];
  const warnings = [];
  if (!String(quote?.buyerName || '').trim()) errors.push('바이어 이름을 넣어 주세요.');
  const listOf = (arr, max = 8) => `${arr.slice(0, max).join(', ')}${arr.length > max ? ` 외 ${arr.length - max}개` : ''}`;
  if (kind === 'special') {
    const rows = getShownCustomItems(quote);
    if (rows.length === 0) errors.push("별도 견적서에 넣을 줄이 없어요. (별도 견적의 '견적서' 체크 확인)");
    const bad = rows.filter(r => isBlank(r.basePrice) || !(Number(r.qty) > 0) || !(Number(r.colors) > 0));
    if (bad.length) errors.push(`수량·컬러가 비어 있거나 원가가 없는 줄이 있어요: ${listOf(bad.map(r => r.article))}`);
    const warned = rows.filter(r => (r.costWarnings || []).length > 0);
    if (warned.length) warnings.push(`'원가 확인 필요' 줄 ${warned.length}개: ${listOf(warned.map(r => r.article))}`);
    // 소량 견적 줄 — 서차지 계산이 없으면 막고, 소량 최소(원단당 · 컬러당) 미달은 확인만 (대표님 결정 — 막지 않음)
    const small = rows.filter(isSmallLotRow);
    const noCalc = small.filter(r => !r.smallCalc || !r.smallLot);
    if (noCalc.length) errors.push(`소량 견적 서차지가 계산되지 않은 줄이 있어요: ${listOf(noCalc.map(r => r.article))}\n→ [현재 원가로 다시 계산]을 누르거나 소량 견적 창에서 다시 저장하세요.`);
    const under = small.map(r => ({ r, msg: smallLotMinWarning(r, quote) })).filter(x => x.msg);
    if (under.length) warnings.push(`소량 최소 미달 ${under.length}줄: ${listOf(under.map(x => `${x.r.article} (${x.msg})`), 4)}`);
    warnings.push(...marginWarnings(rows.flatMap(r => customRowMargins(r, quote)), listOf));
    return { errors, warnings };
  }
  const items = quote?.items || [];
  // kg 견적서 (6-A절) · 단일단가 견적서 (6-B절) — 품목마다 단가 하나라 구간 단가 · 서차지 확인은 없음
  const isKg = isKgQuote(quote);
  if (isKg || isSinglePriceQuote(quote)) {
    if (items.length === 0) errors.push('견적에 품목이 없어요.');
    const cur = quote?.currency === 'USD' ? 'USD' : 'KRW';
    const noPrice = items.filter(it => (isKg ? calcKgPrice : calcSinglePrice)(it, quote, cur) === null);
    if (noPrice.length) {
      errors.push(isKg ? `기준 수량(kg)이 비어 있거나 원가가 없는 품목이 있어요: ${listOf(noPrice.map(it => it.article))}`
        : `단일단가가 없는 품목이 있어요: ${listOf(noPrice.map(it => it.article))}\n→ [현재 원가로 다시 계산]을 누르거나, [고치기]에서 MOQ · MCQ · 컬러 수를 확인하세요.`);
    }
    const warnedOne = items.filter(it => (it.costWarnings || []).length > 0);
    if (warnedOne.length) warnings.push(`'원가 확인 필요' 품목 ${warnedOne.length}개: ${listOf(warnedOne.map(it => it.article))}`);
    if (!isKg) {
      const under = items.map(it => ({ it, msg: singleMinWarning(it, quote) })).filter(x => x.msg);
      if (under.length) warnings.push(`소량 최소 미달 ${under.length}개: ${listOf(under.map(x => `${x.it.article} (${x.msg})`), 4)}`);
    }
    warnings.push(...marginWarnings(items.map(it => ({ label: String(it.article || ''), rate: (isKg ? getKgRate : getSingleRate)(it, quote) })), listOf));
    return { errors, warnings };
  }
  if (items.length === 0) errors.push('기준 견적에 품목이 없어요.');
  const tiers = getShownTiers(quote);
  const missing = [];
  items.forEach(it => tiers.filter(t => itemShowsTier(it, t.key)).forEach(t => { if (getBasePrice(it, t.key) === null) missing.push(`${it.article} ${tierScreenName(t, quote)}`); }));
  if (missing.length) {
    errors.push(`단가가 없는 칸이 있어요 (예전에 넣은 품목): ${listOf(missing, 6)}\n→ [현재 원가로 다시 계산]을 누르거나, 그 구간의 '견적서 표시'를 끄세요.\n   (원단이 삭제된 품목은 다시 계산해도 채워지지 않아요 — 그 품목을 빼거나 구간 표시를 끄세요)`);
  }
  // 소량 견적 방식: 원단 MOQ·MCQ(서차지 원가)가 없는 품목 (원단이 삭제된 품목 등) — 서차지 표를 넣을 때는 막고, 아니면 확인만
  if (isMoqQuote(quote)) {
    const noLot = items.filter(it => !it.smallLot);
    if (noLot.length && quote.showSurchargeTable === true) {
      errors.push(`원단 MOQ·MCQ(서차지)가 없는 품목이 있어요: ${listOf(noLot.map(it => it.article))}\n→ [현재 원가로 다시 계산]을 누르거나, 서차지 표를 끄세요.`);
    } else if (noLot.length) {
      warnings.push(`원단 MOQ·MCQ가 없는 품목 ${noLot.length}개 (견적서 MOQ·MCQ 칸이 비어요): ${listOf(noLot.map(it => it.article))}`);
    }
  }
  const warned = items.filter(it => (it.costWarnings || []).length > 0);
  if (warned.length) warnings.push(`'원가 확인 필요' 품목 ${warned.length}개: ${listOf(warned.map(it => it.article))}`);
  const inverted = items.map(it => tierPriceInversion(it, quote)).filter(Boolean);
  if (inverted.length) warnings.push(`수량이 많은 구간 판가가 더 비싼 품목 ${inverted.length}개 (이익율·YD당 정액 확인): ${listOf(inverted, 4)}`);
  // 매출이익율 확인 — 아주 옛날 extraMargin 견적은 이익율이 없어 뺌
  if (isNewMarginModel(quote)) warnings.push(...marginWarnings(items.flatMap(it => itemMargins(it, quote, tiers)), listOf));
  return { errors, warnings };
};

/**
 * 판가 뒤집힘 — 보이는 구간에서 수량이 많은 구간 판가가 바로 앞 구간보다 비싸면 그 글자 (없으면 '')
 *  예: 'GB-2402 2,000 YD ₩12,000 > 기본 단가 ₩11,800' (2026-12-13 2차 — 2,000YD 이익율·정액을 비워 두면 생기던 일)
 *  견적서에 나가는 값끼리 봄 — M 견적서는 M 단가 · 'M' 구간 이름 (화면 표 · PDF와 같은 숫자, 2026-12-22 — 예전엔 M 견적서도 YD 값으로 적혔음)
 */
export const tierPriceInversion = (item, quote) => {
  const cur = quote?.currency === 'USD' ? 'USD' : 'KRW';
  const prices = getShownTiers(quote)
    .filter(t => itemShowsTier(item, t.key))
    .map(t => ({ t, price: toUnitPrice(calcQuotePrice(item, t.key, quote, cur), quote, cur) }))
    .filter(x => x.price !== null);
  const text = (x) => `${tierScreenName(x.t, quote)} ${formatQuotePrice(x.price, cur)}`;
  for (let i = 1; i < prices.length; i++) {
    if (prices[i].price > prices[i - 1].price) return `${item?.article || ''} ${text(prices[i])} > ${text(prices[i - 1])}`;
  }
  return '';
};

// ----------------------------------------------------------------------
// 5. 바이어 견적서 문구 (PDF·엑셀 공통 — 한 곳에서만 관리)
// ----------------------------------------------------------------------

/** 가격 기준 문구: 원화 = 부가세 별도, 수출 = FOB (제목 아래 줄 — 영문 그대로) */
export const quotePriceBasis = (currency) => (currency === 'USD' ? 'FOB PRICE' : 'PRICE IN KRW · VAT EXCLUDED');

/**
 * 견적서 약관 언어 — 원화(내수) 견적서는 'ko' 한글, 수출($) 견적서는 'en' 영문.
 * (대표님 요청 2026-10-07: 내수 견적서는 **약관 부분만** 한글 — 제목·표 머리·가격 기준 줄은 영문 그대로)
 */
export const quoteTermsLang = (quote) => (quote?.currency === 'USD' ? 'en' : 'ko');

// 약관 문구 — en: 수출 견적서 / ko: 내수 견적서 (같은 순서·같은 조건으로 줄이 나감)
//  unit: 견적서 단위 'YD' / 'M' (2026-11-16 — M 견적서는 'PER METER'·'M당'·'M PER COLOR')
const TERMS_TEXT = {
  en: {
    tolerance: '±5% WEIGHT AND WIDTH TOLERANCE',
    perUnit: (unit) => `PRICES ARE PER ${unit === 'M' ? 'METER' : 'YARD'}, BASED ON TOTAL ORDER QUANTITY`,
    small: (labels) => `${labels}: UP TO 2 COLORS (SMALL-LOT DYEING CHARGE INCLUDED)`,
    mcq: (labels) => `${labels}: MCQ PER COLOR REQUIRED`,
    visual: 'VISUAL INSPECTION NOT INCLUDED',
    chem: 'TEST REPORT NOT INCLUDED',   // 시험성적서 제외일 때 한 줄만 (대표님 2026-12-13 — '시험성적서 비용 미포함' · 외관검사 '미포함'과 같은 말)
    vat: 'VAT EXCLUDED',
    bulk: 'BULK PRICING NEGOTIABLE',
    upcharge: 'UPCHARGE APPLIES FOR ORDERS BELOW MCQ/MOQ',
    specialQty: 'PRICES APPLY ONLY TO THE QUANTITY (TOTAL PER ORDER) AND NUMBER OF COLORS STATED',
    specialSplit: 'PRICES ASSUME THE QUANTITY IS SPLIT EVENLY ACROSS THE STATED COLORS',
    specialUneven: (unit) => `IF AN UNEVEN SPLIT LEAVES ANY COLOR BELOW MCQ (${unit} PER COLOR), THE PRICE MAY BE ADJUSTED`,
    specialStated: 'WHERE QUANTITY PER COLOR IS STATED, THE PRICE IS BASED ON THAT SPLIT AND MAY BE ADJUSTED IF IT CHANGES',
    specialOther: 'OTHER QUANTITIES OR COLORS: PLEASE ASK FOR A NEW QUOTATION',
    // kg 견적서 (2026-12-28 — 원단기타견적)
    kgPerUnit: "PRICES ARE PER KG, FOR ORDERS OF THE STATED MOQ OR MORE (TOTAL PER ARTICLE)",
    kgMcq: 'MCQ PER COLOR REQUIRED',
    kgOther: 'SMALLER QUANTITIES: PLEASE ASK FOR A NEW QUOTATION',
    // 단일단가 견적서 (2026-12-30 — 원단기타견적)
    singlePerUnit: (unit) => `PRICES ARE PER ${unit === 'M' ? 'METER' : 'YARD'}, FOR ORDERS OF THE STATED MOQ OR MORE (TOTAL PER ARTICLE, PER PO)`,
    singleColors: 'VALID UP TO THE STATED NUMBER OF COLORS, WITH EACH COLOR AT OR ABOVE THE STATED MCQ',
    singleOther: 'SMALLER QUANTITIES OR MORE COLORS: PLEASE ASK FOR A NEW QUOTATION',
    // 소량 견적 방식 (2026-12-13)
    moqPerUnit: (unit) => `PRICES ARE PER ${unit === 'M' ? 'METER' : 'YARD'}, BASED ON ORDER QUANTITY PER PO (SAME ARTICLE, SAME DELIVERY ONLY)`,
    moqTable: (unit) => `SMALL LOT: SURCHARGES PER ${unit} IN THE SURCHARGE TABLE ARE ADDED TO THE BASE PRICE ONLY BELOW EACH ARTICLE'S MOQ (TOTAL) / MCQ (PER COLOR). SURCHARGES ARE CUMULATIVE (MOQ + MCQ)`,
    moqMin: (total, color, unit) => `MINIMUM ORDER: ${total} ${unit} PER ARTICLE / ${color} ${unit} PER COLOR`,
    moqAsk: (total, color, unit) => `SMALL LOT SURCHARGES AVAILABLE UPON REQUEST (FROM ${total} ${unit} PER ARTICLE / ${color} ${unit} PER COLOR)`,
    // 시험성적서 포함 구간 컬러수 글자 — 견적서 화면 안내만 (바이어 견적서에는 안 나감 — 대표님 2026-12-13 '바이어한테 너무 복잡해')
    chemPart: (label, n) => `${label} UP TO ${n} ${n === 1 ? 'COLOR' : 'COLORS'}`,
    chemBase: 'BASE',
    smallValid: 'SMALL LOT PRICES (PER COLOR, INCL. SURCHARGES) ARE VALID FOR THIS QUANTITY/COLOR BREAKDOWN ONLY. IF QUANTITY PER COLOR CHANGES, THE PRICE WILL BE RE-QUOTED',
    // 생지 러닝 아이템 (2026-12-13 7차) — 표에 'NO MOQ' · 합친 칸 'ANY Q'TY'
    running: (column) => `RUNNING ITEMS: NO MOQ — ${column} PRICE APPLIES TO ANY QUANTITY (MCQ SURCHARGE ONLY BELOW MCQ PER COLOR)`,
    runningTest: (max, unit) => `RUNNING ITEMS: TEST REPORT CHARGED SEPARATELY FOR ORDERS OF ${max} ${unit} OR LESS`,
  },
  ko: {
    tolerance: '중량·폭 ±5% 오차 허용',
    perUnit: (unit) => `단가는 ${unit}당 가격이며, 오더 총수량 기준입니다`,
    small: (labels) => `${labels}: 2컬러까지 (소량 염색 추가 비용 포함)`,
    mcq: (labels) => `${labels}: 컬러별 MCQ 이상 오더 기준`,
    visual: '외관검사 비용 미포함',
    chem: '시험성적서 비용 미포함',
    vat: '부가세 별도',
    bulk: '대량 오더 단가는 협의 가능',
    upcharge: 'MCQ·MOQ 미만 오더는 추가 비용 발생',
    specialQty: '적힌 수량(오더 총수량)과 컬러 수에만 적용되는 단가입니다',
    specialSplit: '수량을 적힌 컬러 수로 고르게 나눈 기준의 단가입니다',
    specialUneven: (unit) => `컬러별 수량이 고르지 않아 어느 컬러가 MCQ(컬러당 ${unit})보다 적으면 단가가 조정될 수 있습니다`,
    specialStated: '컬러별 수량이 적힌 줄은 그 수량 기준의 단가이며, 수량이 바뀌면 단가가 조정될 수 있습니다',
    specialOther: '다른 수량·컬러는 새로 견적을 요청해 주세요',
    // kg 견적서 (2026-12-28 — 원단기타견적)
    kgPerUnit: '단가는 kg당 가격이며, 적힌 MOQ(원단별 총수량) 이상 오더 기준입니다',
    kgMcq: '컬러별 MCQ 이상 오더 기준',
    kgOther: '그보다 적은 수량은 새로 견적을 요청해 주세요',
    // 단일단가 견적서 (2026-12-30 — 원단기타견적)
    singlePerUnit: (unit) => `단가는 ${unit}당 가격이며, 적힌 MOQ(오더별 원단 총수량) 이상 오더 기준입니다`,
    singleColors: '적힌 컬러 수까지, 컬러마다 적힌 MCQ 이상 오더 기준입니다',
    singleOther: '그보다 적은 수량이나 더 많은 컬러는 새로 견적을 요청해 주세요',
    // 소량 견적 방식 (2026-12-13)
    moqPerUnit: (unit) => `단가는 ${unit}당 가격이며, 오더(PO)별 수량 기준입니다 (같은 원단 · 같은 납기만 합산)`,
    moqTable: (unit) => `소량 오더: 원단별 MOQ(총수량)·MCQ(컬러당)보다 적을 때만 서차지 표의 ${unit}당 서차지를 기본 단가에 더합니다 (MOQ 서차지 + MCQ 서차지 합산)`,
    moqMin: (total, color, unit) => `최소 오더: 원단당 ${total}${unit} / 컬러당 ${color}${unit}`,
    moqAsk: (total, color, unit) => `소량 오더(원단당 ${total}${unit} · 컬러당 ${color}${unit}부터)는 서차지로 견적 가능합니다`,
    chemPart: (label, n) => `${label} ${n}컬러까지`,
    chemBase: '기본 단가',
    smallValid: '소량 오더 단가(컬러별 · 서차지 포함)는 적힌 수량·컬러 구성에만 적용되며, 컬러별 수량이 바뀌면 다시 견적합니다',
    // 생지 러닝 아이템 (2026-12-13 7차) — 표에 '없음 · 생지 러닝' · 합친 칸 '수량 무관'
    running: (column) => `생지 러닝 아이템: MOQ 없음 — 수량 상관없이 ${column} 단가 (컬러당 MCQ보다 적을 때만 MCQ 서차지)`,
    runningTest: (max, unit) => `생지 러닝 아이템: ${max}${unit} 이하 오더는 시험성적서 비용 별도`,
  },
};

/**
 * 견적서 유효기간 줄 — PDF 약관 맨 위 (날짜만 굵게)
 *  수출: 'VALID UNTIL: OCT 21, 2026' / 내수: '견적 유효기간: 2026년 10월 21일까지'
 * @returns {{ label: string, date: string, suffix: string }}
 */
export const quoteValidUntilLine = (quote) => {
  const lang = quoteTermsLang(quote);
  const date = getQuoteValidUntil(quote?.date, quote?.validityOption, lang);
  return lang === 'ko'
    ? { label: '견적 유효기간', date, suffix: '까지' }
    : { label: 'VALID UNTIL', date, suffix: '' };
};

/** 구간 이름 묶음 (예: '500 / 700 YD', M 견적서는 '500 / 700 M') */
export const tierLabels = (tiers, unit = 'YD') => `${tiers.map(t => t.label.replace(' YD', '')).join(' / ')} ${unit}`;

/**
 * 바이어 견적서 약관 줄 (유효기간 제외 — PDF는 quoteValidUntilLine으로 굵게, 엑셀은 머리줄에 따로 씀)
 * 원화(내수) 견적서는 한글, 수출 견적서는 영문 (quoteTermsLang)
 * @param {Object} quote
 * @param {'standard'|'special'} kind 기준 견적서 / 별도 견적서
 * @returns {string[]}
 */
export const buildQuoteTerms = (quote, kind = 'standard') => {
  const isKrw = quote?.currency !== 'USD';
  const T = TERMS_TEXT[quoteTermsLang(quote)];
  const unit = quoteUnit(quote);   // 견적서 단위 'YD' / 'M'
  const lines = [T.tolerance];
  if (kind === 'special') {
    const ex = getCustomExclude(quote);
    lines.push(T.specialQty);
    // 컬러별 수량 (대표님 요청 2026-10-06): 단가는 수량을 컬러별로 고르게 나눈다고 보고 낸 값 →
    //  고르지 않게 나눠 어느 컬러가 MCQ보다 적어지면 염색 최소 청구가 더 붙으므로 단가 조정
    //  [러닝 생지 견적 2026-10-07] 컬러별 수량이 적힌 줄은 그 수량 기준 단가 — 견적서에 나가는 줄이 모두 그렇다면
    //  '고르게 나눈 기준' 두 줄은 빼고, 하나라도 있으면 '컬러별 수량이 적힌 줄' 한 줄을 더함 (대표님 OK)
    //  [소량 견적 2026-12-13] 소량 견적 줄도 컬러별 수량이 적힌 줄 — 'VALID FOR THIS QUANTITY/COLOR BREAKDOWN ONLY' 한 줄
    //   시험성적서: 제외면 '시험성적서 비용 미포함' 한 줄만, 포함이면 줄 없음 (대표님 2026-12-13 — 바이어한테 컬러당 금액·컬러수는 안 적음)
    const shown = getShownCustomItems(quote);
    const running = shown.filter(isRunningRow).length;
    const small = shown.filter(isSmallLotRow).length;
    if (!(shown.length > 0 && running + small === shown.length)) {
      lines.push(T.specialSplit);
      lines.push(T.specialUneven(unit));
    }
    if (running > 0) lines.push(T.specialStated);
    if (small > 0) lines.push(T.smallValid);
    if (ex.excludeVisual) lines.push(T.visual);
    if (ex.excludeChem) lines.push(T.chem);
    // 생지 러닝 아이템 줄 중 1,000YD(견적서 단위 숫자) 이하가 있으면 — 시험성적서 포함일 때만 (7-B절)
    else if (shown.some(r => isGreigeRunningItem(r) && rowUnitQty(r, quote) > 0 && rowUnitQty(r, quote) <= GREIGE_RUNNING_TEST_SEPARATE_MAX)) {
      lines.push(T.runningTest(num(GREIGE_RUNNING_TEST_SEPARATE_MAX), unit));
    }
    if (isKrw) lines.push(T.vat);
    lines.push(T.specialOther);
    return lines;
  }
  if (isKgQuote(quote) || isSinglePriceQuote(quote)) {
    // kg 견적서 (6-A절) · 단일단가 견적서 (6-B절) — 서차지 표 · 구간 줄 없음. 제외 항목 · 부가세는 다른 견적서와 같은 말
    const isKg = isKgQuote(quote);
    lines.push(...(isKg ? [T.kgPerUnit, T.kgMcq] : [T.singlePerUnit(unit), T.singleColors]));
    if (quote?.excludeChem === true) lines.push(T.chem);
    if (quote?.excludeVisual === true) lines.push(T.visual);
    if (isKrw) lines.push(T.vat);
    lines.push(isKg ? T.kgOther : T.singleOther);
    return lines;
  }
  if (isMoqQuote(quote)) {
    // 소량 견적 방식 (2026-12-13): 서차지(표를 넣을 때만 표 · 아니면 '요청 시') · 시험성적서
    //  기본 단가 범위 줄은 뺌 — 표 머리 'MOQ –'로 충분 (대표님 2026-12-13 · 이름은 2026-12-24)
    //  시험성적서: 포함이면 줄 없음, 제외면 '시험성적서 비용 미포함' 한 줄만 (대표님 2026-12-13 — '바이어한테 너무 복잡해')
    const min = quoteSmallLotMin(quote);
    lines.push(T.moqPerUnit(unit));
    if (hasSurchargeTable(quote)) {
      lines.push(T.moqTable(unit));
      lines.push(T.moqMin(num(min.total), num(min.color), unit));
    } else {
      lines.push(T.moqAsk(num(min.total), num(min.color), unit));
    }
    // 생지 러닝 아이템이 있으면 — MOQ 없음 · 2,000YD 단가 한 줄 + (시험성적서 포함이면) 1,000YD 이하 시험성적서 별도 (7-B절)
    if ((quote?.items || []).some(isGreigeRunningItem)) {
      lines.push(T.running(greigeRunningColumnName(quote)));
      if (quote?.excludeChem !== true) lines.push(T.runningTest(num(GREIGE_RUNNING_TEST_SEPARATE_MAX), unit));
    }
    if (quote?.excludeChem === true) lines.push(T.chem);
    if (quote?.excludeVisual === true) lines.push(T.visual);
    if (isKrw) lines.push(T.vat);
    lines.push(T.bulk);
    return lines;
  }
  const tiers = getShownTiers(quote);
  const small = tiers.filter(t => t.group === 'small');
  const mcq = tiers.filter(t => t.group === 'mcq');
  lines.push(T.perUnit(unit));
  if (small.length) lines.push(T.small(tierLabels(small, unit)));
  if (mcq.length) lines.push(T.mcq(tierLabels(mcq, unit)));
  if (quote?.excludeVisual === true) lines.push(T.visual);
  if (quote?.excludeChem === true) lines.push(T.chem);
  if (isKrw) lines.push(T.vat);
  lines.push(T.bulk);
  lines.push(T.upcharge);
  return lines;
};

// ----------------------------------------------------------------------
// 6. 견적서 단위 — YD / M (대표님 요청 2026-11-16 — M로 견적을 원하는 바이어가 있어서)
//  · 원가 계산은 늘 YD 그대로. 바이어 견적서(PDF·엑셀)와 견적서 화면 표는 M로 환산해서 보여 줌
//    (화면 표도 M — 대표님 요청 2026-12-22: 판가·원가·MOQ·MCQ·g/M·구간 이름. 'YD 얼마인지 안 보여 줘도 됨')
//  · 수량 경계(원단 MOQ·MCQ · 서차지 구간 · 최소 오더)는 50M 단위 올림 (2026-12-22 — 915M·366M → 950M·400M, toUnitBreak)
//  · 견적마다 저장 (quote.priceUnit = 'M') → 견적 목록에서 다시 뽑아도 보낸 단위 그대로. 값이 없는 예전 견적은 YD
//  · 단가: 화면의 YD 판가 × 1.0936 (1M = 1.0936YD) → 통화별 반올림 (원 100원 / $ 센트). 예) ₩13,300/YD → ₩14,500/M
//  · 구간 이름: 같은 숫자에 M (300 M = 300YD 구간 단가를 M로 환산 — 대표님 결정). 300M는 328YD라
//    실제보다 아주 조금 비싸게 나감 (수량이 적은 쪽 단가) → 그루빅에 안전한 쪽
//  · 중량 g/YD → g/M (× 1.0936), 별도 견적 수량 → M (반올림)
//  · MCQ → M (× 0.9144): 소량 견적 방식은 50M 단위 올림 (400YD → 400M), 예전 6구간 견적은 보낸 그대로 10M 단위 올림 (500YD → 460M)
//  · 폭(Cut·Full)은 인치 그대로
//  · 별도 견적 수량 M로 넣기 (2026-11-16 2차): M 견적서면 별도 견적 수량 칸·러닝 생지 컬러별 수량을 M로 넣고,
//    저장·원가 계산은 YD로 바꿔서 (M ÷ 0.9144 반올림 정수 — fromUnitQty). 정수 YD로 반올림해도 다시 M로 바꾸면
//    넣은 숫자 그대로 (오차 0.46M 미만). 러닝 생지는 컬러마다 반올림 오차가 쌓여 합계가 1M쯤 어긋날 수 있어서
//    넣은 M(running.colorQtysM)를 같이 두고 견적서에 그대로 씀 (rowUnitQty · rowUnitSplit). 생지 짠 수량은 YD 그대로
// ----------------------------------------------------------------------

/** 1YD = 0.9144M */
export const M_PER_YD = 0.9144;
/** 1M = 1.0936YD */
export const YD_PER_M = 1 / M_PER_YD;

/** 견적서 단위 — 'M' / 'YD' (저장값이 없는 예전 견적은 YD) */
export const quoteUnit = (quote) => (quote?.priceUnit === 'M' ? 'M' : 'YD');

/** M 견적서인지 */
export const isMeterQuote = (quote) => quoteUnit(quote) === 'M';

// 컴퓨터 소수 오차 정리 (예: 0.9144 × 12,500 = 11430.000000000002 → 11430) — 올림·내림이 한 칸 튀지 않게
const cleanFloat = (v) => Number(Number(v).toPrecision(12));

/** YD 판가 → 견적서 단위 판가 (M = YD 판가 × 1.0936 → 원 100원 / $ 센트 반올림). null(단가 없음)은 null 그대로 */
export const toUnitPrice = (ydPrice, quote, currency) => {
  if (ydPrice === null || ydPrice === undefined) return null;
  return isMeterQuote(quote) ? smartRound(cleanFloat(Number(ydPrice) * YD_PER_M), currency) : ydPrice;
};

/** YD 판가 → 견적서 단위 판가 글자 ('￦14,500' / '$10.03', 단가 없음은 '—') — PDF·견적 목록·화면 미리보기 공통 */
export const formatUnitPrice = (ydPrice, quote, currency) => formatQuotePrice(toUnitPrice(ydPrice, quote, currency), currency);

/**
 * 총액 (화면에서만) = 판가 × 수량, 견적서 단위로 — M 견적서는 M 단가 × M 수량 (바이어가 보는 값). 단가·수량이 없으면 null
 * @param {number|null} ydPrice YD 판가
 * @param {number} unitQty 견적서 단위 수량 (M 견적서는 M)
 */
export const calcUnitAmount = (ydPrice, unitQty, quote, currency) => {
  const price = toUnitPrice(ydPrice, quote, currency);
  const qty = Number(unitQty) || 0;
  if (price === null || !(qty > 0)) return null;
  return currency === 'USD' ? roundUsd(price * qty) : price * qty;
};

/** YD 수량 → 견적서 단위 수량 (M는 반올림 정수 — 1,094YD → 1,000M) */
export const toUnitQty = (yd, quote) => {
  const v = Number(yd) || 0;
  return isMeterQuote(quote) ? Math.round(cleanFloat(v * M_PER_YD)) : v;
};

// M → YD (÷ 0.9144 반올림 정수) — 다시 M로 바꾸면 넣은 숫자 그대로 (1,000M → 1,094YD → 1,000M)
const meterToYd = (m) => Math.round(cleanFloat((Number(m) || 0) * YD_PER_M));

/** 견적서 단위로 넣은 수량 → YD (원가 계산·저장용). M 견적서면 M ÷ 0.9144 반올림 정수 (1,000M → 1,094YD), YD 견적서는 그대로 */
export const fromUnitQty = (v, quote) => (isMeterQuote(quote) ? meterToYd(v) : Number(v) || 0);

/**
 * 별도 견적 줄 컬러별 수량 — 견적서 단위로 (러닝 생지 줄만, 아니면 [])
 *  M 견적서: M로 넣은 줄은 넣은 M 그대로, YD로 넣은 줄은 합계가 수량 칸과 맞게 나눠 환산 (splitToUnit)
 */
export const rowUnitSplit = (row, quote) => {
  const split = rowColorSplit(row);   // 러닝 생지 · 소량 견적 줄
  if (!split) return [];
  if (isMeterQuote(quote) && split.colorQtysM) return split.colorQtysM;
  return splitToUnit(split.colorQtys, quote);
};

/** 별도 견적 줄 수량 — 견적서 단위로 (M로 넣은 러닝 생지 · 소량 견적 줄은 컬러별 M 합계 = 넣은 숫자 그대로) */
export const rowUnitQty = (row, quote) => {
  const split = rowColorSplit(row);
  if (isMeterQuote(quote) && split?.colorQtysM) return split.colorQtysM.reduce((sum, q) => sum + q, 0);
  return toUnitQty(row?.qty, quote);
};

/** M 견적서 수량 경계 올림 단위 — 50M (대표님 2026-12-22: 915M·366M처럼 어중간한 숫자 대신 950M·400M) */
export const METER_BREAK_STEP = 50;
// 예전 6구간 견적 MCQ 올림 단위 — 10M (보낸 그대로 — 300YD → 280M)
const LEGACY_MCQ_METER_STEP = 10;
// YD → M, step M 단위로 올림 (소수 오차를 정리한 뒤 — 올림이 한 칸 튀지 않게)
const ceilMeters = (yd, step) => Math.ceil(cleanFloat((yd * M_PER_YD) / step)) * step;

/**
 * 수량 경계(원단 MOQ·MCQ·서차지 구간 · 최소 오더, YD) → 견적서 단위. 소량 견적 방식
 *  M는 50M 단위 올림 (1,000YD → 950M · 400YD → 400M · 300YD → 300M · 150YD → 150M) — 예전엔 1M 단위 올림 (915M · 366M)
 *  올림이라 경계가 실제보다 조금 위 = 같은 수량이 한 칸 아래(서차지가 큰 쪽)로 읽힘 → 그루빅에 안전한 쪽
 *  화면·PDF·엑셀·견적 목록·소량 견적 창이 모두 이 함수 한 곳 (M 숫자를 따로 계산하지 말 것)
 */
export const toUnitBreak = (yd, quote) => {
  const v = Number(yd) || 0;
  return isMeterQuote(quote) ? ceilMeters(v, METER_BREAK_STEP) : v;
};

/**
 * MCQ(컬러당 최소 수량, YD) → 견적서 단위. 비어 있으면 300YD (견적서 표시와 같은 기본값)
 *  소량 견적 방식은 서차지 경계와 같게 50M 단위 올림 (400YD → 400M — toUnitBreak)
 *  예전 6구간 견적은 보낸 그대로 10M 단위 올림 (500YD → 460M)
 */
export const toUnitMcq = (mcqYd, quote) => {
  const yd = Number(mcqYd) || 300;
  if (isMoqQuote(quote)) return toUnitBreak(yd, quote);
  return isMeterQuote(quote) ? ceilMeters(yd, LEGACY_MCQ_METER_STEP) : yd;
};

/** 중량 g/YD → 견적서 단위 (M는 g/M = g/YD × 1.0936, 반올림 정수) */
export const toUnitWeight = (gYd, quote) => {
  const v = Number(gYd) || 0;
  return isMeterQuote(quote) ? Math.round(cleanFloat(v * YD_PER_M)) : v;
};

/**
 * 컬러별 수량(YD) → 견적서 단위. M는 컬러마다 반올림하면 합계가 수량 칸(합계를 반올림한 M)과 1M쯤 어긋날 수 있어서
 * 합계를 먼저 맞추고 소수점이 큰 컬러부터 1M씩 나눠 줌 (예: 250/182/242YD → 229/166/221M = 616M)
 */
export const splitToUnit = (colorQtys, quote) => {
  const qtys = (colorQtys || []).map(q => Number(q) || 0);
  if (!isMeterQuote(quote)) return qtys;
  const exact = qtys.map(q => cleanFloat(q * M_PER_YD));
  const floors = exact.map(Math.floor);
  const target = toUnitQty(qtys.reduce((s, q) => s + q, 0), quote);
  let left = target - floors.reduce((s, q) => s + q, 0);
  const order = exact.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac);
  const result = [...floors];
  for (let k = 0; k < order.length && left > 0; k += 1, left -= 1) result[order[k].i] += 1;
  return result;
};

/** 구간 수량 이름 — '2,000 YD' / M 견적서는 같은 숫자에 '2,000 M' */
export const tierQtyLabel = (tier, quote) => {
  const label = String(tier?.label ?? '');
  return isMeterQuote(quote) ? label.replace(/ YD$/, ' M') : label;
};

/**
 * 화면 구간 이름 — 소량 견적 방식의 기본 단가(1,000YD 원가) 칸은 '기본 단가', 나머지는 구간 수량 이름 ('2,000 YD' / '2,000 M')
 *  견적서 화면 표 머리 · 소량 견적 창 · 확인 문구(판가 뒤집힘 · 단가 없는 칸)가 같은 말을 쓰게 한 곳에서 (바이어 견적서 이름은 tierUnitLabel)
 */
export const tierScreenName = (tier, quote) => (isMoqQuote(quote) && tier?.key === MOQ_BASE_TIER_KEY ? '기본 단가' : tierQtyLabel(tier, quote));

/**
 * 구간 이름 — 견적서 단위로 ('300 YD' / M 견적서는 같은 숫자에 '300 M')
 *  소량 견적 방식의 기본 단가(1,000YD 원가)는 'MOQ –' — 원단 MOQ부터 다음 단가 칸 전까지 이 단가
 *  (대표님 2026-12-24 — 예전 'BASE (MOQ–1,999 YD)'. 2,000YD 칸을 빼면 1,999 다음이 3,000이라 비어 보이던 것도 없어짐)
 *  PDF 표 머리 · 엑셀 머리 · 견적 이력이 모두 이 이름 (가설계서 가견적서도 같은 PDF · 엑셀)
 */
export const tierUnitLabel = (tier, quote) => {
  if (isMoqQuote(quote) && tier?.key === MOQ_BASE_TIER_KEY) return 'MOQ –';
  return tierQtyLabel(tier, quote);
};

// ----------------------------------------------------------------------
// 6-A. kg 견적서 — quote.priceUnit 'KG' (대표님 2026-12-28 — 고객 상담 '원단기타견적'에서만)
//  · 품목마다 기준 수량(완성 kg) 하나를 정해 그 수량 원가로 kg당 단가 하나 — 구간 단가 · 서차지 표 없음
//    견적서 MOQ 칸 = 기준 수량, '적힌 MOQ 이상 오더 기준' (수량이 늘면 원가는 줄기만 해서 그 위 수량에도 안전)
//  · kg당 단가 = (YD당 기준원가 ÷ (1 − 이익율) + YD당 정액) × (1,000 ÷ G/YD) — 반올림은 마지막에 한 번만 (원 100원 / $ 센트)
//    YD 판가를 먼저 반올림한 뒤 나누면 오차가 3배쯤 커져서 반올림 전 값으로
//  · 이익율 · 정액은 기준 수량을 YD로 바꾼 수량이 속한 구간 값 (item.kg.rate · item.kg.add(YD당 원화)를 적으면 그 값)
//  · item.kg = { qtyKg, qtyYd, mcqKg, gYd(원가에 쓴 G/YD), parts(원가 조각), riskPct, tierKey, rate, add }
//  · quoteUnit은 'YD' 그대로 — M 환산 함수들은 kg 견적서를 모름 (표 모양이 따로라 안 씀)
// ----------------------------------------------------------------------

/** kg 견적서인지 */
export const isKgQuote = (quote) => quote?.priceUnit === 'KG';

// 단가가 하나인 품목(kg · 단일단가)의 이익율 · YD당 정액(견적 통화) — 품목에 직접 넣은 값 → 그 수량 구간 값 (도매상은 정액 0). spec: item.kg · item.single
const onePriceRate = (item, quote, spec) => (isBlank(spec?.rate) ? getItemTierRate(item, quote, spec?.tierKey || MOQ_BASE_TIER_KEY) : clampRate(spec.rate));
const onePriceAdd = (item, quote, spec) => {
  if (isBlank(spec?.add) || isWholesaleQuote(quote)) return getTierAdd(quote, spec?.tierKey || MOQ_BASE_TIER_KEY, item);
  return toQuoteCurrencyAdd(Math.max(0, Number(spec.add) || 0), quote);
};

/** kg 품목 이익율 — 품목에 직접 넣은 값 → 그 수량 구간의 이익율 */
export const getKgRate = (item, quote) => onePriceRate(item, quote, item?.kg);

/** kg 품목 YD당 정액 (견적 통화) — 품목에 직접 넣은 값 → 그 수량 구간의 정액 (도매상은 0) */
export const getKgAdd = (item, quote) => onePriceAdd(item, quote, item?.kg);

// YD당 금액 → kg당 (반올림 전)
const perKg = (ydAmount, gYd) => cleanFloat((ydAmount * 1000) / gYd);
// 원가 조각 → 위험마진까지 붙인 YD당 기준원가 (반올림 전 — computeBaseFromParts와 같은 식)
const exactBaseYd = (parts, riskPct, exclude) => Math.max(0, (Number(parts?.raw) || 0)
  - (exclude.excludeVisual === true ? Number(parts?.visual) || 0 : 0)
  - (exclude.excludeChem === true ? Number(parts?.chem) || 0 : 0)) * (1 + (Number(riskPct) || 0) / 100);
const kgReady = (item) => !!item?.kg?.parts && Number(item.kg.gYd) > 0 && Number(item.kg.qtyKg) > 0;

/** kg당 영업 기준원가 (없으면 null) */
export const calcKgBase = (item, quote, currency) => (kgReady(item)
  ? smartRound(perKg(exactBaseYd(item.kg.parts, item.kg.riskPct, quote || {}), Number(item.kg.gYd)), currency)
  : null);

/** kg당 판매가 (기준 수량 · 원가가 없으면 null) */
export const calcKgPrice = (item, quote, currency) => {
  if (!kgReady(item)) return null;
  const { kg } = item;
  const yd = applyGrossMargin(exactBaseYd(kg.parts, kg.riskPct, quote || {}), getKgRate(item, quote)) + getKgAdd(item, quote);
  return smartRound(perKg(yd, Number(kg.gYd)), currency);
};

// ----------------------------------------------------------------------
// 6-B. 단일단가 견적서 — quote.priceMode 'single' (대표님 2026-12-30 — 고객 상담 '원단기타견적'에서만 · YD · M)
//  · 품목마다 MOQ(원단 총수량) · MCQ(컬러당 최소) · 컬러 수를 정해 그 오더의 원가로 단가 하나 — 구간 단가 · 서차지 표 없음
//    염색 최소 청구 · 시험성적서 컬러 수 · 편직 정액 · 운임이 모두 단가 안에 (원가: etcQuoteModel.singleSnapshot)
//  · 단가 = 기준원가(반올림) ÷ (1 − 이익율) + YD당 정액 → 반올림 — 구간 단가(calcQuotePrice)와 같은 식이라 같은 조건이면 같은 단가
//  · 이익율 · 정액은 MOQ가 속한 구간 값 (item.single.rate · add(YD당 원화)를 적으면 그 값 — kg 견적서와 같은 규칙)
//  · item.single = { moqYd, mcqYd, colors, parts(원가 조각), riskPct, tierKey, rate, add } · 견적서 단위로는 toUnitQty (M로 넣은 숫자 그대로)
// ----------------------------------------------------------------------

/** 단일단가 견적서인지 (kg 견적서는 원래 단가가 하나라 아님) */
export const isSinglePriceQuote = (quote) => quote?.priceMode === PRICE_MODE_SINGLE && !isKgQuote(quote);

/** 단일단가 품목 이익율 · YD당 정액(견적 통화) */
export const getSingleRate = (item, quote) => onePriceRate(item, quote, item?.single);
export const getSingleAdd = (item, quote) => onePriceAdd(item, quote, item?.single);

/** 단일단가 품목의 YD당 영업 기준원가 (없으면 null) */
export const calcSingleBase = (item, quote, currency) => (item?.single?.parts
  ? computeBaseFromParts(item.single.parts, item.single.riskPct, quote || {}, currency)
  : null);

/** 단일단가 (YD당 판매가 — M 견적서는 toUnitPrice로 바꿔 나감). 원가가 없으면 null */
export const calcSinglePrice = (item, quote, currency) => {
  const base = calcSingleBase(item, quote, currency);
  return base === null ? null : smartRound(applyGrossMargin(base, getSingleRate(item, quote)) + getSingleAdd(item, quote), currency);
};

/** 소량 최소(원단당 300 · 컬러당 150YD) 미달 글자 — 막지 않고 확인만 (소량 견적과 같은 규칙). 미달이 없으면 '' */
export const singleMinWarning = (item, quote) => {
  const { single, smallLot } = item || {};
  if (!single) return '';
  const unit = quoteUnit(quote);
  const below = (label, yd, min) => (yd < min ? `${label} ${num(toUnitQty(yd, quote))}${unit} < ${num(toUnitQty(min, quote))}${unit}` : '');
  return [below('MOQ', single.moqYd, smallLot?.minTotalYd ?? 300), below('MCQ', single.mcqYd, smallLot?.minColorYd ?? 150)].filter(Boolean).join(' · ');
};

// ----------------------------------------------------------------------
// 7. 소량 견적 방식 — 원단 MOQ·MCQ · 서차지 표 · 시험성적서 컬러당 금액 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E)
//  · 품목마다 넣을 때의 원단 MOQ·MCQ와 경계별 서차지 원가(item.smallLot — surchargeModel.smallLotOf 결과, 견적 통화)를 저장
//  · 견적서 서차지 = 구간 맨 아래 수량 서차지 원가 ÷ (1 − 그 품목 기본 단가 이익율) → 올림 ($0.05 · ₩50). YD당 정액은 안 붙음
//  · M 견적서: 경계는 50M 단위 올림 (300YD → 300M · 700YD → 650M · 1,000YD → 950M — toUnitBreak, 2026-12-22),
//    서차지는 YD 원가 × 1.0936 뒤 올림. 올려서 시작·끝이 겹친 구간(직접 넣은 MOQ 520YD → '500–499M')은 표에서 뺌
//  · 시험성적서 (2026-12-13 2차 — [시험성적서 제외] 버튼, 기본 포함): 포함이면 단가 구간 컬러수만큼 단가에 (MOQ 서차지에도 이화학 차이) ·
//    약관 '단가 포함: 기본 단가 2컬러까지 … 추가 컬러는 컬러당'. 제외면 단가에서 빼고 '컬러당 금액 별도' 한 줄
//    — 컬러당 금액 = 원가 설정 이화학 컬러당 금액(원), 수출은 견적 환율로 $1 단위 올림
// ----------------------------------------------------------------------

/**
 * 수량 구간들(YD — { from, to }) → 견적서 단위 구간 (fromUnit · toUnit을 붙임) — 품목 서차지 구간 · 서차지 표 칸 공용
 *  끝 = 다음 구간 시작(to + 1)을 바꾼 값 − 1 → 구간끼리 빈틈 · 겹침 없이 이어짐 (300–499 / 500–649 / 650–949 M)
 *  M 견적서: 50M 단위로 올리면 시작·끝이 겹치는 구간이 생길 수 있음 (직접 넣은 MOQ 520YD = 500M → 500–519YD 구간이 '500–499M')
 *   → 그 구간은 뺌 (견적서에 적힌 MOQ·MCQ 이상이라 서차지 없음). YD 견적서는 늘 시작 ≤ 끝이라 그대로
 */
const toUnitRanges = (ranges, quote) => (ranges || [])
  .map(b => ({ ...b, fromUnit: toUnitBreak(b.from, quote), toUnit: toUnitBreak(b.to + 1, quote) - 1 }))
  .filter(b => b.toUnit >= b.fromUnit);

/**
 * 품목의 견적서 서차지 표 (견적서 단위) — 소량 견적 방식 품목이 아니면(원단 MOQ·MCQ 없음) null
 * @returns {null|{ moqYd, mcqYd, moqUnit, mcqUnit, moq: [{ from, to, fromUnit, toUnit, cost, price }], mcq: [...] }}
 */
export const itemSurcharges = (item, quote) => {
  const snap = item?.smallLot;
  if (!snap) return null;
  const rate = getItemTierRate(item, quote, MOQ_BASE_TIER_KEY);
  const factor = isMeterQuote(quote) ? YD_PER_M : 1;
  // 시험성적서를 단가에 넣는 견적이면 MOQ 서차지에도 이화학 차이 (2026-12-13 2차 — 기본 포함)
  const br = smallLotBrackets(snap, { rate, factor, chem: quote?.excludeChem !== true });
  return {
    moqYd: snap.moqYd, mcqYd: snap.mcqYd,
    moqUnit: toUnitBreak(snap.moqYd, quote), mcqUnit: toUnitBreak(snap.mcqYd, quote),
    moq: toUnitRanges(br.moq, quote), mcq: toUnitRanges(br.mcq, quote),
    greigeRunning: snap.greigeRunning === true,   // 생지 러닝 아이템 — MOQ 없음 (moq 구간 없음)
  };
};

/** 서차지 구간 이름 — '300–499' (견적서 단위 숫자) */
export const surchargeRangeLabel = (b) => `${num(b.fromUnit)}–${num(b.toUnit)}`;

/**
 * 견적의 서차지 표 칸 — 품목들의 구간 시작(경계)을 모아 칸 하나씩 (맨 아래 수량 순)
 *  원단마다 구간이 원단 MOQ·MCQ에서 끝나 길이가 달라서(MCQ 300 → 250–299 / MCQ 400 → 250–399) 칸은 시작으로 묶고,
 *  끝은 다음 칸 시작 − 1 (마지막 칸은 가장 긴 품목 끝). 견적서 약관 '원단별 MOQ·MCQ보다 적을 때만'으로 원단마다의 끝을 알림
 * @returns {{ moq: [{ from, to, fromUnit, toUnit }], mcq: [...] }}
 */
export const quoteSurchargeColumns = (quote) => {
  const collect = (kind) => {
    const ends = new Map();   // 구간 시작 → 가장 긴 끝
    // 올려서 0이 된 구간(서차지 없음 '–')은 칸을 만들지 않음 — 모든 품목이 '–'인 칸이 생기지 않게 (2026-12-13 검토)
    (quote?.items || []).forEach(it => (itemSurcharges(it, quote)?.[kind] || []).filter(b => b.price > 0).forEach(b => {
      ends.set(b.from, Math.max(ends.get(b.from) ?? b.to, b.to));
    }));
    const starts = [...ends.keys()].sort((a, b) => a - b);
    // 견적서 단위 칸으로 — M 견적서에서 50M 올림으로 시작·끝이 겹친 칸은 빠짐 (품목 구간과 같은 규칙 — toUnitRanges)
    return toUnitRanges(starts.map((from, i) => ({ from, to: Math.min(ends.get(from), (starts[i + 1] ?? Infinity) - 1) })), quote);
  };
  return { moq: collect('moq'), mcq: collect('mcq') };
};

/**
 * 바이어 견적서에 서차지 표가 실제로 나가는지 — 소량 견적 방식 · [서차지 표 넣기] · 칸이 하나 이상
 *  (품목이 모두 원단 MOQ·MCQ가 최소라 서차지가 없으면 표 대신 '소량은 요청 시' 줄 — 2026-12-13 2차) — PDF·엑셀·약관 공용
 */
export const hasSurchargeTable = (quote) => {
  if (!isMoqQuote(quote) || quote?.showSurchargeTable !== true) return false;
  const cols = quoteSurchargeColumns(quote);
  return cols.moq.length + cols.mcq.length > 0;
};

/**
 * 품목의 그 서차지 칸 금액 — 그 칸 시작 수량이 들어가는 품목 구간의 서차지.
 *  칸 시작이 품목의 원단 MOQ·MCQ 이상이면 0 ('–' 서차지 없음), 서차지 정보 없는 품목은 null (빈칸)
 *  MOQ·MCQ 이상인지는 견적서에 적힌 숫자끼리 (견적서 단위 — M 견적서는 50M 올린 값: MOQ 520YD = 500M이면 '500–649M' 칸은 '–')
 */
export const itemSurchargeAt = (surcharges, kind, col) => {
  if (!surcharges) return null;
  const hit = (surcharges[kind] || []).find(b => b.from <= col.from && col.from <= b.to);
  if (hit) return hit.price;
  const limitUnit = kind === 'moq' ? surcharges.moqUnit : surcharges.mcqUnit;
  return col.fromUnit >= limitUnit ? 0 : null;
};

/**
 * 견적의 최소 오더 (견적서 단위) — 품목에 저장된 소량 최소 (없으면 300YD / 150YD)
 *  생지 러닝 아이템은 원단당 최소가 없어(컬러당 = 원단당) 일반 품목 값을 먼저 (품목이 모두 생지 러닝이면 그 값)
 */
export const quoteSmallLotMin = (quote) => {
  const withSnap = (quote?.items || []).filter(it => it?.smallLot);
  const snap = (withSnap.find(it => !isGreigeRunningItem(it)) || withSnap[0])?.smallLot;
  return {
    total: toUnitBreak(snap?.minTotalYd ?? 300, quote),
    color: toUnitBreak(snap?.minColorYd ?? 150, quote),
  };
};

/**
 * 시험성적서 컬러당 금액 (소량 견적 방식 — 제외면 '컬러당 금액 별도' 한 줄, 포함이면 '추가 컬러는 컬러당'). 품목에 금액이 없으면 null
 *  수출: 원 ÷ 견적 환율 → $1 단위 올림 ($143), 내수: 원 그대로
 *  금액은 기준 견적 품목·소량 견적 줄의 원단 스냅샷(smallLot) 또는 별도 견적 줄에 적어 둔 값(chemFeePerColorKrw — 2026-12-13 2차:
 *  별도 견적서만 뽑을 때 시험성적서가 조용히 빠지던 문제)
 * @returns {null|{ krw: number, amount: number, currency: string, text: string }}
 */
export const quoteTestFeePerColor = (quote) => {
  const rows = [...(quote?.items || []), ...(quote?.customItems || [])];   // 기준 견적 품목 · 별도 견적 줄
  const krw = Math.max(0, ...rows.map(it => Number(it?.smallLot?.chemFeePerColorKrw ?? it?.chemFeePerColorKrw) || 0));
  if (!(krw > 0)) return null;
  const isUsdQuote = quote?.currency === 'USD';
  const amount = isUsdQuote ? Math.ceil(cleanFloat(krw / safeRate(quote?.exchangeRate))) : krw;
  return { krw, amount, currency: isUsdQuote ? 'USD' : 'KRW', text: isUsdQuote ? `USD ${num(amount)}` : `KRW ${num(amount)}` };
};

/**
 * 시험성적서를 단가에 넣을 때 구간별 컬러수 글자 (소량 견적 방식 — 견적서 화면 [서차지 표 넣기] 띠만. 바이어 견적서에는 안 나감 — 2026-12-13)
 *  보여 주는 단가 구간을 컬러수가 같은 것끼리 묶음 — 'BASE UP TO 2 COLORS, 2,000 / 3,000 YD UP TO 4 COLORS, 5,000 YD UP TO 6 COLORS'
 *  / '기본 단가 2컬러까지, 2,000 / 3,000YD 4컬러까지, 5,000YD 6컬러까지'. 컬러수를 모르면(예전 품목) ''
 *  컬러수 = 품목 스냅샷의 chemColors (원가 설정 이화학 컬러수 — 기본 단가·MOQ 서차지는 1,000YD 컬러수)
 * @param {'en'|'ko'} lang
 */
export const chemIncludedParts = (quote, lang = 'ko') => {
  const colors = (quote?.items || []).find(it => it?.smallLot?.chemColors)?.smallLot?.chemColors;
  if (!colors) return '';
  const T = TERMS_TEXT[lang === 'en' ? 'en' : 'ko'];
  const unit = quoteUnit(quote);
  const groups = [];
  getShownTiers(quote).forEach(t => {
    const n = Number(colors[t.key]) || 0;
    if (!(n > 0)) return;
    const last = groups[groups.length - 1];
    if (last && last.n === n) last.tiers.push(t); else groups.push({ n, tiers: [t] });
  });
  return groups.map(g => {
    const base = g.tiers.filter(t => t.key === MOQ_BASE_TIER_KEY);
    const rest = g.tiers.filter(t => t.key !== MOQ_BASE_TIER_KEY);
    const label = [base.length ? T.chemBase : '', rest.length ? (lang === 'en' ? tierLabels(rest, unit) : tierLabels(rest, unit).replace(/ (YD|M)$/, '$1')) : '']
      .filter(Boolean).join(lang === 'en' ? ', ' : ' · ');
    return T.chemPart(label, g.n);
  }).join(', ');
};

/**
 * 서차지 예시 줄 — '300 YD × 1 COLOR = BASE + MOQ (300–499) + MCQ (250–399)' (서차지 표 아래)
 *  가장 작은 MOQ 구간 수량을 한 컬러로 받을 때 — 품목이 없으면 ''
 */
export const surchargeExampleLine = (quote) => {
  const cols = quoteSurchargeColumns(quote);
  const first = cols.moq[0];
  if (!first) return '';
  const unit = quoteUnit(quote);
  // 그 수량이 들어가는 MCQ 칸 — 견적서에 적힌 숫자끼리 (견적서 단위 — 바이어가 표에서 찾는 칸과 같게)
  const mcq = cols.mcq.find(c => first.fromUnit >= c.fromUnit && first.fromUnit <= c.toUnit);
  const ko = quoteTermsLang(quote) === 'ko';
  // MCQ 칸은 원단마다 끝이 달라(원단 MCQ에서 끝남) '원단 MCQ보다 적을 때만'을 붙임 (2026-12-13)
  const mcqIf = ko ? ' — 원단 MCQ보다 적을 때' : ", IF BELOW ARTICLE'S MCQ";
  const parts = [ko ? '기본 단가' : 'BASE', `MOQ (${surchargeRangeLabel(first)})`, ...(mcq ? [`MCQ (${surchargeRangeLabel(mcq)}${mcqIf})`] : [])];
  return ko
    ? `예) ${num(first.fromUnit)}${unit} 한 컬러 = ${parts.join(' + ')}`
    : `E.G. ${num(first.fromUnit)} ${unit} × 1 COLOR = ${parts.join(' + ')}`;
};

// ----------------------------------------------------------------------
// 7-A. 소량 견적 — 별도 견적 줄의 한 종류 (대표님 결정 2026-12-13 — row.smallOrder = { colorQtys, colorQtysM? })
//  · 원단 하나 · 컬러별 수량 → 컬러마다 단가 = 단가 구간 판가 + MOQ 서차지(총수량) + 그 컬러 MCQ 서차지
//    서차지는 정확한 수량으로 계산해 올림 (서차지 표처럼 구간 맨 아래 수량이 아님 — surchargeModel.smallLotExact)
//  · 단가 구간 = 총수량 (2,000YD 미만 기본 단가). 총수량 ≥ 원단 MOQ면 MOQ 서차지 0, 컬러 수량 ≥ 원단 MCQ면 MCQ 서차지 0
//  · 이익율·YD당 정액을 비우면 그 단가 구간 값 (기준 견적과 같음 — 도매상은 정액 없음). 서차지에는 정액이 안 붙음
//  · 최소(원단당 300 · 컬러당 150YD) 미달은 막지 않고 경고만. 견적서: 컬러마다 한 줄 + 'VALID FOR THIS QUANTITY/COLOR BREAKDOWN ONLY'
//  · 줄에 저장(useQuotation.createCustomItem): basePrice(단가 구간 기준원가 — 시험성적서 뺌) ·
//    smallCalc { tierKey, moqCost, colors: [{ qty, mcqCost }] } (서차지 원가, 견적 통화) · smallLot(원단 MOQ·MCQ 스냅샷)
//  · M 견적서: 컬러별 수량은 M로 넣고 YD로 바꿔 계산 (넣은 M는 colorQtysM — 러닝 생지와 같음), 단가 = M 판가 + M당 서차지(× 1.0936 뒤 올림)
// ----------------------------------------------------------------------

/**
 * 소량 견적 조건 정리 — 컬러별 수량(0보다 큰 정수 YD) · 컬러 이름(선택 — 'BLACK'). 없으면 null (= 소량 견적 줄 아님)
 *  M로 넣은 값은 YD와 하나하나 맞을 때만 남김. 컬러 이름은 수량 칸과 같은 자리끼리 (빈 수량 칸을 빼도 어긋나지 않게)
 */
export const normalizeSmallOrder = (order) => {
  if (!order || typeof order !== 'object') return null;
  const names = Array.isArray(order.colorNames) ? order.colorNames : [];
  const kept = (Array.isArray(order.colorQtys) ? order.colorQtys : [])
    .map((q, i) => ({ qty: Math.round(Number(q) || 0), name: String(names[i] ?? '').trim().slice(0, 40) }))
    .filter(c => c.qty > 0);
  if (kept.length === 0) return null;
  const colorQtys = kept.map(c => c.qty);
  const out = { colorQtys };
  if (kept.some(c => c.name)) out.colorNames = kept.map(c => c.name);
  const meters = normalizeColorQtys(order.colorQtysM);
  if (meters.length === colorQtys.length && meters.every((m, i) => meterToYd(m) === colorQtys[i])) out.colorQtysM = meters;
  return out;
};

/**
 * 소량 견적 줄의 단가 구간 키 — 총수량이 속한 구간 (2,000 미만 = 기본 단가)
 *  M 견적서는 넣은 M 합계로 (1,850M = 기본 단가 — YD로 바꾼 2,023YD가 아니라, 2026-12-13 3차)
 *  줄을 만들 때(useQuotation.createCustomItem)와 견적서 단위를 바꿀 때 같이 씀
 *  greigeRunning: 생지 러닝 아이템이면 2,000YD 미만도 2,000YD 단가 (7-B절)
 */
export const smallOrderTierKey = (order, meter = false, greigeRunning = false) => {
  const o = normalizeSmallOrder(order);
  if (!o) return greigeRunning ? GREIGE_RUNNING_START_TIER_KEY : MOQ_BASE_TIER_KEY;
  const total = meter ? sumColorQtys(o.colorQtysM || splitToUnit(o.colorQtys, { priceUnit: 'M' })) : sumColorQtys(o.colorQtys);
  return priceTierForQty(total, greigeRunning).key;
};

/** 소량 견적 컬러 이름 — 넣은 이름(대문자) 또는 'COLOR 1' (견적서·엑셀·화면 공통) */
export const smallColorLabel = (row, i) => {
  const name = normalizeSmallOrder(row?.smallOrder)?.colorNames?.[i];
  return name ? name.toUpperCase() : `COLOR ${i + 1}`;
};

/** 소량 견적 줄인지 */
export const isSmallLotRow = (row) => normalizeSmallOrder(row?.smallOrder) !== null;

/** 소량 견적 조건 확인 — 막는 사유 (없으면 null). 최소 미달은 막지 않음 (smallLotMinWarning) */
export const validateSmallOrder = (order) => (normalizeSmallOrder(order) ? null : '컬러별 수량을 넣어 주세요.');

/**
 * 소량 최소 미달 글자 — '총 250YD < 300YD · 컬러 120YD < 150YD' (미달 없으면 '')
 *  quote를 주면 견적서 단위로 (M 견적서: 컬러별 M · 최소는 50M 올림 — '컬러 92/91M < 150M')
 */
export const smallLotMinWarning = (row, quote = null) => {
  const order = normalizeSmallOrder(row?.smallOrder);
  if (!order) return '';
  const unit = quote ? quoteUnit(quote) : 'YD';
  const toUnit = (yd) => (quote ? toUnitBreak(yd, quote) : yd);
  const minTotal = toUnit(Number(row?.smallLot?.minTotalYd ?? 300) || 0);
  const minColor = toUnit(Number(row?.smallLot?.minColorYd ?? 150) || 0);
  const qtys = quote ? rowUnitSplit(row, quote) : order.colorQtys;
  const total = qtys.reduce((s, q) => s + q, 0);
  const lowColors = qtys.filter(q => q < minColor);
  return [
    total < minTotal ? `총 ${num(total)}${unit} < ${num(minTotal)}${unit}` : '',
    lowColors.length ? `컬러 ${lowColors.map(q => num(q)).join('/')}${unit} < ${num(minColor)}${unit}` : '',
  ].filter(Boolean).join(' · ');
};

/**
 * 소량 견적 줄 컬러별 단가 (화면·견적서·엑셀 공통)
 * @param {{ meter?: boolean }} opts meter: 견적서 단위(M)로 낼지 — 기본은 그 견적 단위. 화면 표는 false (YD 판가, M는 따로 보여 줌)
 * @returns {null|{
 *   tierKey, rate, add,                    // 단가 구간 · 쓴 이익율(%) · 더한 YD당 정액(견적 통화)
 *   base,                                  // 단가 구간 판가 (그 단위 — YD 판가 또는 M 판가)
 *   moqSur,                                // MOQ 서차지 (그 단위당, 올림)
 *   lines: [{ qtyYd, qty, mcqSur, price, amount }],   // 컬러마다 — qty는 그 단위 수량, price = base + MOQ + MCQ
 *   totalQty, total                        // 그 단위 총수량 · 총액
 * }}
 */
export const smallLotRowPricing = (row, quote, currency, opts = {}) => {
  const order = normalizeSmallOrder(row?.smallOrder);
  const sc = row?.smallCalc;
  if (!order || isBlank(row?.basePrice) || !sc || !Array.isArray(sc.colors) || sc.colors.length === 0) return null;
  const tierKey = sc.tierKey || MOQ_BASE_TIER_KEY;
  const rate = isBlank(row.marginRate) ? getItemTierRate(null, quote, tierKey) : clampRate(row.marginRate);
  // 서차지 이익율 = 기본 단가 이익율 (기준 견적 서차지 표와 같음 — itemSurcharges). 줄 이익율을 직접 넣었으면 그 값 (2026-12-13 2차)
  const surRate = isBlank(row.marginRate) ? getItemTierRate(null, quote, MOQ_BASE_TIER_KEY) : rate;
  const risk = surchargeRiskFactor(row.smallLot);   // 서차지 원가 × (1 + 원단 위험마진%) — 기준원가와 같게
  const add = isWholesaleQuote(quote) ? 0 : (isBlank(row.marginAdd) ? getTierAdd(quote, tierKey) : toQuoteCurrencyAdd(row.marginAdd, quote));
  const meter = opts.meter ?? isMeterQuote(quote);
  const factor = meter ? YD_PER_M : 1;
  const roundUnit = row.smallLot?.unit;
  const baseYd = smartRound(applyGrossMargin(Number(row.basePrice) || 0, rate) + add, currency);
  const base = meter ? smartRound(cleanFloat(baseYd * YD_PER_M), currency) : baseYd;
  const moqSur = surchargePrice(cleanFloat((Number(sc.moqCost) || 0) * risk), surRate, currency, roundUnit, factor);
  const meterQtys = meter ? (order.colorQtysM || splitToUnit(order.colorQtys, quote)) : null;
  const lines = sc.colors.map((c, i) => {
    const mcqSur = surchargePrice(cleanFloat((Number(c.mcqCost) || 0) * risk), surRate, currency, roundUnit, factor);
    const price = cleanFloat(base + moqSur + mcqSur);
    const qty = meter ? (meterQtys[i] ?? 0) : (Number(c.qty) || 0);
    return { qtyYd: Number(c.qty) || 0, qty, mcqSur, price, amount: currency === 'USD' ? roundUsd(price * qty) : price * qty };
  });
  return {
    tierKey, rate, surRate, add, base, moqSur, lines,
    totalQty: lines.reduce((s, l) => s + l.qty, 0),
    total: cleanFloat(lines.reduce((s, l) => s + l.amount, 0)),
  };
};

// ----------------------------------------------------------------------
// 7-B. 생지 러닝 아이템 (대표님 결정 2026-12-13 7차 — docs/costing-model.md §5-E)
//  · 설계서 '단가' 탭 [생지 러닝 아이템] 체크 (fabric.greigeRunning) → 소량 견적 방식 품목·줄에 greigeRunning: true (넣을 때 값 — 다시 계산하면 지금 원단 값)
//  · 기준 견적: 원단 MOQ 없음 · 기본 단가 칸 = 2,000YD 단가 (기준원가 · 이익율 · 정액 모두 2,000YD — calcQuotePrice) →
//    바이어 견적서는 기본 · 2,000YD 두 칸을 합쳐 한 단가 + 'ANY Q'TY' (itemTierCells), MOQ 칸 'NO MOQ' / '없음'
//  · 서차지: MOQ 서차지 없음 · MCQ 서차지 그대로 / 소량 견적 줄 단가 구간 2,000YD부터 (smallOrderTierKey)
//  · 시험성적서 포함 견적이면 약관 '1,000YD 이하 오더는 시험성적서 비용 별도' (단가는 2,000YD 단가 그대로 — 적은 오더의 운임은 그루빅 부담)
//  · 예전 6구간 견적은 해당 없음 (소량 견적 방식 품목만)
// ----------------------------------------------------------------------

/** 생지 러닝 아이템 품목·별도 견적 줄인지 (소량 견적 방식 견적에서 넣을 때 적어 둔 값) */
export const isGreigeRunningItem = (item) => item?.greigeRunning === true;

/**
 * 판가를 낼 단가 구간 키 — 생지 러닝 아이템의 기본 단가 칸(2,000YD보다 적은 구간)은 2,000YD (그 밖은 그대로)
 *  기준원가가 없는 예전 품목(2,000YD 값 없음)은 그대로 둠
 */
export const quotePriceTierKey = (item, tierKey, quote) => {
  if (!isMoqQuote(quote) || !isGreigeRunningItem(item)) return tierKey;
  const tier = findQuoteTier(tierKey);
  if (!tier || tier.qty >= GREIGE_RUNNING_START_QTY) return tierKey;
  return getBasePrice(item, GREIGE_RUNNING_START_TIER_KEY) === null ? tierKey : GREIGE_RUNNING_START_TIER_KEY;
};

/**
 * 품목 한 줄의 단가 칸 — 생지 러닝 아이템은 2,000YD 단가까지 칸을 합침 (바이어 견적서 · 견적서 화면 · 견적 목록 공용)
 *  [{ key: 판가 구간 키(합친 칸은 2,000YD), keys: 합친 구간 키들, span: 칸 수, anyQty: 수량 무관 칸, shown: 이 품목이 고른 구간인지(아니면 '—') }]
 *  예) 보이는 구간 기본 · 2,000 · 3,000 · 5,000 → [{ key '2k', keys ['1k','2k'], span 2, anyQty }, 3k, 5k]
 */
export const itemTierCells = (item, tiers, quote) => {
  const out = [];
  (tiers || []).forEach(t => {
    const key = quotePriceTierKey(item, t.key, quote);
    const merge = isMoqQuote(quote) && isGreigeRunningItem(item) && (key !== t.key || key === GREIGE_RUNNING_START_TIER_KEY);
    const last = out[out.length - 1];
    if (merge && last?.anyQty && last.key === key) {
      last.keys.push(t.key);
      last.span += 1;
      last.shown = last.shown || itemShowsTier(item, t.key);
      return;
    }
    out.push({ key, keys: [t.key], span: 1, anyQty: merge, shown: itemShowsTier(item, t.key) });
  });
  return out;
};

/**
 * 약관에 적을 생지 러닝 아이템 단가 칸 이름 — '2,000 YD'(내수 '2,000YD' · M 견적서는 M).
 *  2,000YD 칸을 견적서에서 뺐으면 그 단가가 적힌 기본 단가 칸 이름 'MOQ –' (예전엔 표에 없는 2,000YD 칸을 가리켰음 — 2026-12-24)
 */
const greigeRunningColumnName = (quote) => {
  const shown = getShownTiers(quote);
  const base = shown.find(t => t.key === MOQ_BASE_TIER_KEY);
  if (base && !shown.some(t => t.key === GREIGE_RUNNING_START_TIER_KEY)) return `'${tierUnitLabel(base, quote)}'`;
  return `${num(GREIGE_RUNNING_START_QTY)}${quoteTermsLang(quote) === 'ko' ? '' : ' '}${quoteUnit(quote)}`;
};

/** 생지 러닝 아이템 글자 — 견적서 말(내수 한글 · 수출 영문)로: MOQ 칸 · 합친 단가 칸 아래 줄 */
export const greigeRunningLabels = (quote) => (quoteTermsLang(quote) === 'ko'
  ? { moq: '없음', moqSub: '생지 러닝', anyQty: '수량 무관' }
  : { moq: 'NO MOQ', moqSub: 'RUNNING ITEM', anyQty: "ANY Q'TY" });

