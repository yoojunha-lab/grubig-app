import { addColorTrackEvent, applyColorTracks, getTrackStatus } from './orderModel';
import { TEST_TRACKS } from '../constants/production';
import { fabricFiberBlend } from './fiberContent';
import { todayLocalISO } from './helpers';
import {
  FORM_KOTITI, FORM_OTHER, buyerFormOf, formIdOf, defaultFormOfBuyer, makeBuyerFormData, lastRequestOfForm, buyerFormTestCount,
} from './buyerForms';

// ============================================================
// 시험 의뢰서 → 성적서 → FDS (대표님 요청 2026-11-29 — docs/test-report.md)
//  · 기록 한 건(Firestore testReports) = 시험 의뢰 한 번 + 그 성적서
//    status: 'requested'(의뢰함 · 결과 대기) → 'received'(성적서 받음)
//  · 의뢰서 = KOTITI 기본 시험 의뢰서(일반/KC) 칸 그대로 — 시험 항목은 같은 바이어 지난 의뢰를 미리 체크
//  · 성적서 = KOTITI PDF 를 읽어 채움(utils/kotitiReport) · 손으로 고칠 수 있음 → 생산 현황 컬러 '시험성적서' 합격/불합격 자동
//  · FDS = 그루빅 DATASHEET (PRODUCT INFORMATION · TECHNICAL DATA · CARE) — 아이템마다 한 장(Firestore fabricDataSheets)
//    결과값은 그 아이템 성적서 중 가장 낮은 등급(대표님 결정 2026-11-29), 인쇄 전에 고칠 수 있음
// ============================================================

const str = (v) => String(v ?? '');
const squash = (s) => str(s).replace(/\s+/g, '');

/** Article 비교 키 — 띄어쓰기 빼고 대문자 ('pw1001a ' = 'PW1001A') — 목록 · 묶음 · FDS 가 모두 이 키로 (리팩토링 2026-11-30) */
export const articleKey = (v) => squash(v).toUpperCase();
/** 원단(아이템) 찾기 — Article 로 */
export const fabricOfArticle = (fabrics, article) => {
  const k = articleKey(article);
  return k ? (fabrics || []).find(f => articleKey(f.article) === k) || null : null;
};
/** 기록의 날짜 (정렬용) — 발행일 → 의뢰일 → 만든 때 */
export const recordDate = (r) => str(r?.report?.issuedDate || r?.request?.requestDate || r?.createdAt);
/** 최근 기록부터 */
export const byRecentRecord = (a, b) => recordDate(b).localeCompare(recordDate(a));
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ── 의뢰서 시험 항목 (KOTITI 기본 양식 칸 순서 그대로) ──
//  options: 시험 방법 칸에 고르는 것(□기계 / □손) — 고르면 method 에 그 글자
export const KOTITI_ITEM_GROUPS = [
  { side: 'left', group: '조성', items: [
    { key: 'fiber', label: '혼용률 / 감별', options: ['일반', '특수감별'] },
    { key: 'leatherId', label: '가죽 감별' },
  ] },
  { side: 'left', group: '염색 견뢰도', items: [
    { key: 'light', label: '일광' },
    { key: 'wash', label: '세탁', options: ['기계', '손'] },
    { key: 'rub', label: '마찰' },
    { key: 'persp', label: '땀' },
    { key: 'water', label: '물' },
    { key: 'dryclean', label: '드라이클리닝', options: ['퍼클로로에틸렌', '석유계'] },
    { key: 'perspLight', label: '일광 및 땀 복합' },
  ] },
  { side: 'left', group: '치수 변화율', items: [
    { key: 'dimWash', label: '세탁', options: ['기계', '손'] },
    { key: 'dimDry', label: '드라이클리닝', options: ['퍼클로로에틸렌', '석유계'] },
    { key: 'dimIron', label: '아이론' },
  ] },
  { side: 'left', group: '완제품', items: [
    { key: 'washDur', label: '내세탁성', options: ['기계', '손'] },
    { key: 'dryDur', label: '내드라이클리닝', options: ['퍼클로로에틸렌', '석유계'] },
  ] },
  { side: 'left', group: '다운 시험', checkOnly: true, items: [
    { key: 'downMix', label: '조성혼합률&우모혼합률' },
    { key: 'downFill', label: '충전도' },
    { key: 'downProof', label: '깃솜털투과성(원단)' },
  ] },
  { side: 'left', group: '기능성', checkOnly: true, items: [
    { key: 'waterproof', label: '내수도' }, { key: 'repellency', label: '발수도' }, { key: 'mvtr', label: '투습도' }, { key: 'peel', label: '박리강도' },
    { key: 'wicking', label: '흡수속도' }, { key: 'drying', label: '건조속도' },
    { key: 'antibacterial', label: '항균시험' }, { key: 'deodor', label: '소취시험' }, { key: 'uv', label: '자외선차단' },
  ] },
  { side: 'right', group: '물성 시험', items: [
    { key: 'weight', label: '질량 (무게)' }, { key: 'count', label: '번수' }, { key: 'density', label: '밀도' },
    { key: 'pilling', label: '필링' }, { key: 'tensile', label: '인장강도' }, { key: 'tear', label: '인열강도' },
    { key: 'burst', label: '파열강도' }, { key: 'seamSlip', label: '실미끄럼저항도' }, { key: 'snag', label: '스낵성' },
  ] },
  { side: 'right', group: 'KC 안전요건 — 섬유', items: [
    { key: 'ph', label: 'pH' }, { key: 'formaldehyde', label: '폼알데하이드' }, { key: 'arylamine', label: '아릴아민' },
    { key: 'allergen', label: '알러지성 염료' }, { key: 'nonylphenol', label: '노닐페놀 총 함량' },
  ] },
  { side: 'right', group: 'KC 안전요건 — 가죽', items: [
    { key: 'lAryl', label: '아릴아민' }, { key: 'lForm', label: '폼알데하이드' }, { key: 'chromium', label: '6가 크로뮴' },
    { key: 'pcp', label: '염소화페놀류 (PCP)' }, { key: 'dmf', label: '다이메틸푸마레이트' },
  ] },
  { side: 'right', group: 'KC 안전요건 — 공통', items: [
    { key: 'tbt', label: '유기주석화합물 (TBT)' }, { key: 'phthalate', label: '프탈레이트계가소제' }, { key: 'lead', label: '총 납' },
    { key: 'cadmium', label: '총 카드뮴' }, { key: 'nickel', label: '니켈용출량' },
  ] },
];
export const KOTITI_ITEMS = KOTITI_ITEM_GROUPS.flatMap(g => g.items.map(it => ({ ...it, group: g.group, side: g.side, checkOnly: !!g.checkOnly })));

export const STANDARDS = ['KS', 'GB', 'AATCC/ASTM', 'ISO', 'JIS', '기타'];
export const SPEEDS = [
  { key: 'normal', label: '보통(4일)' }, { key: 'express', label: '지급(2일)' },
  { key: 'urgent', label: '초지급[입회](1일)' }, { key: 'long', label: '장기' },
];
export const RESULT_BY = [
  { key: 'email', label: '이메일(원본미수취)' }, { key: 'fax', label: 'FAX' }, { key: 'mail', label: '우편' }, { key: 'courier', label: '택배(착불)' },
];
export const KC_TARGETS = [{ key: 'infant', label: '유아용 (36개월 미만)' }, { key: 'child', label: '아동용 (만 13세 이하)' }, { key: 'adult', label: '성인용' }];
export const KC_ITEMS = [
  { key: 'inner', label: '내의류' }, { key: 'middle', label: '중의류' }, { key: 'outer', label: '외의류/침구류' },
  { key: 'leather', label: '천연가죽' }, { key: 'synLeather', label: '인조가죽' }, { key: 'fur', label: '천연모피' },
];
export const SAMPLE_KEYS = ['A', 'B', 'C', 'D', 'E'];            // KOTITI 기본 양식 — 한 장에 5개
export const SAMPLE_KEYS_MAX = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']; // 바이어 양식 · 성적서 — 8개까지 (코오롱스포츠 양식 시료 줄 8개)
/** 양식마다 시료 칸 — KOTITI 5개 · 등록된 바이어 양식은 그 양식 줄 수 · 기타 양식 8개 */
export const sampleKeysOf = (formId) => {
  if (!formId || formId === FORM_KOTITI) return SAMPLE_KEYS;
  return SAMPLE_KEYS_MAX.slice(0, buyerFormOf(formId)?.maxSamples || SAMPLE_KEYS_MAX.length);
};

/** 회사 정보 기본값 (설정 [⚙ 의뢰자 정보]에서 고침 — settings/general.testRequestSettings) — 주소는 바이어 양식(코오롱스포츠) 칸 */
export const DEFAULT_TEST_SETTINGS = {
  company: { name: '㈜그루빅통상', ceo: '', manager: '', hp: '', tel: '031-389-2312', fax: '031-389-2315', email: '', address: '' },
  invoice: { name: '㈜그루빅통상', bizNo: '', manager: '', email: '', hp: '' },
};
export const resolveTestSettings = (raw) => ({
  company: { ...DEFAULT_TEST_SETTINGS.company, ...(raw?.company || {}) },
  invoice: { ...DEFAULT_TEST_SETTINGS.invoice, ...(raw?.invoice || {}) },
});

/** 시료 목록 → 색상 칸 글자 '(A) CHC (B) BEI' */
export const sampleColorText = (samples) => (samples || [])
  .filter(s => str(s.colorName).trim())
  .map(s => `(${s.key}) ${str(s.colorName).trim()}`).join(' ');

/** 아이템(원단 · 설계서)의 섬유 혼용률 — KOTITI '조성섬유' 칸 (모르면 '') */
export const compositionOf = (fabric, yarnLibrary) => fabricFiberBlend(fabric?.yarns, yarnLibrary).label;

/** 같은 바이어의 가장 최근 KOTITI 기본 양식 의뢰 (시험 항목 · 규격 · 발급 조건을 미리 체크할 때 — 재투입 의뢰는 빼고) */
export const lastRequestOfBuyer = (records, buyerName) => lastRequestOfForm(records, FORM_KOTITI, buyerName);

/** 기록의 원단(아이템) — 고른 원단(fabricId) → Article 로 (의뢰서 창 · 양식 엑셀이 같은 원단을 보게 — 리팩토링 2026-11-30) */
export const fabricOfRecord = (fabrics, rec) => (rec?.fabricId && (fabrics || []).find(f => String(f.id) === String(rec.fabricId)))
  || fabricOfArticle(fabrics, rec?.articleNo);

/**
 * 시료 한 칸 — 바이어 양식 시료 줄 칸(formRow)은 전 시료(같은 컬러)에서 그대로 가져감
 *  (리팩토링 2026-11-30 — 시료를 만드는 곳이 다섯 군데라 두 곳에서 formRow 가 빠졌었음)
 */
export const makeSample = (key, color, prev = null) => ({
  key, colorId: color?.id || '', colorName: str(color?.name), verdict: '',
  ...(prev?.formRow ? { formRow: { ...prev.formRow } } : {}),
});

/**
 * 빈 의뢰 (+ 미리 채움) — order · colors(생산 현황 컬러) · fabric(원단) · buyerName · records(지난 의뢰)
 *  form: 투입 양식 (비우면 그 바이어가 지난번에 쓴 양식 → 코오롱 바이어면 코오롱스포츠 양식 → KOTITI 기본 — utils/buyerForms)
 */
export const makeBlankTestRecord = ({ order = null, colors = [], fabric = null, articleNo = '', buyerName = '', yarnLibrary = [], records = [], user = null, form = null } = {}) => {
  const buyer = str(buyerName || order?.customer);
  const formId = form || defaultFormOfBuyer(records, buyer);
  const last = lastRequestOfBuyer(records, buyer);
  const lastOther = formId === FORM_OTHER ? lastRequestOfForm(records, FORM_OTHER, buyer) : null;
  const article = articleKey(articleNo || fabric?.article || order?.articleNo);
  const keys = sampleKeysOf(formId);
  const samples = (colors || []).slice(0, keys.length).map((c, i) => makeSample(keys[i], c));
  return {
    id: uid('tr'),
    status: 'requested',
    articleNo: article,
    fabricId: fabric?.id || order?.linkedFabricId || null,
    orderId: order?.id || null,
    orderNo: str(order?.orderNumber),
    buyerName: buyer,
    samples: samples.length ? samples : [{ key: 'A', colorId: '', colorName: '', verdict: '' }],
    request: {
      form: formId,
      buyerForm: buyerFormOf(formId) ? makeBuyerFormData(formId, { records, articleNo: article }) : null,
      //  기타 바이어 양식만 — 양식 이름 · 시험기관 (같은 바이어 지난번 그대로). 바이어 양식의 시험기관은 그 양식 체크(분석의뢰처)
      //  (리팩토링 · 디버깅 2026-11-30 — 예전엔 모든 의뢰에 'KOTITI' 가 남아 코오롱 FITI 의뢰도 목록에 'KOTITI' 로 보였음)
      formName: formId === FORM_OTHER ? str(lastOther?.request?.formName) : '',
      lab: formId === FORM_OTHER ? (str(lastOther?.request?.lab) || 'KOTITI') : '',
      requestDate: todayLocalISO(),
      sampleName: article,
      brandName: '',
      styleNo: '',
      composition: compositionOf(fabric, yarnLibrary),
      standards: last?.request?.standards ? [...last.request.standards] : ['KS'],
      kolas: !!last?.request?.kolas,
      speed: last?.request?.speed || 'normal',
      originals: last?.request?.originals ? [...last.request.originals] : ['ko'],
      copies: { ko: '', en: '', zh: '', ja: '' },
      resultBy: last?.request?.resultBy || 'email',
      returnSample: '',
      kcTarget: last?.request?.kcTarget || '',
      kcItems: last?.request?.kcItems ? [...last.request.kcItems] : [],
      conformity: last?.request?.conformity || '',
      items: last?.request?.items ? JSON.parse(JSON.stringify(last.request.items)) : {},
      extraItems: last?.request?.extraItems ? [...last.request.extraItems] : [],
      fromLast: last ? { id: last.id, label: [last.articleNo, last.request?.requestDate].filter(Boolean).join(' · ') } : null,
    },
    report: null,
    memo: '',
    createdBy: user?.email || '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

/** 체크한 시험 항목 수 (기타 항목 줄 포함) */
export const checkedItemCount = (request) => Object.values(request?.items || {}).filter(v => v?.on).length
  + (request?.extraItems || []).filter(t => str(t).trim()).length;

/** 목록에 보일 '시험 N개' — KOTITI 는 체크한 시험 항목, 바이어 양식은 고른 시험, 기타 양식은 셀 수 없음(null) */
export const requestTestCount = (rec) => {
  const formId = formIdOf(rec);
  if (formId === FORM_KOTITI) return checkedItemCount(rec?.request);
  const form = buyerFormOf(formId);
  return form ? buyerFormTestCount(form, rec?.request?.buyerForm) : null;
};

/** 의뢰 저장 전 확인 — 문제가 있으면 알림 글자 */
//  의뢰 없이 바로 올린 성적서(request 없음)는 Article 만 확인
//  투입 양식마다 (2026-11-30): KOTITI 기본 — 시험 항목 하나 이상 / 바이어 양식 — 그 양식 규칙(분석의뢰처 · 시험) / 기타 양식 — 양식 이름만
export const testRecordError = (rec) => {
  if (rec?.status === 'received') {
    if (!rec.report) return '성적서 내용이 비어 있어요.';
    if (!str(rec.articleNo).trim()) return 'Article을 적어 주세요. (아이템별 결과 · FDS가 Article로 묶여요)';
    return '';
  }
  const formId = formIdOf(rec);
  if (formId === FORM_KOTITI) {
    if (!str(rec?.request?.sampleName).trim()) return '시료명(Article)을 적어 주세요.';
    if (!checkedItemCount(rec?.request)) return '시험 항목을 하나 이상 골라 주세요.';
    return '';
  }
  if (!str(rec?.articleNo).trim()) return 'Article을 적어 주세요. (성적서 · FDS가 Article로 묶여요)';
  if ((rec?.samples || []).length > sampleKeysOf(formId).length) return `이 양식은 시료가 ${sampleKeysOf(formId).length}개까지예요.`;
  if (formId === FORM_OTHER) return str(rec?.request?.formName).trim() ? '' : '양식 이름을 적어 주세요. (예: Deckers 시험 의뢰서)';
  const form = buyerFormOf(formId);
  if (!form) return '등록되지 않은 양식이에요.';
  return form.error(rec?.request?.buyerForm) || '';
};

// ── 성적서 (읽은 PDF → 기록) ──
//  'PW1001A' 처럼 생긴 글자 — 앞뒤에 다른 글자가 붙어 있어도 ('PW1001A(WOOL JERSEY)' → PW1001A) · 오더 번호(F-26M011)는 빼고
const ARTICLE_IN = /(?:^|[^A-Z0-9-])([A-Z]{2}\d{3,5}[A-Z]?(?:-\d{1,2})?)(?=$|[^A-Z0-9])/;
const findArticle = (s) => ARTICLE_IN.exec(squash(s).toUpperCase())?.[1] || '';
/** 오더 번호 찾기 'F-26M011 PW1001A (CHC, BEI).pdf' → 'F-26M011' (없으면 '') */
export const orderNoFromFileName = (name) => (/(F-?\d{2}[MS]\d{3,4}(?:-\d+)?)/i.exec(str(name))?.[1] || '').toUpperCase().replace(/^F(?!-)/, 'F-');
/**
 * 읽은 성적서에서 Article 찾기 — 시료명 · Style Number · Item 중 'PW1001A' 처럼 생긴 것
 *  시료명이 오더 번호(F-26S019-1 — 그루빅 예전 의뢰서)면 Article 이 아니므로 빈칸 (오더로 찾음 — recordForUploadedReport)
 */
export const articleOfParsed = (parsed) => {
  const hit = [parsed?.article, parsed?.sampleName, parsed?.styleNo, parsed?.itemName].map(findArticle).find(Boolean);
  if (hit) return hit;
  const name = articleKey(parsed?.sampleName);
  return name && !orderNoFromFileName(name) ? name : '';
};

// 컬러 이름 비교 키 — 'CHC(CHARCOAL)' → ['CHC', 'CHARCOAL']
const colorKeys = (name) => {
  const s = str(name).toUpperCase();
  const words = [squash(s.replace(/\(.*?\)/g, '')), ...[...s.matchAll(/\(([^)]*)\)/g)].map(m => squash(m[1]))];
  return [...new Set(words.filter(Boolean))];
};
/**
 * 성적서 시료 → 오더 컬러 — 이름이 같은 컬러를 먼저, 없을 때만 한쪽이 다른 쪽을 포함하는 컬러 (못 찾으면 '')
 *  (리팩토링 · 디버깅 2026-11-30 — 예전엔 포함만 봐서 'BLUE' 가 NAVY BLUE 에 붙을 수 있었음)
 */
export const matchColorId = (sampleName, order) => {
  const keys = colorKeys(sampleName);
  if (!keys.length) return '';
  const colors = (order?.colors || []).map(c => ({ c, ck: colorKeys(c.name) }));
  const exact = colors.find(({ ck }) => ck.some(a => keys.includes(a)));
  if (exact) return exact.c.id;
  const near = colors.filter(({ ck }) => ck.some(a => keys.some(b => a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)))));
  return near.length === 1 ? near[0].c.id : '';
};

/** 읽은 성적서 → report 칸 (PDF 를 다시 읽지 않아도 되게 표 내용까지) */
export const reportFromParsed = (parsed, fileName = '') => ({
  institute: 'KOTITI',
  reportNo: str(parsed?.reportNo),
  receivedDate: str(parsed?.receivedDate),
  issuedDate: str(parsed?.issuedDate),
  overall: str(parsed?.overall),
  article: articleOfParsed(parsed),
  sampleName: str(parsed?.sampleName || parsed?.styleNo),
  itemName: str(parsed?.itemName),
  buyer: str(parsed?.buyer),
  styleNo: str(parsed?.styleNo),
  colorText: str(parsed?.colorText),
  composition: str(parsed?.composition),
  summary: (parsed?.summary || []).map(r => ({ ...r })),
  sections: (parsed?.sections || []).map(sc => ({
    name: sc.name, unit: sc.unit, method: sc.method, samples: [...(sc.samples || [])], notes: [...(sc.notes || [])],
    rows: (sc.rows || []).map(r => ({ label: r.label, values: { ...r.values }, standard: r.standard })),
  })),
  fileName: str(fileName),
  readAt: new Date().toISOString(),
});

/** 빈 성적서 (직접 입력 — 스캔본 · 다른 시험소) */
export const makeBlankReport = () => ({
  institute: 'KOTITI', reportNo: '', receivedDate: '', issuedDate: todayLocalISO(), overall: '', article: '',
  sampleName: '', itemName: '', buyer: '', styleNo: '', colorText: '', composition: '', summary: [], sections: [], fileName: '', readAt: '',
});

/**
 * 성적서를 올릴 기록 정하기 — 같은 Article 의 결과 대기 의뢰가 있으면 그 의뢰에(가장 최근), 없으면 새 기록
 *  반환 { record, matchedRequest(true면 기존 의뢰에 붙임) }
 */
export const recordForUploadedReport = ({ parsed, fileName, records = [], orders = [], fabrics = [], user = null, target = null }) => {
  //  오더 번호: 파일 이름 → 시료명(예전 의뢰서처럼 시료명에 오더 번호를 적은 경우)
  const orderNo = orderNoFromFileName(fileName) || orderNoFromFileName(parsed?.sampleName);
  const orderByNo = orderNo ? orders.find(o => articleKey(o.orderNumber) === orderNo) || null : null;
  const article = articleOfParsed(parsed) || articleKey(orderByNo?.articleNo) || articleKey(target?.articleNo);
  //  target: 목록 줄의 [성적서 올리기]로 고른 의뢰 — 그 의뢰에 붙임 (Article 이 달라도)
  const pending = target || [...records]
    .filter(r => r.status === 'requested' && article && articleKey(r.articleNo) === article
      && (!orderNo || !r.orderNo || articleKey(r.orderNo) === orderNo))
    .sort((a, b) => str(b.createdAt).localeCompare(str(a.createdAt)))[0] || null;
  const order = (pending?.orderId && orders.find(o => o.id === pending.orderId)) || orderByNo;
  const fabric = fabricOfArticle(fabrics, article);
  const report = reportFromParsed(parsed, fileName);
  //  성적서 색상 칸을 못 읽었으면 의뢰 때의 시료(A~E) 그대로 (리팩토링 · 디버깅 2026-11-30 — 예전엔 A 하나만 남고 B~E 가 사라졌음)
  const parsedSamples = parsed?.samples?.length ? parsed.samples
    : (pending?.samples?.length ? pending.samples.map(s => ({ key: s.key, name: s.colorName })) : [{ key: 'A', name: '' }]);
  const base = pending
    ? JSON.parse(JSON.stringify(pending))
    : { ...makeBlankTestRecord({ order, fabric, articleNo: article, buyerName: order?.customer || '', user }), request: null };
  // 시료: 성적서 시료(A · B …) 기준 — 의뢰 때 고른 컬러가 있으면 그 컬러, 없으면 이름으로 오더 컬러 찾기
  //  바이어 양식 시료 줄 칸(formRow)은 그 시료 그대로 — 재투입할 때 제품 코드 · 자재코드가 따라가게 (리팩토링 · 디버깅 2026-11-30)
  base.samples = parsedSamples.map(ps => {
    const prev = (pending?.samples || []).find(s => s.key === ps.key);
    const colorId = prev?.colorId || matchColorId(ps.name, order);
    const color = (order?.colors || []).find(c => c.id === colorId);
    return {
      key: ps.key, colorId: colorId || '', colorName: color?.name || prev?.colorName || ps.name, reportColor: ps.name, verdict: '',
      ...(prev?.formRow ? { formRow: { ...prev.formRow } } : {}),
    };
  });
  base.status = 'received';
  base.report = report;
  base.articleNo = articleKey(base.articleNo) || article;
  base.orderId = base.orderId || order?.id || null;
  base.orderNo = base.orderNo || order?.orderNumber || orderNo;
  base.fabricId = base.fabricId || fabric?.id || null;
  base.buyerName = base.buyerName || order?.customer || report.buyer.replace(/\(.*?\)/g, '').trim();
  base.updatedAt = new Date().toISOString();
  return { record: base, matchedRequest: !!pending };
};

// ── 생산 현황 컬러 '시험성적서' 기록 (useOrder.updateOrder 안에서) ──
//  줄 = KC(국내 — testReport) · GB(중국 — testReportGb) (대표님 결정 2026-12-20 엑셀 정리표 2차 ③ — 의뢰서 '시험 기준'으로 자동)
const KC_TRACK = 'testReport';
const GB_TRACK = 'testReportGb';
/**
 * 이 기록이 생산 현황 어느 시험성적서 줄로 가는지 — 의뢰서 시험 기준에 GB 가 있으면 GB 줄,
 *  GB 말고 다른 기준(KS · ISO …)이나 KC 안전요건 항목이 있으면 KC 줄 (둘 다면 두 줄). 의뢰서가 없거나 기준을 모르면 KC 줄
 */
export const testTracksOfRecord = (rec) => {
  const rq = rec?.request || null;
  const standards = Array.isArray(rq?.standards) ? rq.standards.map(str) : [];
  const gb = standards.includes('GB');
  const other = standards.some(x => x && x !== 'GB') || (Array.isArray(rq?.kcItems) && rq.kcItems.length > 0);
  if (gb && !other) return [GB_TRACK];
  if (gb) return [KC_TRACK, GB_TRACK];
  return [KC_TRACK];
};
/** 생산 현황 [시험 의뢰서 만들기]에서 고른 줄에 맞게 시험 기준 — GB 줄 = ['GB'] · KC 줄 = GB 를 뺀 기준 (없으면 ['KS']) */
export const standardsForTestTrack = (standards, track) => {
  if (track === GB_TRACK) return ['GB'];
  const rest = (Array.isArray(standards) ? standards : []).filter(x => x && x !== 'GB');
  return rest.length ? rest : ['KS'];
};
/** 줄 목록 → 'KC' · 'GB' · 'KC · GB' (알림 글자) */
export const testTrackLabel = (tracks) => (tracks || []).map(k => (TEST_TRACKS.find(t => t.key === k) || TEST_TRACKS[0]).code).join(' · ');

const ensureNeeded = (order, cid, track) => {
  const color = (order.colors || []).find(c => c.id === cid);
  if (!color || color[track]?.needed) return order;
  return applyColorTracks(order, cid, { [track]: { needed: true } });
};
/** 의뢰 → 그 컬러들 '발행중'(불합격 다음이면 '재투입') — 이미 발행중 · 재투입이면 그대로. 체크 안 된 컬러는 그 줄 체크도
 *  tracks: 줄 목록 (testTracksOfRecord — 안 주면 KC) */
export const applyTestRequestToOrder = (order, colorIds, dateIn = '', tracks = [KC_TRACK]) => {
  const date = str(dateIn) || todayLocalISO(); // 빈 날짜('')도 오늘로 (기본값은 undefined 일 때만 들어감)
  let next = order;
  (colorIds || []).filter(Boolean).forEach(cid => {
    (tracks || [KC_TRACK]).forEach(track => {
      if (!(next.colors || []).some(c => c.id === cid)) return;
      next = ensureNeeded(next, cid, track);
      const color = next.colors.find(c => c.id === cid);
      const cur = getTrackStatus(color, track);
      if (cur === 'issuing' || cur === 'resubmit') return;
      // 불합격 다음(바이어 승인으로 넘긴 것도)이면 '재투입' (2026-12-20 검토)
      next = addColorTrackEvent(next, cid, track, cur === 'fail' || cur === 'override' ? 'resubmit' : 'issuing', date);
    });
  });
  return next;
};
const isOpenTrack = (color, track) => ['issuing', 'resubmit'].includes(getTrackStatus(color, track));
/**
 * 결과를 넣을 줄 — 보통은 그 줄 그대로.
 *  예외: 2026-12-20 2차 전에 GB 만 의뢰한 기록은 의뢰 때 KC 줄을 '발행중'으로 열어 둠 →
 *  결과가 GB 로 가는데 그 컬러 GB 줄은 한 번도 안 쓰였고 KC 줄이 열려 있으면 그 KC 줄을 닫음 (2026-12-20 검토)
 */
const resultTrackFor = (color, track, tracks) => {
  if (track !== GB_TRACK || tracks.includes(KC_TRACK) || !color) return track;
  const gbUnused = !color[GB_TRACK]?.needed && !(color[GB_TRACK]?.events || []).length;
  return gbUnused && isOpenTrack(color, KC_TRACK) ? KC_TRACK : track;
};
/** 성적서 → 컬러마다 '합격'(전에 불합격이 있었으면 '재합격') · '불합격' — verdictByColor: { colorId: 'pass' | 'fail' } · tracks: 줄 목록 */
export const applyTestResultToOrder = (order, verdictByColor, dateIn = '', tracksIn = [KC_TRACK]) => {
  const date = str(dateIn) || todayLocalISO();
  const tracks = tracksIn || [KC_TRACK];
  let next = order;
  Object.entries(verdictByColor || {}).forEach(([cid, verdict]) => {
    if (verdict !== 'pass' && verdict !== 'fail') return;
    tracks.forEach(wanted => {
      if (!(next.colors || []).some(c => c.id === cid)) return;
      const track = resultTrackFor(next.colors.find(c => c.id === cid), wanted, tracks);
      next = ensureNeeded(next, cid, track);
      const color = next.colors.find(c => c.id === cid);
      const hadFail = (color[track]?.events || []).some(e => e.status === 'fail');
      next = addColorTrackEvent(next, cid, track, verdict === 'fail' ? 'fail' : (hadFail ? 'repass' : 'pass'), date);
    });
  });
  return next;
};
/** 기록의 시료 판정 → { colorId: verdict } (컬러를 고른 시료만) */
export const verdictsByColor = (rec) => Object.fromEntries((rec?.samples || [])
  .filter(s => s.colorId && (s.verdict === 'pass' || s.verdict === 'fail'))
  .map(s => [s.colorId, s.verdict]));

// ── 저장할 때 생산 현황에 남길 것 (다시 저장할 때는 바뀐 것만 — 리팩토링 · 디버깅 2026-11-30) ──
const sampleColorIds = (rec) => (rec?.samples || []).map(s => s.colorId).filter(Boolean);
/** 의뢰 저장 → '발행중'으로 할 컬러 — 새 의뢰 · 오더를 바꿨으면 모두, 아니면 새로 고른 컬러만 */
export const requestLinkColors = (before, after, isNew) => {
  const ids = sampleColorIds(after);
  if (isNew || !before || before.orderId !== after.orderId) return ids;
  const had = new Set(sampleColorIds(before));
  return ids.filter(id => !had.has(id));
};
/** 성적서 저장 → 생산 현황에 남길 판정 — 새 성적서 · 오더를 바꿨으면 모두, 아니면 판정이 바뀌었거나 새로 이은 컬러만 */
export const resultLinkVerdicts = (before, after, isNew) => {
  const now = verdictsByColor(after);
  if (isNew || !before || before.status !== 'received' || before.orderId !== after.orderId) return now;
  const prev = verdictsByColor(before);
  return Object.fromEntries(Object.entries(now).filter(([id, v]) => prev[id] !== v));
};

// ── 재투입 (불합격 받은 컬러 다시 의뢰 — 2026-11-30) ──
/**
 * 성적서에서 불합격 받은 항목 — sampleKeys: 그 시료들(비우면 전부) · SUMMARY 비고 '(B), (E)' 로 시료를 가림
 *  allKeys: 성적서 시료 목록 — 비고의 이름이 목록에 없으면(못 읽은 시료) 모든 시료로 봄 (자동 판정 sampleVerdicts 와 같은 규칙)
 *  반환 [{ key, name }] (key = TEST_CATALOG key, 목록에 없는 항목은 'x_이름')
 */
export const failedItemsOf = (report, sampleKeys = [], allKeys = null) => {
  const want = new Set(sampleKeys || []);
  const out = new Map();
  (report?.summary || []).filter(r => r.verdict === 'fail').forEach(r => {
    const named = [...str(r.remark).matchAll(/\(([A-Z])\)/g)].map(m => m[1]).filter(k => !allKeys || allKeys.includes(k));
    if (want.size && named.length && !named.some(k => want.has(k))) return;
    const cat = catalogOf(r.name);
    const key = cat?.key || `x_${squash(r.name)}`;
    if (!out.has(key)) out.set(key, { key, name: cat?.ko || prettyText(r.name) });
  });
  return [...out.values()];
};

/**
 * 컬러마다 가장 최근 성적서의 판정 — 생산 현황에서 고른 컬러로 재투입할 때 쓸 성적서들 (최근 것부터)
 *  고른 컬러가 모두 '불합격'인 성적서가 있을 때만 — 다른 성적서에서 불합격 받은 컬러도 같이 (리팩토링 · 디버깅 2026-11-30 —
 *  예전엔 가장 최근 성적서 한 장만 봐서 다른 성적서에서 불합격한 컬러가 재투입에서 빠졌음)
 *  반환: 성적서 기록 목록 (재투입할 수 없으면 [])
 */
export const retestSourcesForColors = (records, orderId, colorIds) => {
  if (!orderId || !(colorIds || []).length) return [];
  const received = (records || []).filter(r => r.status === 'received' && r.orderId === orderId).sort(byRecentRecord);
  const sources = [];
  for (const cid of colorIds) {
    const src = received.find(r => (r.samples || []).some(s => s.colorId === cid && (s.verdict === 'pass' || s.verdict === 'fail')));
    const verdict = src?.samples.find(s => s.colorId === cid && (s.verdict === 'pass' || s.verdict === 'fail'))?.verdict;
    if (verdict !== 'fail') return [];
    if (!sources.includes(src)) sources.push(src);
  }
  return sources.sort(byRecentRecord);
};

/**
 * 재투입 의뢰 — 받은 성적서에서 불합격 컬러만 시료로, 불합격 항목만 시험으로
 *  · source: 성적서 한 장 / sources: 여러 장(생산 현황에서 컬러를 골라 온 경우 — 맨 앞 = 가장 최근, 양식 · 조건은 이것 기준)
 *  · 양식은 그 의뢰 양식 그대로 (의뢰 없이 올린 성적서면 바이어 기본 양식)
 *  · KOTITI 기본: 불합격 항목만 체크(지난 의뢰의 시험 방법 · 시료수 그대로), 목록에 없는 항목은 '기타 항목' 줄 · 발급 조건은 지난 의뢰 그대로
 *  · 바이어 양식: 그 양식의 재투입 규칙(코오롱스포츠 — '재검사' + 불합격 항목 체크) · 시료 줄 칸(제품 코드 · 자재코드 …)은 지난 의뢰 그대로
 *  · 생산 현황은 저장할 때 그 컬러가 '재투입'으로 (applyTestRequestToOrder — 불합격 다음이면 재투입)
 *  colorIds: 이 컬러들만 (생산 현황 컬러 창 [시험 의뢰서 만들기]로 들어온 경우 — 비우면 불합격 컬러 전부)
 */
export const makeRetestRecord = ({ source = null, sources = null, orders = [], fabrics = [], yarnLibrary = [], records = [], user = null, colorIds = null }) => {
  const list = (sources && sources.length ? sources : [source]).filter(Boolean);
  const main = list[0] || null;
  const order = (orders || []).find(o => o.id === main?.orderId) || null;
  // 불합격 시료 — 성적서마다, 같은 컬러는 최근 성적서 것 하나만
  const failedBySource = list.map(src => ({
    src,
    samples: (src.samples || []).filter(s => s.verdict === 'fail' && (!colorIds || colorIds.includes(s.colorId))),
  }));
  const seen = new Set();
  const failedSamples = failedBySource.flatMap(({ samples }) => samples).filter(s => {
    const k = s.colorId || `n:${s.colorName}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const picked = failedSamples.length ? failedSamples : (main?.samples || []);
  const colors = picked.map(s => (order?.colors || []).find(c => c.id === s.colorId) || { id: s.colorId || '', name: s.colorName || s.reportColor || '' });
  const fabric = fabricOfRecord(fabrics, main);
  const prevRq = main?.request || null;
  const formId = prevRq ? formIdOf(main) : defaultFormOfBuyer(records, main?.buyerName || order?.customer);
  const rec = makeBlankTestRecord({ order, colors, fabric, articleNo: main?.articleNo, buyerName: main?.buyerName, yarnLibrary, records, user, form: formId });
  const rq = rec.request;
  // 불합격 항목 — 성적서마다 그 성적서의 불합격 시료로 가려서 합침
  const failedMap = new Map();
  failedBySource.forEach(({ src, samples }) => {
    if (!samples.length) return;
    failedItemsOf(src.report, samples.map(s => s.key), (src.samples || []).map(s => s.key)).forEach(f => { if (!failedMap.has(f.key)) failedMap.set(f.key, f); });
  });
  const failed = [...failedMap.values()];
  const reportNos = list.map(src => str(src.report?.reportNo)).filter(Boolean);
  rq.retestOf = { id: main?.id || '', ids: list.map(src => src.id).filter(Boolean), reportNo: reportNos.join(', '), items: failed.map(f => f.name), failed }; // failed: 창에서 양식을 바꿀 때 재검사 체크 다시
  rq.fromLast = null;
  if (prevRq?.composition) rq.composition = prevRq.composition;

  // KOTITI 기본 칸 — 불합격 항목만
  const kotitiKeys = new Set(KOTITI_ITEMS.map(it => it.key));
  rq.items = Object.fromEntries(failed.filter(f => kotitiKeys.has(f.key)).map(f => [f.key, { ...(prevRq?.items?.[f.key] || {}), on: true }]));
  rq.extraItems = failed.filter(f => !kotitiKeys.has(f.key)).map(f => f.name);
  if (prevRq && formIdOf(main) === FORM_KOTITI) {
    ['standards', 'originals', 'kcItems'].forEach(k => { if (Array.isArray(prevRq[k])) rq[k] = [...prevRq[k]]; });
    ['speed', 'resultBy', 'kcTarget', 'conformity', 'brandName', 'styleNo'].forEach(k => { if (prevRq[k] != null) rq[k] = prevRq[k]; });
    rq.kolas = !!prevRq.kolas;
    rq.copies = { ...rq.copies, ...(prevRq.copies || {}) };
  }
  // 바이어 양식 — 그 양식 재투입 규칙
  const form = buyerFormOf(formId);
  if (form) {
    const base = prevRq?.form === formId && prevRq.buyerForm ? JSON.parse(JSON.stringify(prevRq.buyerForm)) : rq.buyerForm;
    rq.buyerForm = form.retestPatch(base, failed);
  }
  if (formId === FORM_OTHER && prevRq) { rq.formName = str(prevRq.formName); rq.lab = str(prevRq.lab) || rq.lab; }
  // 시료 줄 칸(바이어 양식) — 같은 컬러의 지난 값 (성적서를 올릴 때도 formRow 가 남음 — recordForUploadedReport)
  const allPrev = list.flatMap(src => src.samples || []);
  rec.samples = rec.samples.map(s => makeSample(s.key, { id: s.colorId, name: s.colorName },
    allPrev.find(p => (s.colorId ? p.colorId === s.colorId : p.colorName === s.colorName))));
  const colorText = colors.map(c => c.name).filter(Boolean).join(', ');
  rec.memo = [`재투입 — ${reportNos.join(', ') || '성적서'} 불합격${colorText ? ` (${colorText})` : ''}`, failed.length ? `불합격 항목: ${failed.map(f => f.name).join(', ')}` : '']
    .filter(Boolean).join('\n');
  return rec;
};

// ============================================================
// 시험 항목 이름 (국문 · 영문 성적서 → 한 가지 이름) — 아이템별 결과 · FDS
//  match: 공백 뺀 대문자 이름에 맞는 글자 / en: FDS 'Method' 칸 이름 / fds: FDS 에 기본으로 넣는지
// ============================================================
export const TEST_CATALOG = [
  { key: 'dimWash', ko: '세탁 치수변화율', en: 'DIMENSIONAL STABILITY TO WASHING', match: /세탁치수변화율|DIMENSIONAL(CHANGE|STABILITY)(AFTER|TO)WASHING/, fds: true, alias: { wale: 'length', course: 'width' } },
  { key: 'wash', ko: '세탁견뢰도', en: 'COLORFASTNESS TO WASHING', match: /세탁견뢰도|COLOU?RFASTNESSTOWASHING/, fds: true },
  { key: 'perspLight', ko: '땀·일광 복합견뢰도', en: 'COLORFASTNESS TO PERSPIRATION AND LIGHT', match: /땀.?일광복합|PERSPIRATIONANDLIGHT/, fds: false },
  { key: 'persp', ko: '땀견뢰도', en: 'COLORFASTNESS TO PERSPIRATION', match: /땀견뢰도|COLOU?RFASTNESSTOPERSPIRATION/, fds: true },
  { key: 'rub', ko: '마찰견뢰도', en: 'COLORFASTNESS TO RUBBING', match: /마찰견뢰도|COLOU?RFASTNESSTO(RUBBING|CROCKING)/, fds: true },
  { key: 'snag', ko: '스낵성', en: 'SNAGGING', match: /스낵|SNAGGING/, fds: true, alias: { length: 'wale', width: 'course' } },
  { key: 'light', ko: '일광견뢰도', en: 'COLORFASTNESS TO LIGHT', match: /^일광견뢰도|COLOU?RFASTNESSTOLIGHT/, fds: true },
  { key: 'pilling', ko: '필링', en: 'PILLING', match: /^필링|^PILLING/, fds: true },
  { key: 'skew', ko: '세탁 후 사행도', en: 'SKEWNESS AFTER WASHING', match: /사행도|SKEW/, fds: true },
  { key: 'torque', ko: '토킹', en: 'TORQUE AFTER WASHING', match: /토킹|TORQUE/, fds: true },
  { key: 'burst', ko: '파열강도', en: 'BURSTING STRENGTH', match: /파열강도|BURSTINGSTRENGTH/, fds: true },
  { key: 'tear', ko: '인열강도', en: 'TEARING STRENGTH', match: /인열강도|TEARINGSTRENGTH/, fds: false },
  { key: 'tensile', ko: '인장강도', en: 'TENSILE STRENGTH', match: /인장강도|TENSILESTRENGTH/, fds: false },
  { key: 'abrasionLoss', ko: '마모 감량률', en: 'WEIGHT LOSS AFTER ABRASION', match: /마모감량|WEIGHTLOSSAFTERABRASION/, fds: false, better: 'low' },
  { key: 'abrasion', ko: '마모강도', en: 'ABRASION RESISTANCE (MARTINDALE)', match: /^마모(강도|저항)?(\(|$)|^ABRASIONRESISTANCE/, fds: true },
  { key: 'water', ko: '물견뢰도', en: 'COLORFASTNESS TO WATER', match: /^물견뢰도|COLOU?RFASTNESSTOWATER/, fds: false },
  { key: 'sublim', ko: '승화견뢰도', en: 'COLORFASTNESS TO SUBLIMATION', match: /승화견뢰도|SUBLIMATION|HOTPRESSING/, fds: false },
  { key: 'dimIron', ko: '다리미질에 의한 치수변화율', en: 'DIMENSIONAL CHANGE TO IRONING', match: /다리미질|STEAMPRESSING|IRONING/, fds: false, alias: { wale: 'length', course: 'width' } },
  { key: 'appearance', ko: '세탁 후 외관', en: 'APPEARANCE AFTER WASHING', match: /외관|APPEARANCEAFTER/, fds: false },
  { key: 'wicking', ko: '흡수속도', en: 'WATER WICKING', match: /흡수속도|WICKING/, fds: false },
  { key: 'drying', ko: '건조속도', en: 'DRYING RATE', match: /건조속도|DRYINGRATE/, fds: false },
  { key: 'uv', ko: '자외선 차단', en: 'UV PROTECTION (UPF)', match: /자외선|ULTRAVIOLET|UPF/, fds: false },
  { key: 'mvtr', ko: '투습도', en: 'MOISTURE VAPOUR TRANSMISSION', match: /투습도|MOISTUREVAPOU?R|WATERVAPOU?RRESISTANCE/, fds: false },
  { key: 'antibacterial', ko: '항균', en: 'ANTIBACTERIAL', match: /항균|ANTIBACTERIAL/, fds: false },
  { key: 'deodor', ko: '소취', en: 'DEODORIZATION', match: /소취|DEODORI/, fds: false },
  { key: 'fiber', ko: '혼용률', en: 'FIBER CONTENT', match: /^혼용률|FIBERCONTENT/, fds: false },
  { key: 'weight', ko: '중량', en: 'FABRIC WEIGHT', match: /^(질량|중량)|FABRICWEIGHT/, fds: false },
  { key: 'width', ko: '폭', en: 'FABRIC WIDTH', match: /^폭|FABRICWIDTH/, fds: false },
  { key: 'ph', ko: 'pH', en: 'PH', match: /^PH$/, fds: false },
  { key: 'formaldehyde', ko: '폼알데하이드', en: 'FORMALDEHYDE', match: /포름알데히드|폼알데하이드|FORMALDEHYDE/, fds: false, better: 'low' },
  { key: 'arylamine', ko: '아릴아민', en: 'ARYLAMINES', match: /아릴아민|ARYLAMINE|AZO/, fds: false },
];
/** 성적서 항목 이름 → 목록 항목 (모르면 null) */
export const catalogOf = (name) => {
  const k = squash(name).toUpperCase().replace(/[·.]/g, '');
  return TEST_CATALOG.find(t => t.match.test(k)) || null;
};

/** 글자 붙은 영문(성적서에서 띄어쓰기가 빠짐) 보기 좋게 — 'AATCCTM20:2021,ChemicalMethod' → 'AATCC TM20:2021, Chemical Method' */
export const prettyText = (s) => str(s)
  .replace(/,(?=\S)/g, ', ')
  .replace(/\b(AATCC|ASTM|ISO|JIS)(?=[A-Z0-9])/g, '$1 ')
  .replace(/\bKSKISO/g, 'KS K ISO ')
  .replace(/\bKSK(?=\d)/g, 'KS K ')
  .replace(/([a-z]{3,})(to|after|of|by|for)(?=[A-Z0-9])/g, '$1 $2 ')
  .replace(/([a-z]{2,})([A-Z])/g, '$1 $2')
  .replace(/\s{2,}/g, ' ')
  .trim();

// ── 등급 · % 값 ──
/** '4-5' → 4.5 · '3-4' → 3.5 · '4.5' → 4.5 · 숫자 아니면 null */
export const gradeNumber = (v) => {
  const s = squash(v).replace(/급|class/ig, '');
  const r = /^(\d(?:\.\d)?)-(\d(?:\.\d)?)$/.exec(s);
  if (r) return (Number(r[1]) + Number(r[2])) / 2;
  const n = /^[≥≤]?\s*(\d+(?:\.\d+)?)$/.exec(s);
  return n ? Number(n[1]) : null;
};
/** 등급 숫자 → 글자 4.5 → '4-5' · 4 → '4' (반 등급은 KOTITI 처럼 '3-4') */
export const gradeText = (n) => (n == null ? '' : Number.isInteger(n) ? String(n) : `${Math.floor(n)}-${Math.ceil(n)}`);
const signedNumber = (v) => {
  const m = /^([+-]?\d+(?:\.\d+)?)%?$/.exec(squash(v));
  return m ? Number(m[1]) : null;
};

// 결과 줄 구분 → FDS 'Detail' 이름 (같은 종류끼리 묶어 가장 나쁜 값)
//  웨일 · 코스(국문 스낵성 · 수축률)와 길이 · 폭(영문 Lengthwise · Widthwise)은 항목마다 맞춤 (TEST_CATALOG alias)
//  세액판정(세탁견뢰도 세탁액 오염)은 FDS 에 안 넣음 (fdsModel FDS_SKIP_DETAILS)
const DETAIL_KINDS = [
  ['shade', 'Shade change', /^(변퇴색|COLOU?RCHANGE|표준청색염포|BLUEWOOL)/],
  ['liquor', '세액판정', /^세액판정/],
  ['staining', 'Staining', /^\(?(오염|STAININGTO)/],
  ['dry', 'Dry', /^(건|DRY)$/],
  ['wet', 'Wet', /^(습|WET)$/],
  ['acid', 'Acid', /^(산성|ACID)/],
  ['alkali', 'Alkali', /^(알칼리|ALKALI)/],
  ['wale', 'Wale', /^(웨일방향|WALE)/],
  ['course', 'Course', /^(코스방향|COURSE)/],
  ['length', 'Length', /^LENGTH/],
  ['width', 'Width', /^WIDTH/],
];
const KIND_LABEL = Object.fromEntries(DETAIL_KINDS.map(([k, l]) => [k, l]));
const detailKindOf = (label, cat = null) => {
  const k = squash(label).toUpperCase().replace(/\)/g, '');
  const hit = DETAIL_KINDS.find(([, , re]) => re.test(k));
  if (!hit) return { key: squash(label) || '-', label: prettyText(label) || '' };
  const key = cat?.alias?.[hit[0]] || hit[0];
  return { key, label: KIND_LABEL[key] };
};

/**
 * 한 아이템의 성적서들 → 항목별 '가장 나쁜' 값 (아이템별 결과 · FDS 공용)
 *  · 등급(4-5 · 3-4 …) = 가장 낮은 등급 · ±% (수축률 · 사행도) = 0에서 가장 먼 값 · 그 밖(검출안됨 · 443 …) = 가장 최근 성적서 값
 *  · 세탁견뢰도처럼 줄이 여러 개면 종류별(변퇴색 · 오염 · 건 · 습 · 웨일 · 코스)로 묶음 (오염은 섬유 종류와 상관없이 가장 낮은 값)
 *  반환 [{ key, ko, en, fds, method(가장 최근), unit, details: [{ key, label, value }], reports: 몇 장, verdict('fail' 이 한 번이라도 있으면 fail) }]
 *  opts.skip: 빼는 값 — Map(기록 id → Map(항목 key → Set(시료 'A' …))) — FDS 가 '재투입으로 다시 합격한 컬러'의 예전 불합격 값을 뺄 때
 *    (utils/fdsModel.retestSkipsOf — 2026-12-13). 시료 칸이 하나뿐인 결과('result')는 그 항목에 뺄 시료가 있으면 뺌
 */
export const worstResultsOf = (records, { skip = null } = {}) => {
  const recs = [...(records || [])].filter(r => r.status === 'received' && r.report)
    .sort((a, b) => str(b.report.issuedDate || b.updatedAt).localeCompare(str(a.report.issuedDate || a.updatedAt)));
  const byKey = new Map();
  recs.forEach(rec => {
    (rec.report.sections || []).forEach(sc => {
      const cat = catalogOf(sc.name);
      const key = cat?.key || `x_${squash(sc.name)}`;
      const skipSamples = skip?.get(rec.id)?.get(key) || null;
      const keep = (sampleKey) => !skipSamples || !(skipSamples.has(sampleKey) || (sampleKey === 'result' && skipSamples.size > 0));
      if (!byKey.has(key)) {
        byKey.set(key, { key, ko: cat?.ko || prettyText(sc.name), en: cat?.en || prettyText(sc.name).toUpperCase(), fds: !!cat?.fds,
          method: prettyText(sc.method), unit: sc.unit, details: new Map(), reports: 0, verdict: '' });
      }
      const ent = byKey.get(key);
      ent.reports += 1;
      const sum = (rec.report.summary || []).find(s => squash(s.name).replace(/\(.*?\)/g, '') === squash(sc.name).replace(/\(.*?\)/g, ''));
      // 뺀 불합격 값의 판정은 안 셈 (재투입 성적서가 그 항목 판정을 새로 가짐)
      if (sum?.verdict === 'fail' && !skipSamples) ent.verdict = 'fail';
      else if (sum?.verdict === 'pass' && !ent.verdict) ent.verdict = 'pass';
      (sc.rows || []).forEach(row => {
        const kind = detailKindOf(row.label, cat);
        Object.entries(row.values || {}).forEach(([sampleKey, v]) => {
          if (!keep(sampleKey)) return;
          const cur = ent.details.get(kind.key);
          //  단위가 % 면 늘 ±값 (사행도 '2.6' 도 +2.6), 아니면 등급 · 숫자
          const pctUnit = sc.unit === '%';
          const p = pctUnit ? signedNumber(v) : null;
          const g = pctUnit ? null : gradeNumber(v);
          const isPct = pctUnit && p != null;
          if (!cur) { ent.details.set(kind.key, { key: kind.key, label: kind.label, raw: str(v), g: isPct ? null : g, p: isPct ? p : null }); return; }
          // ±% 는 0에서 가장 먼 값 · 숫자(등급 · 강도 · 마모 횟수)는 가장 낮은 값(낮을수록 좋은 항목 — 폼알데하이드 · 마모 감량률 — 은 가장 높은 값)
          //  숫자가 아닌 값(검출안됨 · 빈칸 · '-')이 먼저 왔어도 숫자가 나오면 숫자로 (리팩토링 · 디버깅 2026-11-30)
          if (isPct) { if (cur.p == null || Math.abs(p) > Math.abs(cur.p)) { cur.p = p; cur.raw = str(v); } return; }
          if (g == null) return;
          const worse = cat?.better === 'low' ? g > cur.g : g < cur.g;
          if (cur.g == null || worse) { cur.g = g; cur.raw = str(v); }
        });
      });
    });
  });
  return [...byKey.values()].map(ent => ({
    ...ent,
    details: [...ent.details.values()].map(d => ({
      key: d.key, label: d.label,
      value: d.p != null ? `${d.p > 0 ? '+' : ''}${d.p.toFixed(1)}` : (d.g != null && /급|CLASS/i.test(ent.unit || '') ? gradeText(d.g) : d.raw),
    })),
  }));
};

// FDS (그루빅 DATASHEET) 계산은 utils/fdsModel.js 로 옮김 (2026-12-13 — 설계서 '성적서 · FDS' 칸 · 주의사항 · MOQ/MCQ)

/** 기록 목록 → Article 별로 묶음 [{ articleNo, records, latest }] (아이템별 결과 · FDS) */
export const groupRecordsByArticle = (records) => {
  const map = new Map();
  (records || []).forEach(r => {
    const k = articleKey(r.articleNo);
    if (!k) return;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  });
  return [...map.entries()].map(([articleNo, list]) => ({ articleNo, records: list.sort(byRecentRecord) }));
};
