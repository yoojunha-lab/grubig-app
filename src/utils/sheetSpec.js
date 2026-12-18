// ============================================================
// 설계서 스펙 규칙 — 화면 · 훅 공용 (리팩토링 · 디버깅 2026-11-24)
//  · 최종 스펙(GSM · 내폭 · 외폭) 확인 — 예전엔 단계 이동 · 저장 · 원단 등록이 네 군데서 조금씩 다른 규칙으로 검사했음
//  · 인쇄 '제 N판' — 종이에 찍히는 칸이 바뀐 이력만 셈
//  (담당자 확인칸(confirmSnapshot · settleConfirms)은 2026-11-30 없앰 → 칸 사유 · 칸 이력 utils/sheetFieldLog)
// ============================================================

/**
 * 최종 스펙(GSM · 내폭 · 외폭) 확인 — 문제가 있으면 알림 글자, 없으면 ''
 *  · 셋 다 0보다 커야 함 · 내폭 ≤ 외폭
 *  what: 알림 앞말 (예: '아이템화 전에', '원단 등록 전에')
 */
export const finalSpecError = (ci, what = '아이템화 전에') => {
  const gsm = Number(ci?.gsm);
  const cut = Number(ci?.widthCut);
  const full = Number(ci?.widthFull);
  if (!(gsm > 0) || !(cut > 0) || !(full > 0)) return `${what} 최종 스펙(GSM, 내폭, 외폭)을 모두 입력해 주세요.`;
  if (cut > full) return `내폭(${ci.widthCut}")은 외폭(${ci.widthFull}")보다 클 수 없어요. 폭을 다시 확인해 주세요.`;
  return '';
};

/**
 * 원단 관리 [+ 새 원단 ▾] '아이템으로 바로 등록'으로 연 새 설계서인지 (2026-12-18 — 원가 계산기를 설계서로 합침)
 *  = 아직 저장 안 한 새 설계서 · 단계 '아이템화' · 원단 연결 없음 → 저장 = 설계서 저장 + 원단 등록 (useDesignSheet.saveSheetAndRegisterFabric)
 *  설계서 창 [저장] · 닫을 때 '저장하고 나가기'가 같은 규칙 (원단 없는 아이템화 설계서가 남지 않게)
 */
export const isNewItemSheet = (sheet, editingSheetId) =>
  !editingSheetId && sheet?.stage === 'articled' && !sheet?.linkedFabricId && sheet?.status !== 'dropped';

/** 내폭 > 외폭인지 (둘 다 적혀 있을 때만 — 저장 중인 초안은 빈 칸 허용) */
export const widthOrderError = (ci) => {
  const cut = Number(ci?.widthCut);
  const full = Number(ci?.widthFull);
  return cut > 0 && full > 0 && cut > full
    ? `내폭(${ci.widthCut}")은 외폭(${ci.widthFull}")보다 클 수 없어요. 폭을 다시 확인해 주세요.`
    : '';
};

// 인쇄 종이에 찍히는 칸 (원가 칸은 안 찍힘)
const PRINTED_KEY = /^(fabricName|articleNo|eztexOrderNo|devOrderNo|deadline|yarns\.|knitting\.|dyeing\.|finishing\.|costInput\.(widthCut|widthFull|gsm)$)/;

/**
 * 설계서 인쇄 '제 N판' — 종이에 찍히는 칸이 바뀐 이력 수 + 1 (디버깅 2026-11-24)
 *  예전엔 이력 전부를 세서 원가만 고치거나 복원 · 이름 바꾸기만 해도 판이 올라가 '최신 판으로 작업' 안내가 헷갈렸음
 */
export const sheetRevision = (sheet) => 1 + (sheet?.changeHistory || [])
  .filter(e => Object.keys(e?.fields || {}).some(k => PRINTED_KEY.test(k))).length;

// ============================================================
// 설계서 보강 (대표님 요청 2026-11-29 — "품질 목표치 말고 다해줘")
//  · 편직: 생지 목표(폭 · 중량 · 롤 무게) · 스판(원사 · 투입 · 드래프트) · 침 배열(다이얼 · 실린더)
//  · 염가공: 염색 방식(후염 · 선염 — 생산 현황과 같은 말) · 프리세팅(안 함 · 함 + 온도)
//  · 후가공: 가공 후 밀도(코스 · 웨일 /인치 — Ten Thousand FDS 등 바이어 자료에 씀)
//  빈 양식은 정식 설계서 · 가설계서가 같이 씀 (useDesignSheet · useTempDesignSheet)
// ============================================================

const s = (v) => String(v ?? '').trim();

/** 편직 칸 추가분 빈 값 */
export const makeSheetKnitExtras = () => ({
  greigeWidth: '',      // 생지 폭 (") — 오픈개폭이면 개폭 폭, 아니면 통폭
  greigeWeight: '',     // 생지 중량 (g/yd) — 메인/QC 시트 생지 '중량 (G/YD)'와 같은 단위
  greigeRollKg: '',     // 롤 무게 (kg)
  spandexSlot: '',      // 스판 원사 — 원사 배합 Yarn # ('1'~'4', 없으면 '')
  spandexFeed: '',      // 스판 투입 — SPANDEX_FEEDS key
  spandexFeedNote: '',  // 투입 '직접 적기' 글자
  spandexDraft: '',     // 드래프트 (배)
  needleDial: '',       // 침 배열 — 다이얼
  needleCylinder: '',   // 침 배열 — 실린더
});
/** 염가공 칸 추가분 빈 값 */
export const makeSheetDyeExtras = () => ({
  dyeMethod: '',        // 'piece' 후염 · 'yarn' 선염 (constants/production DYE_METHODS 와 같은 key)
  presetting: '',       // 'no' 안 함 · 'yes' 함
  presetTemp: '',       // 프리셋 온도 (예: 190℃)
});
/** 후가공 칸 추가분 빈 값 */
export const makeSheetFinishExtras = () => ({
  coursesPerInch: '',   // 가공 후 코스 (/인치)
  walesPerInch: '',     // 가공 후 웨일 (/인치)
});

/** 스판 투입 — bare: 스판장치로 넣는 베어 스판인지 (스판장치 알람은 이때만) */
export const SPANDEX_FEEDS = [
  { key: 'all', label: '전 피더 (베어)', short: '전 피더', bare: true },
  { key: 'alternate', label: '격 피더 (베어)', short: '격 피더', bare: true },
  { key: 'covering', label: '커버링사 (스판장치 안 씀)', short: '커버링사', bare: false },
  { key: 'custom', label: '직접 적기', short: '', bare: null },
];
export const SHEET_DYE_METHODS = [
  { key: 'piece', label: '후염' },
  { key: 'yarn', label: '선염' },
];
export const PRESETTING_OPTIONS = [
  { key: 'no', label: '안 함' },
  { key: 'yes', label: '함' },
];

/** 고르는 칸의 값 → 글자 (변경 이력 · 인쇄) */
export const SHEET_ENUM_TEXT = {
  'knitting.spandexFeed': Object.fromEntries(SPANDEX_FEEDS.map(o => [o.key, o.label])),
  'dyeing.dyeMethod': Object.fromEntries(SHEET_DYE_METHODS.map(o => [o.key, o.label])),
  'dyeing.presetting': Object.fromEntries(PRESETTING_OPTIONS.map(o => [o.key, o.label])),
};

/** 생지 폭 칸 이름 — 오픈개폭 체크를 따라 '(개폭)' · '(통)' */
export const greigeWidthLabel = (knitting) => (knitting?.isOpenWidth ? '생지 폭 (개폭)' : '생지 폭 (통)');

/** 투입 글자 — '격 피더' · 직접 적은 글자 · '' */
export const spandexFeedText = (knitting) => {
  const feed = SPANDEX_FEEDS.find(o => o.key === knitting?.spandexFeed);
  if (!feed) return '';
  return feed.key === 'custom' ? s(knitting?.spandexFeedNote) : feed.short;
};

/**
 * 스판 한 줄 — 'Yarn #4 SPAN 40D · 격 피더 · 드래프트 3.0배' (스판 원사가 없으면 '')
 *  slotName: (slot) => 'Yarn #4 SPAN 40D'
 */
export const spandexSummary = (knitting, slotName = (slot) => `Yarn #${slot}`) => {
  const slot = s(knitting?.spandexSlot);
  if (!slot) return '';
  const draft = s(knitting?.spandexDraft);
  return [slotName(slot), spandexFeedText(knitting), draft && `드래프트 ${draft}${/배$/.test(draft) ? '' : '배'}`].filter(Boolean).join(' · ');
};

/** 프리세팅 글자 — '함 · 190℃' · '안 함' · '' */
export const presettingText = (dyeing) => {
  if (dyeing?.presetting === 'yes') return ['함', s(dyeing?.presetTemp)].filter(Boolean).join(' · ');
  if (dyeing?.presetting === 'no') return '안 함';
  return '';
};

/** 염색 방식 글자 — '후염' · '선염' · '' */
export const dyeMethodText = (dyeing) => SHEET_DYE_METHODS.find(o => o.key === dyeing?.dyeMethod)?.label || '';

/** 침 배열 글자 — '다이얼 1 0 1 1 · 실린더 1 1 0 1' */
export const needleSetupText = (knitting) => [
  s(knitting?.needleDial) && `다이얼 ${s(knitting.needleDial)}`,
  s(knitting?.needleCylinder) && `실린더 ${s(knitting.needleCylinder)}`,
].filter(Boolean).join(' · ');

/**
 * 조직도 리피트 — 피더 줄 수 = 한 리피트에 쓰는 피더 수, 기계 피더 수가 그걸로 나눠떨어지는지
 *  반환 { repeat(피더 줄 수), machine(기계 피더 수 | null), times(몇 번 반복 | null), remainder, ok }
 *  ok = 기계 피더를 모르거나 나눠떨어짐 (나머지가 있으면 조직이 어긋남 — 노란 안내)
 */
export const feederRepeatInfo = (knitting) => {
  const rows = (knitting?.feeders || []).filter(f => s(f?.symbol) || s(f?.loopLength) || s(f?.yarnSlot));
  const repeat = rows.length;
  const m = /(\d+)/.exec(s(knitting?.feederCount));
  const machine = m ? Number(m[1]) || null : null;
  if (!repeat || !machine) return { repeat, machine, times: null, remainder: null, ok: true };
  const remainder = machine % repeat;
  return { repeat, machine, times: Math.floor(machine / repeat), remainder, ok: remainder === 0 };
};
