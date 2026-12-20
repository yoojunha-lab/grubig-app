import { todayLocalISO } from './helpers';
import { parseYarnCount, yarnCountOfLibraryYarn, measuredDenier, countTriple, countTextOf } from './yarnCount';
import { normalizeFibers, fibersError, fiberKey, isSpandexFiber, spandexKindOfYarn, guessFibersFromYarnName } from './fiberContent';

// ============================================================
// 개발 ▾ 분석표 — 바이어 스와치 · 참고 스와치 분석 (대표님 요청 2026-12-20 — docs/dev-flow.md '분석표' 절)
//  양식 = 대표님 엑셀 분석표.xls (XSEY분석표 → 'GRUBIG 분석표'): 머리(분석일 · O/No. · Art No. · BUYER · Wale · Course ·
//  혼용률 · 샘플 총 길이 · 샘플 원단 폭 · 중량 · 편직처 · 루프장 · 폭 · 기종 · 침수) + 원사 표(사번 · 사종 · 색상 · 번수 · 연수 ·
//  사중량 · 사비률 · 비고(루프장)) + 특기사항 + 아래 계산 칸(시료 가로 · 세로 · 무게 → g/yd · GSM / 원사 길이 · 무게 → 번수 · Denier)
//  엑셀과 다르게 고친 것: 사중량 합계가 A · B만 더하던 것 → 모든 줄 · 'SAMPLE 폭 56' 칸 → 위 '폭' 칸 하나
//  + 번수 바꿔보기(설계안 — 안 1 · 2 · 3) · 목표 중량으로 번수 찾기 · 설계서 칸 채우기
//  개발 의뢰(F-26D…)에 붙음 (devRequestId — 대표님 2026-12-20 '디벨롭먼트에 귀속') · 의뢰 없이 참고 스와치로만 둘 수도
//  계산은 모두 여기 (순수 함수) — 번수 읽기 · 바꾸기는 utils/yarnCount
// ============================================================

export const ANALYSIS_COLLECTION = 'swatchAnalyses';
export const ANALYSIS_SCHEMA = 1;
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
const YARN_ROW_KEYS = ['type', 'color', 'count', 'countUnit', 'twist', 'weightG', 'ratio', 'loopCm', 'memo', 'measureLengthCm', 'measureWeightG'];
const PLAN_ROW_KEYS = ['yarnId', 'count', 'countUnit', 'loopCm', 'draftFrom', 'draftTo'];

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
  sample: { lengthCm: '', widthCm: '', weightG: '' },
  loop: { totalLengthCm: '', sampleWidthCm: '' },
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
  const yarns = YARN_KEYS.slice(0, Math.max(BASE_YARN_ROWS, Math.min(YARN_KEYS.length, yarnsIn.length)))
    .map((key, i) => ({ ...makeBlankYarnRow(key), ...Object.fromEntries(YARN_ROW_KEYS.map(k => [k, cleanText(yarnsIn[i]?.[k])])), key }));
  return {
    ...base,
    ...raw,
    analysisDate: isYmd(raw.analysisDate) ? raw.analysisDate : base.analysisDate,
    source: ANALYSIS_SOURCES.some(s => s.key === raw.source) ? raw.source : 'buyer',
    fabric: { ...base.fabric, ...Object.fromEntries(FABRIC_KEYS.map(k => [k, cleanText(raw.fabric?.[k])])) },
    sample: { lengthCm: cleanText(raw.sample?.lengthCm), widthCm: cleanText(raw.sample?.widthCm), weightG: cleanText(raw.sample?.weightG) },
    loop: { totalLengthCm: cleanText(raw.loop?.totalLengthCm), sampleWidthCm: cleanText(raw.loop?.sampleWidthCm) },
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
 * 루프장 (51코 기준) — 엑셀: (샘플 총 길이 ÷ ((Wale/1" ÷ 2.54) × 샘플 원단 폭)) × 51
 *  = 풀어낸 한 코스 실 길이 ÷ 그 폭 안의 코 수 × 51 (cm)
 */
export const loopLengthCalc = (totalLengthCm, sampleWidthCm, walePerInch) => {
  const t = posOf(totalLengthCm); const w = posOf(sampleWidthCm); const wale = posOf(walePerInch);
  if (!t || !w || !wale) return null;
  return t / ((wale / INCH_CM) * w) * LOOP_STITCHES;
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

/**
 * 원사 표 계산
 *  사비률: 사중량(g)을 하나라도 적었으면 사중량으로(엑셀과 같음 — 모든 줄 합으로), 아니면 직접 쓴 사비률
 *  반환 { rows: [{ key, row, active, count, denier, weightG, pct, gyd, measured }], mode: 'weight'|'ratio'|'none',
 *        weightTotal, pctTotal, totalGyd, gsm, warnings: [글자] }
 */
export const yarnTable = (analysis) => {
  const a = analysis || {};
  // 중량은 g/yd가 먼저 — 비어 있으면 GSM × 폭으로 (GSM만 잰 스와치도 g/yd · 원사 무게가 나오게)
  const totalGyd = posOf(a.fabric?.weightGyd) || gydFromGsm(a.fabric?.gsm, a.fabric?.widthInch);
  const gsm = posOf(a.fabric?.gsm) || gsmFromGyd(totalGyd, a.fabric?.widthInch);
  const base = (a.yarns || []).map(row => {
    const count = rowCountOf(row);
    const md = measuredDenier(row.measureLengthCm, row.measureWeightG);
    return {
      key: row.key, row, active: rowHasValue(row),
      count, denier: count.ok ? count.denier : null,
      weightG: posOf(row.weightG), ratioIn: posOf(row.ratio),
      measured: md ? { denier: md, triple: countTriple(md) } : null,
    };
  });
  const active = base.filter(r => r.active);
  const weightTotal = active.reduce((s, r) => s + (r.weightG || 0), 0);
  const mode = weightTotal > 0 ? 'weight' : active.some(r => r.ratioIn) ? 'ratio' : 'none';
  const rows = base.map(r => {
    const pct = !r.active ? null
      : mode === 'weight' ? (r.weightG || 0) / weightTotal * 100
        : mode === 'ratio' ? (r.ratioIn || 0) : null;
    return { ...r, pct, gyd: pct != null && totalGyd ? totalGyd * pct / 100 : null };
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
  return { rows, mode, weightTotal, pctTotal, totalGyd, gsm, warnings };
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
// 5. 번수 바꿔보기 (설계안)
//  원사마다: 설계 무게 = 분석 무게 × (설계 D ÷ 분석 D) × (설계 루프장 ÷ 분석 루프장) × (분석 드래프트 ÷ 설계 드래프트)
//  비운 칸은 '그대로'(× 1). 대표님 예: 210g/yd 75D 75%(157.5g) → 150D = 315g · 25D 52.5g → 367.5g/yd · 25D 14.286%
// ------------------------------------------------------------
const libYarnOf = (yarnLibrary, id) => (str(id) ? (yarnLibrary || []).find(y => str(y.id) === str(id).split('::')[0]) || null : null);

/** 설계안 줄의 설계 번수 — 직접 쓴 번수가 먼저, 없으면 고른 원사 이름에서 */
export const planRowCount = (planRow, analysisRow, libYarn) => {
  if (str(planRow?.count)) return parseYarnCount(planRow.count, planRow.countUnit || analysisRow?.countUnit || rowCountOf(analysisRow).unit || '');
  if (libYarn) return yarnCountOfLibraryYarn(libYarn);
  return null;
};

/**
 * 설계안 계산
 *  반환 { rows: [{ key, type, oldDenier, newDenier, newCount, lib, factor, countFactor, loopFactor, draftFactor,
 *                  oldGyd, newGyd, oldPct, newPct, changed, spandex, error }],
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
    const newCount = planRowCount(p, r.row, lib);
    let error = '';
    let countFactor = 1;
    if (newCount && !newCount.ok) error = newCount.error || '설계 번수를 못 읽었어요';
    else if (newCount?.ok) {
      if (r.denier) countFactor = newCount.denier / r.denier;
      else error = '분석 번수를 먼저 적어 주세요';
    }
    const oldLoop = posOf(r.row.loopCm); const newLoop = posOf(p.loopCm);
    const loopFactor = oldLoop && newLoop ? newLoop / oldLoop : 1;
    if (newLoop && !oldLoop) error = error || '분석 루프장이 없어 루프장은 계산에 안 넣었어요';
    const dFrom = posOf(p.draftFrom); const dTo = posOf(p.draftTo);
    const draftFactor = dFrom && dTo ? dFrom / dTo : 1;
    const factor = countFactor * loopFactor * draftFactor;
    const basis = r.gyd != null ? r.gyd : r.pct; // 중량을 모르면 비율로
    return {
      key: r.key, type: str(r.row.type) || str(lib?.name), color: str(r.row.color),
      oldCountText: str(r.row.count), oldDenier: r.denier, newDenier: newCount?.ok ? newCount.denier : r.denier,
      newCount, lib, factor, countFactor, loopFactor, draftFactor,
      oldLoop, newLoop: loopFactor !== 1 ? newLoop : null, draftFrom: draftFactor !== 1 ? dFrom : null, draftTo: draftFactor !== 1 ? dTo : null,
      basis, newBasis: basis * factor, oldGyd: r.gyd, oldPct: r.pct,
      changed: Math.abs(factor - 1) > 1e-9, spandex: isSpandexRow(r.row, lib), error,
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
    newComposition: compositionLabel(rows.map(r => ({ type: r.type, pct: r.newPct, libYarn: r.lib }))),
    ready: rows.length > 0, warnings: [...table.warnings, ...warnings],
  };
};

/** 이 설계안이 분석표와 달라진 게 있는지 — 번수 · 루프장 · 드래프트(무게) 또는 원사 라이브러리 원사(혼용률) */
export const planHasChange = (res) => !!res?.rows.some(r => r.changed || r.lib);

/** 인쇄할 설계안 — 바뀐 것만 [{ plan, res }] (인쇄 종이 · [인쇄 ▾ 설계안도 같이] 메뉴가 같이 씀) */
export const printablePlans = (analysis, yarnLibrary = []) => {
  const a = normalizeAnalysis(analysis);
  return a.plans.map(plan => ({ plan, res: planResult(a, plan, yarnLibrary) })).filter(x => planHasChange(x.res));
};

/** 설계안 줄 — 인쇄에 찍을 '바뀐 것' 글자 ('75D → 150D' · 루프장 30.5 → 32 · 드래프트 3 → 3.5) */
export const planRowChangeText = (r, planRow) => {
  const parts = [];
  const newText = str(planRow?.count) || (r.lib ? str(r.lib.name) : '');
  if (newText && (r.countFactor !== 1 || r.lib)) parts.push(`${r.oldCountText || '—'} → ${newText}`);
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
  const missing = res.rows.filter(r => !r.lib).map(r => r.key);
  return missing.length ? `원사 배합은 설계안 원사를 모두 원사 라이브러리에서 고르면 넣어요 (안 고른 원사: ${missing.join(' · ')})` : '';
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
