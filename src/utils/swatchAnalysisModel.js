import { todayLocalISO } from './helpers';
import { parseYarnCount, yarnCountOfLibraryYarn, yarnCountOfTypedName, unitOfYarnCategory, unitAutoLabel, measuredDenier, countTriple, countTextOf, formatCount, nearestStandardCount, isCountUnit, countLabelOf } from './yarnCount';
import { normalizeFibers, fibersError, fiberKey, isSpandexFiber, spandexKindOfYarn, guessFibersFromYarnName } from './fiberContent';

// ============================================================
// 개발 ▾ 분석표 — 바이어 스와치 · 참고 스와치 분석 (대표님 요청 2026-12-20 — docs/dev-flow.md '분석표' 절)
//  양식 = 대표님 엑셀 분석표.xls (XSEY분석표 → 'GRUBIG 분석표'): 머리(분석일 · O/No. · Art No. · BUYER · Wale · Course ·
//  혼용률 · 샘플 총 길이 · 샘플 원단 폭 · 중량 · 편직처 · 루프장 · 폭 · 기종 · 침수) + 원사 표(사번 · 사종 · 색상 · 번수 · 연수 ·
//  사중량 · 사비률 · 비고(루프장)) + 특기사항 + 아래 계산 칸(시료 가로 · 세로 · 무게 → g/yd · GSM / 원사 길이 · 무게 → 번수 · Denier)
//  엑셀과 다르게 고친 것: 사중량 합계가 A · B만 더하던 것 → 모든 줄 · 'SAMPLE 폭 56' 칸 → 위 '폭' 칸 하나
//  + 번수 바꿔보기(설계안 — 안 1 · 2 · 3) · 목표 중량으로 번수 찾기 · 설계서 칸 채우기
//  2차 (대표님 2026-12-20 '실 길이 무게 계산이 이상해'): 실 풀어 재기를 원사 줄 한 곳으로 — 가닥 수 · 한 가닥 길이 · 무게 →
//  실측 번수 + 원사마다 루프장 (예전 맨 위 '샘플 총 길이' 하나 → 모든 원사 같은 값이던 것) · 시판 번수 · 검산 · 계산 풀이
//  개발 의뢰(F-26D…)에 붙음 (devRequestId — 대표님 2026-12-20 '디벨롭먼트에 귀속') · 의뢰 없이 참고 스와치로만 둘 수도
//  계산은 모두 여기 (순수 함수) — 번수 읽기 · 바꾸기는 utils/yarnCount
// ============================================================

export const ANALYSIS_COLLECTION = 'swatchAnalyses';
export const ANALYSIS_SCHEMA = 2; // 2: 원사 줄 가닥 수 · 원사마다 루프장 · 코 수 직접 (2026-12-20 2차)
/** 루프장 기준 코 수 — 대표님 2026-12-20 "51코 그대로, 51코 기준이라 써줘" (엑셀 'LOOP장/51C') */
export const LOOP_STITCHES = 51;
export const YARN_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const BASE_YARN_ROWS = 5;
export const MAX_PLANS = 3;
export const ANALYSIS_SOURCES = [
  { key: 'buyer', label: '바이어 스와치' },
  { key: 'reference', label: '참고 스와치' },
];
export const sourceLabel = (key) => (ANALYSIS_SOURCES.find(s => s.key === key) || ANALYSIS_SOURCES[0]).label;
/** 번수 바꿔보기 안내 — 화면 · 인쇄 같은 글 */
export const PLAN_ASSUMPTION = '같은 조직 · 같은 밀도라고 볼 때의 예상이에요 — 원사 무게는 번수(굵기) × 루프장에 비례, 스판은 드래프트에 반비례';
/** 설계서 옆 분석표 칸에서 고친 설계안을 저장 안 하고 넘어갈 때 묻는 말 — 칸 [×] · 다른 분석표 · 설계서 [닫기] · [설계서 저장] · 머리 [분석표] 같은 말 (2026-12-20 디버깅) */
export const PLAN_DRAFT_LEAVE_TEXT = '번수 바꿔보기 설계안을 고친 것이 저장되지 않았어요.\n저장하지 않고 넘어갈까요? (저장하려면 [취소] 뒤 분석표 칸의 [설계안 저장])';

const str = (v) => String(v ?? '').trim();
const numOf = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const posOf = (v) => { const n = numOf(v); return n != null && n > 0 ? n : null; };
const round = (n, d = 1) => { const f = 10 ** d; return Math.round(n * f) / f; };
const isYmd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(str(v));

// ------------------------------------------------------------
// 1. 빈 양식 · 정리
// ------------------------------------------------------------
const FABRIC_KEYS = ['composition', 'weightGyd', 'gsm', 'widthInch', 'wale', 'course', 'structure', 'knitFactory', 'machineType', 'gauge', 'machineInch', 'needleCount'];
//  measureStrands: 가닥 수 · measureLengthCm: 한 가닥 길이(cm — 한 코스를 풀어 펴서 잰 것, 여러 가닥이면 평균) · measureWeightG: 가닥 전부 무게
const YARN_ROW_KEYS = ['type', 'color', 'count', 'countUnit', 'twist', 'weightG', 'ratio', 'loopCm', 'memo', 'measureStrands', 'measureLengthCm', 'measureWeightG'];
//  설계안 줄 — yarnId: 원사 라이브러리에서 고른 원사 · yarnName: 직접 적은 원사 이름 (목록에 없을 때 — 둘 중 하나, 2026-12-20 3차)
const PLAN_ROW_KEYS = ['yarnId', 'yarnName', 'count', 'countUnit', 'loopCm', 'draftFrom', 'draftTo'];

export const makeBlankYarnRow = (key) => ({ key, ...Object.fromEntries(YARN_ROW_KEYS.map(k => [k, ''])) });
const blankFabric = () => Object.fromEntries(FABRIC_KEYS.map(k => [k, '']));

/** 새 설계안 — no: 몇 번째 (안 1 · 안 2 · 안 3) */
export const makeBlankPlan = (no = 1) => ({ id: `plan_${Date.now()}_${no}`, name: `안 ${no}`, memo: '', rows: {}, target: { gyd: '', key: '' } });

/**
 * 빈 분석표
 *  dev: 붙일 개발 의뢰 (번호 · 바이어를 채움) · analyst: 분석자
 */
export const makeBlankAnalysis = ({ analyst = '', today = todayLocalISO(), dev = null } = {}) => ({
  schema: ANALYSIS_SCHEMA,
  analysisNo: '',
  analysisDate: today,
  devRequestId: dev?.id || null,
  devOrderNo: str(dev?.devOrderNo),
  buyerName: str(dev?.buyerName),
  artNo: '',
  source: 'buyer',
  sampleNote: '',
  analyst: str(analyst),
  fabric: blankFabric(),
  // 시료: lengthCm = 가로(폭 방향 — 실이 가는 방향) · widthCm = 세로(길이 방향) — 예전 이름 그대로 (저장된 분석표가 있어서)
  sample: { lengthCm: '', widthCm: '', weightG: '' },
  // 실 풀기 기준: sampleWidthCm = 풀어낸 폭(비우면 시료 가로) · stitches = 그 폭의 코 수(비우면 웨일 × 폭 — 리브처럼 양면 조직은 직접)
  loop: { sampleWidthCm: '', stitches: '' },
  yarns: YARN_KEYS.slice(0, BASE_YARN_ROWS).map(makeBlankYarnRow),
  notes: '',
  plans: [],
});

const cleanText = (v) => (typeof v === 'number' ? String(v) : str(v));
const cleanPlanRows = (rows) => Object.fromEntries(Object.entries(rows && typeof rows === 'object' ? rows : {})
  .map(([k, r]) => [k, Object.fromEntries(PLAN_ROW_KEYS.map(f => [f, cleanText(r?.[f])]))])
  .filter(([, r]) => PLAN_ROW_KEYS.some(f => r[f] !== '')));

/** 저장된 분석표(예전 · 빠진 칸 포함) → 화면 값 (칸이 다 있는 모양) */
export const normalizeAnalysis = (raw = {}) => {
  const base = makeBlankAnalysis({ today: isYmd(raw.analysisDate) ? raw.analysisDate : todayLocalISO() });
  const yarnsIn = Array.isArray(raw.yarns) ? raw.yarns : [];
  let yarns = YARN_KEYS.slice(0, Math.max(BASE_YARN_ROWS, Math.min(YARN_KEYS.length, yarnsIn.length)))
    .map((key, i) => ({ ...makeBlankYarnRow(key), ...Object.fromEntries(YARN_ROW_KEYS.map(k => [k, cleanText(yarnsIn[i]?.[k])])), key }));
  // 예전 맨 위 '샘플 총 길이'(한 코스 한 가닥 — 모든 원사에 같은 루프장) → 원사 줄 '한 가닥 길이'로 옮김
  //  (루프장을 직접 적었거나 한 가닥 길이가 있는 줄은 그대로 — 2026-12-20 2차)
  const legacyLength = cleanText(raw.loop?.totalLengthCm);
  if (legacyLength) yarns = yarns.map(r => (yarnRowFilled(r) && !r.measureLengthCm && !r.loopCm ? { ...r, measureLengthCm: legacyLength } : r));
  return {
    ...base,
    ...raw,
    analysisDate: isYmd(raw.analysisDate) ? raw.analysisDate : base.analysisDate,
    source: ANALYSIS_SOURCES.some(s => s.key === raw.source) ? raw.source : 'buyer',
    fabric: { ...base.fabric, ...Object.fromEntries(FABRIC_KEYS.map(k => [k, cleanText(raw.fabric?.[k])])) },
    sample: { lengthCm: cleanText(raw.sample?.lengthCm), widthCm: cleanText(raw.sample?.widthCm), weightG: cleanText(raw.sample?.weightG) },
    loop: { sampleWidthCm: cleanText(raw.loop?.sampleWidthCm), stitches: cleanText(raw.loop?.stitches) },
    yarns,
    plans: (Array.isArray(raw.plans) ? raw.plans : []).slice(0, MAX_PLANS).map((p, i) => ({
      ...makeBlankPlan(i + 1),
      ...p,
      // id 없는 예전 설계안도 늘 같은 id (열 때마다 Date.now() 새 id 면 '고친 것 있음'으로 잘못 보여서 — 2026-12-20 디버깅)
      id: str(p?.id) || `plan_${i + 1}`,
      name: str(p?.name) || `안 ${i + 1}`,
      memo: cleanText(p?.memo),
      rows: cleanPlanRows(p?.rows),
      target: { gyd: cleanText(p?.target?.gyd), key: cleanText(p?.target?.key) },
    })),
  };
};

/** 원사 줄에 적은 것이 있는지 (단위만 고른 줄은 빈 줄) — 원사 표 · 설계안 칸 · 저장이 같이 씀 */
export const yarnRowFilled = (r) => YARN_ROW_KEYS.some(k => k !== 'countUnit' && str(r?.[k]) !== '');
const rowHasValue = yarnRowFilled;

/** 저장할 모양 — 글자 정리 · 끝의 빈 원사 줄(기본 5줄 넘는 것)은 뺌 · 설계안 빈 줄 뺌 */
export const cleanAnalysisForSave = (a) => {
  const n = normalizeAnalysis(a);
  let yarns = n.yarns.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cleanText(v)])));
  while (yarns.length > BASE_YARN_ROWS && !rowHasValue(yarns[yarns.length - 1])) yarns = yarns.slice(0, -1);
  return {
    ...n,
    schema: ANALYSIS_SCHEMA,
    devOrderNo: str(n.devOrderNo),
    buyerName: str(n.buyerName),
    artNo: str(n.artNo).toUpperCase(),
    sampleNote: str(n.sampleNote),
    analyst: str(n.analyst),
    notes: str(n.notes),
    yarns,
  };
};

/** 저장할 것이 있는지 — 아무것도 안 적은 분석표는 저장 안 함 */
export const validateAnalysis = (clean) => {
  const hasYarn = clean.yarns.some(rowHasValue);
  const hasFabric = FABRIC_KEYS.some(k => str(clean.fabric?.[k]) !== '');
  if (!hasYarn && !hasFabric && !str(clean.notes) && !str(clean.artNo)) return '분석한 내용이 없어요 — 원사나 원단 칸을 하나 이상 적어 주세요.';
  if (!isYmd(clean.analysisDate)) return '분석일을 적어 주세요.';
  return '';
};

// ------------------------------------------------------------
// 2. 분석 번호 — 분석일 '20261220-001' (고객 상담 번호와 같은 모양, 분석일마다 001부터)
// ------------------------------------------------------------
export const nextAnalysisNo = (analyses, date) => {
  const day = (isYmd(date) ? str(date) : todayLocalISO()).replace(/-/g, '');
  const max = (analyses || []).reduce((m, a) => {
    const hit = str(a?.analysisNo).match(/^(\d{8})-(\d+)$/);
    return hit && hit[1] === day ? Math.max(m, Number(hit[2]) || 0) : m;
  }, 0);
  return `${day}-${String(max + 1).padStart(3, '0')}`;
};
/** 문서 id — 번호로 '없을 때만 만들기' (두 PC가 같은 번호로 동시에 저장해도 겹치지 않게 — 고객 상담과 같음) */
export const analysisDocId = (analysisNo) => `sa_${str(analysisNo)}`;

// ------------------------------------------------------------
// 3. 원단 계산 (엑셀 식 그대로)
// ------------------------------------------------------------
const INCH_CM = 2.54;
const YARD_CM = 91.44;

/** g/yd ↔ GSM (폭 인치 — 폭 전체 1야드) */
export const gydFromGsm = (gsm, widthInch) => {
  const g = posOf(gsm); const w = posOf(widthInch);
  return g && w ? g * (w * INCH_CM / 100) * (YARD_CM / 100) : null;
};
export const gsmFromGyd = (gyd, widthInch) => {
  const g = posOf(gyd); const w = posOf(widthInch);
  return g && w ? g / ((w * INCH_CM / 100) * (YARD_CM / 100)) : null;
};

/**
 * 시료 재기 — 가로 cm × 세로 cm 시료 무게 g → GSM · g/yd (폭이 있을 때)
 *  엑셀: 중량(g/yd) = 무게 ÷ 가로 ÷ 세로 × 폭" × 2.54 × 91.44 · SQC(GSM) = g/yd ÷ (폭 × 2.54 × 91.44 ÷ 10000)
 */
export const sampleWeightCalc = (sample, widthInch) => {
  const l = posOf(sample?.lengthCm); const w = posOf(sample?.widthCm); const g = posOf(sample?.weightG);
  if (!l || !w || !g) return null;
  const gsm = g / (l * w) * 10000;
  return { gsm, gyd: gydFromGsm(gsm, widthInch) };
};

/**
 * 원단 중량 (화면 · 계산 · 인쇄 같은 값) — 원단 칸이 먼저, g/yd ↔ GSM 은 폭으로 서로, 둘 다 비면 시료 무게로
 *  반환 { gyd, gsm, from: 'fabric'|'sample'|'', sample: 시료 계산 }
 *  (2026-12-20 2차: 예전엔 시료로 구한 GSM이 [중량에 넣기]를 눌러야만 들어가서 1yd당 g · 번수 바꿔보기가 빈칸)
 */
export const fabricWeightOf = (analysis) => {
  const f = analysis?.fabric || {};
  const sample = sampleWeightCalc(analysis?.sample, f.widthInch);
  const gyd = posOf(f.weightGyd); const gsm = posOf(f.gsm);
  if (gyd || gsm) return { gyd: gyd || gydFromGsm(gsm, f.widthInch), gsm: gsm || gsmFromGyd(gyd, f.widthInch), from: 'fabric', sample };
  if (sample) return { gyd: sample.gyd, gsm: sample.gsm, from: 'sample', sample };
  return { gyd: null, gsm: null, from: '', sample };
};

/**
 * 중량 칸 자동 값 — '이 칸을 비우면 얼마' (자동 계산 칸 하늘색 · 적은 값과 다르면 '자동 240' — 2026-12-20, 리팩토링으로 작성 창에서 옮김)
 *  g/yd ↔ GSM은 서로(폭으로) · 둘 다 비면 ③ 시료 무게로
 *  반환 { gyd, gydFrom, gsm, gsmFrom } — from: 'fabric'(다른 칸) · 'sample'(시료) · ''
 */
export const fabricWeightAutoOf = (analysis) => {
  const f = analysis?.fabric || {};
  const g = fabricWeightOf({ ...analysis, fabric: { ...f, weightGyd: '' } });
  const s = fabricWeightOf({ ...analysis, fabric: { ...f, gsm: '' } });
  return { gyd: g.gyd, gydFrom: g.from, gsm: s.gsm, gsmFrom: s.from };
};

/**
 * 실 풀기 기준 — 풀어낸 폭(cm)과 그 폭의 코 수
 *  폭: 적은 값 → 비우면 시료 가로 (실은 폭 방향으로 가요 — 예전엔 회색 글자로 '세로'를 보여 주고 계산엔 안 넣었음)
 *  코 수: 적은 값 → 비우면 웨일/1" ÷ 2.54 × 폭 (엑셀 식). 리브처럼 양면에서 다 짜는 조직은 겉 웨일의 2배라 직접
 */
export const strandBasis = (analysis) => {
  const typedWidth = posOf(analysis?.loop?.sampleWidthCm);
  const sampleWidth = posOf(analysis?.sample?.lengthCm);
  const width = typedWidth || sampleWidth || null;
  const wale = posOf(analysis?.fabric?.wale);
  const autoStitches = width && wale ? wale / INCH_CM * width : null;
  const typedStitches = posOf(analysis?.loop?.stitches);
  return {
    width, widthFrom: typedWidth ? 'typed' : sampleWidth ? 'sample' : '',
    wale, autoStitches,
    stitches: typedStitches || autoStitches || null,
    stitchesFrom: typedStitches ? 'typed' : autoStitches ? 'auto' : '',
  };
};

/**
 * 루프장 (51코 기준) — 엑셀 'LOOP장/51C': 한 코스를 풀어낸 실 한 가닥 길이 ÷ 그 폭의 코 수 × 51 (cm)
 *  원사마다 따로 (한 가닥 길이가 원사마다 달라서 — 플레이팅 스판 · 기모 파일사 · 인터록 두 실)
 */
export const loopFromStrand = (strandCm, stitches) => {
  const l = posOf(strandCm); const n = posOf(stitches);
  return l && n ? l / n * LOOP_STITCHES : null;
};

/**
 * 예상 침수 · 게이지 (참고) — 웨일 수 = 침 수라서 Wale/1" × 폭(") ≈ 침수. 침수 ÷ (π × 인치) = 게이지
 *  폭은 원단 전체 폭(개폭)으로 봄 — 가공 후 폭 · 개폭 자투리로 조금 다름. 싱글 기준 대략
 */
export const needleEstimate = (walePerInch, widthInch, inches = [30, 32, 34]) => {
  const wale = posOf(walePerInch); const w = posOf(widthInch);
  if (!wale || !w) return null;
  const needles = wale * w;
  return { needles, gauges: inches.map(inch => ({ inch, gauge: needles / (Math.PI * inch) })) };
};

// ------------------------------------------------------------
// 4. 원사 표 — 사비률 · 1yd당 원사 중량 · 번수
// ------------------------------------------------------------
const SPAN_TYPE = /(^|[^A-Z])(PU|SPAN|SPANDEX|ELASTANE|LYCRA|CREORA|OP)([^A-Z]|$)|스판/i;
/** 이 원사 줄이 스판인지 (사종 글자 · 고른 원사) — 드래프트 칸은 스판 줄만 */
export const isSpandexRow = (row, libYarn = null) => {
  if (libYarn) { const kind = spandexKindOfYarn(libYarn); if (kind) return kind === 'bare'; }
  return SPAN_TYPE.test(str(row?.type)) || isSpandexFiber(str(row?.type));
};

/** 원사 줄 하나의 번수 (번수 칸 + 단위) */
export const rowCountOf = (row) => parseYarnCount(row?.count, row?.countUnit || '');
/** 원사 줄 번수 글자 + 단위 — '2/48Nm' · unit 'Nm' (화면 · 인쇄 · 설계안 '분석 번수' — yarnCount.countLabelOf) */
export const rowCountLabel = (row) => countLabelOf(row?.count, row?.countUnit || '');

// 실측 번수 — 가닥 수 × 한 가닥 길이 ÷ 무게 · 시판 번수 · 적은 번수와 차이
const measuredOf = (row, count) => {
  const strands = posOf(row.measureStrands) || 1;
  const lengthCm = posOf(row.measureLengthCm); const weightG = posOf(row.measureWeightG);
  const denier = measuredDenier(lengthCm, weightG, strands);
  if (!denier) return null;
  const unit = count.ok && isCountUnit(count.unit) ? count.unit : isCountUnit(row.countUnit) ? row.countUnit : 'D';
  const ply = count.ok ? count.ply : 1;
  const standard = nearestStandardCount(denier, unit === 'dtex' || unit === 'tex' ? 'D' : unit, ply);
  return {
    denier, triple: countTriple(denier), strands, lengthCm, weightG, totalM: strands * lengthCm / 100, nm: 9000 / denier,
    unit, text: formatCount(denier, unit), standard,
    // 적은 번수와 차이 (+ 는 잰 실이 더 굵음)
    diffPct: count.ok ? (denier / count.denier - 1) * 100 : null,
    // 시판 번수가 적은 번수와 같으면 넣을 것 없음
    sameAsTyped: !!(standard && count.ok && Math.abs(standard.denier / count.denier - 1) < 0.005),
    insertText: standard ? standard.text : countTextOf(denier, unit),
  };
};

// 코스 비율 글자 — 이 원사가 시료 코스의 몇 번에 들어가는지 (검산)
const SHARE_MARKS = [
  { v: 1, text: '모든 코스' }, { v: 1 / 2, text: '2코스에 1번' }, { v: 1 / 3, text: '3코스에 1번' },
  { v: 1 / 4, text: '4코스에 1번' }, { v: 2 / 3, text: '3코스에 2번' }, { v: 3 / 4, text: '4코스에 3번' },
];
const shareLabel = (share) => {
  const near = SHARE_MARKS.map(m => ({ ...m, gap: Math.abs(share / m.v - 1) })).sort((x, y) => x.gap - y.gap)[0];
  if (near && near.gap <= 0.15) return { ok: true, text: near.text };
  return { ok: false, text: share > 1.15 ? '시료 코스보다 많아요 — 잰 값 · 코 수(양면 조직) 확인' : '맞는 코스 비율이 없어요 — 잰 값 확인' };
};

/**
 * 검산 — 사중량(시료에서 이 원사만 모은 무게)을 번수로 길이로 바꿔서, 한 코스 실 길이로 나누면 이 원사가 몇 코스에 들었는지
 *  시료 코스 수(코스/1" ÷ 2.54 × 시료 세로)와 비교 — 100% 모든 코스 · 50% 2코스에 1번 … 크게 다르면 잰 값이 틀렸을 수 있음
 *  스판은 늘어나서 길이가 안 맞아 안 함
 */
const courseCheckOf = (a, r, basis, spandex) => {
  if (spandex) return null;
  const weight = r.weightG; const denier = r.denier || r.measured?.denier; const strandCm = posOf(r.row.measureLengthCm);
  const sampleW = posOf(a.sample?.lengthCm); const sampleH = posOf(a.sample?.widthCm); const course = posOf(a.fabric?.course);
  if (!weight || !denier || !strandCm || !sampleW || !sampleH || !course || !basis.width) return null;
  const perCourseM = strandCm / 100 * (sampleW / basis.width); // 시료 가로 한 코스의 실 길이
  const yarnM = weight / (denier / 9000);
  const courses = yarnM / perCourseM;
  const sampleCourses = course / INCH_CM * sampleH;
  const share = courses / sampleCourses;
  return { weight, denier, yarnM, perCourseM, courses, sampleCourses, share, ...shareLabel(share) };
};

/**
 * 원사 표 계산
 *  사비률: 사중량(g)을 하나라도 적었으면 사중량으로(엑셀과 같음 — 모든 줄 합으로), 아니면 직접 쓴 사비률
 *  루프장: 직접 적은 값 → 비우면 실 풀어 잰 한 가닥 길이로 (원사마다)
 *  반환 { rows: [{ key, row, active, count, denier, weightG, pct, gyd, measured, loop, loopAuto, loopFrom, spandex, check }],
 *        mode: 'weight'|'ratio'|'none', weightTotal, pctTotal, totalGyd, gsm, weightFrom, basis, warnings: [글자] }
 */
export const yarnTable = (analysis) => {
  const a = analysis || {};
  // 중량 — 원단 칸(g/yd ↔ GSM) → 비면 시료 무게로 (fabricWeightOf)
  const weight = fabricWeightOf(a);
  const totalGyd = weight.gyd;
  const gsm = weight.gsm;
  const basis = strandBasis(a);
  // 스판 드래프트 추정의 기준 실 — 스판이 아닌 첫 원사 중 한 가닥 길이를 잰 것 (플레이팅이면 같이 짠 실)
  const mainRow = (a.yarns || []).find(row => rowHasValue(row) && !isSpandexRow(row) && posOf(row.measureLengthCm)) || null;
  const base = (a.yarns || []).map(row => {
    const count = rowCountOf(row);
    const spandex = isSpandexRow(row);
    const loopTyped = posOf(row.loopCm);
    // 스판은 늘려서 짜고 풀면 줄어들어서 한 가닥 길이로 루프장을 안 냄 → 대신 드래프트 추정 (같이 짠 실 ÷ 스판)
    const loopAuto = spandex ? null : loopFromStrand(row.measureLengthCm, basis.stitches);
    const strand = posOf(row.measureLengthCm);
    const draftEst = spandex && strand && mainRow ? posOf(mainRow.measureLengthCm) / strand : null;
    return {
      key: row.key, row, active: rowHasValue(row),
      count, denier: count.ok ? count.denier : null,
      weightG: posOf(row.weightG), ratioIn: posOf(row.ratio),
      measured: measuredOf(row, count),
      loop: loopTyped || loopAuto || null, loopAuto, loopFrom: loopTyped ? 'typed' : loopAuto ? 'measured' : '',
      spandex, draftEst, draftBase: draftEst ? mainRow.key : '',
    };
  });
  const active = base.filter(r => r.active);
  const weightTotal = active.reduce((s, r) => s + (r.weightG || 0), 0);
  const mode = weightTotal > 0 ? 'weight' : active.some(r => r.ratioIn) ? 'ratio' : 'none';
  const rows = base.map(r => {
    const pct = !r.active ? null
      : mode === 'weight' ? (r.weightG || 0) / weightTotal * 100
        : mode === 'ratio' ? (r.ratioIn || 0) : null;
    return { ...r, pct, gyd: pct != null && totalGyd ? totalGyd * pct / 100 : null, check: r.active ? courseCheckOf(a, r, basis, r.spandex) : null };
  });
  const pctTotal = rows.reduce((s, r) => s + (r.pct || 0), 0);
  const warnings = [];
  if (mode === 'weight') {
    const noWeight = active.filter(r => !r.weightG).map(r => r.key);
    if (noWeight.length) warnings.push(`사중량이 없는 원사: ${noWeight.join(' · ')} — 사비률 0%로 계산돼요`);
  }
  if (mode === 'ratio' && Math.abs(pctTotal - 100) > 0.05) warnings.push(`사비률 합계가 ${round(pctTotal, 1)}%예요 — 100%가 되게 맞춰 주세요`);
  const badCount = active.filter(r => str(r.row.count) && !r.count.ok).map(r => r.key);
  if (badCount.length) warnings.push(`번수를 못 읽은 원사: ${badCount.join(' · ')} — 단위를 고르거나 150D · 2/48Nm · 30수처럼 써 주세요`);
  // 실측 번수가 적은 번수와 15% 넘게 다르면 (스판은 늘어나서 빼고)
  rows.filter(r => r.active && !r.spandex && r.measured?.diffPct != null && Math.abs(r.measured.diffPct) > 15).forEach(r => {
    warnings.push(`${r.key} 실측 번수(${r.measured.text})가 적은 번수(${str(r.row.count)})와 ${r.measured.diffPct > 0 ? '+' : ''}${round(r.measured.diffPct, 0)}% 달라요 — 가닥 수 · 한 가닥 길이 · 무게를 확인해 주세요`);
  });
  const lengthNoBasis = active.filter(r => !r.spandex && posOf(r.row.measureLengthCm) && !posOf(r.row.loopCm) && !basis.stitches).map(r => r.key);
  if (lengthNoBasis.length) warnings.push(`루프장을 내려면 웨일/1"와 풀어낸 폭(또는 시료 가로)을 적어 주세요 (${lengthNoBasis.join(' · ')})`);
  return { rows, mode, weightTotal, pctTotal, totalGyd, gsm, weightFrom: weight.from, sample: weight.sample, basis, warnings };
};

// 정수 % 로 — 합이 100이 되게 (나머지가 큰 것부터 1%씩) · 섬유 혼용률(fiberContent)과 같은 방식
const wholePercents = (parts) => {
  const total = parts.reduce((s, p) => s + p.raw, 0);
  if (!(total > 0)) return [];
  const rows = parts.map(p => { const raw = p.raw / total * 100; return { ...p, whole: Math.floor(raw), rest: raw - Math.floor(raw) }; });
  let left = 100 - rows.reduce((s, r) => s + r.whole, 0);
  [...rows].sort((x, y) => y.rest - x.rest).forEach(r => { if (left > 0) { r.whole += 1; left -= 1; } });
  return rows.filter(r => r.whole > 0).sort((x, y) => y.whole - x.whole);
};

// 줄 → 섬유 조각
//  고른 원사(설계안): 원사 라이브러리 섬유 조성 → 없으면 원사 이름에서 추측(CM 30S → Cotton) → 그래도 모르면 원사 이름
//   (설계안에서 원사를 바꿨는데 분석한 사종 글자가 남던 것 고침 — 2026-12-20 화면 확인)
//  분석 줄: 사종 글자 그대로
const fiberPartsOfRow = (type, libYarn) => {
  if (libYarn) {
    const fibers = normalizeFibers(libYarn.fibers);
    const list = fibers.length && !fibersError(fibers) ? fibers : guessFibersFromYarnName(libYarn.name);
    if (list.length) return list.map(f => ({ name: f.name, share: Number(f.pct) / 100 }));
    const libName = str(libYarn.name) || str(type);
    return libName ? [{ name: libName, share: 1 }] : [];
  }
  const name = str(type);
  return name ? [{ name, share: 1 }] : [];
};

/** 혼용률 글자 — '75%NYLON 25%PU' (EZ-TEX 택 · 설계서 섬유 혼용률과 같은 모양). parts: [{ type, pct, libYarn }] */
export const compositionLabel = (parts) => {
  const sum = new Map();
  (parts || []).forEach(p => {
    if (!(p.pct > 0)) return;
    fiberPartsOfRow(p.type, p.libYarn).forEach(f => {
      const k = fiberKey(f.name);
      const cur = sum.get(k) || { name: f.name, raw: 0 };
      cur.raw += p.pct * f.share;
      sum.set(k, cur);
    });
  });
  return wholePercents([...sum.values()]).map(r => `${r.whole}%${r.name}`).join(' ');
};

/** 분석표 혼용률 — 직접 쓴 값이 있으면 그것, 없으면 원사 표(사종 · 사비률)로 */
export const analysisComposition = (analysis, table = yarnTable(analysis)) => {
  const typed = str(analysis?.fabric?.composition);
  const auto = compositionLabel(table.rows.filter(r => r.active).map(r => ({ type: r.row.type, pct: r.pct })));
  return { text: typed || auto, auto, typed: !!typed };
};

// ------------------------------------------------------------
// 4-A. 읽기 쉽게 — 한눈에 줄 · 계산 풀이 (넣은 숫자로 식 그대로 — 2026-12-20 2차 '직관적으로 · 읽기 쉽게')
// ------------------------------------------------------------
// 쉼표 숫자 ('1,234.5') — 빈 값은 ''
const numText = (n, d = 1) => (n == null || !Number.isFinite(n) ? '' : Number(round(n, d)).toLocaleString('en-US', { maximumFractionDigits: d }));
const signed = (n, d = 1) => `${n > 0 ? '+' : ''}${numText(n, d)}`;

/** 한눈에 줄 — ['155 GSM', '208.8 g/yd', '58"', 'W40 × C60', '싱글 저지', '75%NYLON 25%PU'] (작성 창 머리) */
export const analysisGlance = (analysis, table = yarnTable(analysis), comp = analysisComposition(analysis, table)) => {
  const f = analysis?.fabric || {};
  return [
    table.gsm ? `${numText(table.gsm, 0)} GSM` : '',
    table.totalGyd ? `${numText(table.totalGyd, 1)} g/yd` : '',
    posOf(f.widthInch) ? `${str(f.widthInch)}"` : '',
    posOf(f.wale) || posOf(f.course) ? `W${str(f.wale) || '—'} × C${str(f.course) || '—'}` : '',
    str(f.structure),
    comp.text,
  ].filter(Boolean);
};

/**
 * 계산 풀이 — 넣은 숫자로 식을 그대로 (계산이 맞는지 바로 보이게)
 *  반환 [{ key, label, text, warn }] — warn: 확인할 것 (검산이 안 맞음 · 스판 실측)
 */
export const analysisWorkLines = (analysis, table = yarnTable(analysis)) => {
  const a = analysis || {};
  const lines = [];
  const add = (key, label, text, warn = '') => lines.push({ key, label, text, warn });
  const s = table.sample;
  const widthIn = posOf(a.fabric?.widthInch);
  if (s) add('gsm', '시료 → GSM', `${str(a.sample.weightG)}g ÷ (${str(a.sample.lengthCm)} × ${str(a.sample.widthCm)}cm) × 10,000 = ${numText(s.gsm, 1)} GSM${table.weightFrom === 'sample' ? ' — 원단 중량 칸이 비어 이 값을 써요' : ''}`);
  if (table.gsm && table.totalGyd && widthIn) {
    if (!posOf(a.fabric?.weightGyd)) add('gyd', 'GSM → g/yd', `${numText(table.gsm, 1)} GSM × 폭 ${str(a.fabric.widthInch)}" × 2.54 ÷ 100 × 0.9144 = ${numText(table.totalGyd, 1)} g/yd`);
    else if (!posOf(a.fabric?.gsm)) add('gsm2', 'g/yd → GSM', `${numText(table.totalGyd, 1)} g/yd ÷ (폭 ${str(a.fabric.widthInch)}" × 2.54 ÷ 100 × 0.9144) = ${numText(table.gsm, 1)} GSM`);
  }
  const b = table.basis;
  if (b.stitches) {
    add('stitches', '코 수', b.stitchesFrom === 'typed'
      ? `직접 적은 값 ${numText(b.stitches, 1)}코${b.width ? ` (풀어낸 폭 ${numText(b.width, 1)}cm)` : ''}`
      : `웨일 ${numText(b.wale, 1)} ÷ 2.54 × 폭 ${numText(b.width, 1)}cm${b.widthFrom === 'sample' ? '(시료 가로)' : ''} = ${numText(b.stitches, 1)}코`);
  }
  table.rows.filter(r => r.active).forEach(r => {
    const k = r.key;
    const m = r.measured;
    if (m) {
      add(`${k}-count`, `${k} 실측 번수`,
        `${m.strands}가닥 × ${numText(m.lengthCm, 2)}cm = ${numText(m.totalM, 3)}m ÷ ${str(r.row.measureWeightG)}g = ${numText(m.nm, 1)}Nm = ${formatCount(m.denier, 'D')}`
        + (m.standard ? ` → 가까운 시판 ${m.standard.text} (${signed(m.standard.diffPct)}%)` : ' → 가까운 시판 번수 없음 (±12% 밖)'),
        r.spandex ? '스판은 풀면 늘어나서 실측이 안 맞아요 — 투입 번수로' : '');
    }
    if (r.loopAuto) {
      add(`${k}-loop`, `${k} 루프장`, `${numText(posOf(r.row.measureLengthCm), 2)}cm ÷ ${numText(b.stitches, 1)}코 × ${LOOP_STITCHES} = ${numText(r.loopAuto, 2)}cm`
        + (r.loopFrom === 'typed' ? ` (표에는 직접 적은 ${str(r.row.loopCm)}cm를 써요)` : ''));
    }
    if (r.draftEst) {
      const baseRow = table.rows.find(x => x.key === r.draftBase);
      add(`${k}-draft`, `${k} 드래프트 추정`, `${r.draftBase}(같이 짠 실) 한 가닥 ${numText(posOf(baseRow?.row.measureLengthCm), 2)}cm ÷ 스판 한 가닥 ${numText(posOf(r.row.measureLengthCm), 2)}cm = ${numText(r.draftEst, 2)}배`
        + ' — 스판은 늘려서 짜서 풀면 줄어들어요 (루프장 대신)');
    }
    if (table.mode === 'weight' && r.pct != null) add(`${k}-pct`, `${k} 사비률`, `${str(r.row.weightG) || '0'}g ÷ 합계 ${numText(table.weightTotal, 3)}g = ${numText(r.pct, 1)}%`);
    if (r.gyd != null) add(`${k}-gyd`, `${k} 1yd당`, `${numText(table.totalGyd, 1)} g/yd × ${numText(r.pct, 1)}% = ${numText(r.gyd, 1)}g`);
    if (r.check) {
      const c = r.check;
      add(`${k}-check`, `${k} 검산`,
        `사중량 ${str(r.row.weightG)}g ÷ ${formatCount(c.denier, 'D')}(1m ${numText(c.denier / 9000, 5)}g) = 실 ${numText(c.yarnM, 1)}m ÷ 한 코스 ${numText(c.perCourseM, 3)}m = ${numText(c.courses, 0)}코스`
        + ` · 시료 코스 ${numText(c.sampleCourses, 0)}개의 ${numText(c.share * 100, 0)}% → ${c.text}`,
        c.ok ? '' : c.text);
    }
  });
  return lines;
};

/** 검산 요약 — { total, ok } (접힌 풀이 칸 머리 글자) */
export const courseCheckSummary = (table) => {
  const checks = (table?.rows || []).filter(r => r.active && r.check);
  return { total: checks.length, ok: checks.filter(r => r.check.ok).length };
};

// ------------------------------------------------------------
// 5. 번수 바꿔보기 (설계안)
//  원사마다: 설계 무게 = 분석 무게 × (설계 D ÷ 분석 D) × (설계 루프장 ÷ 분석 루프장) × (분석 드래프트 ÷ 설계 드래프트)
//  비운 칸은 '그대로'(× 1). 대표님 예: 210g/yd 75D 75%(157.5g) → 150D = 315g · 25D 52.5g → 367.5g/yd · 25D 14.286%
// ------------------------------------------------------------
const libYarnOf = (yarnLibrary, id) => (str(id) ? (yarnLibrary || []).find(y => str(y.id) === str(id).split('::')[0]) || null : null);

/** 직접 적은 원사 이름 (원사 라이브러리에서 골랐으면 '') */
export const planTypedName = (planRow) => (str(planRow?.yarnId) ? '' : str(planRow?.yarnName));

// 원사 이름에서 단위 짐작 — 이름에 적힌 단위('1/60Nm') → 섬유(MERINO → Nm · COTTON → Ne · NYLON · SPAN → D)
const unitOfYarnName = (name) => {
  const direct = parseYarnCount(name, '');
  if (direct.ok) return direct.unit;
  const first = guessFibersFromYarnName(name)[0];
  return first ? unitOfYarnCategory(first.name) : '';
};

/**
 * 설계 번수에 단위를 안 썼을 때 따라오는 단위 + 어디서 왔는지
 *  고른 단위 → 고른 원사(분류 · 이름) → 직접 적은 이름(단위 · 섬유) → 분석 번수 단위
 *  (2026-12-20 디버깅 — 예전엔 고른 단위 → 분석 번수 단위뿐이라 분석 나일론 70D에 소모 원사를 고르고 '1/60'을 쓰면 60D로 읽었음)
 *  반환 { unit, tag } — tag: 단위 칸 빈 글자 '(원사)' · '(이름)' · '(분석)' ('' = 단위를 직접 고름)
 */
export const planUnitSource = (planRow, analysisRow, libYarn = null) => {
  const picked = str(planRow?.countUnit);
  if (picked) return { unit: picked, tag: '' };
  if (libYarn) {
    const u = unitOfYarnCategory(libYarn.category) || unitOfYarnName(libYarn.name);
    if (u) return { unit: u, tag: '원사' };
  }
  const typed = planTypedName(planRow);
  if (typed) {
    const u = unitOfYarnName(typed);
    if (u) return { unit: u, tag: '이름' };
  }
  const a = str(analysisRow?.countUnit) || rowCountOf(analysisRow).unit || '';
  return { unit: a, tag: a ? '분석' : '' };
};
/** 설계 번수에 단위를 안 썼을 때 따라오는 단위 (planUnitSource 의 unit) */
export const planInheritUnit = (planRow, analysisRow, libYarn = null) => planUnitSource(planRow, analysisRow, libYarn).unit;

//  직접 적은 원사 → 혼용률용 가짜 원사 (이름에서 섬유를 읽을 수 있을 때만 — 못 읽으면 분석 사종으로)
const typedYarnOf = (name) => {
  const fibers = guessFibersFromYarnName(name);
  return fibers.length ? { id: '', name, fibers } : null;
};

/** 설계안 줄의 설계 번수 — 직접 쓴 번수가 먼저, 없으면 고른 원사 이름 → 직접 적은 원사 이름에서 (단위가 없으면 planUnitSource) */
export const planRowCount = (planRow, analysisRow, libYarn) => {
  const unit = planInheritUnit(planRow, analysisRow, libYarn);
  if (str(planRow?.count)) return parseYarnCount(planRow.count, unit);
  if (libYarn) return yarnCountOfLibraryYarn(libYarn, unit);
  const typed = planTypedName(planRow);
  if (typed) {
    const c = yarnCountOfTypedName(typed, unit); // 'CASHMERE 2/60' · 'NYLON 40' — 단위가 없으면 위 순서로
    return c.ok ? c : { ok: false, error: '적은 이름에서 번수를 못 읽었어요 — 설계 번수 칸에 써 주세요', soft: true };
  }
  return null;
};

// 이름에서 읽은 번수 짧은 글자 — '2/60Ne' · '60Nm' · '75D' (설계 번수 칸 하늘색 '= 2/60Ne')
const countShortText = (c) => `${c.ply > 1 ? `${fmt(c.ply, 0)}/` : ''}${fmt(c.count, 1)}${c.unit}`;

/**
 * 설계 번수 칸 모양 (표 · 설계서 옆 칸 같은 값 — 2026-12-20 리팩토링, 예전엔 화면 부품 안에서 따로)
 *  countAuto: 칸이 비어 이름에서 읽은 번수를 쓰는지 (자동 계산 칸 — 하늘색) · countAutoText: '2/60Ne'
 *  unitLabel: 단위 칸이 비었을 때 글자 — 적은 번수의 단위 'Ne' · 'Nm (원사)' · 'Ne (분석)' · 이름에서 읽었으면 'Nm (이름)'
 */
const planCountView = (planRow, newCount, unitSrc, hasYarn) => {
  const typedCount = str(planRow?.count);
  const countAuto = !typedCount && !!newCount?.ok && hasYarn;
  const unitLabel = typedCount ? unitAutoLabel(typedCount, unitSrc.unit, unitSrc.tag)
    : countAuto ? `${newCount.unit} (${newCount.source === 'unit' ? '이름' : unitSrc.tag || '분석'})`
      : unitAutoLabel('', unitSrc.unit, unitSrc.tag);
  return { countAuto, countAutoText: countAuto ? countShortText(newCount) : '', unitLabel };
};

/**
 * 설계안 계산
 *  반환 { rows: [{ key, type, oldDenier, newDenier, newCount, lib, factor, countFactor, loopFactor, draftFactor,
 *                  oldGyd, newGyd, oldPct, newPct, changed, spandex, error,
 *                  inheritUnit · inheritTag(단위가 따라온 곳) · countAuto · countAutoText · unitLabel(설계 번수 칸 모양) }],
 *        oldTotal, newTotal, oldGsm, newGsm, oldComposition, newComposition, ready, warnings }
 *  원단 중량(g/yd)을 모르면 비율만 (무게 칸은 빈 값)
 */
export const planResult = (analysis, plan, yarnLibrary = []) => {
  const table = yarnTable(analysis);
  const active = table.rows.filter(r => r.active && r.pct != null);
  const warnings = [];
  const rows = active.map(r => {
    const p = plan?.rows?.[r.key] || {};
    const lib = libYarnOf(yarnLibrary, p.yarnId);
    const typedName = planTypedName(p);
    const typedYarn = typedName ? typedYarnOf(typedName) : null;
    const newCount = planRowCount(p, r.row, lib);
    const unitSrc = planUnitSource(p, r.row, lib);
    let error = '';
    let countFactor = 1;
    if (newCount && !newCount.ok) error = newCount.error || '설계 번수를 못 읽었어요';
    else if (newCount?.ok) {
      if (r.denier) countFactor = newCount.denier / r.denier;
      else error = '분석 번수를 먼저 적어 주세요';
    }
    const oldLoop = r.loop; const newLoop = posOf(p.loopCm); // 분석 루프장 = 원사 표 루프장 (적은 값 → 실 풀어 잰 값)
    const loopFactor = oldLoop && newLoop ? newLoop / oldLoop : 1;
    if (newLoop && !oldLoop) error = error || '분석 루프장이 없어 루프장은 계산에 안 넣었어요 (원사 표에서 실을 풀어 재거나 루프장을 적어 주세요)';
    // 분석 드래프트: 적은 값 → 비우면 원사 표에서 추정한 값 (같이 짠 실 ÷ 스판 한 가닥 — 2026-12-20 2차)
    const dFrom = posOf(p.draftFrom) || r.draftEst || null; const dTo = posOf(p.draftTo);
    const draftFactor = dFrom && dTo ? dFrom / dTo : 1;
    const factor = countFactor * loopFactor * draftFactor;
    const basis = r.gyd != null ? r.gyd : r.pct; // 중량을 모르면 비율로
    const oldLabel = rowCountLabel(r.row);
    return {
      key: r.key, type: str(r.row.type) || str(lib?.name), color: str(r.row.color),
      oldCountText: str(r.row.count), oldCountLabel: oldLabel.text, oldUnit: oldLabel.unit,
      oldDenier: r.denier, newDenier: newCount?.ok ? newCount.denier : r.denier,
      newCount, lib, typedName, newName: str(lib?.name) || typedName, inheritUnit: unitSrc.unit, inheritTag: unitSrc.tag,
      ...planCountView(p, newCount, unitSrc, !!(lib || typedName)),
      factor, countFactor, loopFactor, draftFactor,
      oldLoop, newLoop: loopFactor !== 1 ? newLoop : null, draftFrom: draftFactor !== 1 ? dFrom : null, draftTo: draftFactor !== 1 ? dTo : null,
      draftEst: r.draftEst, // 원사 표에서 추정한 분석 드래프트 (스판 — 설계안 '분석' 칸 회색 글자)
      basis, newBasis: basis * factor, oldGyd: r.gyd, oldPct: r.pct,
      changed: Math.abs(factor - 1) > 1e-9, spandex: isSpandexRow(r.row, lib || typedYarn), error,
      fiberYarn: lib || typedYarn, // 혼용률에 쓰는 원사 (고른 원사 · 직접 적은 이름에서 섬유를 읽었을 때)
    };
  });
  const oldSum = rows.reduce((s, r) => s + r.basis, 0);
  const newSum = rows.reduce((s, r) => s + r.newBasis, 0);
  rows.forEach(r => {
    r.newPct = newSum > 0 ? r.newBasis / newSum * 100 : null;
    r.newGyd = table.totalGyd ? r.newBasis : null;
  });
  const scale = oldSum > 0 ? newSum / oldSum : 1;
  const oldTotal = table.totalGyd || null;
  const newTotal = oldTotal ? oldTotal * scale : null;
  if (!oldTotal && rows.length) warnings.push('원단 중량(g/yd)이 없어 비율만 보여요 — 중량을 적으면 g/yd도 나와요');
  const comp = analysisComposition(analysis, table);
  return {
    rows, oldTotal, newTotal, scale,
    oldGsm: table.gsm || null, newGsm: table.gsm ? table.gsm * scale : null,
    oldComposition: comp.text,
    newComposition: compositionLabel(rows.map(r => ({ type: r.type, pct: r.newPct, libYarn: r.fiberYarn }))),
    ready: rows.length > 0, warnings: [...table.warnings, ...warnings],
  };
};

/** 이 설계안이 분석표와 달라진 게 있는지 — 번수 · 루프장 · 드래프트(무게) 또는 고른 · 직접 적은 원사(혼용률) */
export const planHasChange = (res) => !!res?.rows.some(r => r.changed || r.lib || r.typedName);

/** 인쇄할 설계안 — 바뀐 것만 [{ plan, res }] (인쇄 종이 · [인쇄 ▾ 설계안도 같이] 메뉴가 같이 씀) */
export const printablePlans = (analysis, yarnLibrary = []) => {
  const a = normalizeAnalysis(analysis);
  return a.plans.map(plan => ({ plan, res: planResult(a, plan, yarnLibrary) })).filter(x => planHasChange(x.res));
};

/** 설계안 줄 — 인쇄에 찍을 '바뀐 것' 글자 ('2/48Nm → 1/60Nm' · '2/48Nm → MERINO 1/60NM' · 루프장 30.5 → 32 · 드래프트 3 → 3.5) */
export const planRowChangeText = (r, planRow) => {
  const parts = [];
  const countText = str(planRow?.count) ? countLabelOf(planRow.count, r.inheritUnit).text : '';
  const name = str(r.newName);
  // 원사 이름에 번수가 들어 있으면 이름만 (MERINO 1/60NM), 번수를 따로 적었으면 '이름 · 번수'
  const newText = name && countText ? `${name} · ${countText}` : name || countText;
  if (newText && (r.countFactor !== 1 || r.lib || r.typedName)) parts.push(`${r.oldCountLabel || '—'} → ${newText}`);
  if (r.newLoop) parts.push(`루프장 ${r.oldLoop ? fmt(r.oldLoop, 2) : '—'} → ${fmt(r.newLoop, 2)}`);
  if (r.draftFrom && r.draftTo) parts.push(`드래프트 ${fmt(r.draftFrom, 2)} → ${fmt(r.draftTo, 2)}`);
  return parts.join(' · ');
};

/**
 * 목표 중량으로 번수 찾기 — 다른 원사는 설계안 그대로 두고, 이 원사(key)만 바꿔서 합계 targetGyd 를 맞추려면 몇 D?
 *  반환 { ok, denier, triple, text(unit), neededGyd } | { ok:false, error }
 */
export const solveTargetCount = (analysis, plan, key, targetGyd, yarnLibrary = []) => {
  const target = posOf(targetGyd);
  if (!target) return { ok: false, error: '목표 g/yd를 적어 주세요' };
  const res = planResult(analysis, plan, yarnLibrary);
  if (!res.oldTotal) return { ok: false, error: '원단 중량(g/yd)을 먼저 적어 주세요' };
  const row = res.rows.find(r => r.key === key);
  if (!row) return { ok: false, error: '바꿀 원사를 골라 주세요' };
  if (!row.oldDenier) return { ok: false, error: `${key} 원사의 분석 번수를 먼저 적어 주세요` };
  if (!(row.oldGyd > 0)) return { ok: false, error: `${key} 원사는 사비률이 0%라 번수로 맞출 수 없어요 — 사중량(또는 사비률)을 먼저 적어 주세요` };
  const others = res.rows.filter(r => r.key !== key).reduce((s, r) => s + (r.newGyd || 0), 0);
  const needed = target - others;
  if (!(needed > 0)) return { ok: false, error: `다른 원사만으로 ${round(others, 1)}g/yd라 ${round(target, 1)}g/yd로 못 맞춰요` };
  const denier = row.oldDenier * (needed / row.oldGyd) / (row.loopFactor * row.draftFactor);
  return {
    ok: true, key, denier, neededGyd: needed, triple: countTriple(denier),
    text: (unit) => countTextOf(denier, unit),
  };
};

// ------------------------------------------------------------
// 6. 설계서 칸 채우기 — 새 설계서의 빈 칸만 (기계 칸은 안 채움 — 설계서 기계는 우리 편직처 '기계 현황에서 고르기')
//  반환 [{ key, label, value, apply(sheet) → sheet }] — 창에서 고른 것만 apply
// ------------------------------------------------------------
const emptyVal = (v) => v === '' || v == null || (typeof v === 'number' && !(v > 0));

// 1자리 소수 비율로 — 합이 정확히 100.0 (나머지가 큰 것부터 0.1씩)
const tenthPercents = (values) => {
  const total = values.reduce((s, v) => s + v, 0);
  if (!(total > 0)) return values.map(() => 0);
  const raw = values.map(v => v / total * 1000);
  const floors = raw.map(Math.floor);
  let left = 1000 - floors.reduce((s, v) => s + v, 0);
  raw.map((v, i) => ({ i, rest: v - floors[i] })).sort((x, y) => y.rest - x.rest).forEach(({ i }) => { if (left > 0) { floors[i] += 1; left -= 1; } });
  return floors.map(v => v / 10);
};

export const sheetFillItems = (sheet, analysis, plan, yarnLibrary = []) => {
  if (!sheet || !analysis) return [];
  const a = normalizeAnalysis(analysis);
  const items = [];
  const res = plan ? planResult(a, plan, yarnLibrary) : null;
  const planChanged = !!res?.rows.some(r => r.changed);
  const gsm = (planChanged && res?.newGsm) || yarnTable(a).gsm;
  const add = (key, label, value, current, apply) => {
    if (value == null || str(value) === '' || !emptyVal(current)) return;
    items.push({ key, label, value: String(value), apply });
  };
  const sec = (s, name, field, value) => ({ ...s, [name]: { ...(s[name] || {}), [field]: value } });
  add('gsm', `GSM${planChanged ? ` (${plan.name || '설계안'})` : ''}`, gsm ? Math.round(gsm) : null, sheet.costInput?.gsm,
    (s) => sec(s, 'costInput', 'gsm', String(Math.round(gsm))));
  add('widthFull', '외폭 (")', posOf(a.fabric.widthInch), sheet.costInput?.widthFull,
    (s) => sec(s, 'costInput', 'widthFull', str(a.fabric.widthInch)));
  add('course', '가공 후 코스 (/인치)', posOf(a.fabric.course), sheet.finishing?.coursesPerInch,
    (s) => sec(s, 'finishing', 'coursesPerInch', str(a.fabric.course)));
  add('wale', '가공 후 웨일 (/인치)', posOf(a.fabric.wale), sheet.finishing?.walesPerInch,
    (s) => sec(s, 'finishing', 'walesPerInch', str(a.fabric.wale)));
  add('structure', '조직', str(a.fabric.structure), sheet.knitting?.structure,
    (s) => sec(s, 'knitting', 'structure', str(a.fabric.structure)));
  // 원사 배합 — 설계서 원사 칸이 비었고, 설계안 원사를 모두 원사 라이브러리에서 골랐을 때만
  const sheetYarnsEmpty = !(sheet.yarns || []).some(y => str(y?.yarnId));
  const planRows = res?.rows || [];
  if (sheetYarnsEmpty && planRows.length && planRows.every(r => r.lib && r.newPct > 0)) {
    const ratios = tenthPercents(planRows.map(r => r.newPct));
    const slots = planRows.map((r, i) => ({ yarnId: str(r.lib.id), ratio: ratios[i] }));
    items.push({
      key: 'yarns', label: '원사 배합',
      value: planRows.map((r, i) => `${r.lib.name} ${ratios[i]}%`).join(' · '),
      apply: (s) => ({ ...s, yarns: [...slots, ...Array.from({ length: Math.max(0, 4 - slots.length) }, () => ({ yarnId: '', ratio: 0 }))] }),
    });
  }
  return items;
};

/** 원사 배합을 못 채우는 이유 (창 안내) — 채울 수 있으면 '' */
export const sheetYarnFillNote = (sheet, analysis, plan, yarnLibrary = []) => {
  if ((sheet?.yarns || []).some(y => str(y?.yarnId))) return '설계서에 원사가 이미 있어서 원사 배합은 안 바꿔요';
  if (!plan) return '원사 배합은 설계안에서 원사 라이브러리 원사를 고르면 넣을 수 있어요';
  const res = planResult(normalizeAnalysis(analysis), plan, yarnLibrary);
  const typed = res.rows.filter(r => !r.lib && r.typedName).map(r => r.key);
  const missing = res.rows.filter(r => !r.lib && !r.typedName).map(r => r.key);
  if (!typed.length && !missing.length) return '';
  return [
    '원사 배합은 설계안 원사를 모두 원사 라이브러리에서 고르면 넣어요',
    typed.length ? `직접 적은 원사: ${typed.join(' · ')} — 원가 계산에 원사 라이브러리 원사가 있어야 해요` : '',
    missing.length ? `안 고른 원사: ${missing.join(' · ')}` : '',
  ].filter(Boolean).join(' · ');
};

// ------------------------------------------------------------
// 7. 목록 — 의뢰 · 설계서별 · 찾기 · 정렬 · 요약
// ------------------------------------------------------------
/** 이 개발 의뢰의 분석표 (최근 분석일부터) */
export const analysesOfDev = (analyses, devId) => (devId
  ? sortAnalyses((analyses || []).filter(a => str(a.devRequestId) === str(devId)))
  : []);

/** 개발 의뢰마다 분석표 수 Map(의뢰 id → 수) — 개발/설계 현황 줄마다 다시 세지 않게 한 번에 (2026-12-20 리팩토링) */
export const analysisCountByDev = (analyses) => {
  const m = new Map();
  (analyses || []).forEach(a => { const k = str(a?.devRequestId); if (k) m.set(k, (m.get(k) || 0) + 1); });
  return m;
};

/** 설계서 옆 칸에 먼저 보일 분석표 — 설계서가 가리키는 개발 의뢰의 분석표 */
export const analysesForSheet = (analyses, sheet) => analysesOfDev(analyses, sheet?.devRequestId);

/** 최근 분석일 → 번호 큰 것 먼저 */
export const sortAnalyses = (list) => [...(list || [])].sort((a, b) =>
  str(b.analysisDate).localeCompare(str(a.analysisDate)) || str(b.analysisNo).localeCompare(str(a.analysisNo)));

/** 원사 한 줄 요약 — 'A NYLON 70D 75% · B PU 20D 25%' */
export const yarnSummary = (analysis) => yarnTable(normalizeAnalysis(analysis)).rows
  .filter(r => r.active)
  .map(r => [r.key, str(r.row.type), str(r.row.count), r.pct != null ? `${round(r.pct, 1)}%` : ''].filter(Boolean).join(' '))
  .join(' · ');

/** 찾기 글자 — 번호 · 개발번호 · Art No. · 바이어 · 혼용률 · 사종 · 번수 · 메모 */
export const analysisSearchText = (a) => {
  const n = normalizeAnalysis(a);
  return [
    n.analysisNo, n.devOrderNo, n.artNo, n.buyerName, n.sampleNote, n.analyst, n.notes, sourceLabel(n.source),
    n.fabric.composition, n.fabric.structure, n.fabric.knitFactory, n.fabric.machineType,
    ...n.yarns.flatMap(r => [r.type, r.color, r.count, r.twist, r.memo]),
    ...n.plans.flatMap(p => [p.name, p.memo, ...Object.values(p.rows || {}).map(r => r.count)]),
  ].map(str).filter(Boolean).join(' ').toUpperCase();
};
export const filterAnalyses = (list, term) => {
  const words = str(term).toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list || [];
  return (list || []).filter(a => { const t = analysisSearchText(a); return words.every(w => t.includes(w)); });
};

/** 분석표 칩 · 목록에 쓸 한 줄 — '20261220-001 · 210g/yd · 75%NYLON 25%PU' */
export const analysisHeadline = (a) => {
  const n = normalizeAnalysis(a);
  const t = yarnTable(n);
  const gyd = posOf(n.fabric.weightGyd);
  const weight = gyd ? `${round(gyd, 1)}g/yd` : t.gsm ? `${Math.round(t.gsm)}GSM` : '';
  return [n.analysisNo || '저장 전', weight, analysisComposition(n, t).text].filter(Boolean).join(' · ');
};

/** 숫자 보기 — 빈 값은 '' (화면 · 인쇄 공용) */
export const fmt = (n, d = 1) => (n == null || !Number.isFinite(n) ? '' : String(round(n, d)));
