// GRUBIG ERP - 원단 원가(Costing) 설정 기본값
//  · 저장 위치: Firestore settings/general.costSettings (App.jsx의 saveCostSettings)
//  · 저장값이 없거나 일부 항목이 빠져 있으면 아래 기본값으로 채움 (utils/costModel.js의 resolveCostSettings)
//  · 구간(bracket) 공통 규칙: max = 'N 이하' 경계값, 마지막 구간은 max = null → '직전 경계 초과'
//    (예외: 수입 원사 운반비만 'N 미만' / 마지막 '직전 경계 이상' — 대표님 기준표 그대로)
//  · 계산 방식 전체 설명은 docs/costing-model.md

// 품목.knitGrade 가 없을 때(기존 품목) 쓰는 편직 난이도
export const DEFAULT_KNIT_GRADE_ID = 'A';
// 품목.processType 이 없을 때(기존 품목) 쓰는 가공 유형
export const DEFAULT_PROCESS_TYPE_ID = 'normal';
// 편직 kg단가 기본값 (신규 품목, 또는 기존 품목에 레거시 편직료도 없을 때)
export const DEFAULT_KNIT_KG_RATE = 2000;
// 수입 원사의 수입 국가가 비어 있거나 삭제된 국가일 때 쓰는 국가 (기존 수입사는 모두 중국 — 대표님 지정)
export const DEFAULT_IMPORT_COUNTRY_ID = 'CN';
// 품목.visualInspector 가 없을 때(기존 품목) 쓰는 외관검사 검사소 — 예전 '외관검사 YD당 190원'이 이 검사소가 됨 (2026-12-09)
export const DEFAULT_VISUAL_INSPECTOR_ID = 'vi_default';

export const DEFAULT_COST_SETTINGS = {
  // 편직 난이도별 정액 — 편직비 = max(정액, 생지kg × kg단가)
  knitGrades: [
    { id: 'A', name: 'A', fixedFee: 600000, desc: '싱글 등 쉬운 아이템' },
    { id: 'B', name: 'B', fixedFee: 1000000, desc: '기계 손이 많이 가는 아이템' },
  ],
  // 편직 LOSS — 오더 전체 생지 kg(가공 LOSS 포함) 구간별
  knitLossBrackets: [
    { max: 100, pct: 10 },
    { max: 300, pct: 8 },
    { max: 1000, pct: 5 },
    { max: null, pct: 3 },
  ],
  // 가공 유형별 가공 LOSS — 생지 kg = 가공지 kg × (1 + LOSS%)
  processTypes: [
    { id: 'normal', name: '일반', lossPct: 10 },
    { id: 'span', name: '스판물', lossPct: 13 },
    { id: 'brushed', name: '기모물', lossPct: 12 },
  ],
  // 이화학 검사 — 오더 총액 = 컬러수(수량 구간) × 1컬러당 검사비
  chemTest: {
    feePerColor: 200000,
    colorBrackets: [
      { max: 1000, colors: 2 },
      { max: 3000, colors: 4 },
      { max: 5000, colors: 6 },
      { max: null, colors: 6 },
    ],
  },
  // 운임 — 오더당 총액(원), 수량(YD) 구간별
  //  · 구간 경계 사이는 직선으로 이어 붙여 계산 (대표님 결정 2026-12-13 — 1,000YD 50만 → 2,000YD 70만 → 3,000YD 90만.
  //    예전엔 1,001YD가 되면 90만원으로 뛰어서 1,001YD가 1,000YD보다 비쌌음). 첫 경계 이하는 첫 금액, 마지막 경계 초과는 마지막 금액
  //  · utils/costModel.js getFreightAmount
  freightBrackets: [
    { max: 500, amount: 300000 },
    { max: 1000, amount: 500000 },
    { max: 3000, amount: 900000 },
    { max: 5000, amount: 1000000 },
    { max: null, amount: 1000000 },
  ],
  // 외관검사 — 검사소별 YD당 단가 (대표님 요청 2026-12-09: 품목마다 검사소를 고름 — 이름 = 검사소 이름)
  //  · 품목.visualInspector(검사소 id)가 없거나 지운 검사소면 기본 검사소(DEFAULT_VISUAL_INSPECTOR_ID) → 첫 번째 검사소
  //  · 예전 설정(visualInspectionPerYd 하나)은 resolveCostSettings 가 이 기본 검사소 금액으로 옮김
  visualInspectors: [
    { id: DEFAULT_VISUAL_INSPECTOR_ID, name: '검사소 1', perYd: 190 },
  ],
  // 염색 최소 청구 kg (컬러당) — 한 컬러를 이 kg보다 적게 염색해도 이 kg로 청구 (대표님 지정, 2026-10-02)
  //  · 모자란지는 완성(가공지) kg로 판단 — 염색소가 완성 kg로 청구 (대표님 결정 2026-12-13, 예전엔 생지 kg)
  //    청구 kg = 생지 kg + max(0, 이 kg − 컬러 완성 kg). 염가공비 자체는 생지 kg 그대로 (utils/costModel.js dyeBillOf)
  //  · 'MCQ 충족' 구간(1,000YD 이상)은 적용하지 않음
  dyeMinKgPerColor: 100,
  // 소량 견적 — MOQ·MCQ 서차지 (대표님 결정 2026-12-13, docs/costing-model.md §5-E · utils/surchargeModel.js)
  //  · moqBreaks: 총수량 서차지 구간 경계 (YD) — 1,000YD(기본 단가 수량)는 고정이라 여기 없음
  //  · mcqBreaks: 컬러당 서차지 구간 경계 (YD) — 마지막 경계가 가장 큰 MCQ
  //  · minTotalYd · minColorYd: 소량 최소 (총수량 · 컬러당) — 견적서 'from 300y / 150y per color', 소량 견적 경고
  //  · roundKrw · roundUsd: 서차지 올림 단위 (내수 ₩ · 수출 $) — 이보다 작은 서차지는 0 ('–')
  smallLot: {
    moqBreaks: [300, 500, 700],
    mcqBreaks: [150, 250, 400],
    minTotalYd: 300,
    minColorYd: 150,
    roundKrw: 50,
    roundUsd: 0.05,
  },
  // 수입 원사 운반비 (원/kg) — 원사 라이브러리에서 공급처를 [수입]으로 체크한 원사만, 수입 국가별 구간
  //  · kg = 그 원사의 오더 투입 kg (원사 투입 kg × 혼용률) → 속한 구간의 kg당 금액을 원사 단가에 더함
  //  · 'N kg 미만' 규칙, 마지막 max = null → '직전 경계 이상'. 기본값은 중국 기준 (대표님 지정, 2026-10-02)
  importCountries: [
    {
      id: 'CN',
      name: '중국',
      brackets: [
        { max: 300, perKg: 2500 },
        { max: 1000, perKg: 2000 },
        { max: 2000, perKg: 1500 },
        { max: null, perKg: 1500 },
      ],
    },
  ],
};

// 예전 6구간 (대표님 지정, 2026-10-02) — 2026-12-13부터 화면에는 안 보임(화면은 아래 COST_TABLE_TIERS 4구간).
// 원가 엔진은 계속 계산함: 예전 6구간 견적(300·500·700YD 칸)을 [현재 원가로 다시 계산]할 때 calc.tier300… 을 읽음.
// 계산 자체는 임의 수량 함수(computeCostAtQty)라 수량·컬러 가정만 바꾸면 됨.
//  · group 'small' (300·500·700YD): 2컬러로 나눠 염색한다고 봄 → 컬러당 염색 최소 청구 적용, 이화학도 2컬러
//    (2026-10-21 대표님 지정: 800YD → 700YD. 견적 구간도 같이 — constants/quote.js)
//  · group 'mcq'  (1,000·3,000·5,000YD): 컬러마다 MCQ를 맞췄다고 봄(assumeMcq) → 염색 최소 청구 없음,
//    이화학은 원가 설정의 수량 구간 컬러수
//  · key tier1k/3k/5k는 견적(basePrice1k/3k/5k)·원단 목록·설계서 화면이 읽는 기존 키 그대로 유지
export const COST_DISPLAY_TIERS = [
  { key: 'tier300', label: '300 YD', qty: 300, group: 'small', colors: 2 },
  { key: 'tier500', label: '500 YD', qty: 500, group: 'small', colors: 2 },
  { key: 'tier700', label: '700 YD', qty: 700, group: 'small', colors: 2 },
  { key: 'tier1k', label: '1,000 YD', qty: 1000, group: 'mcq', assumeMcq: true },
  { key: 'tier3k', label: '3,000 YD', qty: 3000, group: 'mcq', assumeMcq: true, main: true },
  { key: 'tier5k', label: '5,000 YD', qty: 5000, group: 'mcq', assumeMcq: true },
];

// 원가 표 ③·④ · 원단 관리(설계서 보관함 합침) · 원가 설정 미리보기에 보여 주는 구간 — 견적서 단가 구간과 같음 (대표님 2026-12-13
//  "원단관리랑 설계서 구간별 산출도 지금 바꾼 거랑 맞춰"): 기본 단가(1,000YD 원가 — 견적서 MOQ~1,999YD) · 2,000 · 3,000 · 5,000YD.
//  모두 'MCQ 충족 기준' (컬러마다 MCQ 이상 — 염색 최소 청구 없음). 그보다 적은 수량은 원가 표 '소량 견적' 칸의 MOQ·MCQ 서차지.
//  key = 원가 엔진 결과 칸 (calc.tier1k …), quoteKey = 견적서 구간 키. 위 COST_DISPLAY_TIERS(300·500·700YD 포함)는
//  원가 엔진이 계속 계산함 — 예전 6구간 견적을 [현재 원가로 다시 계산]할 때 씀 (화면에는 안 보임)
export const COST_TABLE_TIERS = [
  { key: 'tier1k', quoteKey: '1k', label: '기본 단가', short: '기본', sub: '1,000YD 원가', qty: 1000, group: 'mcq', assumeMcq: true },
  { key: 'tier2k', quoteKey: '2k', label: '2,000 YD', short: '2K', qty: 2000, group: 'mcq', assumeMcq: true },
  { key: 'tier3k', quoteKey: '3k', label: '3,000 YD', short: '3K', qty: 3000, group: 'mcq', assumeMcq: true, main: true },
  { key: 'tier5k', quoteKey: '5k', label: '5,000 YD', short: '5K', qty: 5000, group: 'mcq', assumeMcq: true },
];
// 원가 표 구간 묶음 머리 — 한 묶음 (견적서 구간 설정 '단가 구간'과 같은 말)
export const COST_TABLE_GROUPS = [
  { key: 'mcq', label: '단가 구간 (견적서와 같음)', hint: '원단 MOQ 이상 · 컬러마다 MCQ 이상 — 염색 최소 청구 없음. 그보다 적으면 아래 소량 견적 칸의 서차지' },
];

// 소량 견적(MOQ·MCQ) 기본 단가 수량 — 기본 단가 = 이 수량 원가, MOQ 서차지 = 작은 수량 원가 − 이 수량 원가 (고정 — 2026-12-13)
export const SMALL_LOT_BASE_QTY = 1000;

// 원단 MCQ 자동값 (대표님 2026-12-13 "MCQ는 100kg 기준") — 한 컬러 완성 kg가 염색 최소 청구 kg(④ 100kg)가 되는 YD를
//  이 단위로 올리고 이 값보다 작게는 안 둠 (예전 원가 계산기·견적서 MCQ와 같은 올림·최소 — 기준만 완성 kg). 내수·수출 같은 값
//  (utils/surchargeModel.js autoMcqYd — 원단에 직접 넣은 MCQ가 있으면 그 값)
export const MCQ_ROUND_YD = 100;
export const MCQ_MIN_YD = 300;

// 편직비가 어떤 기준으로 정해졌는지 (computeCostAtQty 결과 knit.mode) — 화면 표시용
export const KNIT_FEE_MODE_LABEL = { fixed: '정액', kg: 'kg계산', floor: '구간하한' };

// 후가공 단가 단위 (후가공 줄마다 고름 — 2026-12-09). 단위가 없는 예전 줄은 원/kg (예전 원가 그대로)
//  kg = 단가 × 가공지 kg,  yd = 단가 × 오더 수량(YD)
export const FINISHING_UNITS = [
  { id: 'kg', label: '원/kg' },
  { id: 'yd', label: '원/yd' },
];
export const DEFAULT_FINISHING_UNIT = 'kg';

// 레거시 기타비용 기본 3항목 — 이제 원가 설정값으로 계산하므로 품목에 남아 있는 값은 무시
export const LEGACY_ETC_IDS = ['etc_visual', 'etc_chem', 'etc_freight'];
export const LEGACY_ETC_NAMES = ['외관검사', '이화학검사', '운임'];
