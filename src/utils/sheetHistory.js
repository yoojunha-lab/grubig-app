// ============================================================
// 설계서 변경 이력 — 공용 계산 (개발 고도화 3단계, 대표님 요청 2026-11-24 '변경 이력 빈틈 메우기')
//  이력 한 건: { date, fields: { 칸: 바뀌기 전 값 }, to: { 칸: 바뀐 뒤 값 }, by: 누가, reason }
//   · to · by 는 2026-11-24부터 (예전 이력은 '옛 값 ▶ 변경됨')
//  · 조직도 피더 줄 요약 / 원단 관리에서 고친 값을 설계서 이력으로 / 화면에 보일 값 글자
// ============================================================

import { DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID } from '../constants/costing';
import { knitKgRateInput, normalizeExtraCosts, findVisualInspector, finishingUnitOf, finishingUnitLabel } from './costModel';
import { num } from './helpers';
import { makeInitialCostFields } from './costFields';
import { SHEET_ENUM_TEXT } from './sheetSpec';

const str = (v) => String(v ?? '').trim();

/**
 * 원가 칸의 '예전 값' — 새 원가 필드(편직 난이도 · kg단가 · 가공 유형)가 없던 예전 설계서는 기본값으로 계산돼 왔으므로 그 값
 *  (설계서 저장 · 원단 관리 동기화가 같은 규칙 — 리팩토링 2026-11-24, 예전엔 설계서 저장에만 있었음)
 */
export const defaultedCostValue = (ci, key) => {
  const c = ci || {};
  if (key === 'knitGrade') return c.knitGrade || DEFAULT_KNIT_GRADE_ID;
  if (key === 'knitKgRate') return knitKgRateInput(c);   // 비워 둔 칸은 빈칸 그대로 (예전엔 2,000원으로 봐서 안 바꿔도 사유를 물었음 — 디버깅 2026-12-30)
  if (key === 'processType') return c.processType || DEFAULT_PROCESS_TYPE_ID;
  if (key === 'visualInspector') return c.visualInspector || DEFAULT_VISUAL_INSPECTOR_ID;
  //  저장된 설계서에 없는 칸(염가공료 · 마진 단계 등)은 화면이 채워 보여 주는 기본값 (디버깅 2026-11-30 —
  //  예전엔 그런 설계서를 열어 아무것도 안 바꾸고 저장해도 '염가공료 (비어있음) → 8800' 헛 이력 · '원가 칸이 바뀌었어요' 확인이 떴음)
  if (c[key] === undefined || c[key] === null) {
    const initial = makeInitialCostFields();
    if (key in initial) return initial[key];
  }
  return c[key];
};
// 글자로 비교하는 원가 칸 (그 밖은 숫자)
const TEXT_COST_KEYS = new Set(['knitGrade', 'processType', 'visualInspector']);

/**
 * 외관검사 검사소 → 이력에 남길 글자 = 검사소 이름 (id 'vi_…'는 읽을 수 없어서 — 2026-12-09)
 *  지운 검사소 · 안 고른 예전 설계서는 실제로 계산에 쓰는 검사소(기본) 이름. 설계서 저장 · 원단 관리 동기화가 같이 씀
 */
export const inspectorHistoryText = (costSettings, ci) =>
  findVisualInspector(costSettings, defaultedCostValue(ci, 'visualInspector')).name;

// 원가 표의 목록 칸 — 이력에는 바뀌기 전 내용을 짧은 글자로 (줄 id 는 빼고 비교)
const toList = (v) => (Array.isArray(v) ? v : []);
export const COST_LIST_SUMMARIES = {
  knitKgRateTiers: { read: toList, summary: (list) => list.map(t => `${num(t.fromKg)}kg~ ${num(t.rate)}원`).join(', ') },
  // 후가공 단위(원/kg · 원/yd) — 단위 없는 예전 줄은 kg로 읽어서, 단위만 새로 적힌 것은 '바뀜'으로 안 셈 (2026-12-09)
  finishing: {
    // 칸 순서를 고정 (JSON 비교라 순서가 다르면 같은 값도 '바뀜'으로 잡힘)
    read: (v) => toList(v).map(f => ({ id: f?.id, name: f?.name, fee: f?.fee, unit: finishingUnitOf(f), lossPct: f?.lossPct })),
    summary: (list) => list.map(f => `${f.name || '후가공'} ${num(f.fee)}${finishingUnitLabel(f)}·LOSS ${Number(f.lossPct) || 0}%`).join(', '),
  },
  etcCosts: { read: normalizeExtraCosts, summary: (list) => list.map(e => `${e.name || '추가비용'} ${num(e.perYd)}원/yd`).join(', ') },
};
const comparableList = (list) => JSON.stringify(list.map(({ id: _id, ...rest }) => rest));
/** 원가 목록 칸 비교 → 바뀌었으면 { from, to } 글자, 같으면 null */
export const costListChange = (key, oldVal, newVal) => {
  const { read, summary } = COST_LIST_SUMMARIES[key];
  const a = read(oldVal);
  const b = read(newVal);
  if (comparableList(a) === comparableList(b)) return null;
  return { from: summary(a) || '(없음)', to: summary(b) || '(없음)' };
};

/**
 * 이력에서 '같은 값'인지 — 숫자 칸은 ''·null·0 을 같게, '58' 과 58 도 같게 (리팩토링 2026-11-24)
 *  예전엔 칸이 없던 원사 칸(비율 '')을 0으로 채우거나 위험마진 '' → 0 으로 저장될 때 '바뀜' 이력이 헛으로 생겼음
 */
export const sameHistoryValue = (a, b, { numeric = false } = {}) => {
  if (str(a) === str(b)) return true;
  if (!numeric) return false;
  const na = str(a) === '' ? 0 : Number(a);
  const nb = str(b) === '' ? 0 : Number(b);
  return Number.isFinite(na) && Number.isFinite(nb) && na === nb;
};

// 빈칸과 0이 다른 원가 칸 — 편직 단가 빈칸은 2,000원으로 계산 · 염가공료 빈칸은 '원가 확인', 0은 '없음'
const BLANK_IS_NOT_ZERO_COST_KEYS = new Set(['knitKgRate', 'dyeingFee']);
/** 원가 칸이 '같은 값'인지 — 글자 칸(난이도 · 가공 유형 · 검사소)은 글자로, 나머지는 숫자로 (설계서 이력 · 원단기타견적 '바꾼 것' 같이 — 2026-12-30) */
export const sameCostValue = (key, a, b) => {
  if (BLANK_IS_NOT_ZERO_COST_KEYS.has(key) && (str(a) === '') !== (str(b) === '')) return false;
  return sameHistoryValue(a, b, { numeric: !TEXT_COST_KEYS.has(key) });
};

/** 조직도 피더 줄 → 짧은 글자 ('F1 Y1 ︹︺ L2.8 / F2 …', 비었으면 '(없음)') */
export const feederSummary = (feeders) => {
  const list = (Array.isArray(feeders) ? feeders : [])
    .map((f, i) => {
      const parts = [
        f?.yarnSlot ? `Y${f.yarnSlot}` : '',
        str(f?.symbol),
        str(f?.loopLength) ? `L${str(f.loopLength)}` : '',
      ].filter(Boolean);
      return parts.length ? `F${i + 1} ${parts.join(' ')}` : '';
    })
    .filter(Boolean);
  return list.length ? list.join(' / ') : '(없음)';
};

// 참/거짓 칸 (개폭선 · 오픈개폭)
const BOOL_KEYS = new Set(['knitting.hasOpenWidth', 'knitting.isOpenWidth']);
// 상태 칸 (Drop 복원 이력) — 예전엔 'dropped' 영어가 그대로 보였음 (2026-11-24)
const STATUS_TEXT = { dropped: 'Drop', active: '진행' };

/** 이력에 보일 값 글자 — 빈 값 '(비어있음)', 참/거짓 칸 '있음/없음', 상태 'Drop/진행' */
export const historyValueText = (key, value) => {
  if (BOOL_KEYS.has(key)) return value === true || value === 'true' ? '있음' : '없음';
  if (key === 'status') return STATUS_TEXT[str(value)] || str(value) || '(비어있음)';
  // 고르는 칸 (스판 투입 · 염색 방식 · 프리세팅 — 2026-11-29) · 스판 원사 칸 번호
  if (SHEET_ENUM_TEXT[key]) return SHEET_ENUM_TEXT[key][str(value)] || str(value) || '(비어있음)';
  if (key === 'knitting.spandexSlot') return str(value) ? `Yarn #${str(value)}` : '(없음)';
  // 조직도 피더 줄의 사용 원사 칸 (2026-11-30 — 칸마다 이력)
  if (/^knitting\.feeders\.\d+\.yarnSlot$/.test(String(key))) return str(value) ? `Yarn #${str(value)}` : '(비어있음)';
  const s = str(value);
  return s || '(비어있음)';
};
