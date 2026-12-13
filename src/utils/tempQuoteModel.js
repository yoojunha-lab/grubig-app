// GRUBIG ERP - 가설계서 판매가 시뮬레이션 · 가견적서 (순수 함수 — React/Firestore 의존 없음)
//
// ■ 견적서와 같은 계산 (대표님 요청 2026-11-24 — 가설계서 costing을 견적서처럼)
//   · 시장 구분 [내수 ₩ | 수출 $] — 가설계서마다 저장 (marketType). 화면 위 [내수|수출] 보기와 상관없이 그 시장으로 계산
//     환율 = 그 시장의 지금 공통 환율 (내수 환율 / 수출 환율). 값이 없는 예전 가설계서 = 내수
//   · 외관검사 제외 · 시험성적서(이화학) 제외 — 가설계서마다 저장 (excludeVisual · excludeChem).
//     견적서와 같이 원가 조각(반올림·위험마진 전 YD당 순원가와 그중 이화학·외관검사 몫)에서 그 항목만 빼고 위험마진을 다시 붙임
//   · 구간 6개 (300·500·700 / 1,000·3,000·5,000YD) — 견적서·원가 표와 같음. 판매가 = 영업 기준원가 ÷ (1 − 매출이익율%) + YD당 정액
//     새 가설계서 = 견적서 기본 이익율·정액. 예전 가설계서(1K/3K/5K만 있음)는 그 값 그대로 + 새 구간(300·500·700)은 견적서 기본값
//   · YD당 정액은 늘 원화로 적음 → 수출이면 그 시장 환율로 나눠 $로 더함 (견적서와 같음)
// ■ 가견적서 (대표님 요청 2026-11-24 — '가견적서'라는 이름은 대표님 결정): 견적서와 같은 PDF·엑셀 양식 (기준 견적서 모양)
//   · Article 칸 = 원단명, Spec 칸 = 가견적서 Spec(선택), Cut·Full·GSM·g/YD = 가설계서 폭·중량
//   · 견적서에 나갈 구간 = '가견적서 표시' 체크 (quoteShownTiers, 기본 500·700·1,000·3,000YD) · 유효기간 (quoteValidityOption, 기본 2주)
//   · 견적 이력에는 남기지 않음 (PDF·엑셀만) — 견적 모양은 내보낼 때마다 지금 원가로 새로 만듦
// ■ 소량 견적 방식 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E, 견적서와 같은 구조):
//   · 가설계서 = 소량 견적 방식 (내수·수출 같음 — 대표님 "수출이랑 내수 동일한 시스템" 2026-12-13) — 단가 = 기본(1,000YD 원가 ·
//     MOQ~1,999YD)·2,000·3,000·5,000YD, 시험성적서는 [시험성적서 제외]대로 (기본 포함 — 2026-12-13 2차, 빼면 컬러당 따로),
//     원단 MOQ·MCQ와 서차지(품목 smallLot) —
//     가견적서에 MOQ 칸 · [서차지 표 넣기](quoteShowSurcharge, 기본 끔). 표시 구간은 quoteShownTiersMoq (기본 넷 다)
//     (처음엔 수출만 — 같은 날 내수도. 예전 6구간 표시 칸 quoteShownTiers는 문서에 남지만 안 씀)
//   · 거래 구분 [브랜드 직거래 | 도매상] (quoteSalesChannel — 도매상은 YD당 정액 없음) — 두 방식 모두

import { rateForMarket, todayLocalISO, safeFilePart } from './helpers';
import { MCQ_MIN_YD } from '../constants/costing';
import { isYarnRatioComplete, sumYarnRatio } from './costModel';
import {
  QUOTE_TIERS, QUOTE_TIER_KEYS, LEGACY_TIER_KEYS, DEFAULT_SHOWN_TIERS,
  MOQ_QUOTE_TIERS, MOQ_EXTRA_TIERS, DEFAULT_MOQ_SHOWN_TIERS, PRICE_MODEL_MOQ, PRICE_MODEL_TIERS, SALES_CHANNEL_BRAND, SALES_CHANNEL_WHOLESALE,
} from '../constants/quote';
import {
  toQuoteTierRate, toQuoteTierAdd, defaultTierRate, defaultTierAdd, makeDefaultTierRates, makeDefaultTierAdds,
  partsFromCost, computeBaseFromParts, calcQuotePrice,
} from './quoteModel';
import { smallLotOf } from './surchargeModel';

// 가설계서 판매가 칸의 구간 — 6구간 + 소량 견적 방식의 2,000YD (수출 가설계서) — 수량 순
const TEMP_TIER_KEYS = [...QUOTE_TIERS, ...MOQ_EXTRA_TIERS].sort((a, b) => a.qty - b.qty).map(t => t.key);
const MOQ_TIER_KEYS = MOQ_QUOTE_TIERS.map(t => t.key);

/** 가설계서 시장 — 'export'(수출, $) / 'domestic'(내수, ₩). 값이 없는 예전 가설계서는 내수 */
export const tempMarket = (sheet) => (sheet?.marketType === 'export' ? 'export' : 'domestic');

/** 가설계서 통화 — 수출 'USD' / 내수 'KRW' */
export const tempCurrency = (sheet) => (tempMarket(sheet) === 'export' ? 'USD' : 'KRW');

/** 가설계서 견적 방식 — 늘 소량 견적 방식 'moq' (내수·수출 같음 — 견적서 새 견적 기본과 같음). 부르는 쪽은 가설계서를 넘김 (나중에 방식을 고르게 할 때) */
export const tempPriceModel = () => PRICE_MODEL_MOQ;

/** 가설계서 판매가 표의 구간 — 소량 견적 방식이면 기본·2,000·3,000·5,000YD, 아니면 6구간 */
export const tempTiers = (sheet) => (tempPriceModel(sheet) === PRICE_MODEL_MOQ ? MOQ_QUOTE_TIERS : QUOTE_TIERS);

/** 거래 구분 — 'brand' 브랜드 직거래(기본) / 'wholesale' 도매상 (YD당 정액 없음) */
export const tempSalesChannel = (sheet) => (sheet?.quoteSalesChannel === SALES_CHANNEL_WHOLESALE ? SALES_CHANNEL_WHOLESALE : SALES_CHANNEL_BRAND);

/** 가견적서 유효기간 기본값 (견적서와 같음 — 2주) */
export const TEMP_DEFAULT_VALIDITY = '2weeks';

/** 외관검사 · 시험성적서(이화학) 제외 — 켰을 때(true)만 뺌 (두 방식 모두 버튼으로 — 기본 포함, 2026-12-13 2차) */
export const tempExclude = (sheet) => ({
  excludeVisual: sheet?.excludeVisual === true,
  excludeChem: sheet?.excludeChem === true,
});

/** 뺀 항목 이름 — '외관검사' / '시험성적서' / '외관검사·시험성적서' / '' (안 뺌) */
export const tempExcludeLabel = (sheet) => {
  const { excludeVisual, excludeChem } = tempExclude(sheet);
  return [excludeVisual && '외관검사', excludeChem && '시험성적서'].filter(Boolean).join('·');
};

// 비어 있는 구간 값: 예전 3구간(1k/3k/5k)은 0 (예전 판매가 그대로), 새 구간(300·500·700)은 견적서 기본값
const tempRateFallback = (k) => (LEGACY_TIER_KEYS.includes(k) ? 0 : defaultTierRate(k));
const tempAddFallback = (k) => (LEGACY_TIER_KEYS.includes(k) ? 0 : defaultTierAdd(k, 'KRW'));

// 2,000YD(소량 견적 방식에서 새로 생긴 구간)가 비어 있으면 3,000YD 값 — 기본값(20%·₩900)이 들어가 1,000·3,000YD 사이
//  판매가가 뒤집히지 않게 (견적서 withPriceModel과 같음 — 2026-12-13 2차)
const twoKFollowsThreeK = (val, out) => {
  const raw = val && typeof val === 'object' ? val : null;
  const blank2k = !raw || raw['2k'] === undefined || raw['2k'] === null || raw['2k'] === '';
  const has3k = typeof val === 'number' || (raw && raw['3k'] !== undefined && raw['3k'] !== null && raw['3k'] !== '');
  return blank2k && has3k ? { ...out, '2k': out['3k'] } : out;
};

/** 매출이익율 { 구간: % } — 6구간 + 2,000YD 객체로 (아주 예전 단일 숫자는 1k/3k/5k에만 · 빈 2,000YD는 3,000YD 값) */
export const toTempTierRate = (val) => twoKFollowsThreeK(val, toQuoteTierRate(val, tempRateFallback, TEMP_TIER_KEYS));

/** YD당 정액 { 구간: 원 } — 6구간 + 2,000YD 객체로 (원화 · 빈 2,000YD는 3,000YD 값) */
export const toTempTierAdd = (val) => twoKFollowsThreeK(val, toQuoteTierAdd(val, tempAddFallback, TEMP_TIER_KEYS));

/** 그 방식의 기본 이익율 · 정액 (판매가 표 [기본값으로]) — 다른 방식 구간 값은 그대로 둠 */
export const tempDefaultMargins = (sheet) => {
  const keys = tempTiers(sheet).map(t => t.key);
  return {
    quoteMarginRate: { ...toTempTierRate(sheet?.quoteMarginRate), ...makeDefaultTierRates(keys) },
    quoteMarginAdd: { ...toTempTierAdd(sheet?.quoteMarginAdd), ...makeDefaultTierAdds('KRW', undefined, keys) },
  };
};

/**
 * 가견적서에 나갈 구간 키 (수량 순). 저장값이 없으면 견적서 기본 표시 구간
 *  소량 견적 방식(수출)은 따로 저장한 quoteShownTiersMoq (기본 — 넷 다)
 */
export const tempShownTiers = (sheet) => {
  if (tempPriceModel(sheet) === PRICE_MODEL_MOQ) {
    const saved = Array.isArray(sheet?.quoteShownTiersMoq) && sheet.quoteShownTiersMoq.length ? sheet.quoteShownTiersMoq : DEFAULT_MOQ_SHOWN_TIERS;
    const keys = MOQ_TIER_KEYS.filter(k => saved.includes(k));
    return keys.length ? keys : [...DEFAULT_MOQ_SHOWN_TIERS];
  }
  const saved = Array.isArray(sheet?.quoteShownTiers) && sheet.quoteShownTiers.length ? sheet.quoteShownTiers : DEFAULT_SHOWN_TIERS;
  const keys = QUOTE_TIER_KEYS.filter(k => saved.includes(k));
  return keys.length ? keys : [...DEFAULT_SHOWN_TIERS];
};

/** 가견적서 표시 구간 저장 칸 이름 — 방식마다 따로 (수출 소량 견적 방식 quoteShownTiersMoq / 내수 quoteShownTiers) */
export const tempShownTiersField = (sheet) => (tempPriceModel(sheet) === PRICE_MODEL_MOQ ? 'quoteShownTiersMoq' : 'quoteShownTiers');

/** 새 가설계서의 판매가·가견적서 칸 기본값 (견적서 기본 이익율·정액) */
export const makeTempQuoteDefaults = () => ({
  marketType: 'domestic',
  excludeVisual: false,
  excludeChem: false,
  quoteMarginRate: makeDefaultTierRates(TEMP_TIER_KEYS),
  quoteMarginAdd: makeDefaultTierAdds('KRW', undefined, TEMP_TIER_KEYS),
  quoteShownTiers: [...DEFAULT_SHOWN_TIERS],
  quoteShownTiersMoq: [...DEFAULT_MOQ_SHOWN_TIERS],
  quoteShowSurcharge: false,
  quoteSalesChannel: SALES_CHANNEL_BRAND,
  quoteValidityOption: TEMP_DEFAULT_VALIDITY,
  quoteSpec: '',
});

/**
 * 판매가·가견적서 칸을 6구간·기본값으로 맞춤 (예전 가설계서 판매가는 그대로) — 편집 창에 불러올 때 · 가견적서 모양 만들 때 같이 씀
 *  여러 번 거쳐도 같은 값
 */
export const normalizeTempQuoteFields = (sheet) => ({
  marketType: tempMarket(sheet),
  excludeVisual: sheet?.excludeVisual === true,
  excludeChem: sheet?.excludeChem === true,   // 저장값 그대로
  quoteMarginRate: toTempTierRate(sheet?.quoteMarginRate),
  quoteMarginAdd: toTempTierAdd(sheet?.quoteMarginAdd),
  quoteShownTiers: tempShownTiers({ ...sheet, marketType: 'domestic' }),
  quoteShownTiersMoq: tempShownTiers({ ...sheet, marketType: 'export' }),
  quoteShowSurcharge: sheet?.quoteShowSurcharge === true,
  quoteSalesChannel: tempSalesChannel(sheet),
  quoteValidityOption: sheet?.quoteValidityOption || TEMP_DEFAULT_VALIDITY,
  quoteSpec: String(sheet?.quoteSpec ?? ''),
});

/**
 * 가설계서 → 견적서 품목 (견적서 createQuoteItem과 같은 모양 — 구간별 기준원가 · 원가 조각 · MCQ · 원가 확인 사유)
 * @param {Object} sheet 가설계서 (costInput · yarns · 판매가 칸)
 * @param {Object} calc  원가 엔진 결과 (calculateCost — 6구간)
 */
export const buildTempQuoteItem = (sheet, calc) => {
  const market = tempMarket(sheet);
  const currency = tempCurrency(sheet);
  const exclude = tempExclude(sheet);
  const ci = sheet?.costInput || {};
  // 소량 견적 방식 — 원단 MOQ·MCQ · 서차지 원가 스냅샷 (견적서 품목과 같은 모양)
  const lot = tempPriceModel(sheet) === PRICE_MODEL_MOQ ? smallLotOf(calc?.smallLot, market) : null;
  const item = {
    fabricId: sheet?.id || '',
    sourceType: 'tempSheet',
    article: String(sheet?.fabricName || '').trim(),   // 가견적서 Article 칸 = 원단명 (대표님 결정)
    itemName: String(sheet?.quoteSpec || '').trim(),   // Spec 칸 (선택)
    widthCut: ci.widthCut ?? '', widthFull: ci.widthFull ?? '', gsm: ci.gsm ?? '',
    gYd: Number(calc?.theoreticalGYd) || 0,             // 견적서와 같은 이론 G/YD
    // MCQ = 원단 MCQ (100kg 기준 — 원가 엔진 calc.mcq, 견적서와 같은 값). 소량 견적 방식은 원단 MOQ도 같이
    mcqYd: lot ? lot.mcqYd : (Number(calc?.mcq?.yd) || MCQ_MIN_YD),
    ...(lot ? { moqYd: lot.moqYd, smallLot: lot } : {}),
    costParts: {},
    riskPct: 0,
    costWarnings: Array.isArray(calc?.costWarnings) ? calc.costWarnings : [],
  };
  tempTiers(sheet).forEach(t => {
    // 원가 표 구간 결과 그대로 (2,000YD는 원가 표에 없어 원가 엔진이 같이 낸 소량 견적 값)
    const tc = (t.costKey && calc?.[t.costKey]) || calc?.smallLot?.tiers?.[t.key];
    if (!tc) { item[`basePrice${t.key}`] = null; return; }
    const parts = partsFromCost(tc[market]);
    item.costParts[t.key] = parts;
    item.riskPct = Number(tc.riskPct) || 0;
    item[`basePrice${t.key}`] = computeBaseFromParts(parts, tc.riskPct, exclude, currency);
  });
  return item;
};

/**
 * 가설계서 → 견적서 모양 (견적서 판매가 계산 calcQuotePrice · PDF · 엑셀이 그대로 읽음)
 * @param {Object} sheet 가설계서
 * @param {Object} calc  원가 엔진 결과
 * @param {{domestic:number, export:number}} exchangeRates 공통 환율 두 칸
 * @returns {{ quote, item, rate, currency, market }}
 */
export const buildTempQuote = (sheet, calc, exchangeRates) => {
  const f = normalizeTempQuoteFields(sheet);   // 판매가 칸 (편집 창에 보이는 값과 같음)
  const market = f.marketType;
  const currency = tempCurrency(sheet);
  const rate = rateForMarket(exchangeRates, market);
  const item = buildTempQuoteItem(sheet, calc);
  const quote = {
    id: `temp_${sheet?.id || 'new'}`,   // 내보내기 함수가 '편집 중인 견적서' 대신 이 견적을 쓰게 (id가 있어야 함)
    sourceType: 'tempSheet',
    buyerName: String(sheet?.buyerName || '').trim(),
    attention: '',
    marketType: market,
    currency,
    exchangeRate: rate,
    priceModel: tempPriceModel(sheet),            // 수출 = 소량 견적 방식 (견적서와 같은 PDF·엑셀 — MOQ 칸 · 서차지 표)
    salesChannel: f.quoteSalesChannel,
    showSurchargeTable: f.quoteShowSurcharge,
    date: todayLocalISO(),
    validityOption: f.quoteValidityOption,
    bulkMarginRate: f.quoteMarginRate,
    marginAdd: f.quoteMarginAdd,
    marginAddCurrency: 'KRW',
    shownTiers: tempShownTiers(sheet),
    ...tempExclude(sheet),
    priceUnit: 'YD',
    items: [item],
    customItems: [],
  };
  return { quote, item, rate, currency, market };
};

/** 구간 판매가 (buildTempQuote 결과로) — 견적서와 같은 calcQuotePrice */
export const tempSellPrice = (built, tierKey) => calcQuotePrice(built?.item, tierKey, built?.quote, built?.currency);

/** 구간 영업 기준원가 — 제외 전 (원가 표의 영업 기준원가) */
export const tempBaseBeforeExclude = (calc, sheet, tierKey) => {
  const tier = tempTiers(sheet).find(t => t.key === tierKey);
  const tc = (tier?.costKey && calc?.[tier.costKey]) || calc?.smallLot?.tiers?.[tierKey];
  return Number(tc?.[tempMarket(sheet)]?.finalCostYd) || 0;
};

/** 가견적서를 만들 수 없는 사유 (바이어 이름은 견적서 확인 validateQuoteForExport가 봄) */
export const validateTempSheetForQuote = (sheet) => {
  const errors = [];
  if (!String(sheet?.fabricName || '').trim()) errors.push('원단명을 넣어 주세요. (가견적서 Article 칸에 나가요)');
  if (!isYarnRatioComplete(sheet?.yarns)) errors.push(`원사 혼용률 합계가 100%가 아니에요 (지금 ${sumYarnRatio(sheet?.yarns)}%).`);
  return errors;
};

/** 가견적서 파일 이름 — Quotation_바이어_원단명_날짜 (PDF·엑셀 같이) */
export const tempQuoteFileName = (sheet, quote) =>
  ['Quotation', safeFilePart(sheet?.buyerName), safeFilePart(sheet?.fabricName), quote?.date].filter(Boolean).join('_');
