import { knitKgRateInput, normalizeExtraCosts } from './costModel';
import { ITEM_LOT_KEYS } from './costFields';
import { widthOrderError } from './sheetSpec';
import { takeUntouched } from './mergeDocs';

// ============================================================
// 설계서 창의 값 — 저장된 설계서를 창 모양으로 바꾸기 · 두 PC가 같은 설계서를 고칠 때 합치기 (2026-12-30)
//  useDesignSheet(열기 · 저장)가 씀. 순수 함수 — 화면 없이 시험 가능
// ============================================================

/**
 * 저장된 설계서의 스펙 칸(원사·편직·염가공·후가공·원가)을 지금 양식 모양으로 — 빠진 칸은 기본값, 예전 원가 칸은 지금 방식으로
 *  수정 모드 진입(sheetFormOf)·기존 설계서 불러오기(loadSheetAsTemplate) 공용
 * @param initial 빈 양식 (useDesignSheet.getInitialSheetInput)
 */
export const normalizeSheetSpec = (sheet, initial) => ({
  knitting: { ...initial.knitting, ...(sheet.knitting || {}) },
  dyeing: { ...initial.dyeing, ...(sheet.dyeing || {}) },
  finishing: { ...initial.finishing, ...(sheet.finishing || {}) },
  costInput: {
    ...initial.costInput,
    ...(sheet.costInput || {}),
    losses: {
      tier1k: { ...initial.costInput.losses.tier1k, ...(sheet.costInput?.losses?.tier1k || {}) },
      tier3k: { ...initial.costInput.losses.tier3k, ...(sheet.costInput?.losses?.tier3k || {}) },
      tier5k: { ...initial.costInput.losses.tier5k, ...(sheet.costInput?.losses?.tier5k || {}) }
    },
    brandExtra: { ...initial.costInput.brandExtra, ...(sheet.costInput?.brandExtra || {}) },
    // [원가 개편] 기존 설계서: kg단가는 옛 5,000YD 편직료에서 가져오고(목록 계산과 같은 값),
    //   추가비용은 예전 기본 3항목(외관/이화학/운임 — 이제 원가 설정)을 빼고 품목 항목만 남김
    knitKgRate: knitKgRateInput(sheet.costInput), // 비워 둔 칸은 빈칸 그대로
    etcCosts: normalizeExtraCosts(sheet.costInput?.etcCosts)
  },
  yarns: sheet.yarns || initial.yarns,
});

export const hasFabricLink = (sheet) => sheet?.linkedFabricId != null && String(sheet.linkedFabricId) !== '';

/**
 * 저장된 설계서 → 설계서 창에 들어가는 값
 *  fabric: 이 설계서의 원단 (원단 쪽만 이어진 예전 설계서면 이 창에서 이어 줌)
 */
export const sheetFormOf = (sheet, { initial, fabric = null }) => {
  const spec = normalizeSheetSpec(sheet, initial);
  // 원단이 연결된 설계서 — '원단 비고' · 원단 MOQ · MCQ 칸이 아직 없으면(예전 설계서) 원단 값으로 채움 (2026-12-13)
  //  설계서 창 하나로 고치게 되면서 생긴 칸 — 열자마자 '저장할까요?'가 뜨지 않게 처음 값으로 (저장하면 그대로 원단에)
  const fromFab = fabric ? {
    ...(sheet.fabricRemarks == null ? { fabricRemarks: String(fabric.remarks || '') } : {}),
    // TAG · 부가 정보도 — 설계서에 아직 없으면 원단 값 (EZ-TEX TAG 가져오기 · 원가 계산기에서 넣은 값 — 2026-12-13)
    ...(sheet.tagInfo == null && fabric.tagInfo ? { tagInfo: fabric.tagInfo } : {}),
    costInput: {
      ...spec.costInput,
      ...Object.fromEntries(ITEM_LOT_KEYS.filter(k => sheet.costInput?.[k] == null).map(k => [k, fabric[k] ?? ''])),
      // 생지 러닝 — 원단 관리 목록 체크로 켜던 때(~2026-12-18) 설계서에는 칸이 없었음 → 원단 값 (지금은 설계서 '단가' 탭에서)
      ...(sheet.costInput?.greigeRunning == null ? { greigeRunning: fabric.greigeRunning === true } : {}),
    },
  } : {};
  return {
    ...initial,
    ...sheet,
    ...(fabric && !hasFabricLink(sheet) ? { linkedFabricId: String(fabric.id) } : {}),
    ...spec,
    ...fromFab,
    orderNumbers: sheet.orderNumbers || []
  };
};

// ------------------------------------------------------------
// 두 PC가 같은 설계서를 고칠 때 (대표님 결정 2026-12-30 — 고객 상담 · LAB-DIP과 같은 규칙)
//  이 창에서 안 고친 칸은 저장소 값(다른 PC가 그 사이 고친 것) 그대로. 같은 칸을 둘 다 고쳤으면 나중에 저장한 쪽
// ------------------------------------------------------------

// 연결 칸 — 단계 버튼·EZ-TEX 등록·의뢰 연결/해제·원단 등록처럼 다른 곳에서 바로 저장되는 값
//  비교는 '저장돼 있던 값'과 (창이 이어 준 원단 연결은 이 창에서 고친 것으로 — 저장하면 남게)
const LINK_KEYS = ['eztexOrderNo', 'devRequestId', 'devOrderNo', 'linkedFabricId'];
const ID_LINKS = ['devRequestId', 'linkedFabricId'];
const sameLinkValue = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
/** 저장된 설계서의 연결 칸 (없는 칸은 null) */
export const sheetLinksOf = (sheet) => Object.fromEntries(LINK_KEYS.map(k => [k, sheet?.[k] ?? null]));
/** patch 안의 연결 칸만 */
export const pickSheetLinks = (patch) => Object.fromEntries(LINK_KEYS.filter(k => k in (patch || {})).map(k => [k, patch[k]]));

// 안의 칸을 하나씩 비교하는 묶음 (나머지는 통째로 — 원사는 혼용률 합계가 100%라 네 칸이 한 묶음, 피더 줄 · 후가공 목록도 통째)
const SECTIONS = ['knitting', 'dyeing', 'finishing', 'costInput', 'tagInfo'];
// 사람이 적는 칸 — 다른 PC 값을 받았으면 알림에 적음 (단계 · 이력 · 날짜 기록 같은 칸은 말없이)
const TYPED_KEYS = ['fabricName', 'articleNo', 'deadline', 'registeredDate', 'fabricRemarks', 'yarns', ...SECTIONS];
// [기계 현황에서 고르기]가 한 번에 넣는 칸 — 섞이면 없는 기계가 됨 (knitFactoryModel.sheetFieldsFromPick)
const MACHINE_KEYS = ['factory', 'machineType', 'gauge', 'machineInch', 'needleCount', 'feederCount'].map(k => `knitting.${k}`).concat('knitLink');

const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const flatInto = (out, path, v) => {
  if (isPlain(v) && Object.keys(v).length) Object.entries(v).forEach(([k, x]) => flatInto(out, `${path}.${k}`, x));
  else out[path] = v;
  return out;
};
// { knitting: { gauge } } → { 'knitting.gauge' }
const flatten = (form) => Object.entries(form || {}).reduce((out, [k, v]) => (SECTIONS.includes(k) ? flatInto(out, k, v) : { ...out, [k]: v }), {});
const setAt = (obj, [k, ...rest], v) => {
  const next = { ...(isPlain(obj) ? obj : {}) };
  if (rest.length) next[k] = setAt(next[k], rest, v);
  else if (v === undefined) delete next[k];
  else next[k] = v;
  return next;
};
// 비교용 모양 — 빈칸(null · '' · 빈 목록)은 같게, 58 과 '58' 도 같게, 칸 순서는 상관없게 (저장소는 칸 순서를 지켜 주지 않음)
const plainOf = (v) => {
  if (v == null || v === '') return null;
  if (Array.isArray(v)) return v.length ? v.map(plainOf) : null;
  if (typeof v === 'object') {
    const kept = Object.keys(v).sort().map(k => [k, plainOf(v[k])]).filter(([, x]) => x !== null);
    return kept.length ? Object.fromEntries(kept) : null;
  }
  return typeof v === 'number' ? String(v) : v;
};

/**
 * 지금 창 값 + 그 사이 다른 곳에서 고친 칸
 * @param mine   지금 창 값
 * @param loaded { form: 창을 열 때 값(sheetFormOf), links: 그때 저장돼 있던 연결 칸 }
 * @param stored { form: 지금 저장소 설계서의 창 모양, sheet: 저장소 설계서 }
 * @returns {{ sheet, took }} took: 사람이 적는 칸을 하나라도 다른 곳 값으로 받았으면 true
 */
export const mergeSheetForm = (mine, loaded, stored) => {
  const flats = [mine, loaded.form, stored.form].map(flatten);
  const keys = [...new Set(flats.flatMap(Object.keys))].filter(k => !LINK_KEYS.includes(k));
  const [m, b, s] = flats.map(f => Object.fromEntries(keys.map(k => [k, plainOf(f[k])])));
  const isTyped = (k) => TYPED_KEYS.includes(k.split('.')[0]);
  const received = {};
  const cmp = { mine: m, before: b, stored: s, values: flats[2] };
  const single = keys.filter(k => !MACHINE_KEYS.includes(k));
  const took = takeUntouched(received, [MACHINE_KEYS.filter(k => keys.includes(k)), ...single.filter(isTyped).map(k => [k])], cmp);
  takeUntouched(received, single.filter(k => !isTyped(k)).map(k => [k]), cmp);

  let sheet = { ...mine };
  Object.entries(received).forEach(([path, v]) => { sheet = setAt(sheet, path.split('.'), v); });
  LINK_KEYS.forEach(k => {
    if (sameLinkValue(mine[k], loaded.links[k])) sheet[k] = stored.sheet[k] ?? (ID_LINKS.includes(k) ? null : '');
  });
  // 여기서 외폭을, 저쪽에서 내폭을 고쳐 내폭이 더 커지면 — 폭은 이 창 값으로 (둘 다 안 보고는 못 고치는 칸)
  if (widthOrderError(sheet.costInput) && !widthOrderError(mine.costInput)) {
    sheet.costInput = { ...sheet.costInput, widthFull: mine.costInput.widthFull, widthCut: mine.costInput.widthCut };
  }
  return { sheet, took };
};
