import { DEFAULT_KNIT_GRADE_ID, DEFAULT_KNIT_KG_RATE, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID } from '../constants/costing';
import { resolveKnitKgRate, normalizeExtraCosts, normalizeYarnSlots } from './costModel';
import { isTagInfoEmpty } from './tagInfo';

// ============================================================
// 원가 칸 초기값 — 원단(fabricInput) · 설계서 costInput · 고객 상담 원단기타견적 줄 공통 (새로 작성할 때)
//  (2026-10-06 세 훅에 똑같이 적혀 있던 값을 한 곳으로 — 값은 그대로)
//  [원가 개편 2026-10] 편직비 = max(난이도 정액, 생지kg × kg단가), 가공 LOSS = 가공 유형별 (정액·LOSS 값은 원가 설정)
//  이화학·운임은 원가 설정에서 공통 계산, 외관검사는 품목마다 검사소를 고름 (검사소별 YD당 단가는 원가 설정 — 2026-12-09)
// ============================================================
export const makeInitialCostFields = () => ({
  knitGrade: DEFAULT_KNIT_GRADE_ID,     // 편직 난이도 (A/B…) → 정액
  knitKgRate: DEFAULT_KNIT_KG_RATE,     // 편직 kg단가 (원/kg)
  knitKgRateTiers: [],                  // 구간 단가 [{ fromKg, rate }] — 예: 1,000kg 이상 1,800원
  processType: DEFAULT_PROCESS_TYPE_ID, // 가공 유형 (일반/스판물/기모물…) → 가공 LOSS
  visualInspector: DEFAULT_VISUAL_INSPECTOR_ID, // 외관검사 검사소 → 검사소별 YD당 단가
  dyeingFee: 8800,
  // (레거시 — 계산에 안 씀) 구간별 편직료·LOSS·extraFee·brandExtra. 기존 문서·동기화 호환용으로만 유지
  knittingFee1k: 3000, knittingFee3k: 2000, knittingFee5k: 2000, extraFee1k: 900, extraFee3k: 700, extraFee5k: 500,
  losses: { tier1k: { knit: 5, dye: 10 }, tier3k: { knit: 3, dye: 10 }, tier5k: { knit: 3, dye: 9 } },
  marginTier: 3, brandExtra: { tier1k: 1000, tier3k: 700, tier5k: 500 },
  finishing: [],      // 후가공 [{ id, name, fee, unit('kg'|'yd' — 없으면 kg), lossPct }]
  etcCosts: [],       // 품목별 추가비용 [{ id, name, perYd }]
  riskMarginPct: 0,   // 위험 마진(%) — 메인 전·위험 원단 추가 마진 (영업 기준원가에 가산)
  offerPrice: '',
});

// ============================================================
// 원가 모델 칸을 다른 문서에서 옮겨 올 때 — 원단(맨 위 칸) ↔ 설계서(costInput) (리팩토링 2026-12-09)
//  예전엔 원단 수정 열기 · 설계서에 원단 불러오기 · 아이템화 원단 등록 · 가설계서 ↔ 설계서 불러오기 · 저장 동기화 2곳에
//  같은 칸 목록이 따로 적혀 있어서, 칸 하나(외관검사 검사소)를 늘릴 때 여섯 군데를 고쳐야 했음
//  → 새 원가 칸은 makeInitialCostFields · pickItemCostFields · ITEM_COST_SYNC_KEYS 세 곳에만 넣으면 됨
// ============================================================

/**
 * 원가 모델 칸 꺼내기 — 값이 없는 예전 문서는 지금까지 계산해 온 기본값
 *  (난이도 A · 예전 편직료 → 2,000원 · 가공 일반 · 기본 검사소 · 후가공/추가비용 없음). 위험마진은 곳마다 달라 따로
 *  편직 단가 칸을 비운 것('')은 빈칸 그대로 — 2,000원을 몰래 채우지 않고 '원가 확인'으로 알림 (계산은 같음 — 2026-12-29)
 */
export const pickItemCostFields = (src) => {
  const s = src || {};
  return {
    knitGrade: s.knitGrade || DEFAULT_KNIT_GRADE_ID,
    knitKgRate: s.knitKgRate === '' ? '' : resolveKnitKgRate(s),
    knitKgRateTiers: Array.isArray(s.knitKgRateTiers) ? s.knitKgRateTiers : [],
    processType: s.processType || DEFAULT_PROCESS_TYPE_ID,
    visualInspector: s.visualInspector || DEFAULT_VISUAL_INSPECTOR_ID,
    finishing: Array.isArray(s.finishing) ? s.finishing : [],
    // 품목별 추가비용만 남김 (예전 외관검사·이화학·운임 기본 3항목은 원가 설정값으로 계산)
    etcCosts: normalizeExtraCosts(s.etcCosts),
  };
};

/**
 * 원단 MOQ · MCQ 직접 넣은 값 ('' = 자동) — 원단은 맨 위 칸, 설계서는 costInput (2026-12-13 설계서에도 칸)
 *  원단마다 정하는 값이라 pickItemCostFields(다른 설계서 불러오기에도 씀)에는 안 넣음 — 원단 ↔ 설계서 연결 때만 옮김
 */
export const ITEM_LOT_KEYS = ['moqYd', 'mcqYd'];

/**
 * 생지 러닝 아이템 (원단 `greigeRunning` = 설계서 `costInput.greigeRunning`, 켬/끔)
 *  켜고 끄는 곳은 설계서 '단가' 탭 한 곳 — 설계서 저장 때 원단으로 (2026-12-18, 예전엔 원단 관리 목록 체크로 원단에만 바로 저장)
 *  설계서에 값이 없으면(그때 만든 설계서) 연결된 원단 값
 */
export const greigeRunningOf = (ci, fabric) => (ci?.greigeRunning == null ? fabric?.greigeRunning === true : ci.greigeRunning === true);

/** 원단마다 정하는 값 (MOQ · MCQ · 생지 러닝) — 원단 ↔ 설계서 연결 · 원단 등록 · 다른 설계서 불러오기(지금 값 지킴)에 같이 옮김 */
export const pickItemLotFields = (src) => ({
  ...Object.fromEntries(ITEM_LOT_KEYS.map(k => [k, src?.[k] ?? ''])),
  greigeRunning: src?.greigeRunning === true,
});

/** 원단 ↔ 설계서 저장 동기화로 같이 옮기는 원가 모델 칸 (위 칸 + 위험마진 + 원단 MOQ · MCQ + 생지 러닝) */
export const ITEM_COST_SYNC_KEYS = ['knitGrade', 'knitKgRate', 'knitKgRateTiers', 'processType', 'visualInspector', 'finishing', 'etcCosts', 'riskMarginPct', ...ITEM_LOT_KEYS, 'greigeRunning'];
/** 저장 동기화 — 고친 쪽(from) 값, 없으면 상대 쪽(fallback)에 있던 값 그대로 */
export const syncItemCostFields = (from, fallback) =>
  Object.fromEntries(ITEM_COST_SYNC_KEYS.map(k => [k, from?.[k] ?? fallback?.[k]]));

/**
 * 원단 → 설계서 칸 (설계서 창 '기존 원단에서 연결' · 원단 관리 [설계서 만들기] 같이 — 2026-12-13 한 곳으로)
 *  prev: 지금 설계서 폼 · fab: 원단. 원단 값이 없는 칸은 설계서 값 그대로
 *  fabricRemarks = 원단 비고 (원단 관리 목록 · 원가 계산기 '원단 비고'와 같은 값 — 설계서 저장 때 원단으로)
 *  tagInfo = TAG · 부가 정보 (SWATCH TAG · 헹거 스티커 — 원단 비고와 같은 방식, utils/tagInfo.js)
 */
export const sheetPatchFromFabric = (prev, fab) => {
  const pc = prev?.costInput || {};
  return {
    linkedFabricId: String(fab.id),
    articleNo: fab.article || '',
    fabricName: fab.itemName || '',
    fabricRemarks: String(fab.remarks || ''),
    // TAG · 부가 정보 — 원단에 있으면 원단 값 (없으면 설계서 칸 그대로 — 2026-12-13)
    //  칸이 다 빈 원단 TAG(체크했다 푼 뒤 저장한 원단 등)는 없는 것으로 — 설계서에 적어 둔 값을 지우지 않게 (디버깅 2026-12-14, 원단 등록 registerFabricFromSheet와 같은 규칙)
    ...(fab.tagInfo && !isTagInfoEmpty(fab.tagInfo) ? { tagInfo: fab.tagInfo } : {}),
    // 원사 — 4칸부터, 원사가 5개 이상인 원단은 그 칸 수 그대로 (예전엔 4칸에서 잘려 혼용률이 100%가 안 됐음 — 디버깅 2026-12-18)
    yarns: normalizeYarnSlots(fab.yarns),
    costInput: {
      ...pc,
      widthFull: fab.widthFull ?? pc.widthFull,
      widthCut: fab.widthCut ?? pc.widthCut,
      gsm: fab.gsm ?? pc.gsm,
      costGYd: fab.costGYd ?? pc.costGYd,
      knittingFee1k: fab.knittingFee1k ?? pc.knittingFee1k,
      knittingFee3k: fab.knittingFee3k ?? pc.knittingFee3k,
      knittingFee5k: fab.knittingFee5k ?? pc.knittingFee5k,
      dyeingFee: fab.dyeingFee ?? pc.dyeingFee,
      extraFee1k: fab.extraFee1k ?? pc.extraFee1k,
      extraFee3k: fab.extraFee3k ?? pc.extraFee3k,
      extraFee5k: fab.extraFee5k ?? pc.extraFee5k,
      losses: fab.losses || { tier1k: { knit: 5, dye: 10 }, tier3k: { knit: 3, dye: 10 }, tier5k: { knit: 3, dye: 9 } },
      marginTier: fab.marginTier ?? 3,
      brandExtra: fab.brandExtra || { tier1k: 1000, tier3k: 700, tier5k: 500 },
      // 편직 난이도·kg단가·구간 단가·가공 유형 + 후가공·추가비용·위험마진 · 원단 MOQ·MCQ도 원단 값으로
      //  (안 가져오면 설계서 저장 때 원단으로 넘어가는 값이 설계서 기본값으로 덮어써짐)
      ...pickItemCostFields(fab),
      ...pickItemLotFields(fab),
      riskMarginPct: fab.riskMarginPct ?? 0,
    },
  };
};
