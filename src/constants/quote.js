// GRUBIG ERP - 견적서 상수 (기준 견적 구간 · 기본 마진)
//
// ■ 기준 견적 구간 = 원가 표 6구간과 같은 수량·가정 (constants/costing.js COST_DISPLAY_TIERS)
//   · group 'small' (300·500·700YD): 2컬러까지 → 컬러당 염색 최소 청구 포함
//   · group 'mcq'  (1,000·3,000·5,000YD): 컬러마다 MCQ 이상
//   · key 는 견적 품목 필드 이름(basePrice{key}, marginRate[key], marginAdd[key])이라 바꾸지 말 것
//     (1k/3k/5k 는 예전 견적과 같은 키 — 예전 견적도 그대로 읽힘)
//   · costKey: 원가 엔진(calculateCostTiers) 결과의 구간 키
//
// ■ 기본 마진 (대표님 지정, 2026-10-05 — 같은 날 800YD 23% · 1,500원으로 조정, 2026-10-21 800YD → 700YD 같은 값)
//   · 매출이익율: 300·500YD 25% / 700YD 23% / 1,000YD 이상 20%
//   · YD당 정액(원): 300·500YD 2,000 / 700YD 1,500 / 1,000YD 1,000 / 3,000YD 800 / 5,000YD 500
//     (수출 견적은 견적 환율로 환산해서 $로 넣음)

export const QUOTE_TIERS = [
  { key: '300', costKey: 'tier300', label: '300 YD', qty: 300, group: 'small', colors: 2, defaultRate: 25, defaultAddKrw: 2000 },
  { key: '500', costKey: 'tier500', label: '500 YD', qty: 500, group: 'small', colors: 2, defaultRate: 25, defaultAddKrw: 2000 },
  { key: '700', costKey: 'tier700', label: '700 YD', qty: 700, group: 'small', colors: 2, defaultRate: 23, defaultAddKrw: 1500 },
  { key: '1k', costKey: 'tier1k', label: '1,000 YD', qty: 1000, group: 'mcq', assumeMcq: true, defaultRate: 20, defaultAddKrw: 1000 },
  { key: '3k', costKey: 'tier3k', label: '3,000 YD', qty: 3000, group: 'mcq', assumeMcq: true, main: true, defaultRate: 20, defaultAddKrw: 800 },
  { key: '5k', costKey: 'tier5k', label: '5,000 YD', qty: 5000, group: 'mcq', assumeMcq: true, defaultRate: 20, defaultAddKrw: 500 },
];

export const QUOTE_TIER_KEYS = QUOTE_TIERS.map(t => t.key);

// ■ 견적 방식 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E)
//   · 'tiers' 구간 방식: 위 6구간 단가 (예전 견적만 — quote.priceModel 이 없으면 이 방식)
//   · 'moq'   소량 견적 방식(MOQ·MCQ 서차지): 단가 = 기본(1,000YD 원가 — 원단 MOQ ~ 1,999YD) · 2,000 · 3,000 · 5,000YD,
//             소량은 구간 단가 대신 서차지 (총수량 MOQ 서차지 + 컬러당 MCQ 서차지 — utils/surchargeModel.js). 새 견적은 늘 이것 (내수 · 수출 같음)
export const PRICE_MODEL_TIERS = 'tiers';
export const PRICE_MODEL_MOQ = 'moq';
/** 단일단가 (고객 상담 원단기타견적만 — quote.priceMode, 2026-12-30): 품목마다 MOQ · MCQ · 컬러 수를 정해 단가 하나 */
export const PRICE_MODE_SINGLE = 'single';

// 소량 견적 방식의 단가 구간 — 1k/3k/5k 는 6구간과 같은 키·기본값, 2k 만 새로 (YD당 정액 900원 — 1,000원과 800원 사이)
//  1k 는 우리 화면에서 '기본 단가 (MOQ ~ 1,999YD)', 바이어 견적서에서 'MOQ –' (quoteModel.tierScreenName · tierUnitLabel)
export const MOQ_EXTRA_TIERS = [
  { key: '2k', costKey: null, label: '2,000 YD', qty: 2000, group: 'mcq', assumeMcq: true, defaultRate: 20, defaultAddKrw: 900 },
];
export const MOQ_QUOTE_TIERS = [...QUOTE_TIERS.filter(t => ['1k', '3k', '5k'].includes(t.key)), ...MOQ_EXTRA_TIERS]
  .sort((a, b) => a.qty - b.qty);
export const MOQ_BASE_TIER_KEY = '1k';
// ■ 생지 러닝 아이템 (대표님 결정 2026-12-13 — docs/costing-model.md §5-E 7차)
//   설계서 '단가' 탭에서 [생지 러닝 아이템]을 체크한 원단 = 생지를 크게 짜 두고 파는 아이템 → MOQ 없음 · 수량 상관없이 2,000YD 단가부터
//   (기본 단가 칸 = 2,000YD 단가 — 견적서는 두 칸을 합쳐 보여 줌), 컬러당 MCQ보다 적으면 MCQ 서차지만.
//   1,000YD 이하 오더는 시험성적서 비용 별도 (시험성적서 포함 견적만 — 견적서 약관 한 줄), 적은 오더의 운임 차이는 그루빅 부담
export const GREIGE_RUNNING_START_TIER_KEY = '2k';
export const GREIGE_RUNNING_TEST_SEPARATE_MAX = 1000;
//   시작 구간 수량 (2,000YD) — 화면 글자 · 원가 엔진 옵션 · [러닝 생지 견적] 기본 생지 수량이 같이 씀 (숫자를 따로 적지 말 것)
export const GREIGE_RUNNING_START_QTY = MOQ_QUOTE_TIERS.find(t => t.key === GREIGE_RUNNING_START_TIER_KEY)?.qty || 2000;
//   마우스를 올리면 보이는 설명 (원단 관리 칩 · 설계서 '단가' 탭 체크 · MOQ 칸 · 견적서 칩 — 한 곳)
const fmtQty = (v) => Number(v).toLocaleString('en-US');
export const GREIGE_RUNNING_HELP = `생지 러닝 아이템 — 생지를 크게 짜 두고 파는 원단이라 MOQ가 없고, 견적서는 수량 상관없이 ${fmtQty(GREIGE_RUNNING_START_QTY)}YD 단가부터 (컬러당 MCQ보다 적을 때만 MCQ 서차지). ${fmtQty(GREIGE_RUNNING_TEST_SEPARATE_MAX)}YD 이하 오더는 시험성적서 비용 별도 · 적은 오더의 운임 차이는 그루빅 부담`;
// 소량 견적 방식 새 견적서에서 바이어 견적서에 기본으로 보여줄 단가 구간 — 넷 다 (기본 · 2,000 · 3,000 · 5,000YD)
export const DEFAULT_MOQ_SHOWN_TIERS = MOQ_QUOTE_TIERS.map(t => t.key);
// 소량 견적 방식 구간 묶음 머리 (구간 설정 표) — 한 묶음
export const MOQ_TIER_GROUPS = [
  { key: 'mcq', label: '단가 구간', hint: '원단 MOQ 이상 · 컬러마다 MCQ 이상 — 그보다 적으면 서차지' },
];

// ■ 거래 구분 (대표님 결정 2026-12-13): 견적마다 고름 — 브랜드 직거래(기본)는 YD당 정액을 더하고, 도매상은 정액 없음
//   (기준 견적 · 별도 견적 모두. 값이 없는 예전 견적은 브랜드 직거래 = 지금까지와 같음)
export const SALES_CHANNEL_BRAND = 'brand';
export const SALES_CHANNEL_WHOLESALE = 'wholesale';
export const SALES_CHANNELS = [
  { key: SALES_CHANNEL_BRAND, label: '브랜드 직거래', hint: 'YD당 정액을 더해요' },
  { key: SALES_CHANNEL_WHOLESALE, label: '도매상', hint: 'YD당 정액 없이 (이익율만)' },
];

// ■ 지금은 쓰지 않는 예전 구간 (대표님 결정 2026-10-21 — 800YD → 700YD)
//   · 예전 견적(800YD로 만든 견적)은 바이어에게 보낸 그대로 보존: 견적 목록·PDF·엑셀·수정 화면 모두 800YD 그대로
//   · 그 견적을 [현재 원가로 다시 계산]·시장 구분 전환·복제(다시 계산)하면 그때 replacedBy 구간(700YD)으로 바뀜
//     — 800YD의 이익율·정액·견적서 표시 체크는 700YD로 옮김 (utils/quoteModel.js upgradeQuoteTiers)
//   · 원가 표에는 없는 수량이라, 예전 견적에 원단을 더 넣을 때는 같은 가정(2컬러)으로 수량 계산 (useQuotation.createQuoteItem)
//   · key 는 다시 쓰지 말 것 (예전 견적 판별에 씀)
//   · replacedBy 는 늘 지금 구간(QUOTE_TIERS)의 key — 구간을 또 바꾸면(예: 700 → 600) 바뀌는 구간을 여기로 옮기고,
//     여기 있던 예전 구간들의 replacedBy 도 새 key 로 바꿀 것 (아니면 예전 견적의 그 구간 칸이 사라짐)
export const RETIRED_QUOTE_TIERS = [
  { key: '800', costKey: 'tier800', label: '800 YD', qty: 800, group: 'small', colors: 2, defaultRate: 23, defaultAddKrw: 1500, replacedBy: '700' },
];

// 구간 묶음 머리 (QUOTE_TIERS의 group 순서대로)
export const QUOTE_TIER_GROUPS = [
  { key: 'small', label: '2컬러 기준', hint: '2컬러까지 · 컬러당 염색 최소 청구 포함' },
  { key: 'mcq', label: 'MCQ 충족 기준', hint: '컬러마다 MCQ 이상' },
];

// 새 견적서에서 바이어 견적서에 기본으로 보여줄 구간 (대표님 지정, 2026-10-05 — 2026-10-21 800 → 700)
export const DEFAULT_SHOWN_TIERS = ['500', '700', '1k', '3k'];

// 예전 견적(구간 선택 기능 전)의 구간 — 표시 구간 저장값이 없으면 이 3구간
export const LEGACY_TIER_KEYS = ['1k', '3k', '5k'];

// 견적서를 만들기 전에 물어보는 매출이익율 범위 (%) — 10% 미만이거나 60% 초과면 확인 창 (막지는 않음 — 대표님 결정 2026-12-29)
export const MARGIN_CHECK_MIN = 10;
export const MARGIN_CHECK_MAX = 60;

// 별도 견적 줄을 새로 만들 때 기본 수량·컬러
export const DEFAULT_CUSTOM_QTY = 300;
export const DEFAULT_CUSTOM_COLORS = 2;

// 예전 개발 의뢰 원가 견적에서 넣은 견적 품목의 출처 (sourceType — fabricId = 의뢰 id, Article = 개발번호)
//  원가 견적은 2026-11-29 없앰 → 이 품목은 원단 리스트에 없어서 단가 그대로 (다시 계산 안 됨). 견적서 화면의 '개발' 배지 · 알림 글자에 씀
export const DEV_QUOTE_SOURCE = 'devRequest';
