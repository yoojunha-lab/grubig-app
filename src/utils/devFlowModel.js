// ============================================================
// 개발 흐름 (개발 의뢰 → 설계서 → 생산 현황 샘플 → 아이템화 / Drop) — 화면과 무관한 순수 함수
//  개발 고도화 (대표님 요청 2026-11-24 '개발 고도화 좀 시켜줘' → 1·2단계)
//   · 샘플 진행 줄: EZ-TEX 를 등록해 생산 현황으로 간 건도 개발/설계 현황에 계속 보이게 (생산 상황 · 납기 · D-day)
//   · 바이어 회신 대기 N일 ('대기 중'인 의뢰 — 2026-11-29부터 원가 견적 없이 '대기 중'에 들어간 날부터)
//   · 개발 통계: 의뢰 → 아이템화 걸린 날 · 아이템화/Drop 비율 · Drop 사유별 · 바이어별
// ============================================================
import { COLOR_STAGES } from '../constants/production';
import { DEV_DROP_REASONS } from '../constants/common';
import { getOrderProgressStage, isDropClosed } from './orderModel';
import { formatMonthDay } from './helpers';

const str = (v) => String(v ?? '').trim();

// 날짜(YYYY-MM-DD 또는 ISO) → 그날 0시 (못 읽으면 null)
const toDay = (v) => {
  if (!v) return null;
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

/** from → to 사이 날 수 (둘 중 하나라도 못 읽으면 null) */
export const daysBetween = (from, to = new Date()) => {
  const a = toDay(from);
  const b = toDay(to);
  return a && b ? Math.round((b - a) / 864e5) : null;
};

// ── 생산 현황 샘플 오더의 지금 상황 ──
//  Drop 으로 닫힘 / 완료했지만 설계서가 아직 = 아이템화 대기 / 보류 / 그 밖엔 가장 덜 진행된 컬러 단계 (편직중·염색중 …)
//  반환 { key, label, cls } (오더가 없으면 null) — 개발/설계 현황 '샘플 진행' 표 · 보관함 '샘플 진행' 카드가 같이 씀
export const productionStateOf = (order, sheet) => {
  if (!order) return null;
  if (isDropClosed(order)) return { key: 'drop', label: 'Drop', cls: 'bg-rose-50 text-rose-600 border-rose-200' };
  if (order.status === 'completed' && sheet?.stage !== 'articled') {
    return { key: 'awaiting', label: '완료 · 아이템화 대기', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  }
  if (order.status === 'completed') return { key: 'completed', label: '완료', cls: 'bg-slate-100 text-slate-600 border-slate-300' };
  if (order.status === 'on_hold') return { key: 'on_hold', label: '보류', cls: 'bg-white text-slate-500 border-slate-300 border-dashed' };
  const key = getOrderProgressStage(order);
  if (key === 'issue') return { key, label: '문제 있음', cls: 'bg-rose-100 text-rose-700 border-rose-300' };
  const stage = COLOR_STAGES[key];
  return stage ? { key, label: stage.label, cls: stage.cls } : null;
};

/** 샘플 진행 줄의 납기 — 생산 현황 오더 납기 → 설계서 납기 → 의뢰 샘플 납기 */
export const sampleRowDeadline = ({ order, sheet, dev }) =>
  str(order?.finalDueDate) || str(sheet?.deadline) || str(dev?.targetSpec?.sampleDeadline) || null;

/** 글자에서 첫 숫자 (예: '58"' → 58, '300g/m2' → 300, '58/60' → 58, 못 읽으면 null)
 *  디버깅 2026-11-24: 예전엔 숫자 아닌 글자를 다 지우고 읽어서 '300g/m2' → 3002, '58/60' → 5860 이 됐음 */
export const numOf = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** 메인/QC 디테일 시트 한 장 → 마지막 수축 TEST 기준 실측 { gsm, width, status, round } (설계서 '실측 vs 설계' 칸) */
export const qcActualOf = (d) => {
  const tests = d?.tests || [];
  const last = tests[tests.length - 1] || {};
  const first = tests[0] || {};
  return {
    gsm: numOf(last.finGsm) ?? numOf(first.finGsm) ?? numOf(d?.finGsm),
    width: numOf(last.finWidthFull) ?? numOf(first.finWidthFull) ?? numOf(d?.finWidthFull),
    // 생지 실측 (메인/QC 시트 '생지 등록' — 전폭 · 중량 G/YD) — 설계서 생지 목표와 비교 (2026-11-29)
    greigeWidth: numOf(d?.greigeWidthFull),
    greigeWeight: numOf(d?.greigeGsm),
    status: last.status || '',
    round: tests.length,
  };
};

/** 샘플 오더가 끝났는지 (완료 — 아이템화 대기 · Drop) → 납기 지연·임박으로 안 셈 */
export const isSampleOrderDone = (order) => order?.status === 'completed';

// ── 바이어 회신 대기 ──
//  의뢰가 '대기 중'(분석 완료 — 바이어 결정 대기)에 들어간 날부터 며칠째인지
//  반환 { days, since, tone } (대기 중이 아니면 null)
//  (2026-11-24 ~ 11-29 에는 원가 견적을 저장한 의뢰만, 원가 견적 저장일도 봤음 — 원가 견적을 없애면서 '대기 중' 들어간 날만)
export const replyWaitOf = (dev, today = new Date()) => {
  if (!dev || dev.status !== 'hold') return null;
  const since = dev.statusEnteredAt?.hold || dev.updatedAt || '';
  const days = daysBetween(since, today);
  if (days == null || days < 0) return null;
  const tone = days >= 14 ? 'red' : days >= 7 ? 'amber' : 'slate';
  return { days, since, tone };
};
export const REPLY_WAIT_CLS = {
  red: 'bg-red-50 text-red-700 border-red-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-300',
  slate: 'bg-slate-50 text-slate-500 border-slate-200',
};

// ── 개발 의뢰가 쓰는 설계서 (Drop 제외) ──
export const liveSheetOfDev = (dev, designSheets = []) => (designSheets || []).find(s => s && s.status !== 'dropped'
  && (s.devRequestId === dev.id || (dev.linkedDesignSheetId && s.id === dev.linkedDesignSheetId))) || null;

/** 의뢰 결과 — 'articled'(아이템화) · 'dropped' · 'open'(진행 중). 예전 의뢰(상태가 '개발 확정'에 남은 것)는 설계서 단계로 봄 */
export const devOutcomeOf = (dev, sheet) => {
  if (dev?.status === 'rejected') return 'dropped';
  if (dev?.status === 'articled' || sheet?.stage === 'articled') return 'articled';
  return 'open';
};

/** 의뢰 → 아이템화 날 — 의뢰 일자(없으면 등록 시각)부터 아이템화된 날까지 */
export const devLeadDays = (dev, sheet) => {
  const start = dev?.requestDate || dev?.createdAt;
  const end = dev?.articledInfo?.at || dev?.statusEnteredAt?.articled || sheet?.stageEnteredAt?.articled;
  const d = daysBetween(start, end);
  return d == null || d < 0 ? null : d;
};

const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/**
 * 개발 통계 (개발/설계 현황 '개발 통계' 칸)
 *  period: 'all' | 'year'(올해 의뢰) | '6m'(최근 6개월 의뢰) — 의뢰 일자 기준
 *  반환 {
 *    total, articled, dropped, open, articledPct, droppedPct,
 *    leadAvg, leadMedian, leadCount,          // 의뢰 → 아이템화 (끝난 의뢰만)
 *    drops: [{ key, label, cls, count, pct }], // Drop 사유별 (사유 없음 포함)
 *    buyers: [{ buyer, total, articled, dropped, open, leadAvg }], // 의뢰 많은 순
 *    selfArticled,                             // 같은 기간 아이템화된 자체개발 설계서
 *  }
 */
export const buildDevStats = ({ devRequests = [], designSheets = [], period = 'all', today = new Date() }) => {
  const now = toDay(today) || new Date();
  const from = period === 'year'
    ? new Date(now.getFullYear(), 0, 1)
    : period === '6m' ? new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()) : null;
  const inPeriod = (dateLike) => {
    if (!from) return true;
    const d = toDay(dateLike);
    return !!d && d >= from;
  };

  const devs = (devRequests || []).filter(d => d && inPeriod(d.requestDate || d.createdAt));
  const rows = devs.map(d => {
    const sheet = liveSheetOfDev(d, designSheets);
    const outcome = devOutcomeOf(d, sheet);
    return { dev: d, sheet, outcome, lead: outcome === 'articled' ? devLeadDays(d, sheet) : null };
  });
  const total = rows.length;
  const count = (k) => rows.filter(r => r.outcome === k).length;
  const articled = count('articled');
  const dropped = count('dropped');
  const open = total - articled - dropped;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  const leads = rows.map(r => r.lead).filter(n => n != null);

  // Drop 사유별 (사유 기능 전에 Drop된 의뢰 = 사유 없음)
  const droppedRows = rows.filter(r => r.outcome === 'dropped');
  const drops = [
    ...DEV_DROP_REASONS.map(r => ({ key: r.key, label: r.label, cls: r.cls, count: droppedRows.filter(x => x.dev.dropReason === r.key).length })),
    { key: 'none', label: '사유 없음', cls: 'bg-white text-slate-400 border-slate-200',
      count: droppedRows.filter(x => !DEV_DROP_REASONS.some(r => r.key === x.dev.dropReason)).length },
  ].filter(x => x.count > 0)
    .map(x => ({ ...x, pct: droppedRows.length ? Math.round((x.count / droppedRows.length) * 100) : 0 }))
    .sort((a, b) => b.count - a.count);

  // 바이어별
  const byBuyer = new Map();
  rows.forEach(r => {
    const buyer = str(r.dev.buyerName) || '(바이어 없음)';
    if (!byBuyer.has(buyer)) byBuyer.set(buyer, { buyer, total: 0, articled: 0, dropped: 0, open: 0, leads: [] });
    const b = byBuyer.get(buyer);
    b.total += 1;
    b[r.outcome] += 1;
    if (r.lead != null) b.leads.push(r.lead);
  });
  const buyers = [...byBuyer.values()]
    .map(({ leads: l, ...b }) => ({ ...b, leadAvg: avg(l) }))
    .sort((a, b) => b.total - a.total || a.buyer.localeCompare(b.buyer, 'ko'));

  // 자체개발 설계서 (의뢰 없이) — 같은 기간 아이템화된 것
  const selfArticled = (designSheets || []).filter(s => s && s.status !== 'dropped' && s.stage === 'articled'
    && !(devRequests || []).some(d => d.id === s.devRequestId)
    && inPeriod(s.stageEnteredAt?.articled || s.updatedAt)).length;

  return {
    total, articled, dropped, open,
    articledPct: pct(articled), droppedPct: pct(dropped),
    leadAvg: avg(leads), leadMedian: median(leads), leadCount: leads.length,
    drops, buyers, selfArticled,
  };
};

// ── 의뢰를 고칠 때 연결된 곳 (설계서 · 생산 현황 샘플 오더) 에 넘길 값 ──
//  before: 저장 전 의뢰 · after: 저장한 폼 값 · sheet: 그 의뢰의 설계서 · order: 그 설계서의 샘플 오더
//  반환 [{ target: 'sheet'|'order', field, label, from, to }] — 바뀌는 칸만 (값이 이미 같으면 뺌)
export const devChangePlan = ({ before, after, sheet, order }) => {
  if (!before || !after) return [];
  const plan = [];
  const oldDue = str(before.targetSpec?.sampleDeadline);
  const newDue = str(after.targetSpec?.sampleDeadline);
  //  샘플이 이미 끝났으면(완료 · Drop) 설계서 납기도 그대로 (디버깅 2026-11-24 — 예전엔 끝난 샘플의 설계서 납기만 바꾸자고 했음)
  if (newDue && newDue !== oldDue && !isSampleOrderDone(order)) {
    if (sheet && str(sheet.deadline) !== newDue) plan.push({ target: 'sheet', field: 'deadline', label: '설계서 납기', from: str(sheet.deadline), to: newDue });
    if (order && str(order.finalDueDate) !== newDue) {
      plan.push({ target: 'order', field: 'finalDueDate', label: `샘플 오더(${order.orderNumber || '-'}) 납기`, from: str(order.finalDueDate), to: newDue });
    }
  }
  const oldBuyer = str(before.buyerName);
  const newBuyer = str(after.buyerName);
  if (newBuyer && newBuyer !== oldBuyer && order && str(order.customer) !== newBuyer) {
    plan.push({ target: 'order', field: 'customer', label: `샘플 오더(${order.orderNumber || '-'}) 바이어`, from: str(order.customer), to: newBuyer });
  }
  return plan;
};

// ── 가설계서 → 정식 설계서 (개발 고도화 3단계 2026-11-24) ──
/** 이 가설계서로 만든 정식 설계서 (Drop 빼고) — 설계서 fromTemp.tempId 로 찾음 */
export const promotedSheetsOfTemp = (tempId, designSheets = []) => (tempId
  ? (designSheets || []).filter(s => s && s.status !== 'dropped' && String(s.fromTemp?.tempId || '') === String(tempId))
  : []);
/** 설계서를 가리키는 짧은 이름 — 'PW1050 · 코튼 스판 저지' */
export const sheetShortLabel = (s) => [s?.articleNo || s?.eztexOrderNo || s?.devOrderNo, s?.fabricName].map(v => String(v || '').trim()).filter(Boolean).join(' · ') || '이름 없는 설계서';

// ── 개발 의뢰 '아이템화 완료' ↔ '개발 확정' 바꾸는 값 (리팩토링 2026-11-24 — useDesignSheet 네 곳이 따로 만들던 것을 하나로) ──
/** 아이템화 완료로 — { status, linkedDesignSheetId, articledInfo, statusEnteredAt, updatedAt }
 *  linkAndConfirm 이 바로 앞에서 '개발 확정'으로 바꾸고 아직 목록에 안 들어온 경우에도 확정 날짜가 비지 않게 confirmed 도 채움 */
export const devArticledPatch = (dev, { sheet, fabric = null, at = new Date().toISOString() }) => ({
  status: 'articled',
  linkedDesignSheetId: sheet?.id || null,
  articledInfo: dev?.articledInfo && dev.articledInfo.sheetId === sheet?.id ? dev.articledInfo : {
    sheetId: sheet?.id || null,
    articleNo: String(fabric?.article || sheet?.articleNo || ''),
    fabricId: fabric?.id || sheet?.linkedFabricId || null,
    at: sheet?.stageEnteredAt?.articled || at,
    prevStatus: dev?.status || '',
  },
  statusEnteredAt: {
    ...(dev?.statusEnteredAt || {}),
    confirmed: dev?.statusEnteredAt?.confirmed || at,
    articled: at,
  },
  updatedAt: at,
});
/** '개발 확정'으로 되돌리기 (아이템화를 되돌림 · 설계서 연결 해제) — articledInfo 는 빼고 확정 날짜를 새로 */
export const devReopenDoc = (dev, { sheetId = null, at = new Date().toISOString() } = {}) => {
  const { articledInfo: _articledInfo, ...rest } = dev || {};
  return {
    ...rest,
    status: 'confirmed',
    linkedDesignSheetId: sheetId,
    statusEnteredAt: { ...(dev?.statusEnteredAt || {}), confirmed: at },
    updatedAt: at,
  };
};

// ── 개발 건 한 줄 (개발/설계 현황 표 · 샘플 진행 표 공용 — 리팩토링 2026-11-24) ──
//  row = { dev, sheet, linkedDev, ... }
export const rowOdNo = (row) => str(row?.dev?.devOrderNo || row?.sheet?.devOrderNo);
export const rowTitle = (row) => (row?.dev
  ? (row.dev.devItem || row.dev.targetSpec?.composition || '품목명 미입력')
  : (row?.sheet?.fabricName || '원단명 미입력'));
/** 의뢰 + 설계서 줄: 설계서 원단명을 둘째 줄에 (품목명과 같으면 한 번만) */
export const showSheetName = (row) => !!(row?.dev && row?.sheet) && str(row.sheet.fabricName) !== str(rowTitle(row));
/** 바이어 — 의뢰 바이어 / 설계서가 가리키는 의뢰(Drop 등) / 가설계서에 적은 바이어 */
export const rowBuyerName = (row) => row?.dev?.buyerName || row?.linkedDev?.buyerName || row?.sheet?.fromTemp?.buyerName || '';

// ── 단계별 칸 (대표님 요청 2026-11-28) ──
//  처음엔 단계 탭 → 같은 날 "한 페이지에서 각 단계를 나눠서 다 볼 수 있게" + EZ-TEX 단계는 설계서 작성에 합침 (대표님 결정)
//  개발/설계 현황 한 페이지에 칸이 차례로: 의뢰 접수 → 분석 중 → 대기 중 → 개발 확정 → 설계서 작성 (위 표) → 샘플 진행 (아래 표)
//  group: dev(의뢰 — 보라) · sheet(설계서 — 남색) · prod(생산 현황 — 노랑)
//  dueLabel: 그 칸 줄의 납기 칸이 보여 주는 날짜 (의뢰 접수 · 분석 중 = 분석 마감, 그 뒤 = 샘플 납기)
//  hint: 칸 머리 한 줄 — 이 단계에서 할 일 + 무엇을 누르면 다음 단계로 가는지
export const DEV_STAGE_SECTIONS = [
  { key: 'pending',   label: '의뢰 접수',   group: 'dev',   dueLabel: '분석 마감',
    hint: "바이어 의뢰서를 받은 상태 — [분석 시작]을 누르거나 의뢰서를 인쇄하면 '분석 중'으로" },
  { key: 'analyzing', label: '분석 중',     group: 'dev',   dueLabel: '분석 마감',
    hint: "맞는 원사 · 편직기 · 단가 검토 — [분석 완료]를 누르면 '대기 중'으로" },
  { key: 'hold',      label: '대기 중',     group: 'dev',   dueLabel: '샘플 납기',
    hint: "바이어의 개발 진행 여부를 기다리는 중 ('회신 대기 N일') — [개발 확정]을 누르면 '개발 확정'으로" },
  { key: 'confirmed', label: '개발 확정',   group: 'dev',   dueLabel: '샘플 납기',
    hint: "개발하기로 정했고 설계서는 아직 — [설계 시작]으로 설계서를 저장하면 '설계서 작성'으로" },
  { key: 'draft',     label: '설계서 작성', group: 'sheet', dueLabel: '샘플 납기',
    hint: 'EZ-TEX에 오더를 만들면 번호를 넣어 [등록] → 생산 현황(샘플)으로 넘어가요' },
  { key: 'sample',    label: '샘플 진행',   group: 'prod',  dueLabel: '납기',
    hint: '생산 현황(샘플)에서 진행 — 진행 · 아이템화 · Drop은 생산 현황에서 해요' },
];
export const devStageMeta = (key) => DEV_STAGE_SECTIONS.find(t => t.key === key) || null;

/** 이 줄은 어느 칸인지
 *  · 샘플 진행 표 줄(kind 'prod') = 샘플 진행
 *  · 설계서가 있는 줄 = 설계서 작성 (단계가 '샘플 진행'인데 생산 현황 오더가 없는 예전 설계서도 — [생산 현황에 올리기] 할 줄, isSheetWithoutOrder)
 *  · 의뢰만 있는 줄 = 의뢰 상태 (의뢰 접수 · 분석 중 · 대기 중 · 개발 확정) */
export const devStageOf = (row) => {
  if (!row) return '';
  if (row.kind === 'prod') return 'sample';
  if (row.sheet) return 'draft';
  return str(row.dev?.status);
};
// ── 납기 연장 (대표님 요청 2026-11-28 '지연됐을 경우 연장 — 간단한 사유를 적고 납기를 지연시켜서 관리') ──
//  [연장] = 지연 · 임박 줄 (DevStatusPage · DevSampleProgress) → 연장 창(DevExtendDueModal) → App.extendDevDeadline
//  기록 한 건 = { kind: 'analysis'|'sample', from, to, reason, by, at, targets: ['dev','sheet','order'] }
//   의뢰가 있으면 의뢰 deadlineExtensions, 없으면(자체개발) 설계서 deadlineExtensions 에 쌓음 (처음 납기를 잃지 않게)
export const EXTEND_REASON_PRESETS = ['원사 입고 지연', '편직 지연', '염색·가공 지연', '바이어 회신 대기', '스펙 변경'];

/** 이 줄의 납기 종류 — 'analysis'(분석 마감: 설계서 없는 의뢰 접수 · 분석 중) | 'sample'(샘플 납기) */
export const dueKindOfRow = (row) => (row?.kind !== 'prod' && !row?.sheet && ['pending', 'analyzing'].includes(row?.dev?.status)
  ? 'analysis' : 'sample');
export const DUE_KIND_LABEL = { analysis: '분석 마감', sample: '샘플 납기' };

/**
 * 연장할 곳 — [{ key: 'dev'|'sheet'|'order', label, from, main, checked }]
 *  · 분석 마감 = 의뢰 한 곳
 *  · 샘플 납기 = 같은 개발 건의 샘플 오더 · 설계서 · 의뢰 (줄에 보이는 납기와 같은 순서: 오더 → 설계서 → 의뢰)
 *    main = 줄에 보이는 납기를 가진 곳 (늘 바뀜). 나머지는 날짜가 같으면 기본 체크, 다르면 '따로 정한 날짜'(체크 꺼짐), 빈 칸은 뺌
 *    (의뢰를 고칠 때 '연결된 곳은 묻고 바꾼다'와 같은 뜻 — 대표님 결정 2026-11-24)
 */
export const extendTargetsOf = (row) => {
  if (!row) return [];
  if (dueKindOfRow(row) === 'analysis') {
    return [{ key: 'dev', label: '의뢰 분석 마감', from: str(row.dev?.targetSpec?.analysisDeadline), main: true, checked: true }];
  }
  const list = [];
  if (row.kind === 'prod' && row.order) list.push({ key: 'order', label: row.order.orderNumber ? `샘플 오더 ${row.order.orderNumber} 납기` : '샘플 오더 납기', from: str(row.order.finalDueDate) });
  if (row.sheet) list.push({ key: 'sheet', label: '설계서 납기', from: str(row.sheet.deadline) });
  if (row.dev) list.push({ key: 'dev', label: '의뢰 샘플 납기', from: str(row.dev.targetSpec?.sampleDeadline) });
  const filled = list.filter(t => t.from);
  const main = filled[0];
  return filled.map(t => ({ ...t, main: t === main, checked: t === main || t.from === main.from }));
};

/** 연장 창 [연장] 전 확인 — 틀리면 알림 글자, 맞으면 '' */
export const extendDueError = ({ from, to, reason, today }) => {
  const next = str(to);
  if (!next) return '새 납기를 골라 주세요.';
  if (str(from) && next <= str(from)) return `새 납기는 지금 납기(${str(from)})보다 늦어야 해요.`;
  if (today && next < today) return '새 납기가 오늘보다 앞이에요 — 오늘 이후로 골라 주세요.';
  if (str(reason).length < 2) return '연장 사유를 적어 주세요.';
  return '';
};

/** 이 개발 건의 연장 기록 (의뢰 · 설계서 둘 다 — 자체개발 설계서에 의뢰를 나중에 이어도 보이게), 오래된 순. kind 를 주면 그 납기만 */
export const extensionsOfRow = (row, kind = null) => [
  ...(row?.dev?.deadlineExtensions || []),
  ...(row?.sheet?.deadlineExtensions || []),
].filter(e => e && (!kind || e.kind === kind))
  .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));

/** 연장 기록 한 줄 글자 — '07-01 → 12-10 · 원사 입고 지연 · 11/28 김영업' */
//  연장한 날은 이 PC 날짜로 (at 은 UTC 시각이라 앞 10글자를 자르면 한국 오전 9시 전 연장이 하루 전으로 보였음 — 리팩토링 2026-11-29)
export const extensionLine = (e) => {
  const md = (v) => (str(v).length >= 10 ? str(v).slice(5, 10) : str(v));
  const when = formatMonthDay(e?.at);
  return [`${md(e?.from) || '(빈 칸)'} → ${md(e?.to)}`, str(e?.reason), [when, str(e?.by)].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
};

/** 설계서 작성 칸에 있는데 단계가 '샘플 진행'인 예전 설계서 (EZ-TEX 번호만 있고 생산 현황 오더가 없음) */
export const isSheetWithoutOrder = (row) => row?.kind !== 'prod' && row?.sheet?.stage === 'sampling';

/** 칸마다 { count, overdue } + total — rows 는 검색 · 담당자 · 지연/임박 거르기를 마친 줄 (두 표 합)
 *  isOverdue(row) 로 지연 줄을 셈 (칸 머리 · 바로 가기 줄의 빨간 '지연 N') */
export const devStageCounts = (rows = [], isOverdue = () => false) => {
  const counts = Object.fromEntries(DEV_STAGE_SECTIONS.map(t => [t.key, { count: 0, overdue: 0 }]));
  counts.total = { count: 0, overdue: 0 };
  (rows || []).forEach(r => {
    const late = !!isOverdue(r);
    counts.total.count += 1;
    if (late) counts.total.overdue += 1;
    const c = counts[devStageOf(r)];
    if (!c) return;
    c.count += 1;
    if (late) c.overdue += 1;
  });
  return counts;
};

// ── 메인/QC 디테일 시트 찾기 (설계서 칸 · 생산 현황 상세창 공용 — 디버깅 2026-11-24) ──
const sameText = (a, b) => !!str(a) && str(a).toUpperCase() === str(b).toUpperCase();
/**
 * 이 오더 · 설계서의 QC 시트 (최근 순)
 *  · '생산 현황에서 고르기'로 오더를 이은 시트(orderId)는 그 오더에만 — 예전엔 order# 글자가 같은 다른 오더에도 보였음
 *  · 오더를 안 이은 예전 시트는 Order No 글자로 · 설계서는 Article 글자로도
 */
export const qcDetailsFor = (mainDetails = [], { orderId = null, orderNo = '', articleNo = '' } = {}) => (mainDetails || [])
  .filter(d => d && (
    (orderId && d.orderId === orderId)
    || (!d.orderId && orderNo && sameText(d.orderNo, orderNo))
    || (articleNo && sameText(d.articleNo, articleNo))
  ))
  .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

/** 실측이 설계(목표)에서 몇 % 벗어났는지 — 목표가 없으면 null */
export const specDiffPct = (actual, target) => (actual != null && target ? Math.round(((actual - target) / target) * 1000) / 10 : null);
/** ±5% 밖인지 (견적서 '중량·폭 ±5% 오차 허용'과 같은 기준) */
export const SPEC_TOL_PCT = 5;
export const isOffSpec = (actual, target) => {
  const p = specDiffPct(actual, target);
  return p != null && Math.abs(p) > SPEC_TOL_PCT;
};
