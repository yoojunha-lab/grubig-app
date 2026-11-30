import { KOLON_SPORT_FORM } from './kolonSport';

// ============================================================
// 시험 의뢰서 투입 양식 (대표님 결정 2026-11-30 — docs/test-report.md '바이어 양식')
//  · 'kotiti'  = KOTITI 기본 시험 의뢰서 (화면에서 인쇄 — KotitiRequestPrint)
//  · 등록된 바이어 양식 = 바이어가 준 엑셀 양식 그대로 채워서 엑셀로 받기 (BUYER_FORMS — 양식마다 파일 하나)
//  · 'other'   = 아직 등록 안 된 바이어 양식 — 양식은 따로 써서 내고, 여기엔 기록만 (양식 이름 · 시험기관 · 투입일)
//  어느 양식이든 저장하면 생산 현황 '발행중', 성적서를 올리면 합격/불합격 · FDS 는 똑같음
//
//  ▶ 새 바이어 양식 넣는 법: 대표님이 양식 파일을 주시면 Claude 가
//    ① src/assets/buyer-forms/ 에 원본 그대로 넣고 ② 이 폴더에 칸 지도 파일(kolonSport.js 처럼)을 만들고
//    ③ 아래 BUYER_FORMS 와 download.js 의 TEMPLATE_URLS 에 한 줄씩 넣음 (화면은 칸 지도대로 저절로 그려짐)
// ============================================================

export const BUYER_FORMS = [KOLON_SPORT_FORM];
export const FORM_KOTITI = 'kotiti';
export const FORM_OTHER = 'other';
export const TEST_LABS = ['KOTITI', 'FITI', 'KATRI', 'KTR', '기타'];

const str = (v) => String(v ?? '');
// 바이어 이름 비교 키 — 띄어쓰기 빼고 대문자 (testReportModel 의 squash 는 대문자로 안 바꿔서 이름을 나눔 — 리팩토링 2026-11-30)
const buyerKey = (s) => str(s).replace(/\s+/g, '').toUpperCase();

/** 등록된 바이어 양식 (없으면 null) */
export const buyerFormOf = (id) => BUYER_FORMS.find(f => f.id === id) || null;
/** 기록의 투입 양식 id — 예전 기록(양식 칸 없음)은 KOTITI 기본 */
export const formIdOf = (rec) => str(rec?.request?.form) || FORM_KOTITI;
/** 양식 이름 (목록 표시) */
export const formLabelOf = (rec) => {
  const id = formIdOf(rec);
  if (id === FORM_KOTITI) return 'KOTITI 기본';
  if (id === FORM_OTHER) return str(rec?.request?.formName).trim() || '바이어 양식';
  return buyerFormOf(id)?.short || id;
};
/**
 * 시험기관 — KOTITI 기본 = KOTITI · 기타 양식 = 적은 시험기관 · 바이어 양식 = 그 양식 '분석의뢰처' 체크 (OTHER 면 적은 이름)
 *  (리팩토링 · 디버깅 2026-11-30 — 예전엔 모든 의뢰에 lab 'KOTITI' 가 남아 코오롱 FITI 의뢰도 'KOTITI' 로 보였음)
 */
export const labOfRecord = (rec) => {
  const id = formIdOf(rec);
  if (id === FORM_KOTITI) return 'KOTITI';
  if (id === FORM_OTHER) return str(rec?.request?.lab).trim();
  const form = buyerFormOf(id);
  const data = rec?.request?.buyerForm || {};
  const hit = form?.groups.find(g => g.key === 'lab')?.items.find(it => (data.checks || []).includes(it.key));
  if (!hit) return '';
  return hit.key === 'lab:other' ? (str(data.fields?.otherLab).trim() || 'OTHER') : hit.label;
};

/** 고를 수 있는 양식 (창 위 버튼) */
export const FORM_CHOICES = [
  { id: FORM_KOTITI, label: 'KOTITI 기본 양식' },
  ...BUYER_FORMS.map(f => ({ id: f.id, label: f.short, title: `${f.name} (${f.version})` })),
  { id: FORM_OTHER, label: '기타 바이어 양식', title: '아직 등록 안 된 양식 — 양식은 따로 써서 내고 여기엔 기록만' },
];

/** 이 양식 의뢰 중 가장 최근 것 — KOTITI 는 같은 바이어만, 바이어 양식은 그 양식 전부 / 재투입 의뢰는 빼고 (재검사 체크가 따라오지 않게) */
export const lastRequestOfForm = (records, formId, buyerName = '') => {
  const buyer = buyerKey(buyerName);
  return [...(records || [])]
    .filter(r => r.request && formIdOf(r) === formId && !r.request.retestOf)
    .filter(r => {
      if (formId === FORM_KOTITI) return !!buyer && buyerKey(r.buyerName) === buyer && !!r.request.items && Object.keys(r.request.items).length > 0;
      if (formId === FORM_OTHER) return !!buyer && buyerKey(r.buyerName) === buyer; // 기타 양식은 바이어마다 다른 양식
      return true;
    })
    .sort((a, b) => str(b.createdAt).localeCompare(str(a.createdAt)))[0] || null;
};

/**
 * 바이어의 기본 양식 — 그 바이어가 지난번에 고른 양식 → 이름이 맞는 등록 양식(코오롱 → 코오롱스포츠) → KOTITI 기본
 *  양식 칸이 없는 예전 기록(2026-11-30 전 — 고를 수 없던 때)은 '고른 것'으로 안 봄
 *  (리팩토링 · 디버깅 2026-11-30 — 예전엔 코오롱 바이어에 예전 KOTITI 기록이 있으면 늘 KOTITI 가 기본이었음)
 */
export const defaultFormOfBuyer = (records, buyerName) => {
  const buyer = buyerKey(buyerName);
  if (!buyer) return FORM_KOTITI;
  const last = [...(records || [])]
    .filter(r => r.request?.form && buyerKey(r.buyerName) === buyer)
    .sort((a, b) => str(b.createdAt).localeCompare(str(a.createdAt)))[0];
  if (last) return formIdOf(last);
  return BUYER_FORMS.find(f => f.buyerMatch?.test(str(buyerName)))?.id || FORM_KOTITI;
};

/** 바이어 양식 의뢰 칸 새로 — 지난 그 양식 의뢰에서 발급 조건 · 품종 등을 가져옴 */
export const makeBuyerFormData = (formId, { records = [], articleNo = '' } = {}) => {
  const form = buyerFormOf(formId);
  if (!form) return null;
  return form.makeData({ last: lastRequestOfForm(records, formId), articleNo });
};

/** 체크 켜기/끄기 — '하나만' 묶음은 같은 묶음의 다른 체크를 끔 */
export const toggleFormCheck = (form, checks, key) => {
  const list = [...(checks || [])];
  if (list.includes(key)) return list.filter(k => k !== key);
  const group = form?.groups?.find(g => g.items.some(it => it.key === key));
  const others = group?.one ? new Set(group.items.map(it => it.key)) : new Set();
  return [...list.filter(k => !others.has(k)), key];
};

/** 고른 시험 수 (목록 표시) — 시험 묶음(test)의 체크 + 재검사 항목 */
export const buyerFormTestCount = (form, data) => {
  if (!form) return 0;
  const checks = new Set(data?.checks || []);
  return form.groups.filter(g => g.test || g.key === 'retest').reduce((n, g) => n + g.items.filter(it => checks.has(it.key)).length, 0);
};
