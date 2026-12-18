// ============================================================
// 설계서 칸 사유 · 칸 이력 (대표님 요청 2026-11-30)
//  "더블 체크(담당자 확인칸) 버튼을 지우고, 처음에 한 번 쓰고 추후에 바꾸려면 사유를 쓰고 바꿀 수 있게.
//   칸마다 작은 버튼으로 누가 무슨 사유로 바꿨는지 (처음 쓴 것도 처음 쓴 거라고)"
//  · 사유는 저장할 때 한 번에 (대표님 결정) — 저장돼 있던 값이 바뀐 칸만. 빈 칸에 처음 쓴 건 사유 없이 '처음 씀'
//  · 1페이지 스펙 칸만 (원가 칸은 빼기 — 대표님 결정). 번호·납기·등록 날짜는 각자 흐름이 있어서 뺌
//  · 칸 이력은 changeHistory 에서 꺼냄 (+ 새 설계서를 처음 저장할 때 쓴 칸은 fieldFirst)
//  화면 · 훅 공용 — 순수 함수 (node 로도 시험)
// ============================================================

import { sameHistoryValue, defaultedCostValue, TEXT_COST_KEYS, COST_LIST_SUMMARIES, costListChange, inspectorHistoryText } from './sheetHistory';
import { ITEM_LOT_KEYS, greigeRunningOf } from './costFields';

const readPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const str = (v) => String(v ?? '').trim();

// 원사 칸 · 조직도 피더 줄 칸 수 (원사는 화면에 4칸부터 — [+ 원사 추가]로 늘어남(2026-12-18), 피더 줄은 늘었다 줄었다 함)
const YARN_SLOTS = 4;
const FEEDER_FIELDS = ['yarnSlot', 'symbol', 'loopLength'];

/** 사유를 받는 칸 (원사 · 피더 줄 칸은 아래 reasonFieldKeys 가 더함) */
export const REASON_FIELD_KEYS = [
  'fabricName',
  'costInput.widthCut', 'costInput.widthFull', 'costInput.gsm', 'costInput.costGYd',
  'finishing.coursesPerInch', 'finishing.walesPerInch',
  'knitting.factory', 'knitting.structure', 'knitting.machineType', 'knitting.gauge',
  'knitting.machineInch', 'knitting.needleCount', 'knitting.feederCount',
  'knitting.spandexSlot', 'knitting.spandexFeed', 'knitting.spandexFeedNote', 'knitting.spandexDraft',
  'knitting.hasOpenWidth', 'knitting.isOpenWidth',
  'knitting.greigeWidth', 'knitting.greigeWeight', 'knitting.greigeRollKg', 'knitting.remarks',
  'knitting.needleDial', 'knitting.needleCylinder',
  'dyeing.factory', 'dyeing.processMethod', 'dyeing.dyedWidth', 'dyeing.tenterWidth', 'dyeing.tenterTemp',
  'dyeing.fabricSpeed', 'dyeing.overFeeder', 'dyeing.dyeMethod', 'dyeing.presetting', 'dyeing.presetTemp',
  'dyeing.remarks',
  'finishing.factory', 'finishing.type', 'finishing.method',
];

// 숫자로 비교하는 칸 ('58' 과 58.0 같게, '' 와 0 같게)
const NUMERIC_KEYS = new Set([
  'costInput.widthCut', 'costInput.widthFull', 'costInput.gsm', 'costInput.costGYd',
  'finishing.coursesPerInch', 'finishing.walesPerInch',
]);
// 참/거짓 칸 (개폭선 · 오픈개폭) — 거짓 = 빈 칸
const BOOL_KEYS = new Set(['knitting.hasOpenWidth', 'knitting.isOpenWidth']);
const YARN_RE = /^yarns\.(\d+)\.(yarnId|ratio)$/;
const FEEDER_RE = /^knitting\.feeders\.(\d+)\.(yarnSlot|symbol|loopLength)$/;

const REASON_FIELD_SET = new Set(REASON_FIELD_KEYS);
/** 사유 칸인지 (원사 · 피더 줄 칸 포함) */
export const isReasonField = (key) => REASON_FIELD_SET.has(key) || YARN_RE.test(key) || FEEDER_RE.test(key);

/**
 * 화면 칸 하나에 값이 둘인 곳 — 칸 이력 버튼은 둘 다 보여 줌
 *  (개폭: 개폭선 · 오픈개폭 / 포속 · 오버피더 / 스판 투입 + 직접 적은 글자 / 프리세팅 + 온도)
 */
export const CELL_FIELDS = {
  'knitting.openWidth': ['knitting.hasOpenWidth', 'knitting.isOpenWidth'],
  'dyeing.fabricSpeed': ['dyeing.fabricSpeed', 'dyeing.overFeeder'],
  'knitting.spandexFeed': ['knitting.spandexFeed', 'knitting.spandexFeedNote'],
  'dyeing.presetting': ['dyeing.presetting', 'dyeing.presetTemp'],
};
export const cellFieldKeys = (cellKey) => CELL_FIELDS[cellKey] || [cellKey];

const numText = (v) => {
  const s = str(v);
  if (!s) return '';
  const n = Number(s);
  if (!Number.isFinite(n)) return s;
  return n === 0 ? '' : String(n);
};

/**
 * 칸 값 (비교용) — 빈 칸은 '' (숫자 칸 0 · 참/거짓 칸 거짓도 '')
 *  원사 칸은 원사 id (이름이 바뀌어도 같은 원사), 원사가 없는 칸의 비율은 '' (안 쓴 칸 — 새 양식 첫 칸 100% 같은 기본값)
 */
export const fieldValue = (input, key) => {
  const y = YARN_RE.exec(key);
  if (y) {
    const slot = input?.yarns?.[Number(y[1])] || {};
    const id = str(slot.yarnId).split('::')[0];
    if (!id) return '';
    return y[2] === 'yarnId' ? id : numText(slot.ratio);
  }
  const v = readPath(input, key);
  if (BOOL_KEYS.has(key)) return v === true || v === 'true' ? 'true' : '';
  if (NUMERIC_KEYS.has(key)) return numText(v);
  return str(v);
};

/** 빈 칸인지 (이력에 적힌 글자 기준 — 예전 이력의 '0' · 'false' 도 빈 칸) */
export const isEmptyFieldText = (key, text) => {
  const s = str(text);
  if (!s || s === 'false') return true;
  if ((NUMERIC_KEYS.has(key) || /^yarns\.\d+\.ratio$/.test(key)) && Number(s) === 0) return true;
  return false;
};

/** 칸 값 → 이력에 남길 글자 (원사 칸은 원사 이름 — 이름을 모르면 id) */
const fieldRecordText = (input, key, yarnName) => {
  const value = fieldValue(input, key);
  if (!value || !yarnName) return value;
  const y = YARN_RE.exec(key);
  if (!y || y[2] !== 'yarnId') return value;
  return str(yarnName(input?.yarns?.[Number(y[1])]?.yarnId)) || value;
};

/** 비교할 칸 목록 — 원사 칸(4칸 · 더 늘린 설계서는 긴 쪽까지) · 두 설계서 중 긴 쪽의 피더 줄 */
export const reasonFieldKeys = (before, after) => {
  const keys = [...REASON_FIELD_KEYS];
  const yarnSlots = Math.max(YARN_SLOTS, (before?.yarns || []).length, (after?.yarns || []).length);
  for (let i = 0; i < yarnSlots; i += 1) keys.push(`yarns.${i}.yarnId`, `yarns.${i}.ratio`);
  const n = Math.max((before?.knitting?.feeders || []).length, (after?.knitting?.feeders || []).length);
  for (let i = 0; i < n; i += 1) FEEDER_FIELDS.forEach(f => keys.push(`knitting.feeders.${i}.${f}`));
  return keys;
};

/**
 * 저장돼 있던 설계서(before) → 지금 값(after) 사이에 바뀐 스펙 칸
 *  반환 [{ key, from, to, first }] — from/to 는 이력에 남길 글자, first = 빈 칸에 처음 쓴 것 (사유 안 받음)
 *  before 가 {} 이면 새 설계서 — 값이 있는 칸이 모두 '처음 씀'
 *  yarnName: (yarnId) => 원사 이름
 */
export const specFieldChanges = (before, after, { yarnName } = {}) => {
  const out = [];
  reasonFieldKeys(before, after).forEach(key => {
    const a = fieldValue(before, key);
    const b = fieldValue(after, key);
    if (a === b || sameHistoryValue(a, b, { numeric: NUMERIC_KEYS.has(key) })) return;
    out.push({
      key,
      from: fieldRecordText(before, key, yarnName),
      to: fieldRecordText(after, key, yarnName),
      first: a === '',
    });
  });
  return out;
};

/**
 * 칸 이력 — 오래된 것부터 [{ key, kind, at, by, from, to, reason }]
 *  kind: 'first' 처음 씀 · 'change' 바꿈 · 'refill' 다시 씀 (비웠던 칸을 다시 채움) · 'legacy' 처음 값 (이 기능 전에 쓴 값 — 누가 썼는지 기록 없음)
 *  sheet: 저장돼 있는 설계서 · keys: 칸 이름들 (칸 하나에 값 둘이면 둘 다) · yarnName: 예전 값 글자용
 *  사유: 새 이력(2026-11-30~)은 칸마다 reasons[칸], 예전 이력은 그 저장의 사유 한 줄(reason — '원단 관리에서 수정' 등)
 */
export const fieldTimeline = (sheet, keys, { yarnName } = {}) => {
  if (!sheet) return [];
  const history = Array.isArray(sheet.changeHistory) ? sheet.changeHistory : [];
  const items = [];
  (Array.isArray(keys) ? keys : [keys]).forEach(key => {
    const own = history
      .filter(e => e && e.fields && Object.prototype.hasOwnProperty.call(e.fields, key))
      .map(e => ({
        key,
        at: e.date || '',
        by: e.by || '',
        from: str(e.fields[key]),
        to: e.to && Object.prototype.hasOwnProperty.call(e.to, key) ? str(e.to[key]) : null, // null = 예전 이력 ('바뀜'만)
        reason: e.reasons ? str(e.reasons[key]) : str(e.reason),
      }))
      .sort((p, q) => String(p.at).localeCompare(String(q.at)));
    const first = sheet.fieldFirst?.[key];
    let started = false; // 이 칸의 처음 값이 이미 나왔는지 — 그 뒤 빈 칸에서 채운 건 '다시 씀'
    if (first) {
      items.push({ key, kind: 'first', at: first.at || '', by: first.by || '', from: '', to: str(first.value), reason: '' });
      started = true;
    } else if (!own.length || !isEmptyFieldText(key, own[0].from)) {
      // 처음 쓴 기록이 없는 값 — 맨 처음 이력의 옛 값, 이력이 없으면 지금 값
      const start = own.length ? own[0].from : fieldRecordText(sheet, key, yarnName);
      if (!isEmptyFieldText(key, start)) {
        items.push({ key, kind: 'legacy', at: '', by: '', from: '', to: start, reason: '' });
        started = true;
      }
    }
    own.forEach(o => {
      const fromEmpty = isEmptyFieldText(key, o.from);
      items.push({ ...o, kind: fromEmpty ? (started ? 'refill' : 'first') : 'change' });
      started = true;
    });
  });
  // 칸 둘을 섞을 때도 시간 순 (처음 값(기록 없음)은 맨 앞)
  return items
    .map((it, i) => ({ it, i }))
    .sort((p, q) => {
      if (p.it.kind === 'legacy' && q.it.kind !== 'legacy') return -1;
      if (q.it.kind === 'legacy' && p.it.kind !== 'legacy') return 1;
      return String(p.it.at).localeCompare(String(q.it.at)) || p.i - q.i;
    })
    .map(x => x.it);
};

/** 저장할 때 사유 빠른 입력 */
export const SPEC_REASON_PRESETS = ['바이어 요청', '샘플 결과 반영', '편직처 사정', '염색소 사정', '원사 바꿈', '오타 고침'];
/** 사유 확인 — 2글자 이상 (납기 연장 사유와 같은 규칙) */
export const specReasonOk = (text) => str(text).length >= 2;

// ------------------------------------------------------------
// 스펙 칸 말고 그 밖의 칸 — 번호 · 납기 · 원가 · 원단 비고 · 예전 실측 (설계서 저장 변경 이력 ②)
//  원가 칸은 칸마다가 아니라 한 줄 사유 (대표님 결정 2026-11-30 '원가 칸은 빼기') — 그 한 줄도 저장할 때 사유 창에서 받음
//  (2026-12-18 대표님 '변경하고 나가면서 사유 쓰니까' — 예전엔 '단가' 탭 맨 아래 '원가 · 번호 칸 변경 사유' 칸 + 비었으면 확인 창)
// ------------------------------------------------------------

/** 사유 창의 원가 칸 한 줄 이름 (reasons 의 키) */
export const COST_REASON_KEY = '__cost';

/**
 * 바뀐 그 밖의 칸 → { fields: { 칸: 옛 값 }, to: { 칸: 새 값 } }
 *  before: 저장돼 있던 설계서 · after: 저장할 설계서
 *  costSettings: 외관검사 검사소 이름 · linkedFabric: 연결된 원단 (MOQ · MCQ · 원단 비고 · 생지 러닝 칸이 없던 예전 설계서는 원단 값과 비교 — 헛 이력 방지)
 *  원가 칸 중 새 원가 필드가 없던 예전 설계서는 기본값(A · 옛 편직료 · 일반)으로 계산돼 왔으므로 그 값과 비교
 */
export const otherFieldChanges = (before, after, { costSettings = null, linkedFabric = null } = {}) => {
  const fields = {};
  const to = {};
  const put = (key, from, next) => { fields[key] = from; to[key] = next; };
  // 번호 · 납기 (원단명은 스펙 칸)
  ['eztexOrderNo', 'articleNo', 'deadline', 'devOrderNo'].forEach(key => {
    const next = String(after?.[key] || '');
    if (next !== String(before?.[key] || '')) put(key, before?.[key] || '', next);
  });
  // 편직 · 염가공 · 후가공 · 예전 실측 — 스펙 칸 · 조직도 피더 줄은 칸마다 사유라 뺌
  ['knitting', 'dyeing', 'finishing', 'actualData'].forEach(section => {
    Object.keys(after?.[section] || {}).forEach(field => {
      if (field === 'feeders' || isReasonField(`${section}.${field}`)) return;
      const next = String(after[section]?.[field] || '');
      const prev = String(before?.[section]?.[field] || '');
      if (next !== prev) put(`${section}.${field}`, prev, next);
    });
  });
  // 원가 칸 (폭 · GSM · 생산 G/YD 는 스펙 칸) — 숫자 칸은 '58' 과 58, '' 와 0 을 같게. 글자 칸(난이도 · 가공 유형)은 그대로
  const bc = before?.costInput || {};
  const ac = after?.costInput || {};
  ['knitGrade', 'knitKgRate', 'processType', 'dyeingFee', 'marginTier'].forEach(key => {
    const prev = defaultedCostValue(bc, key);
    const next = String(ac[key] ?? '');
    if (!sameHistoryValue(String(prev ?? ''), next, { numeric: !TEXT_COST_KEYS.has(key) })) put(`costInput.${key}`, prev ?? '', next);
  });
  // 외관검사 검사소 — id 대신 검사소 이름 (원단 관리 동기화 이력과 같은 함수, 2026-12-09)
  const prevInspector = inspectorHistoryText(costSettings, bc);
  const nextInspector = inspectorHistoryText(costSettings, ac);
  if (prevInspector !== nextInspector) put('costInput.visualInspector', prevInspector, nextInspector);
  // 위험마진(%)
  if (!sameHistoryValue(bc.riskMarginPct ?? '', ac.riskMarginPct ?? '', { numeric: true })) {
    put('costInput.riskMarginPct', bc.riskMarginPct ?? '', String(ac.riskMarginPct ?? ''));
  }
  // 원단 MOQ · MCQ (2026-12-13 설계서에 칸)
  ITEM_LOT_KEYS.forEach(key => {
    const prev = bc[key] ?? linkedFabric?.[key] ?? '';
    if (!sameHistoryValue(prev, ac[key] ?? '', { numeric: true })) put(`costInput.${key}`, String(prev), String(ac[key] ?? ''));
  });
  // 생지 러닝 (2026-12-18 설계서 '단가' 탭 체크) — '켬' · '끔'
  const prevRunning = greigeRunningOf(bc, linkedFabric);
  const nextRunning = greigeRunningOf(ac, linkedFabric);
  if (prevRunning !== nextRunning) put('costInput.greigeRunning', prevRunning ? '켬' : '끔', nextRunning ? '켬' : '끔');
  // 원단 비고
  const prevRemarks = String(before?.fabricRemarks ?? linkedFabric?.remarks ?? '');
  if (prevRemarks.trim() !== String(after?.fabricRemarks ?? '').trim()) put('fabricRemarks', prevRemarks, String(after?.fabricRemarks ?? ''));
  // 원가 표 목록 칸 — 위험마진 · kg단가 구간 · 후가공 · 추가비용 (바뀌기 전 내용을 짧은 글자로)
  Object.keys(COST_LIST_SUMMARIES).forEach(key => {
    const c = costListChange(key, bc[key], ac[key]);
    if (c) put(`costInput.${key}`, c.from, c.to);
  });
  return { fields, to };
};

/**
 * 사유를 받을 원가 칸 — 원가 칸 중 적혀 있던 값이 바뀐 것만 [{ key, from, to }] (빈 칸에 처음 쓴 건 사유 없이 — 스펙 칸과 같은 규칙)
 *  번호 칸(EZ-TEX · Article · 개발번호) · 납기는 등록 · 연장 같은 일의 순서라 묻지 않음 (원가 칸과 같이 바뀌면 같은 사유로 남음)
 */
//  위험 마진 0% = 안 넣은 것 (기본값 0 — 0 → 5% 처음 넣을 때 사유 안 물음, 원사 비율 0 과 같은 규칙 — 디버깅 2026-12-18)
const ZERO_IS_EMPTY_COST_KEYS = new Set(['costInput.riskMarginPct']);
export const costReasonChanges = ({ fields, to }) => Object.keys(fields)
  .filter(key => key.startsWith('costInput.'))
  .filter(key => {
    const s = str(fields[key]);
    if (s === '' || s === '(없음)') return false;
    return !(ZERO_IS_EMPTY_COST_KEYS.has(key) && Number(s) === 0);
  })
  .map(key => ({ key, from: fields[key], to: to[key] }));
