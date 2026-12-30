import { useState, useRef, useMemo } from 'react';
import { useLiveDocs } from '../useLiveDocs';
import { num, todayLocalISO, rateForMarket, rateLabel } from '../../utils/helpers';
import { MCQ_MIN_YD } from '../../constants/costing';
import {
  QUOTE_TIERS, DEFAULT_SHOWN_TIERS, DEFAULT_CUSTOM_QTY, DEFAULT_CUSTOM_COLORS, DEV_QUOTE_SOURCE,
  PRICE_MODEL_MOQ, PRICE_MODEL_TIERS, SALES_CHANNEL_BRAND, MOQ_QUOTE_TIERS, GREIGE_RUNNING_START_QTY,
} from '../../constants/quote';
import {
  normalizeQuote, isNewMarginModel, convertMarginAdd, convertAmount, convertBasePrice, convertCostParts,
  makeDefaultTierRates, makeDefaultTierAdds, toQuoteTierRate, defaultTierRate, computeBaseFromParts, partsFromCost,
  getBasePrice, getShownTiers, getCustomExclude, describeTierDefaults, getMarginAddCurrency, quoteMarket,
  normalizeRunning, customRowCostOpts, sumColorQtys, validateRunning, calcCustomQuotePrice,
  ALL_QUOTE_TIER_KEYS, getQuoteTiers, getQuoteTierKeys, upgradeQuoteTiers, describeTierUpgrade, describeCustomRateChanges,
  quoteUnit, isMeterQuote, fromUnitQty, rowUnitQty,
  quotePriceModel, isMoqQuote, withPriceModel,
  normalizeSmallOrder, validateSmallOrder, smallLotRowPricing, smallLotMinWarning, smallOrderTierKey, isSmallLotRow,
} from '../../utils/quoteModel';
import { mergeQuote, quoteCompareShape, sortQuoteItems } from '../../utils/quoteDocModel';
import { fabricsFromPastedText } from '../../utils/counselModel';
import { smallLotOf, smallLotExact, priceTierForQty, convertSmallLotSnap, convertSmallCalc } from '../../utils/surchargeModel';

// GRUBIG ERP - 견적서(Quotation) 도메인 로직 및 훅
//
// [구조 — 2026-10-05 개편]
//  · 기준 견적(items): 품목마다 300~5,000YD 6구간 기준원가(basePrice{구간})를 저장. 바이어 견적서에는 고른 구간(shownTiers)만.
//  · 별도 견적(customItems): 줄마다 수량·컬러수를 넣어 원가부터 다시 계산.
//  · 외관검사·시험성적서(이화학) 제외: 기준 견적 전체(excludeVisual/excludeChem) · 별도 견적 전체
//    (customExcludeVisual/customExcludeChem). 원가 조각(costParts)을 같이 저장해서 버튼을 바꾸면
//    다른 원가는 그대로 두고 그 항목만 빼고 넣음.
//  · 원단 추가는 두 칸이 같은 방식 — [원단 검색·추가] 팝업, Article 입력(Enter)·엑셀 세로 복붙, 같은 원단은 한 줄만.
//  · 기준 견적서·별도 견적서는 PDF·엑셀을 따로 출력 (App.jsx handleDownloadPDF / handleDownloadQuoteExcel 의 kind)
//  · 계산 규칙(판매가·기본값·정규화)은 utils/quoteModel.js, 구간·기본 마진은 constants/quote.js
//  · [개발 의뢰 원가 견적 — 2026-10-06 만듦 → 2026-11-29 없앰] 예전에 개발 의뢰 원가 견적으로 넣은 품목(fabricId = 의뢰 id,
//    Article = 개발번호, sourceType 'devRequest' — 화면의 '개발' 배지)은 견적서에 그대로 남지만, 원단 리스트에 없어서
//    삭제된 원단과 같음 (단가 그대로, 다시 계산 안 됨). 견적서에 개발번호로 새 품목을 넣는 것도 안 됨
//  · [러닝 생지 견적 — 2026-10-07] 별도 견적 줄의 한 종류 (row.running = { greigeQty 생지 짠 수량, colorQtys 컬러별 수량 })
//    — 원사·편직은 생지 짠 수량으로 짠 원가, 염색은 컬러별 실제 수량 (실비). [러닝 생지 견적] 창에서 넣고 고침
//    (previewRunningRow·handleSaveRunningRow·handleReleaseRunningRow). 다시 계산·시장 전환·복제는 createCustomItem이 그대로 반영
//  · [800YD → 700YD — 2026-10-21] 예전 800YD 견적은 보낸 그대로 보존 — 구간 설정 칸·버튼·원단 추가는 그 견적의 구간
//    (getQuoteTiers / getQuoteTierKeys)으로. [현재 원가로 다시 계산]·시장 구분 전환·복제(다시 계산) 때만
//    upgradeQuoteTiers로 700YD로 바꾼 뒤 다시 계산 (800YD의 이익율·정액·견적서 표시는 700YD로 옮김)
//  · [소량 견적 방식 — 2026-12-13, docs/costing-model.md §5-E] quote.priceModel 'moq': 기준 견적 단가 = 기본(1,000YD 원가)·2,000·
//    3,000·5,000YD, 품목에 원단 MOQ·MCQ와 서차지 원가(item.smallLot) 저장. 새 견적은 늘 이 방식 — 내수·수출 같은 방식
//    (대표님 "수출이랑 내수 동일한 시스템" 2026-12-13): 시장 구분을 바꿔도 방식은 그대로.
//    [견적 방식] 고르는 칸은 없앰 (대표님 "견적방식은 고르지 않고 '소량 견적'만 있으면 되" 2026-12-13 2차) —
//    예전 구간 방식(6구간) 견적은 6구간 그대로 보고·고침 ([현재 원가로 다시 계산]·원단 추가·시장 구분 전환 모두 6구간),
//    복제(다시 계산)할 때만 소량 견적 방식으로 바꿀지 물어봄 ([취소]면 원본 그대로)
//  · [시험성적서 포함/제외 — 2026-12-13 2차] 소량 견적 방식도 예전처럼 [시험성적서 제외] 버튼 (기본 포함 — 대표님 결정).
//    포함이면 단가 구간 컬러수(기본 단가 2 · 2,000·3,000YD 4 · 5,000YD 6컬러 — 원가 설정 이화학 컬러수)만큼 단가에,
//    MOQ 서차지에도 시험성적서 차이를 넣음. 제외면 단가·서차지에서 빼고 견적서에 '컬러당 금액 별도' 한 줄
//  · [소량 견적 — 2026-12-13] 별도 견적 줄의 한 종류 (row.smallOrder = { colorQtys 컬러별 수량 }) — 소량 견적 방식 견적에서만.
//    컬러마다 단가 = 단가 구간 판가 + MOQ 서차지 + MCQ 서차지 (정확한 수량 — surchargeModel.smallLotExact). [소량 견적] 창에서 넣고 고침
//    (previewSmallLotRow·handleSaveSmallLotRow·handleReleaseSmallLotRow). 시험성적서를 넣으면 실제 컬러수 × 1컬러 검사비 ÷ 총수량을
//    기본 단가 원가에 (모든 컬러 같은 금액). [현재 원가로 다시 계산]은 방식 그대로
//    · 거래 구분 quote.salesChannel 'brand'(기본)/'wholesale'(도매상 — YD당 정액 없음) · quote.showSurchargeTable (기본 끔)
//  · [열기 · 저장 · 삭제 — 2026-12-30, 고객 상담 useCounsel과 같은 방식] 화면에 띄운 견적(editingQuoteId)과 저장 안 한 변경(quoteDirty)을 이 훅이 들고 있음
//    — 두 PC가 같은 견적을 고치면 안 고친 칸 · 줄은 저장소 값 그대로 (quoteDocModel.mergeQuote), 같은 곳을 둘 다 고쳤으면 물어봄
//    — 삭제 · 저장은 저장소에서 된 것을 보고 나서 알림 (예전엔 삭제가 안 돼도 목록에서 사라지고 '삭제되었습니다'가 떴음)

const COLLECTION = 'quotes';
const GONE = '견적서를 찾을 수 없어요. 다른 곳에서 지웠을 수 있어요.';
const SAVING = '저장하는 중이에요. 잠시만 기다려 주세요.';
const snapshotOf = (q) => JSON.stringify(quoteCompareShape(q));

// 빈 견적서 초기 상태 (신규 작성 / "새 견적서" 초기화 공용 팩토리)
// validityOption 기본값 '2weeks' = 작성일로부터 2주
//  [2026-12-13] 새 견적은 내수·수출 모두 소량 견적 방식 — 구간 방식 빈 견적에 withPriceModel로 2,000YD 기본값·표시 구간을 채움
// 새 견적 = 소량 견적 방식 — 기본·2,000·3,000·5,000YD 기본 이익율·정액을 미리 넣어 둠
//  (2,000YD가 비어 있으면 withPriceModel이 3,000YD 값(₩800)을 따라가게 해서 기본값 ₩900이 안 들어갔음 — 2026-12-13 검토)
const makeBlankQuote = () => {
  const blank = makeBlankTiersQuote();
  const keys = MOQ_QUOTE_TIERS.map(t => t.key);
  return withPriceModel({
    ...blank,
    bulkMarginRate: { ...blank.bulkMarginRate, ...makeDefaultTierRates(keys) },
    marginAdd: { ...blank.marginAdd, ...makeDefaultTierAdds('KRW', undefined, keys) },
  }, PRICE_MODEL_MOQ);
};
const makeBlankTiersQuote = () => ({
  buyerName: '', attention: '', marketType: 'domestic',
  currency: 'KRW', date: todayLocalISO(),
  // 구간별 매출이익율·YD당 정액 기본값 (대표님 지정 2026-10-05, 2026-10-21 800YD → 700YD 같은 값)
  //  300·500YD 25% · 2,000원 / 700YD 23% · 1,500원 / 1,000YD 20% · 1,000원 / 3,000YD 20% · 800원 / 5,000YD 20% · 500원
  bulkMarginRate: makeDefaultTierRates(), marginAdd: makeDefaultTierAdds('KRW'),
  marginAddCurrency: 'KRW',                   // YD당 정액은 항상 원화로 적음 — 수출 견적은 견적 환율로 나눠 $로 더함
  shownTiers: [...DEFAULT_SHOWN_TIERS],      // 바이어 견적서에 보여줄 구간 (기본 500·700·1,000·3,000YD)
  excludeVisual: false, excludeChem: false,   // 기준 견적 전체: 외관검사·시험성적서(이화학) 제외
  customExcludeVisual: false, customExcludeChem: false, // 별도 견적 전체: 외관검사·시험성적서(이화학) 제외
  priceUnit: 'YD',                            // 바이어 견적서 단위 'YD' / 'M' (2026-11-16 — M는 PDF·엑셀과 화면 표를 M로 환산 · 원가 계산은 YD, quoteModel 6절)
  priceModel: PRICE_MODEL_TIERS,              // 견적 방식 (2026-12-13) — makeBlankQuote가 소량 견적 방식 'moq'로 바꿈 (내수·수출 같음)
  salesChannel: SALES_CHANNEL_BRAND,          // 거래 구분 — 브랜드 직거래(YD당 정액 더함) / 도매상(정액 없음)
  showSurchargeTable: false,                  // 소량 견적 방식: 바이어 견적서에 MOQ·MCQ 서차지 표 넣기 (기본 끔 — 끄면 '요청 시' 한 줄)
  remarks: '', items: [], customItems: [], validityOption: '2weeks'
});

// 별도 견적 줄 id
const newRowId = () => `cq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const DELETED_NOTE = '원단 리스트에 없는 품목(삭제된 원단 · 예전 개발 품목)이라 기준원가를 환율로만 환산함';
// 예전 문구 (2026-10-06 전 · 2026-11-29 전) — 예전 견적에 남아 있으면 새 문구를 붙일 때 빼서 같은 뜻의 경고가 두 줄 나오지 않게
const LEGACY_DELETED_NOTES = ['원단이 삭제되어 기준원가를 환율로만 환산함', '원단(또는 개발 의뢰)이 삭제되어 기준원가를 환율로만 환산함'];
const addNote = (warnings, note) => [...new Set([...(warnings || []).filter(w => !LEGACY_DELETED_NOTES.includes(w)), note])];
const isBlank = (v) => v === undefined || v === null || v === '';

// [800YD → 700YD — 2026-10-21] 예전 구간을 지금 구간으로 바꿀 때의 안내 말 (다시 계산·시장 구분 전환·복제 공용)
//  tierUpgrade: describeTierUpgrade 결과 — '800YD → 700YD' (예전 구간 견적이 아니면 '')
const tierUpgradeAsk = (tierUpgrade) => `예전 구간을 지금 구간으로 바꿔요: ${tierUpgrade} (이익율·정액·견적서 표시는 그대로 옮겨요)`;
const tierUpgradeDone = (tierUpgrade) => (tierUpgrade ? ` 예전 구간을 바꿨어요: ${tierUpgrade}` : '');
// 원단이 삭제된 기준 견적 품목은 다시 계산할 수 없어 새 구간(700YD) 단가가 없음 → 그 칸 '—' (itemsMissing: 그런 기준 견적 품목 수)
const tierUpgradeMissing = (tierUpgrade, itemsMissing) => (tierUpgrade && itemsMissing > 0 ? '기준 견적 품목은 새 구간 단가가 없어 \'—\'' : '');

// [소량 견적 방식 — 2026-12-13] 예전 구간 방식 견적을 복제(다시 계산)할 때 바꾸는 안내 말 (견적 방식 고르는 칸은 없앰 — 2026-12-13 2차)
const TO_MOQ_ASK = '소량 견적 방식으로 바꿔요 — 단가는 기본(MOQ~1,999YD)·2,000·3,000·5,000YD, 소량은 MOQ·MCQ 서차지';

// [견적 환율 원칙 — 대표님 결정 2026-10-03]
//  · 견적 품목의 기준원가는 넣을 때의 원가·견적 환율(exchangeRate)로 저장하고, 환율이 바뀌어도 자동으로 다시 계산하지 않음
//  · 다시 계산은 [현재 원가로 다시 계산] 버튼(handleRecalcQuote)·복제 때 확인했을 때·시장구분 전환 때만
//  · 별도 견적 줄은 수량·컬러를 바꾸면 그 줄만 견적 환율로 다시 계산 (새로 넣는 것과 같음)
//  · [2026-10-07] 공통 환율이 내수 환율·수출 환율 두 칸 → 견적 환율은 그 견적 시장의 환율로 정함
//    (내수 견적 = 내수 환율, 수출 견적 = 수출 환율. 시장 구분을 바꾸면 바꾼 시장의 지금 환율로 다시 계산)
//  exchangeRates: 화면 위 공통 환율 두 칸 { domestic, export }
//  savedQuotes: 저장소 견적들 — 열기 · 복제 · 저장할 때 합치기
export const useQuotation = (savedQuotes, savedFabrics, calculateCost, saveDocToCloud, deleteDocFromCloud, showToast, user, exchangeRates, calculateCostAtQty) => {
  const [quoteInput, setQuoteInput] = useState(makeBlankQuote);
  const [editingQuoteId, setEditingQuoteId] = useState(null);   // 저장된 견적을 열었으면 그 id (새 견적 · 복제본은 null)
  // 마지막으로 불러오거나 저장했을 때의 모양 — 지금 값과 다르면 '저장 안 한 변경'
  const [baseline, setBaseline] = useState(() => snapshotOf(makeBlankQuote()));
  const savingRef = useRef(false); // 저장 · 삭제 중 잠금 (빠르게 두 번 눌러도 한 번만)
  const screenRef = useRef(0);     // 화면에 띄운 견적이 바뀔 때마다 +1 — 저장을 기다리는 동안 다른 견적을 열었는지
  const quoteDirty = useMemo(() => snapshotOf(quoteInput) !== baseline, [quoteInput, baseline]);

  // 저장소 견적 — 늘 지금 것으로 (저장 · '저장할까요?'를 기다리는 동안 바뀐 것까지)
  const { findDoc, remember, forget } = useLiveDocs(savedQuotes);

  // 화면에 견적을 띄우고 그 모양을 기준으로 (base: 비교 기준이 따로 있을 때 — 복제본은 빈 양식)
  const show = (q, id, base = q) => {
    screenRef.current += 1;
    setQuoteInput(q);
    setEditingQuoteId(id);
    setBaseline(snapshotOf(base));
  };

  // 품목의 원단 찾기 — 없으면 undefined (삭제된 품목 · 예전 개발 의뢰 원가 견적 품목)
  const findFabric = (fabricId) => savedFabrics.find(f => String(f.id) === String(fabricId)) || undefined;
  // 다시 계산하지 못한 품목 글자 — '삭제된 원단 1개' · '예전 개발 품목 2개' (원가 견적 품목은 의뢰가 있어도 원단 리스트에 없음 — 2026-11-29)
  const missingLabel = (rows) => {
    const gone = (rows || []).filter(r => r && !findFabric(r.fabricId));
    const dev = gone.filter(r => r.sourceType === DEV_QUOTE_SOURCE).length;
    const del = gone.length - dev;
    return [del ? `삭제된 원단 ${del}개` : '', dev ? `예전 개발 품목 ${dev}개` : ''].filter(Boolean).join(' · ');
  };
  // 시장에 맞는 지금 공통 환율 — 내수 견적은 내수 환율, 수출 견적은 수출 환율
  const currentRateFor = (marketType) => rateForMarket(exchangeRates, marketType);
  // 이 견적의 환율 (품목을 넣을 때 기록. 아직 없으면 그 시장의 지금 환율)
  const quoteRateOf = (q) => Number(q?.exchangeRate) || currentRateFor(quoteMarket(q));
  const currencyOf = (marketType) => (marketType === 'export' ? 'USD' : 'KRW');
  // 기준 견적 외관검사·시험성적서 제외 — 두 방식 모두 버튼으로 (기본 포함 — 2026-12-13 2차. 소량 견적 방식에서 빼면 견적서에 컬러당 금액 한 줄)
  const excludeOf = (q) => ({ excludeVisual: q?.excludeVisual === true, excludeChem: q?.excludeChem === true });
  // 별도 견적 줄 계산 옵션 (견적 환율·시장·별도 견적 제외·견적 방식) — 줄 넣기·고치기·러닝 생지 창 공용
  const customOptsOf = (q) => ({ rate: quoteRateOf(q), marketType: q.marketType, exclude: getCustomExclude(q), priceModel: quotePriceModel(q), meter: isMeterQuote(q) });

  // 원가 엔진에 넘길 환율 — 수출 견적은 { 내수: 지금 내수 환율, 수출: 견적 환율 } (2026-12-13 2차)
  //  원단 MOQ 자동값은 내수 원가(원)로 정해서(surchargeModel) 원단 목록·원가 계산기와 같은 값이 되게. 수출 단가는 견적 환율 그대로
  const costRateOf = (rate, marketType) => (marketType === 'export' ? { domestic: currentRateFor('domestic'), export: rate } : rate);

  // MCQ = 원단 MCQ 한 값 (원가 엔진 calc.mcq — 원단에 직접 넣은 값, 없으면 100kg 기준 자동. 2026-12-13 대표님 "MCQ는 100kg 기준" ·
  //  "수출이랑 내수 동일") → 구간 방식·소량 견적 방식, 내수·수출 같은 값. 원단 MOQ는 소량 견적 방식 품목에만 같이
  const fabricSpec = (fabric, calc, { marketType = 'domestic', priceModel = PRICE_MODEL_TIERS } = {}) => {
    const lot = priceModel === PRICE_MODEL_MOQ ? smallLotOf(calc?.smallLot, marketType) : null;
    return {
      fabricId: fabric.id, article: fabric.article, itemName: fabric.itemName,
      widthCut: fabric.widthCut, widthFull: fabric.widthFull, gsm: fabric.gsm,
      gYd: calc?.theoreticalGYd ?? 0,
      mcqYd: lot ? lot.mcqYd : (Number(calc?.mcq?.yd) || MCQ_MIN_YD),
      ...(lot ? { moqYd: lot.moqYd } : {}),
      // 생지 러닝 아이템 (원단 관리 체크 — 소량 견적 방식만, 2026-12-13 7차): MOQ 없음 · 2,000YD 단가부터 (quoteModel 7-B절)
      ...(lot?.greigeRunning ? { greigeRunning: true } : {}),
      // 표시용 출처 (예전 개발 의뢰 원가 견적 품목 'devRequest' — 견적서 화면의 '개발' 배지. 지금 원단에는 없음)
      ...(fabric.sourceType ? { sourceType: fabric.sourceType } : {}),
    };
  };

  // 기준 견적 품목 생성. base = 영업 기준원가(원가 표 같은 구간의 finalCostYd), 판가는 calcQuotePrice에서 마진 적용.
  // marginRate = 원단별 매출이익율(%) — 일괄값을 기본으로 받아 표에서 개별 수정 가능.
  // ⚠️ 기준원가는 이 시점 값으로 품목에 저장(basePrice{구간})되고, 저장된 견적은 원가 설정·계산식·환율이 바뀌어도
  //    다시 계산하지 않음. costParts(원가 조각)는 외관검사·시험성적서 빼기를 다시 적용할 때만 씀.
  //  calc: 같은 원단·같은 환율로 이미 계산해 둔 원가 표 결과(calculateCost)가 있으면 넘겨받아 그대로 씀
  //   (원가 표와 판매가 미리보기가 원가 엔진을 두 번 돌리지 않게 — 예전 개발 의뢰 원가 견적 창에서 씀)
  //  tiers: 그 견적의 구간 (기본: 지금 구간). 예전 800YD 견적에 원단을 더 넣으면 800YD도 같은 가정(2컬러)으로 수량 계산
  //  priceModel: 'moq' 소량 견적 방식이면 원단 MOQ·MCQ와 서차지 원가(smallLot)를 같이 저장 (시험성적서는 excludeChem대로 — 기본 포함).
  //   2,000YD는 원가 표에 없어 원가 엔진이 같이 낸 값(calc.smallLot.tiers)을 씀
  const createQuoteItem = (fabric, { rate, marketType = 'domestic', marginRate, excludeVisual = false, excludeChem = false, tiers = QUOTE_TIERS, priceModel = PRICE_MODEL_TIERS } = {}) => {
    const currency = currencyOf(marketType);
    const keys = tiers.map(t => t.key);
    const moq = priceModel === PRICE_MODEL_MOQ;
    const safeMarginRate = toQuoteTierRate(marginRate, defaultTierRate, keys);
    const calc = calculateCost(fabric, costRateOf(rate, marketType));
    // calculateCost 반환값이 null/undefined일 때 방어 (삭제된 원단 등)
    if (!calc) {
      return {
        fabricId: fabric.id, article: fabric.article || 'N/A', itemName: fabric.itemName || '', widthCut: fabric.widthCut || 0, widthFull: fabric.widthFull || 0, gsm: fabric.gsm || 0,
        gYd: 0, mcqYd: 300, marginRate: safeMarginRate,
        ...Object.fromEntries(keys.map(k => [`basePrice${k}`, 0])),
        costWarnings: ['원가를 계산하지 못함 (기준원가 0)'],
      };
    }
    const costParts = {};
    const basePrices = {};
    let riskPct = 0;
    tiers.forEach(t => {
      // 원가 표 구간 결과를 그대로 씀 (원가 표에 없는 구간이면 소량 견적 계산 값 → 같은 가정으로 수량 계산 — 예전 800YD 등)
      const tc = (t.costKey && calc[t.costKey]) || calc.smallLot?.tiers?.[t.key]
        || (calculateCostAtQty ? calculateCostAtQty(fabric, t.qty, rate, { colors: t.colors, assumeMcq: t.assumeMcq }) : null);
      const parts = partsFromCost(tc?.[marketType]);
      riskPct = Number(tc?.riskPct) || riskPct;
      costParts[t.key] = parts;
      basePrices[`basePrice${t.key}`] = computeBaseFromParts(parts, tc?.riskPct, { excludeVisual, excludeChem }, currency);
    });
    const smallLot = moq ? smallLotOf(calc.smallLot, marketType) : null;
    return {
      ...fabricSpec(fabric, calc, { marketType, priceModel }),
      ...basePrices,
      ...(smallLot ? { smallLot } : {}),   // 원단 MOQ·MCQ · 경계별 서차지 원가 (견적 통화, 넣을 때 값 보존)
      costParts, riskPct,
      marginRate: safeMarginRate,   // 원단별 매출이익율(%) 구간별 객체 — 일괄값 기본, 표에서 구간마다 개별 수정 가능
      // '원가 확인 필요' 사유 (혼용률·미등록 원사·단가 0원 등) — 기준원가와 같이 이 시점 값으로 저장, 품목 표에 배지로 표시
      costWarnings: calc.costWarnings || [],
    };
  };

  // 별도 견적 줄 만들기 / 다시 계산 — 수량·컬러수를 그대로 원가 엔진에 넣음
  //  (컬러수만큼 이화학, 컬러당 생지가 최소 청구 kg 미만이면 염색 최소 청구가 자동으로 붙음)
  //  수량·컬러가 비었거나 0이면 기준원가 없이(null) 둠 → 판가 '—' (입력 중)
  //  exclude: 별도 견적 전체의 외관검사·시험성적서 제외 (줄마다 하던 예전 값은 버림)
  //  [러닝 생지 견적] row.running이 있으면 원사·편직은 생지 짠 수량으로 짠 원가, 염색은 컬러별 실제 수량.
  //   수량 = 컬러별 합계, 컬러 = 칸 수로 맞춰 둠 (견적서·견적 목록·출력 전 확인이 일반 줄과 같이 읽음)
  //  priceModel: 소량 견적 방식 견적이면 MCQ는 원단 MCQ (기준 견적과 같은 값 — fabricSpec)
  //  [소량 견적] row.smallOrder가 있고 소량 견적 방식이면 — 기준원가 = 총수량이 속한 단가 구간 원가 (MCQ 충족),
  //   시험성적서는 그 구간 가정 컬러수 대신 실제 컬러수 × 1컬러 검사비 ÷ 총수량 (모든 컬러 같은 금액 — 2026-12-13 2차, 별도 견적
  //   [시험성적서 제외]면 뺌 — 원가 조각 chem이 이 값이라 버튼으로 빼고 넣음),
  //   서차지 원가 = 정확한 수량으로 (smallCalc — MOQ 서차지 원가(이화학 뺌) · 컬러마다 MCQ 서차지 원가), 원단 MOQ·MCQ 스냅샷(smallLot)
  //   구간 방식 견적이면 소량 조건을 버리고 일반 줄 (수량 = 컬러별 합계 · 컬러 = 칸 수 그대로 — 고르게 나눈다고 봄)
  //  소량 견적 방식 견적의 줄에는 시험성적서 컬러당 원(chemFeePerColorKrw)을 적어 둠 — 별도 견적서만 뽑아도 '컬러당 금액' 줄이 나가게
  //  meter: M 견적서 — 소량 견적 줄의 단가 구간은 M 숫자로 고름 (견적서에 '2,000 M' 구간으로 나가서 — 1,850M는 2,023YD라도 기본 단가)
  const createCustomItem = (fabric, row, { rate, marketType = 'domestic', exclude = {}, priceModel = PRICE_MODEL_TIERS, meter = false }) => {
    const currency = currencyOf(marketType);
    const running = normalizeRunning(row.running);
    const smallOrder = !running && priceModel === PRICE_MODEL_MOQ ? normalizeSmallOrder(row.smallOrder) : null;
    const split = running || smallOrder;   // 컬러별 수량이 적힌 줄
    const qty = split ? sumColorQtys(split.colorQtys) : Math.round(Number(row.qty) || 0);
    const colors = split ? split.colorQtys.length : Math.round(Number(row.colors) || 0);
    const calc = calculateCost(fabric, costRateOf(rate, marketType));
    // 생지 러닝 아이템 — 지금 원단 값으로 (예전 줄에 남은 표시는 버림 — fabricSpec이 다시 적음)
    const grRunning = priceModel === PRICE_MODEL_MOQ && calc?.smallLot?.greigeRunning === true;
    const {
      excludeVisual: _oldVisual, excludeChem: _oldChem, running: _oldRunning, moqYd: _oldMoq,
      smallOrder: _oldSmall, smallCalc: _oldSmallCalc, smallLot: _oldSmallLot, greigeRunning: _oldGreige, ...rest
    } = row;
    const base = {
      ...rest,
      id: row.id || newRowId(),
      ...fabricSpec(fabric, calc, { marketType, priceModel }),
      qty: split ? qty : row.qty, colors: split ? colors : row.colors,
      ...(running ? { running } : {}),                                // 러닝 생지 줄만 (일반 줄에는 이 칸이 없음)
      ...(smallOrder ? { smallOrder } : {}),                          // 소량 견적 줄만
      marginRate: isBlank(row.marginRate) ? null : row.marginRate,   // 비우면 수량 구간의 견적 일괄값
      marginAdd: isBlank(row.marginAdd) ? null : row.marginAdd,      // 비우면 수량 구간의 견적 정액
      show: row.show !== false,                                       // 별도 견적서에 표시
      ...(priceModel === PRICE_MODEL_MOQ && calc?.smallLot ? { chemFeePerColorKrw: Number(calc.smallLot.chemFeePerColorKrw) || 0 } : {}),
      costWarnings: calc?.costWarnings || [],
    };
    if (!(qty > 0 && colors > 0) || !calculateCostAtQty) return { ...base, basePrice: null, costParts: null, dye: null };
    if (smallOrder) {
      const snap = smallLotOf(calc?.smallLot, marketType);
      const exact = smallLotExact((q, opts) => calculateCostAtQty(fabric, q, rate, opts), smallOrder.colorQtys, snap);
      // 단가 구간 — YD 견적서는 YD 합계, M 견적서는 M 합계로 (quoteModel.smallOrderTierKey) · 생지 러닝 아이템은 2,000YD부터
      const tierKey = smallOrderTierKey(smallOrder, meter, grRunning);
      const tierTc = calc?.smallLot?.tiers?.[tierKey]
        || calculateCostAtQty(fabric, (MOQ_QUOTE_TIERS.find(t => t.key === tierKey) || priceTierForQty(qty, grRunning)).qty, rate, { assumeMcq: true });
      // 시험성적서 = 실제 컬러수 × 1컬러 검사비 ÷ 총수량 (그 수량·컬러로 원가 엔진 — 단가 구간 가정 컬러수 대신)
      //  생지 러닝 아이템은 단가 구간 값 그대로 (2,000YD 단가 — 1,000YD 이하는 견적서에 '시험성적서 비용 별도', 7-B절)
      const chemTc = grRunning ? tierTc : calculateCostAtQty(fabric, qty, rate, { colorQtys: smallOrder.colorQtys });
      const tierParts = partsFromCost(tierTc?.[marketType]);
      const chemYd = Number(chemTc?.[marketType]?.chemYd) || 0;
      const costParts = { ...tierParts, raw: tierParts.raw - tierParts.chem + chemYd, chem: chemYd };
      return {
        ...base,
        qty, colors,
        costParts, riskPct: Number(tierTc?.riskPct) || 0,
        basePrice: computeBaseFromParts(costParts, tierTc?.riskPct, exclude, currency),
        ...(snap ? { smallLot: snap } : {}),
        smallCalc: { tierKey, moqCost: exact.moqCost, colors: exact.colors },
        dye: null,
      };
    }
    // 생지 러닝 아이템의 일반 줄 — 2,000YD보다 적어도 원사·편직·운임·이화학은 2,000YD 기준, 염색만 이 수량·컬러대로 (7-B절)
    //  ([러닝 생지 견적] 줄은 넣은 생지 짠 수량 그대로)
    const runningFrom = grRunning && !running ? GREIGE_RUNNING_START_QTY : 0;
    const tc = calculateCostAtQty(fabric, qty, rate, { ...customRowCostOpts({ running, colors }), ...(runningFrom > 0 ? { runningFromQty: runningFrom } : {}) });
    const costParts = partsFromCost(tc?.[marketType]);
    return {
      ...base,
      qty, colors,
      costParts, riskPct: Number(tc?.riskPct) || 0,
      basePrice: computeBaseFromParts(costParts, tc?.riskPct, exclude, currency),
      dye: tc?.dye ? {
        perColorKg: tc.dye.perColorKg, perColorFinishedKg: tc.dye.perColorFinishedKg, // 최소 청구 판단은 완성 kg (2026-12-13)
        minKg: tc.dye.minKg, minApplied: tc.dye.minApplied, billedKg: tc.dye.billedKg,
        // 러닝 생지 줄: 컬러별 생지 kg (염색 최소 청구 안내용, 소수 첫째 자리)
        ...(tc.dye.perColor ? { perColorKgs: tc.dye.perColor.map(c => Math.round(c.kg * 10) / 10) } : {}),
      } : null,
    };
  };

  // 기준 견적 품목을 지금 원가로 다시 만들기 (원단이 삭제된 품목은 그대로 두고 개수만 셈)
  //  toUsd: 통화가 바뀔 때(true = 원→$, false = $→원) 삭제된 원단 품목의 기준원가를 환율로만 환산 (null = 통화 그대로)
  //  convRate: 그 원↔$ 환산에 쓰는 환율 (없으면 rate) — 시장 구분 전환 때 '수출 쪽' 환율 (handleQuoteSettingChange)
  //  priceModel: 그 견적의 방식 (소량 견적 방식이면 기본·2,000·3,000·5,000YD + 원단 MOQ·MCQ)
  const rebuildItems = (items, rate, marketType, toUsd = null, exclude = {}, convRate = rate, priceModel = PRICE_MODEL_TIERS) => {
    let missing = 0;
    const tiers = getQuoteTiers({ priceModel });
    const next = (items || []).map(item => {
      const fabric = findFabric(item.fabricId);
      if (fabric) return createQuoteItem(fabric, { rate, marketType, marginRate: item.marginRate, ...exclude, tiers, priceModel });
      missing++;
      if (toUsd === null) return item;
      // 원단이 삭제된 품목: 통화만 바꿈. 원가 조각이 있으면 환산한 조각으로 기준원가를 다시 만듦
      //  (반올림된 기준원가를 나누면 나중에 제외 버튼을 눌렀을 때 값과 어긋남) — 조각이 없는 구간만 기준원가를 바로 환산
      const patch = {};
      const parts = item.costParts
        ? Object.fromEntries(Object.entries(item.costParts).map(([k, pt]) => [k, convertCostParts(pt, toUsd, convRate)]))
        : null;
      if (parts) patch.costParts = parts;
      // 품목에 남아 있는 구간 값은 모두 환산 (예전 800YD 값 포함 — 통화가 섞여 남지 않게)
      ALL_QUOTE_TIER_KEYS.forEach(k => {
        if (parts?.[k]) { patch[`basePrice${k}`] = computeBaseFromParts(parts[k], item.riskPct, exclude, toUsd ? 'USD' : 'KRW'); return; }
        const v = getBasePrice(item, k);
        if (v !== null) patch[`basePrice${k}`] = convertBasePrice(v, toUsd, convRate);
      });
      // 원단 MOQ·MCQ 서차지 원가도 그 통화로 (예전엔 옛 통화로 남아 '+$850'처럼 찍힘 — 2026-12-13 2차)
      if (item.smallLot) patch.smallLot = convertSmallLotSnap(item.smallLot, toUsd, convRate);
      return { ...item, ...patch, costWarnings: addNote(item.costWarnings, DELETED_NOTE) };
    });
    return { items: next, missing };
  };

  // 별도 견적 줄을 지금 원가로 다시 계산 (줄의 수량·컬러·이익율·정액·표시는 그대로)
  //  toUsd: 통화가 바뀔 때 원단이 삭제된 줄의 기준원가 환산 / addToUsd: 줄에 직접 넣은 정액을 환산할 때만 (예전 $ 정액 → 원화)
  //  convRate: 그 원↔$ 환산에 쓰는 환율 (없으면 rate) — rebuildItems와 같음 · meter: M 견적서 (소량 견적 줄 단가 구간을 M로)
  // 견적서 단위 [YD | M] (2026-11-16) — 소량 견적 줄은 단가 구간을 그 단위 합계로 고르므로(1,850M = 기본 단가 / 2,023YD = 2,000YD)
  //  단위를 바꾸면 구간이 바뀌는 줄만 지금 원가로 다시 만듦 (2026-12-13 검토 — 전엔 [다시 계산] 전까지 예전 구간 단가가 남았음)
  //  원단이 지워진 줄은 다시 못 만들어 그대로 두고 알림
  const handlePriceUnitChange = (value) => {
    const unit = value === 'M' ? 'M' : 'YD';
    if (quoteUnit(quoteInput) === unit) return;
    const next = { ...quoteInput, priceUnit: unit };
    let changed = 0;
    let missing = 0;
    const customItems = isMoqQuote(next)
      ? (next.customItems || []).map(row => {
        if (!isSmallLotRow(row) || smallOrderTierKey(row.smallOrder, unit === 'M', row.greigeRunning === true) === row.smallCalc?.tierKey) return row;
        const fabric = findFabric(row.fabricId);
        if (!fabric) { missing++; return row; }
        changed++;
        return { ...createCustomItem(fabric, row, customOptsOf(next)), id: row.id };
      })
      : next.customItems;
    setQuoteInput({ ...next, customItems });
    if (missing > 0) showToast(`소량 견적 ${missing}줄은 원단이 지워져 단가 구간을 못 바꿨어요 — 그 줄을 다시 넣어 주세요.`, 'error');
    else if (changed > 0) showToast(`견적서 단위를 ${unit}로 바꿔 소량 견적 ${changed}줄의 단가 구간을 다시 골랐어요 (${unit} 합계 기준).`, 'success');
  };

  const rebuildCustomItems = (rows, rate, marketType, toUsd = null, exclude = {}, addToUsd = null, convRate = rate, priceModel = PRICE_MODEL_TIERS, meter = false) => {
    let missing = 0;
    const next = (rows || []).map(row => {
      const marginAdd = (addToUsd !== null && !isBlank(row.marginAdd)) ? convertAmount(row.marginAdd, addToUsd, convRate) : row.marginAdd;
      const fabric = findFabric(row.fabricId);
      if (fabric) return createCustomItem(fabric, { ...row, marginAdd }, { rate, marketType, exclude, priceModel, meter });
      missing++;
      if (toUsd === null) return row;
      const patch = { marginAdd };
      // 원가 조각이 있으면 환산한 조각으로 기준원가 (기준 견적 품목과 같은 방식)
      if (row.costParts) {
        patch.costParts = convertCostParts(row.costParts, toUsd, convRate);
        patch.basePrice = computeBaseFromParts(patch.costParts, row.riskPct, exclude, toUsd ? 'USD' : 'KRW');
      } else if (!isBlank(row.basePrice)) {
        patch.basePrice = convertBasePrice(row.basePrice, toUsd, convRate);
      }
      // 소량 견적 줄 — 원단 MOQ·MCQ 서차지 원가 · 정확한 서차지 원가도 그 통화로 (rebuildItems와 같음)
      if (row.smallLot) patch.smallLot = convertSmallLotSnap(row.smallLot, toUsd, convRate);
      if (row.smallCalc) patch.smallCalc = convertSmallCalc(row.smallCalc, toUsd, convRate);
      return { ...row, ...patch, costWarnings: addNote(row.costWarnings, DELETED_NOTE) };
    });
    return { rows: next, missing };
  };

  const handleQuoteSettingChange = (field, value) => {
    if (field === 'priceUnit') { handlePriceUnitChange(value); return; }
    if (field !== 'marketType') {
      setQuoteInput(prev => ({ ...prev, [field]: value }));
      return;
    }
    if (value === quoteInput.marketType) return;
    // 시장 구분(내수/수출) 변경: 기준원가는 통화·관세 기준이 달라 다시 계산해야 함 → 확인 후 '바꾼 시장의 지금 환율'로 계산
    //  (2026-10-07 대표님 결정 — 내수 → 수출이면 지금 수출 환율, 수출 → 내수면 지금 내수 환율. 예전엔 그 견적의 환율 그대로)
    //  YD당 정액은 원화로 적어 두므로 그대로 (수출이면 판매가 낼 때 견적 환율로 나눔).
    //  예전 수출 견적($로 적은 정액)을 내수로 바꿀 때만 그 견적의 환율로 원화로 바꿔 두고, 그다음부터는 원화로 적음.
    //  [2026-10-21] 다시 계산하므로 예전 800YD 견적은 700YD로 바꿈 (upgradeQuoteTiers — 이익율·정액·견적서 표시는 700YD로)
    const items = quoteInput.items || [];
    const rows = quoteInput.customItems || [];
    const hasItems = items.length > 0 || rows.length > 0;
    const convertAdd = getMarginAddCurrency(quoteInput) === 'USD' && value !== 'export';
    const hasAdd = convertAdd && (getQuoteTierKeys(quoteInput).some(t => Number(quoteInput.marginAdd?.[t]) > 0) || rows.some(r => Number(r.marginAdd) > 0));
    if (items.length > 0 && !isNewMarginModel(quoteInput)) {
      showToast('아주 옛날 방식(추가 마크업) 견적이라 시장 구분을 바꿀 수 없어요. 새 견적으로 작성해 주세요.', 'error');
      return;
    }
    const toUsd = value === 'export';
    const oldRate = quoteRateOf(quoteInput);
    const rate = currentRateFor(value);
    // 원↔$ 환산(원단이 삭제된 품목·예전 $ 정액)은 '수출 쪽' 환율로 — 내수 → 수출은 새 수출 환율, 수출 → 내수는 그 $를 낸 견적 환율
    const convRate = toUsd ? rate : oldRate;
    const tierUpgrade = describeTierUpgrade(quoteInput);
    const rateChanges = describeCustomRateChanges(quoteInput);   // 구간이 바뀌어 이익율이 달라지는 별도 견적 줄 (이익율 빈칸)
    // [2026-12-13] 내수·수출 같은 방식 — 시장을 바꿔도 견적 방식은 그대로 (소량 견적 줄도 바꾼 시장으로 다시 계산)
    const nextModel = quotePriceModel(quoteInput);
    if ((hasItems || hasAdd) && !window.confirm(
      `시장 구분을 ${toUsd ? '수출($)' : '내수(₩)'}로 바꿉니다.\n\n` +
      (hasItems ? `· 기준 견적·별도 견적 단가를 현재 원가로 다시 계산해요\n   적용 환율: ₩${num(oldRate)} → ₩${num(rate)} (지금 ${rateLabel(value)})\n` : '') +
      (tierUpgrade ? `· ${tierUpgradeAsk(tierUpgrade)}\n` : '') +
      (rateChanges ? `· ${rateChanges}\n` : '') +
      (hasAdd ? `· 예전 수출 견적의 YD당 정액($)을 이 견적의 환율 ₩${num(convRate)}로 원화로 바꿔요\n` : '') +
      `\n계속할까요?`
    )) return;
    const src = withPriceModel(upgradeQuoteTiers(quoteInput), nextModel);
    const rebuilt = rebuildItems(src.items, rate, value, toUsd, excludeOf(src), convRate, nextModel);
    const rebuiltRows = rebuildCustomItems(rows, rate, value, toUsd, getCustomExclude(src), convertAdd ? false : null, convRate, nextModel, isMeterQuote(src));
    setQuoteInput(prev => {
      const up = withPriceModel(upgradeQuoteTiers(prev), nextModel);
      return {
        ...up,
        marketType: value,
        currency: currencyOf(value),
        // 품목이 있으면 바꾼 시장의 환율로 다시 계산했으니 그 환율. 없으면 비워 둠 → 처음 넣는 품목 때 그 시장의 지금 환율
        exchangeRate: hasItems ? rate : null,
        ...(convertAdd ? { marginAdd: convertMarginAdd(up.marginAdd, false, convRate, getQuoteTierKeys(up)) } : {}),   // 그 견적의 구간 (소량 견적 방식이면 2,000YD 포함)
        marginAddCurrency: 'KRW',
        items: rebuilt.items,
        customItems: rebuiltRows.rows,
      };
    });
    const missing = rebuilt.missing + rebuiltRows.missing;
    const noNewTier = tierUpgradeMissing(tierUpgrade, rebuilt.missing);
    if (missing > 0) showToast(`${missingLabel([...(src.items || []), ...rows])}는 원가를 다시 계산하지 못해 환율로만 환산했어요.${noNewTier ? ` (${noNewTier})` : ''}${tierUpgradeDone(tierUpgrade)}`, 'error');
    else if (tierUpgrade) showToast(`시장 구분을 바꿨어요.${tierUpgradeDone(tierUpgrade)}`, 'success');
  };

  // [현재 원가로 다시 계산] — 견적 단가는 저장 당시 값 그대로가 원칙이라, 누를 때만 지금 원가·지금 환율로 다시 계산.
  //  지금 환율 = 그 견적 시장의 공통 환율 (내수 견적 = 내수 환율, 수출 견적 = 수출 환율)
  //  매출이익율·YD당 정액은 그대로 (YD당 정액은 견적 통화 금액이라 환율이 바뀌어도 그대로). 별도 견적 줄도 같이.
  //  [2026-10-21] 예전 800YD 견적은 이때 700YD로 바꿈 (upgradeQuoteTiers — 800YD의 이익율·정액·견적서 표시는 700YD로)
  const handleRecalcQuote = () => {
    const items = quoteInput.items || [];
    const rows = quoteInput.customItems || [];
    const total = items.length + rows.length;
    if (total === 0) { showToast('다시 계산할 품목이 없습니다.', 'error'); return; }
    if (items.length > 0 && !isNewMarginModel(quoteInput)) {
      showToast('아주 옛날 방식(추가 마크업) 견적이라 다시 계산할 수 없어요. 새 견적으로 작성해 주세요.', 'error');
      return;
    }
    const market = quoteMarket(quoteInput);
    const rate = currentRateFor(market);
    const oldRate = Number(quoteInput.exchangeRate) || null;
    const tierUpgrade = describeTierUpgrade(quoteInput);
    const rateChanges = describeCustomRateChanges(quoteInput);   // 구간이 바뀌어 이익율이 달라지는 별도 견적 줄 (이익율 빈칸)
    if (!window.confirm(
      `기준 견적 ${items.length}개 · 별도 견적 ${rows.length}줄의 기준원가를 지금 원가(원가 설정·원사 단가)로 다시 계산합니다.\n` +
      `적용 환율: ${oldRate ? `₩${num(oldRate)}` : '기록 없음'} → ₩${num(rate)} (지금 ${rateLabel(market)})\n` +
      (tierUpgrade ? `${tierUpgradeAsk(tierUpgrade)}\n` : '') +
      `매출이익율과 YD당 정액은 그대로 둡니다.${rateChanges ? `\n단, ${rateChanges}` : ''}\n\n계속할까요?`
    )) return;
    const src = upgradeQuoteTiers(quoteInput);
    const model = quotePriceModel(src);   // 견적 방식은 그대로 (2026-12-13 — 예전 구간 방식 수출 견적도 구간 방식 그대로)
    const rebuilt = rebuildItems(src.items, rate, src.marketType, null, excludeOf(src), rate, model);
    const rebuiltRows = rebuildCustomItems(rows, rate, src.marketType, null, getCustomExclude(src), null, rate, model, isMeterQuote(src));
    setQuoteInput(prev => ({ ...upgradeQuoteTiers(prev), exchangeRate: rate, items: rebuilt.items, customItems: rebuiltRows.rows }));
    const missing = rebuilt.missing + rebuiltRows.missing;
    const noNewTier = tierUpgradeMissing(tierUpgrade, rebuilt.missing);
    showToast(
      missing > 0
        ? `${total - missing}개를 다시 계산했어요. (${missingLabel([...(src.items || []), ...rows])}는 그대로${noNewTier ? ` — ${noNewTier}` : ''})${tierUpgradeDone(tierUpgrade)}`
        : `${total}개를 지금 원가로 다시 계산했어요.${tierUpgradeDone(tierUpgrade)}`,
      missing > 0 ? 'error' : 'success'
    );
  };

  // 구간별 YD당 정액(원/$) 입력 — 추가 영업마진(전체 적용). kind: 'add'
  const handleQuoteMarginChange = (kind, tier, value) => {
    const field = kind === 'rate' ? 'marginRate' : 'marginAdd';
    const v = Math.max(0, Number(value) || 0);
    setQuoteInput(prev => ({ ...prev, [field]: { ...(prev[field] || {}), [tier]: v } }));
  };

  // 일괄 매출이익율(%) — 특정 구간(tier)을 모든 원단의 같은 구간에 일괄 적용 (개별 수정분도 덮어씀). 0~99로 clamp.
  //  구간은 그 견적의 구간 (예전 800YD 견적은 800YD 그대로 — 700YD 값이 생기면 예전 견적이 아니게 되므로)
  const handleBulkMarginRateChange = (tier, value) => {
    const v = Math.min(99, Math.max(0, Number(value) || 0));
    setQuoteInput(prev => {
      const keys = getQuoteTierKeys(prev);
      const bulk = toQuoteTierRate(prev.bulkMarginRate, defaultTierRate, keys);
      return {
        ...prev,
        bulkMarginRate: { ...bulk, [tier]: v },
        items: (prev.items || []).map(it => ({
          ...it,
          marginRate: { ...toQuoteTierRate(it.marginRate, (k) => bulk[k], keys), [tier]: v }
        }))
      };
    });
  };

  // 원단별 매출이익율(%) 개별 수정 — 특정 원단의 특정 구간(tier)만 변경. 0~99로 clamp.
  const handleQuoteItemMarginChange = (index, tier, value) => {
    const v = Math.min(99, Math.max(0, Number(value) || 0));
    setQuoteInput(prev => {
      const items = [...(prev.items || [])];
      if (!items[index]) return prev;
      const keys = getQuoteTierKeys(prev);
      const bulk = toQuoteTierRate(prev.bulkMarginRate, defaultTierRate, keys);
      items[index] = { ...items[index], marginRate: { ...toQuoteTierRate(items[index].marginRate, (k) => bulk[k], keys), [tier]: v } };
      return { ...prev, items };
    });
  };

  // 바이어 견적서에 보여줄 구간 켜고 끄기 (1개 이상). 켠 구간이 예전 품목에 없으면 다시 계산 안내
  const handleToggleShownTier = (key) => {
    const cur = getShownTiers(quoteInput).map(t => t.key);
    const on = cur.includes(key);
    if (on && cur.length <= 1) { showToast('견적서에 보여줄 구간은 1개 이상이어야 해요.', 'error'); return; }
    const next = getQuoteTierKeys(quoteInput).filter(k => (k === key ? !on : cur.includes(k)));
    setQuoteInput(prev => ({ ...prev, shownTiers: next }));
    if (!on) {
      const lacking = (quoteInput.items || []).filter(it => getBasePrice(it, key) === null).length;
      if (lacking > 0) showToast(`예전에 넣은 품목 ${lacking}개는 이 구간 단가가 없어요. [현재 원가로 다시 계산]을 누르면 채워져요.`, 'info');
    }
  };

  // 구간별 매출이익율·YD당 정액을 기본값으로 (품목별로 바꾼 이익율도 기본값으로) — 그 견적의 구간 (예전 800YD 견적은 800YD 기본값)
  const handleResetTierDefaults = () => {
    const tiers = getQuoteTiers(quoteInput);
    const keys = tiers.map(t => t.key);
    if (!window.confirm(
      '구간별 매출이익율·YD당 정액을 기본값으로 되돌립니다.\n' +
      `(${describeTierDefaults(tiers)}${quoteInput.currency === 'USD' ? ' — 수출은 판매가를 낼 때 견적 환율로 환산' : ''})\n` +
      '품목마다 따로 바꾼 이익율도 기본값으로 바뀌어요. 계속할까요?'
    )) return;
    const rates = makeDefaultTierRates(keys);
    const rate = quoteRateOf(quoteInput);
    // 기본 정액은 원화. 예전 수출 견적($ 정액)이면 줄에 직접 넣은 정액도 원화로 바꿔 둠
    const wasUsdAdd = getMarginAddCurrency(quoteInput) === 'USD';
    setQuoteInput(prev => ({
      ...prev,
      bulkMarginRate: rates,
      marginAdd: makeDefaultTierAdds('KRW', undefined, keys),
      marginAddCurrency: 'KRW',
      items: (prev.items || []).map(it => ({ ...it, marginRate: { ...rates } })),
      ...(wasUsdAdd ? {
        customItems: (prev.customItems || []).map(r => (isBlank(r.marginAdd) ? r : { ...r, marginAdd: convertAmount(r.marginAdd, false, rate) })),
      } : {}),
    }));
    showToast('구간별 이익율·정액을 기본값으로 바꿨어요.', 'success');
  };

  // 기준 견적 전체 — 외관검사 / 시험성적서(이화학) 제외. 원가 조각으로 기준원가만 다시 만듦 (다른 원가는 그대로)
  //  field: 'excludeVisual' | 'excludeChem'
  //  원가 조각이 없는 예전 품목이 하나라도 있으면 바꾸지 않음 — 단가는 그대로인데 견적서에만 'NOT INCLUDED'가
  //  찍히는 일 방지. [현재 원가로 다시 계산]을 먼저 하면 모든 품목에 원가 조각이 생김
  const handleQuoteExcludeChange = (field, checked) => {
    const noParts = (quoteInput.items || []).filter(it => !it.costParts).length;
    if (noParts > 0) {
      showToast(`예전에 넣은 품목 ${noParts}개는 원가 조각이 없어 제외를 적용할 수 없어요. [현재 원가로 다시 계산]을 먼저 눌러 주세요.`, 'error');
      return;
    }
    const exclude = { ...excludeOf(quoteInput), [field]: checked };
    const currency = quoteInput.currency;
    const items = (quoteInput.items || []).map(it => {
      const patch = {};
      // 품목에 원가 조각이 있는 구간 모두 (예전 800YD 견적의 800YD 포함)
      ALL_QUOTE_TIER_KEYS.forEach(k => {
        if (it.costParts[k]) patch[`basePrice${k}`] = computeBaseFromParts(it.costParts[k], it.riskPct, exclude, currency);
      });
      return { ...it, ...patch };
    });
    setQuoteInput(prev => ({ ...prev, [field]: checked, items }));
  };

  // 아주 옛날(추가 마크업 extraMargin) 견적인지 — 원단을 더 넣으면 기존 품목 단가가 새 방식으로 바뀌므로 추가를 막음
  const isLegacyQuote = () => (quoteInput.items || []).length > 0 && !isNewMarginModel(quoteInput);
  const blockLegacyAdd = () => {
    if (!isLegacyQuote()) return false;
    showToast('아주 옛날 방식(추가 마크업) 견적이라 원단을 더 넣을 수 없어요. 새 견적으로 작성해 주세요.', 'error');
    return true;
  };

  const handleAddFabricToQuote = (fabricId) => {
    if (blockLegacyAdd()) return;

    // [기획 요구사항 2] 중복 추가 방어 로직
    const isDuplicate = (quoteInput.items || []).some(item => String(item.fabricId) === String(fabricId));
    if (isDuplicate) { showToast("이미 추가된 품목입니다. 기존 항목을 확인해 주세요.", 'error'); return; }

    const fabric = findFabric(fabricId);
    if (!fabric) return;
    // 추가 항목은 견적의 기존 환율(있으면)로 계산 → 한 견적 안 항목들의 환율 일관성 유지(옛 견적에 추가해도 혼재 방지)
    //  처음 넣는 품목이면 그 시장의 지금 환율 (내수 환율 / 수출 환율)
    const rate = quoteRateOf(quoteInput);
    // 구간은 그 견적의 구간 (예전 800YD 견적이면 800YD도 계산 — 견적 안 품목 구간을 같게)
    const newItem = createQuoteItem(fabric, { rate, marketType: quoteInput.marketType, marginRate: quoteInput.bulkMarginRate, ...excludeOf(quoteInput), tiers: getQuoteTiers(quoteInput), priceModel: quotePriceModel(quoteInput) });
    setQuoteInput(prev => ({ ...prev, exchangeRate: prev.exchangeRate || rate, items: [...(prev.items || []), newItem] }));
    const warns = newItem.costWarnings || [];
    if (warns.length > 0) showToast(`원단이 추가되었습니다. ⚠ 원가 확인 필요 — ${warns[0]}`, 'error');
    else showToast(`원단이 추가되었습니다.`, 'success');
  };

  // Article 입력(Enter) · 복사해서 붙여넣기 — 여러 개면 한꺼번에. target: 'standard' 기준 견적 / 'custom' 별도 견적
  //  글에서 Article을 읽는 규칙은 고객 상담과 같음 (엑셀 세로 · 가로 · 여러 칸 · 쉼표 — counselModel.fabricsFromPastedText)
  //  반환: 원단 관리에 없어서 못 넣은 Article들 — 화면이 붙여넣기 칸 아래에 보여 줌
  const handleGridPaste = (text, target = 'standard') => {
    if (blockLegacyAdd()) return [];
    const { fabrics, notFound } = fabricsFromPastedText(text, savedFabrics);
    if (fabrics.length === 0) {
      if (notFound.length > 0) showToast(`원단 관리에 없는 Article이라 넣지 못했어요. (${notFound.length}개)`, 'error');
      else showToast('붙여넣은 글에 Article이 없어요.', 'error');
      return notFound;
    }
    if (target === 'custom') {
      const { rows, duplicates } = addCustomRows(fabrics);
      toastCustomAdded(rows, duplicates);
      return notFound;
    }
    // 같은 원단은 한 줄만 — 이미 담긴 원단은 건너뜀
    const existing = new Set((quoteInput.items || []).map(it => String(it.article).toUpperCase()));
    const fresh = fabrics.filter(f => !existing.has(String(f.article).toUpperCase()));
    const duplicates = fabrics.length - fresh.length;
    if (fresh.length === 0) { showToast(`이미 추가된 품목입니다. (중복 제외됨: ${duplicates}건)`, 'error'); return notFound; }
    // 추가 항목은 견적의 기존 환율(있으면)로 계산 → 환율 일관성 유지 (처음이면 그 시장의 지금 환율)
    //  구간도 그 견적의 구간 (예전 800YD 견적이면 800YD)
    const rate = quoteRateOf(quoteInput);
    const tiers = getQuoteTiers(quoteInput);
    const newItems = fresh.map(fabric => createQuoteItem(fabric, { rate, marketType: quoteInput.marketType, marginRate: quoteInput.bulkMarginRate, ...excludeOf(quoteInput), tiers, priceModel: quotePriceModel(quoteInput) }));
    setQuoteInput(prev => ({ ...prev, exchangeRate: prev.exchangeRate || rate, items: [...(prev.items || []), ...newItems] }));
    const warned = newItems.filter(it => (it.costWarnings || []).length > 0).length;
    const head = newItems.length === 1 ? `${newItems[0].article} 추가 완료` : `${newItems.length}개의 원단이 일괄 추가되었습니다.`;
    showToast(
      `${head}${duplicates > 0 ? ` (중복 제외됨: ${duplicates}건)` : ''}${warned > 0 ? ` ⚠ 원가 확인 필요 ${warned}개 — 표의 빨간 배지 확인` : ''}`,
      warned > 0 ? 'error' : 'success'
    );
    return notFound;
  };

  const handleRemoveItemFromQuote = (index) => {
    const newItems = quoteInput.items.filter((_, i) => i !== index);
    setQuoteInput({ ...quoteInput, items: newItems });
  };

  // 기준 견적에서 체크한 품목 삭제 (fabricId 목록)
  // 반환: 뺐으면 true (취소면 false — 화면의 체크 선택은 그대로)
  const handleRemoveItemsFromQuote = (fabricIds) => {
    const ids = new Set((fabricIds || []).map(String));
    if (ids.size === 0) return false;
    if (!window.confirm(`기준 견적에서 품목 ${ids.size}개를 뺄까요?`)) return false;
    setQuoteInput(prev => ({ ...prev, items: (prev.items || []).filter(it => !ids.has(String(it.fabricId))) }));
    return true;
  };

  // ── 별도 견적 ──
  // 원단들을 별도 견적 줄로 추가 (수량 300YD · 2컬러로 시작). 기준 견적처럼 같은 원단은 한 줄만 — 이미 있으면 건너뜀
  //  M 견적서는 300M · 2컬러로 시작 (= 328YD로 계산, 2026-11-16)
  const addCustomRows = (fabrics) => {
    if (blockLegacyAdd()) return { rows: [], duplicates: 0, blocked: true };
    const existing = new Set((quoteInput.customItems || []).map(r => String(r.fabricId)));
    const fresh = [];
    let duplicates = 0;
    fabrics.forEach(f => {
      if (existing.has(String(f.id))) { duplicates++; return; }
      existing.add(String(f.id));
      fresh.push(f);
    });
    if (fresh.length === 0) return { rows: [], duplicates };
    const rate = quoteRateOf(quoteInput);
    const startQty = isMeterQuote(quoteInput) ? fromUnitQty(DEFAULT_CUSTOM_QTY, quoteInput) : DEFAULT_CUSTOM_QTY;
    const rows = fresh.map(f => createCustomItem(f, { qty: startQty, colors: DEFAULT_CUSTOM_COLORS }, customOptsOf(quoteInput)));
    setQuoteInput(prev => ({ ...prev, exchangeRate: prev.exchangeRate || rate, customItems: [...(prev.customItems || []), ...rows] }));
    return { rows, duplicates };
  };

  // 추가 결과 알림 (기준 견적 추가와 같은 문구 규칙)
  const toastCustomAdded = (rows, duplicates, extra = '') => {
    if (rows.length === 0) {
      if (duplicates > 0) showToast(`이미 별도 견적에 있는 원단이에요. (중복 제외됨: ${duplicates}건)${extra}`, 'error');
      return;
    }
    const warned = rows.filter(r => (r.costWarnings || []).length > 0).length;
    const start = `${num(DEFAULT_CUSTOM_QTY)}${quoteUnit(quoteInput)} · ${DEFAULT_CUSTOM_COLORS}컬러로 시작`; // M 견적서는 300M
    const head = rows.length === 1 ? `${rows[0].article} — 별도 견적에 넣었어요 (${start})` : `별도 견적에 ${rows.length}줄을 넣었어요 (${start})`;
    showToast(
      `${head}${duplicates > 0 ? ` (중복 제외됨: ${duplicates}건)` : ''}${extra}${warned > 0 ? ` ⚠ 원가 확인 필요 ${warned}개` : ''}`,
      warned > 0 ? 'error' : 'success'
    );
  };

  // 기준 견적에서 체크한 품목 → 별도 견적으로 복사
  // 반환: 복사했으면(이미 있던 원단 포함) true — 막혔거나 복사할 원단이 없으면 false (체크 선택 그대로)
  const handleCopyToCustom = (fabricIds) => {
    const ids = (fabricIds || []).map(String);
    if (ids.length === 0) { showToast('기준 견적에서 복사할 원단을 체크해 주세요.', 'error'); return false; }
    const fabrics = [];
    let deleted = 0;
    ids.forEach(id => { const f = findFabric(id); if (f) fabrics.push(f); else deleted++; });
    const { rows, duplicates, blocked } = addCustomRows(fabrics);
    if (blocked) return false;
    const goneLabel = deleted > 0 ? missingLabel((quoteInput.items || []).filter(it => ids.includes(String(it.fabricId)))) : '';
    if (rows.length === 0 && duplicates === 0 && deleted > 0) { showToast(`원단 리스트에 없는 품목(${goneLabel})이라 별도 견적으로 복사할 수 없어요.`, 'error'); return false; }
    toastCustomAdded(rows, duplicates, deleted > 0 ? ` (${goneLabel} 제외)` : '');
    return true;
  };

  // 원단 검색 팝업에서 별도 견적에 추가 (이미 있으면 '추가됨'으로 막힘 — 기준 견적과 같음)
  const handleAddCustomFabric = (fabricId) => {
    const fabric = findFabric(fabricId);
    if (!fabric) return;
    const { rows, duplicates, blocked } = addCustomRows([fabric]);
    if (!blocked) toastCustomAdded(rows, duplicates);
  };

  // 별도 견적 전체 — 외관검사 / 시험성적서(이화학) 제외. 원가 조각으로 모든 줄의 기준원가만 다시 만듦
  //  field: 'excludeVisual' | 'excludeChem'
  const handleCustomExcludeChange = (field, checked) => {
    const noParts = (quoteInput.customItems || []).filter(r => !r.costParts && r.basePrice !== null && r.basePrice !== undefined).length;
    if (noParts > 0) {
      showToast(`원가 조각이 없는 별도 견적 줄 ${noParts}개가 있어 제외를 적용할 수 없어요. [현재 원가로 다시 계산]을 먼저 눌러 주세요.`, 'error');
      return;
    }
    const quoteKey = field === 'excludeVisual' ? 'customExcludeVisual' : 'customExcludeChem';
    const exclude = { ...getCustomExclude(quoteInput), [field]: checked };
    const currency = quoteInput.currency;
    const rows = (quoteInput.customItems || []).map(r => (
      r.costParts ? { ...r, basePrice: computeBaseFromParts(r.costParts, r.riskPct, exclude, currency) } : r
    ));
    setQuoteInput(prev => ({ ...prev, [quoteKey]: checked, customItems: rows }));
  };

  // 별도 견적 줄 이익율(0~99)·YD당 정액(0 이상) 칸 정리 — 비우면 null (= 수량 구간 이익율 / 정액 0)
  //  표의 칸·러닝 생지 견적 창이 같이 씀
  const cleanRowMargin = (v, max) => (isBlank(v) ? null : Math.min(max, Math.max(0, Number(v) || 0)));

  // 별도 견적 줄 수정. 수량·컬러(러닝 생지 조건 포함)는 원가부터 다시 계산, 이익율·정액·표시는 값만
  //  patch.running = null 이면 러닝 생지 해제 (수량·컬러수는 그대로 — 고르게 나눈다고 보고 다시 계산)
  const handleCustomItemChange = (rowId, patch) => {
    const row = (quoteInput.customItems || []).find(r => r.id === rowId);
    if (!row) return;
    const next = { ...row, ...patch };
    let updated = next;
    if ('qty' in patch || 'colors' in patch || 'running' in patch || 'smallOrder' in patch) {
      const fabric = findFabric(row.fabricId);
      if (!fabric) { showToast('원단이 삭제되어 수량·컬러를 바꿔 다시 계산할 수 없어요.', 'error'); return; }
      updated = createCustomItem(fabric, next, customOptsOf(quoteInput));
    } else if ('marginRate' in patch) {
      updated = { ...next, marginRate: cleanRowMargin(patch.marginRate, 99) };
    } else if ('marginAdd' in patch) {
      updated = { ...next, marginAdd: cleanRowMargin(patch.marginAdd, Infinity) };
    }
    setQuoteInput(prev => ({ ...prev, customItems: (prev.customItems || []).map(r => (r.id === rowId ? updated : r)) }));
  };

  // 별도 견적 줄 삭제 (id 목록)
  // 반환: 지웠으면 true (취소면 false — 체크 선택 그대로)
  const handleRemoveCustomItems = (rowIds) => {
    const ids = new Set(rowIds || []);
    if (ids.size === 0) return false;
    if (ids.size > 1 && !window.confirm(`별도 견적 ${ids.size}줄을 지울까요?`)) return false;
    setQuoteInput(prev => ({ ...prev, customItems: (prev.customItems || []).filter(r => !ids.has(r.id)) }));
    return true;
  };

  // ── 러닝 생지 견적 (대표님 요청 2026-10-07) ──
  //  미리 짜 둔 생지로 소량·여러 컬러 오더를 받을 때 — 별도 견적 줄의 한 종류 (row.running = { greigeQty, colorQtys })
  //  draft (창의 입력): { rowId: 고칠 줄(없으면 그 원단의 줄 또는 새 줄), fabricId, running: { greigeQty, colorQtys },
  //                     marginRate, marginAdd } — 칸 값은 글자 그대로 받아 여기서 정리 (cleanRowMargin)

  // 창 미리보기 — 별도 견적 줄과 같은 계산(createCustomItem) + 원가 내역·비교 (견적 환율·견적 시장·별도 견적 제외 항목)
  //  반환: null(원단 없음) | {
  //    row: 넣으면 생길 줄, price: 판가/YD (조건이 모자라면 null), calc: 이 오더의 원가 엔진 결과,
  //    freshBase: 비교 — 이 오더 수량으로 새로 짤 때(일반 별도 견적, 컬러별로 고르게) 기준원가,
  //    lotBase: 비교 — 생지 짠 수량으로 한 번에 오더할 때(컬러마다 MCQ 충족) 기준원가,
  //    extras: 소량 추가분 (생지 짠 수량 원가 대비, 실비·오더 총액) [{ key, label, amount }], currency, marketType, exclude }
  const previewRunningRow = (draft) => {
    const fabric = findFabric(draft?.fabricId);
    if (!fabric) return null;
    const rate = quoteRateOf(quoteInput);
    const marketType = quoteInput.marketType;
    const currency = currencyOf(marketType);
    const exclude = getCustomExclude(quoteInput);
    const existing = (quoteInput.customItems || []).find(r => r.id === draft.rowId) || null;
    const row = createCustomItem(
      fabric,
      { ...(existing || {}), running: draft.running, marginRate: cleanRowMargin(draft.marginRate, 99), marginAdd: cleanRowMargin(draft.marginAdd, Infinity) },
      { rate, marketType, exclude, priceModel: quotePriceModel(quoteInput) }
    );
    const out = { row, price: null, calc: null, freshBase: null, lotBase: null, extras: [], currency, marketType, exclude };
    const running = normalizeRunning(row.running);
    if (!running || isBlank(row.basePrice) || !calculateCostAtQty) return out;
    const calc = calculateCostAtQty(fabric, row.qty, rate, customRowCostOpts(row));
    const fresh = calculateCostAtQty(fabric, row.qty, rate, { colors: row.colors });
    const lot = running.greigeQty > 0 ? calculateCostAtQty(fabric, running.greigeQty, rate, { assumeMcq: true }) : null;
    const baseOf = (tc) => (tc ? computeBaseFromParts(partsFromCost(tc[marketType]), tc.riskPct, exclude, currency) : null);
    // 같은 항목의 YD당 금액 차이 × 수량 (원사·편직·후가공·외관검사·추가비용은 생지 짠 수량 원가와 YD당 같아서 차이 없음)
    const lineAmt = (tc, group, key) => (tc?.[marketType]?.lines?.[group] || []).filter(l => l.key === key).reduce((sum, l) => sum + l.amt, 0);
    const diff = (group, key) => (lineAmt(calc, group, key) - lineAmt(lot, group, key)) * row.qty;
    const extras = lot ? [
      { key: 'dye', label: '염색 (컬러별 최소 청구)', amount: diff('proc', 'dye') },
      ...(exclude.excludeChem ? [] : [{ key: 'chem', label: '이화학', amount: diff('etc', 'chem') }]),
      { key: 'freight', label: '운임', amount: diff('etc', 'freight') },
    ] : [];
    return {
      ...out,
      // 판가는 넣을 때 쓸 견적 환율로 (새 수출 견적은 아직 견적 환율이 비어 있어 YD당 정액($ 환산)이 기본 환율로 계산되던 문제)
      price: calcCustomQuotePrice(row, { ...quoteInput, exchangeRate: rate }, currency),
      calc, freshBase: baseOf(fresh), lotBase: baseOf(lot), extras,
    };
  };

  // 창의 [별도 견적에 넣기]·[저장] — 그 원단의 별도 견적 줄을 러닝 생지 줄로 넣거나 고침
  //  같은 원단은 별도 견적에 한 줄만 (지금 규칙) — 일반 줄이 있으면 그 줄이 러닝 생지 줄로 바뀜 (견적서 표시는 그대로)
  //  반환: 넣었으면 true (막히면 알림 후 false — 창은 그대로)
  const handleSaveRunningRow = (draft) => {
    const problem = validateRunning(draft?.running);
    if (problem) { showToast(problem, 'error'); return false; }
    const fabric = findFabric(draft?.fabricId);
    if (!fabric) { showToast('원단을 찾을 수 없어요. (삭제된 원단)', 'error'); return false; }
    const rows = quoteInput.customItems || [];
    const target = rows.find(r => (draft.rowId ? r.id === draft.rowId : String(r.fabricId) === String(fabric.id))) || null;
    if (!target && blockLegacyAdd()) return false;
    const rate = quoteRateOf(quoteInput);
    const built = createCustomItem(
      fabric,
      { ...(target || {}), running: draft.running, marginRate: cleanRowMargin(draft.marginRate, 99), marginAdd: cleanRowMargin(draft.marginAdd, Infinity) },
      customOptsOf({ ...quoteInput, exchangeRate: rate })
    );
    setQuoteInput(prev => {
      const list = prev.customItems || [];
      // 같은 원단 줄을 prev에서 다시 찾음 — 빠르게 두 번 눌러도 줄이 두 개 생기지 않게
      const idx = list.findIndex(r => (target ? r.id === target.id : String(r.fabricId) === String(fabric.id)));
      const nextList = idx >= 0 ? list.map((r, i) => (i === idx ? { ...built, id: r.id } : r)) : [...list, built];
      return { ...prev, exchangeRate: prev.exchangeRate || rate, customItems: nextList };
    });
    const running = normalizeRunning(built.running);
    // 수량은 견적서 단위로 (M 견적서는 넣은 M 합계), 생지 짠 수량은 늘 YD
    const head = `${fabric.article} — 러닝 생지 견적을 ${target ? '고쳤어요' : '별도 견적에 넣었어요'} (${num(rowUnitQty(built, quoteInput))}${quoteUnit(quoteInput)} · ${built.colors}컬러, 생지 짠 수량 ${num(running.greigeQty)}YD)`;
    const warns = built.costWarnings || [];
    showToast(warns.length > 0 ? `${head} ⚠ 원가 확인 필요 — ${warns[0]}` : head, warns.length > 0 ? 'error' : 'success');
    return true;
  };

  // [러닝 생지 해제] — 일반 별도 견적 줄로 (수량·컬러수는 그대로, 컬러별로 고르게 나눈다고 보고 다시 계산)
  //  M 견적서에서 M로 넣은 줄은 넣은 M 합계를 일반 줄 수량으로 (YD는 그 M를 바꾼 값 — 견적서에 같은 M가 나가게)
  //  반환: 바꿨으면 true
  const handleReleaseRunningRow = (rowId) => {
    const row = (quoteInput.customItems || []).find(r => r.id === rowId);
    if (!row) return false;
    if (!findFabric(row.fabricId)) { showToast('원단이 삭제되어 다시 계산할 수 없어요.', 'error'); return false; }
    const unitQty = rowUnitQty(row, quoteInput);
    handleCustomItemChange(rowId, { running: null, ...(isMeterQuote(quoteInput) ? { qty: fromUnitQty(unitQty, quoteInput) } : {}) });
    showToast(`${row.article} — 일반 별도 견적 줄로 되돌렸어요 (${num(unitQty)}${quoteUnit(quoteInput)} · ${num(row.colors)}컬러, 컬러별로 고르게 나눈 기준)`, 'success');
    return true;
  };

  // ── 소량 견적 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E) ──
  //  원단 하나 · 컬러별 수량 → 컬러마다 단가 = 단가 구간 판가 + MOQ 서차지 + MCQ 서차지 (별도 견적 줄의 한 종류 — row.smallOrder)
  //  소량 견적 방식 견적에서만. 같은 원단은 별도 견적에 한 줄만 (일반 줄·러닝 생지 줄이 있으면 그 줄이 소량 견적 줄로 바뀜)
  //  draft (창의 입력): { rowId, fabricId, smallOrder: { colorQtys(YD), colorQtysM? }, marginRate, marginAdd }

  // 창 미리보기 — 저장과 같은 계산(createCustomItem · customOptsOf) + 컬러별 단가 (견적서 단위)
  //  반환: null(원단 없음) | { row, pricing(견적서 단위) }
  const previewSmallLotRow = (draft) => {
    const fabric = findFabric(draft?.fabricId);
    if (!fabric) return null;
    const rate = quoteRateOf(quoteInput);
    const existing = (quoteInput.customItems || []).find(r => r.id === draft.rowId) || null;
    // 판가는 넣을 때 쓸 견적 환율로 (새 수출 견적은 아직 견적 환율이 비어 있을 수 있음 — 러닝 생지 창과 같음)
    const q = { ...quoteInput, exchangeRate: rate };
    const row = createCustomItem(
      fabric,
      { ...(existing || {}), running: null, smallOrder: draft.smallOrder, marginRate: cleanRowMargin(draft.marginRate, 99), marginAdd: cleanRowMargin(draft.marginAdd, Infinity) },
      customOptsOf(q)
    );
    return { row, pricing: smallLotRowPricing(row, q, currencyOf(quoteInput.marketType)) };
  };

  // 창의 [별도 견적에 넣기]·[저장] — 그 원단의 별도 견적 줄을 소량 견적 줄로 넣거나 고침
  //  반환: 넣었으면 true (막히면 알림 후 false — 창은 그대로)
  const handleSaveSmallLotRow = (draft) => {
    if (!isMoqQuote(quoteInput)) { showToast('예전 6구간 견적에는 소량 견적을 넣을 수 없어요. 견적을 복제하면서 소량 견적 방식으로 바꿔 주세요.', 'error'); return false; }
    const problem = validateSmallOrder(draft?.smallOrder);
    if (problem) { showToast(problem, 'error'); return false; }
    const fabric = findFabric(draft?.fabricId);
    if (!fabric) { showToast('원단을 찾을 수 없어요. (삭제된 원단)', 'error'); return false; }
    const rows = quoteInput.customItems || [];
    const target = rows.find(r => (draft.rowId ? r.id === draft.rowId : String(r.fabricId) === String(fabric.id))) || null;
    if (!target && blockLegacyAdd()) return false;
    const rate = quoteRateOf(quoteInput);
    const built = createCustomItem(
      fabric,
      { ...(target || {}), running: null, smallOrder: draft.smallOrder, marginRate: cleanRowMargin(draft.marginRate, 99), marginAdd: cleanRowMargin(draft.marginAdd, Infinity) },
      customOptsOf({ ...quoteInput, exchangeRate: rate })
    );
    // 서차지 원가를 못 만들었으면(원가 계산 실패) 넣지 않음 — 나중에 출력 전 확인에서야 막히지 않게 (2026-12-13 검토)
    if (!isSmallLotRow(built) || !built.smallCalc || !built.smallLot) {
      showToast(`${fabric.article} — 원단 MOQ·MCQ 서차지를 계산하지 못했어요. 원단 관리 ✎(설계서 '설계서' · '단가' 탭)에서 원사·원가 칸을 확인해 주세요.`, 'error');
      return false;
    }
    setQuoteInput(prev => {
      const list = prev.customItems || [];
      // 같은 원단 줄을 prev에서 다시 찾음 — 빠르게 두 번 눌러도 줄이 두 개 생기지 않게
      const idx = list.findIndex(r => (target ? r.id === target.id : String(r.fabricId) === String(fabric.id)));
      const nextList = idx >= 0 ? list.map((r, i) => (i === idx ? { ...built, id: r.id } : r)) : [...list, built];
      return { ...prev, exchangeRate: prev.exchangeRate || rate, customItems: nextList };
    });
    const head = `${fabric.article} — 소량 견적을 ${target ? '고쳤어요' : '별도 견적에 넣었어요'} (${num(rowUnitQty(built, quoteInput))}${quoteUnit(quoteInput)} · ${built.colors}컬러)`;
    const under = smallLotMinWarning(built, quoteInput);
    const warns = built.costWarnings || [];
    if (warns.length > 0) showToast(`${head} ⚠ 원가 확인 필요 — ${warns[0]}`, 'error');
    else if (under) showToast(`${head} ⚠ 소량 최소 미달 — ${under}`, 'error');
    else showToast(head, 'success');
    return true;
  };

  // [소량 견적 해제] — 일반 별도 견적 줄로 (수량·컬러수 그대로, 컬러별로 고르게 나눈다고 보고 다시 계산 — 러닝 생지 해제와 같음)
  //  반환: 바꿨으면 true
  const handleReleaseSmallLotRow = (rowId) => {
    const row = (quoteInput.customItems || []).find(r => r.id === rowId);
    if (!row) return false;
    if (!findFabric(row.fabricId)) { showToast('원단이 삭제되어 다시 계산할 수 없어요.', 'error'); return false; }
    const unitQty = rowUnitQty(row, quoteInput);
    handleCustomItemChange(rowId, { smallOrder: null, ...(isMeterQuote(quoteInput) ? { qty: fromUnitQty(unitQty, quoteInput) } : {}) });
    showToast(`${row.article} — 일반 별도 견적 줄로 되돌렸어요 (${num(unitQty)}${quoteUnit(quoteInput)} · ${num(row.colors)}컬러, 컬러별로 고르게 나눈 기준)`, 'success');
    return true;
  };

  // ── 열기 · 새로 · 저장 · 삭제 (2026-12-30 — 고객 상담 useCounsel과 같은 방식) ──

  /** 새 견적서 */
  const newQuote = () => { const blank = makeBlankQuote(); show(blank, null); };

  /** 저장된 견적 열기 — 반환: 열었으면 true */
  const openQuote = (id) => {
    const found = findDoc(id);
    if (!found) return false;
    show(normalizeQuote(found), found.id);
    return true;
  };

  /** 저장 안 한 변경 버리기 ('저장할까요?'의 [저장 안 함]) — 저장된 견적이면 저장된 모양으로, 새 견적이면 빈 양식으로 */
  const discardQuote = () => {
    if (editingQuoteId && openQuote(editingQuoteId)) return;
    newQuote();
  };

  /**
   * 저장 — 반환: 저장된 문서 (확인에 막히거나 실패하면 null — 입력값은 그대로)
   *  exchangeRate: 이 견적의 단가를 계산할 때 적용된 환율 (품목을 넣거나 다시 계산할 때 기록됨). 환율을 안 적은 예전 견적은 지금 환율을 억지로 찍지 않고 null로 둠
   */
  const saveQuote = async () => {
    if (savingRef.current) { showToast(SAVING, 'info'); return null; }
    if (!String(quoteInput.buyerName || '').trim()) { showToast('바이어를 적거나 골라 주세요.', 'error'); return null; }
    const itemCount = (quoteInput.items || []).length + (quoteInput.customItems || []).length;
    if (itemCount === 0) { showToast('기준 견적이나 별도 견적에 원단을 넣어 주세요.', 'error'); return null; }

    const src = quoteInput;
    const screen = screenRef.current;
    const before = JSON.parse(baseline);
    const existing = editingQuoteId ? findDoc(editingQuoteId) : null;
    if (editingQuoteId && !existing && !window.confirm('이 견적서는 다른 곳에서 지워졌어요.\n지금 화면 내용으로 다시 저장할까요?')) return null;
    const { quote: merged, took, clashes } = existing ? mergeQuote(src, before, existing) : { quote: src, took: false, clashes: [] };
    if (clashes.length > 0 && !window.confirm(
      `그 사이 ${existing.updatedBy ? `${existing.updatedBy} 님도` : '다른 PC에서도'} 이 견적서의 같은 곳을 고쳤어요: ${clashes.join(' · ')}\n\n` +
      '[확인] 지금 화면 값으로 저장 (그쪽에서 고친 값은 없어져요)\n[취소] 저장하지 않고 그대로 두기'
    )) return null;

    const who = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    const now = new Date().toISOString();
    const toSave = {
      // 화면에 없는 칸(나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3)
      ...(existing || {}),
      ...merged,
      id: src.id || Date.now(),
      createdAt: existing?.createdAt || src.createdAt || new Date().toLocaleString(),
      authorName: existing?.authorName || src.authorName || who,
      updatedAt: now,
      updatedBy: who,
      exchangeRate: merged.exchangeRate ?? null,
      items: sortQuoteItems(merged.items),   // Article 순 (별도 견적은 넣은 순서 그대로)
      customItems: merged.customItems || [],
    };
    // 번호는 저장하기 전에 붙여 둠 — 저장이 안 돼서 다시 눌러도 같은 견적으로
    if (!src.id) setQuoteInput(prev => ({ ...prev, id: toSave.id, createdAt: toSave.createdAt }));

    savingRef.current = true;
    try {
      const ok = await saveDocToCloud(COLLECTION, toSave);
      if (ok === false) return null; // 실패 알림은 saveDocToCloud가 띄움
      remember(toSave);
      const savedText = `견적서를 저장했어요.${took ? ' (그 사이 다른 곳에서 고친 칸도 그대로 남겼어요)' : ''}`;
      // 저장을 기다리는 동안 다른 견적을 열었으면 그 화면은 건드리지 않음
      if (screenRef.current !== screen) { showToast(savedText, 'success'); return toSave; }
      const stored = normalizeQuote(toSave);
      const sent = quoteCompareShape(src);
      // 화면 입력은 그대로 — 저장을 기다리는 동안 더 고친 값이 사라지지 않게 (번호 · 작성자 + 다른 곳에서 고친 칸만 채움)
      setQuoteInput(prev => {
        const { quote: next } = mergeQuote(prev, sent, stored);
        return {
          ...next, id: toSave.id, createdAt: toSave.createdAt, authorName: toSave.authorName, updatedAt: now, updatedBy: who,
          exchangeRate: next.exchangeRate ?? null, items: sortQuoteItems(next.items), customItems: next.customItems || [],
        };
      });
      setEditingQuoteId(toSave.id);
      setBaseline(snapshotOf(stored));
      showToast(savedText, 'success');
      return toSave;
    } finally {
      savingRef.current = false;
    }
  };

  /** 삭제 — 되돌릴 수 없음 확인 후. 저장소에서 지워진 것을 보고 나서 알림. 반환: 화면에 띄운 견적을 지워서 닫았으면 true */
  const deleteQuote = async (id) => {
    const target = findDoc(id);
    if (!target) { showToast(GONE, 'error'); return false; }
    if (savingRef.current) { showToast(SAVING, 'info'); return false; }
    const label = [target.buyerName, target.date].filter(Boolean).join(' · ') || '이 견적서';
    if (!window.confirm(`견적서 '${label}'을(를) 삭제할까요?\n삭제하면 되돌릴 수 없어요.`)) return false;
    const screen = screenRef.current;
    savingRef.current = true;
    try {
      const ok = await deleteDocFromCloud(COLLECTION, id);
      if (!ok) return false; // 실패 알림은 deleteDocFromCloud가 띄움 — 견적은 목록에 그대로
      forget(id);
      showToast(`견적서 '${label}' 삭제했어요.`, 'success');
      // 지우는 동안 다른 견적을 열었으면 그 화면은 그대로
      if (String(editingQuoteId) !== String(id) || screenRef.current !== screen) return false;
      newQuote();
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  /** 복제 — 저장된 견적으로 새 견적. 저장하기 전에는 목록에 없음 (저장 안 하고 나가면 물어봄). 반환: 복제했으면 true */
  const duplicateQuote = (id) => {
    const quoteToCopy = findDoc(id);
    if (!quoteToCopy) { showToast(GONE, 'error'); return false; }
    // [U2] ID와 Date를 갱신하여 복제본 생성. 이미 "(Copy)"로 끝나면 추가하지 않아 누적 방지
    const rawName = String(quoteToCopy.buyerName || '');
    const buyerName = / \(Copy\)$/.test(rawName) ? rawName : `${rawName} (Copy)`;
    // 복제본은 새 견적 — 작성자·작성일은 저장하는 사람·시점으로 (원본 값은 빼고 복사)
    const { authorName: _authorName, createdAt: _createdAt, updatedAt: _updatedAt, updatedBy: _updatedBy, ...rest } = quoteToCopy;
    let duplicatedQuote = normalizeQuote({
      ...rest,
      id: Date.now(),
      date: todayLocalISO(),
      buyerName
    });
    // 단가: 원본 견적 당시 값 그대로 / 지금 원가로 다시 계산 — 물어봄 (아주 옛날 방식 견적은 그대로 복제)
    //  [2026-10-21] 예전 800YD 견적: 다시 계산하면 700YD로 바꿈, 그대로 복제하면 800YD 그대로 (원본 단가 그대로)
    let recalculated = false;
    let missing = 0;
    let itemsMissing = 0;
    let tierUpgrade = '';
    let movedToMoq = false;   // 다시 계산하면서 6구간 → 소량 견적 방식으로 바꿨는지
    const hasRows = (duplicatedQuote.items || []).length > 0 || (duplicatedQuote.customItems || []).length > 0;
    if (isNewMarginModel(duplicatedQuote) && hasRows) {
      const market = quoteMarket(duplicatedQuote);
      const rate = currentRateFor(market);
      const oldRate = Number(duplicatedQuote.exchangeRate) || null;
      // [2026-12-13] 다시 계산하면 구간 방식(6구간) 견적은 소량 견적 방식으로 (내수·수출 같음 — 새 견적과 같게)
      //  별도 견적 줄만 있는 견적도 바꿈 (예전엔 기준 견적 품목이 있을 때만 안내가 나와 조용히 바뀌었음 — 검토 2026-12-13)
      const model = PRICE_MODEL_MOQ;
      const toMoq = model !== quotePriceModel(duplicatedQuote);
      // 예전 800YD 구간은 소량 견적 방식으로 바꾸면 없어지는 구간이라 따로 안내하지 않음
      const upgradeAsk = toMoq ? '' : describeTierUpgrade(duplicatedQuote);
      // 이익율을 비워 둔 별도 견적 줄 — 방식이 바뀌면 따르는 구간 이익율이 달라짐 (예: 500YD 25% → 기본 단가 20%)
      const rateChanges = describeCustomRateChanges(duplicatedQuote, withPriceModel(upgradeQuoteTiers(duplicatedQuote), model));
      if (window.confirm(
        `복제한 견적의 단가를 지금 원가로 다시 계산할까요?\n\n` +
        `[확인] 지금 원가·지금 ${rateLabel(market)}(₩${num(rate)})로 다시 계산 (권장)` +
        `${toMoq ? `\n   — ${TO_MOQ_ASK}` : ''}` +
        `${upgradeAsk ? `\n   — 예전 구간도 지금 구간으로: ${upgradeAsk}` : ''}${rateChanges ? `\n   — ${rateChanges}` : ''}\n` +
        `[취소] 원본 견적 당시 단가 그대로${oldRate ? ` (원본 환율 ₩${num(oldRate)})` : ''}${upgradeAsk || toMoq ? ` — ${toMoq ? '6구간' : '구간'}도 그대로` : ''}`
      )) {
        tierUpgrade = upgradeAsk;
        movedToMoq = toMoq;
        const src = withPriceModel(upgradeQuoteTiers(duplicatedQuote), model);
        const rebuilt = rebuildItems(src.items, rate, src.marketType, null, excludeOf(src), rate, model);
        const rebuiltRows = rebuildCustomItems(src.customItems, rate, src.marketType, null, getCustomExclude(src), null, rate, model, isMeterQuote(src));
        duplicatedQuote = { ...src, exchangeRate: rate, items: rebuilt.items, customItems: rebuiltRows.rows };
        recalculated = true;
        missing = rebuilt.missing + rebuiltRows.missing;
        itemsMissing = rebuilt.missing;
      }
    }
    show(duplicatedQuote, null, makeBlankQuote());
    const upgraded = recalculated ? tierUpgrade : '';   // 다시 계산했을 때만 예전 구간을 바꿈
    // 원단이 삭제된 기준 견적 품목은 다시 계산할 수 없어 새 구간 단가가 없음 → '—' (소량 견적 방식은 2,000YD)
    const noNewTier = movedToMoq && itemsMissing > 0 ? '기준 견적 품목은 2,000YD 단가가 없어 \'—\'' : tierUpgradeMissing(upgraded, itemsMissing);
    const movedNote = movedToMoq ? ' 소량 견적 방식으로 바꿨어요.' : '';
    if (missing > 0) showToast(`복제했어요. ${missingLabel([...(duplicatedQuote.items || []), ...(duplicatedQuote.customItems || [])])}는 원본 단가 그대로예요.${noNewTier ? ` (${noNewTier})` : ''}${tierUpgradeDone(upgraded)}${movedNote}`, 'error');
    else showToast(recalculated ? `견적서를 복제하고 단가를 지금 원가로 다시 계산했어요.${tierUpgradeDone(upgraded)}${movedNote}` : '견적서를 복제했어요. (단가는 원본 견적 그대로)', 'success');
    return true;
  };

  return {
    quoteInput, setQuoteInput, editingQuoteId, quoteDirty,
    newQuote, openQuote, duplicateQuote, discardQuote, saveQuote, deleteQuote,
    handleQuoteSettingChange, handleRecalcQuote,
    handleQuoteMarginChange, handleBulkMarginRateChange, handleQuoteItemMarginChange,
    handleToggleShownTier, handleResetTierDefaults, handleQuoteExcludeChange,
    handleAddFabricToQuote, handleGridPaste,
    handleRemoveItemFromQuote, handleRemoveItemsFromQuote,
    handleCopyToCustom, handleAddCustomFabric, handleCustomItemChange, handleRemoveCustomItems, handleCustomExcludeChange,
    previewRunningRow, handleSaveRunningRow, handleReleaseRunningRow,
    previewSmallLotRow, handleSaveSmallLotRow, handleReleaseSmallLotRow,
  };
};
