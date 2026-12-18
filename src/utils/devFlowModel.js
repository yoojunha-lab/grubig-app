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

// ── 개발 의뢰 1건 → 아이템(설계서) 여러 개 (대표님 요청 2026-12-18 '1 개발넘버로 2아이템을 개발' → 추천대로 OK) ──
//  아이템 = 이 의뢰의 Drop 안 된 설계서 (아이템화된 것도) — 아이템마다 EZ-TEX 번호 · 생산 현황 샘플 오더 · Article 이 따로
//  기준(원본) = 설계서의 devRequestId. 의뢰의 linkedDesignSheetId 는 '첫 아이템'을 가리키는 예전 칸 (예전 자료 · 다른 화면 때문에 남김)
//  아이템 번호 = 만든 차례 (createdAt — 없는 아주 예전 설계서는 id 'ds_<시각>', 그것도 없으면 맨 앞 · id 차례)
//  예전엔 의뢰 하나에 설계서 하나만 (두 번째는 '이미 연결된 설계서가 있습니다'로 막힘)
const asList = (v) => (Array.isArray(v) ? v : (v ? [v] : []));
//  고친 때(updatedAt)는 안 씀 — 저장할 때마다 바뀌어서 아이템 1 · 2 가 뒤바뀜 (리팩토링 · 디버깅 2026-12-18)
/** 설계서 만든 때 — createdAt, 없으면 id 'ds_<시각>' 안 시각 (없으면 '') — 아이템 차례 · 예전 설계서를 고쳐 저장할 때 createdAt 채우기 */
export const sheetMadeAt = (s) => {
  if (str(s?.createdAt)) return str(s.createdAt);
  const m = /(\d{12,})/.exec(str(s?.id));
  return m ? new Date(Number(m[1])).toISOString() : '';
};
/** 설계서 만든 차례 (아이템 1 · 2 …) — sort 에 넘기는 비교 함수 */
export const byItemOrder = (a, b) => sheetMadeAt(a).localeCompare(sheetMadeAt(b)) || str(a?.id).localeCompare(str(b?.id));
/** 이 설계서가 이 의뢰의 아이템인지 (Drop 빼고) — 설계서 devRequestId, 그 칸이 빈 아주 예전 설계서는 의뢰의 linkedDesignSheetId */
export const isDevItemOf = (s, dev) => !!s && !!dev && s.status !== 'dropped'
  && (s.devRequestId === dev.id || (!s.devRequestId && !!dev.linkedDesignSheetId && s.id === dev.linkedDesignSheetId));
/** 의뢰의 아이템(설계서) 전부 — 만든 차례 */
export const liveSheetsOfDev = (dev, designSheets = []) => (dev ? (designSheets || []).filter(s => isDevItemOf(s, dev)).sort(byItemOrder) : []);
/** 의뢰가 쓰는 설계서 하나 (첫 아이템 — Drop 제외) — 아이템이 하나인 예전 화면 · 'L/D 개발 건에서 고르기' 등 */
export const liveSheetOfDev = (dev, designSheets = []) => liveSheetsOfDev(dev, designSheets)[0] || null;
/** 의뢰 id → 아이템 목록 (화면이 줄마다 설계서 전체를 다시 훑지 않게 한 번에) */
export const devItemsMap = (devRequests = [], designSheets = []) => {
  const map = new Map();
  (devRequests || []).forEach(d => { if (d) map.set(d.id, liveSheetsOfDev(d, designSheets)); });
  return map;
};
/** 줄의 아이템 번호 — 아이템이 둘 이상일 때만 { no, total } (하나면 null — 예전과 같은 모양) */
export const devItemNo = (sheet, items) => {
  if (!sheet || !items || items.length < 2) return null;
  const i = items.findIndex(s => s.id === sheet.id);
  return i < 0 ? null : { no: i + 1, total: items.length };
};
/** '아이템 2/2' */
export const devItemLabel = (item) => (item ? `아이템 ${item.no}/${item.total}` : '');
/** 아이템이 모두 아이템화됐는지 (아이템이 하나 이상일 때) — 의뢰가 '아이템화 완료'로 닫히는 때 (devDocAfterItems · Drop 창 · 삭제/연결 해제 확인 창) */
export const allItemsArticled = (items = []) => {
  const list = (items || []).filter(s => s && s.status !== 'dropped');
  return list.length > 0 && list.every(s => s.stage === 'articled');
};
/** 남은 아이템이 이것뿐일 때 열린 의뢰가 '아이템화 완료'로 닫히는지 — 아이템 하나를 Drop · 삭제 · 연결 해제하기 전에 확인 창 · Drop 창에 알려 줌
 *  (devDocAfterItems 와 같은 규칙 — Drop된 의뢰 · 이미 닫힌 의뢰는 false) */
export const devClosesWith = (dev, remainingItems = []) => !!dev && dev.status !== 'rejected' && dev.status !== 'articled' && allItemsArticled(remainingItems);
/** 확인 창에 넣을 아이템 목록 — '· 아이템 1: 코튼 저지 (EZ-2612-077)' 줄들 (만든 차례로 다시 줄 세움)
 *  markId: 이 설계서 줄 끝에 '← 이 설계서' (이미 있는 설계서를 아이템으로 붙일 때 — 만든 차례라 맨 뒤가 아닐 수 있음) */
export const devItemListText = (items = [], { markId = null } = {}) => [...(items || [])].filter(Boolean).sort(byItemOrder)
  .map((s, i) => `· 아이템 ${i + 1}: ${str(s.fabricName).trim() || '원단명 미입력'}${str(s.eztexOrderNo).trim() ? ` (${str(s.eztexOrderNo).trim()})` : ''}${markId && s.id === markId ? ' ← 이 설계서' : ''}`)
  .join('\n');
/** 의뢰와 같이 Drop된 설계서 — 의뢰 Drop 때 남긴 droppedSheetIds(예전 의뢰는 droppedSheetId 하나) 중 지금도 Drop이고 이 의뢰를 가리키는 것
 *  (그사이 지워졌거나 따로 복원된 설계서는 뺌 — 보관함 'Drop된 의뢰' 카드 · 복원이 같이 씀, 2026-12-18) */
export const droppedSheetsOfDev = (dev, designSheets = []) => {
  if (!dev) return [];
  const ids = Array.isArray(dev.droppedSheetIds) && dev.droppedSheetIds.length
    ? dev.droppedSheetIds
    : (dev.droppedSheetId ? [dev.droppedSheetId] : []);
  return ids
    .map(id => (designSheets || []).find(s => s && s.id === id))
    .filter(s => s && s.status === 'dropped' && s.devRequestId === dev.id);
};
/** Drop 기록(사유 · 메모 · 누가 · 같이 Drop된 설계서)을 뺀 의뢰 — Drop된 의뢰를 되살릴 때 (단계 바꾸기 · 설계서 복원이 같이 씀) */
export const devWithoutDrop = (dev) => {
  const { dropReason: _r, dropMemo: _m, droppedBy: _b, droppedSheetId: _s, droppedSheetIds: _ss, ...rest } = dev || {};
  return rest;
};

/** 의뢰 결과 — 'articled'(아이템화) · 'dropped' · 'open'(진행 중). 예전 의뢰(상태가 '개발 확정'에 남은 것)는 설계서 단계로 봄
 *  sheets: 설계서 하나 또는 아이템 목록 — 아이템이 여럿이면 하나라도 아이템화되면 아이템화로 셈 (대표님 결정 2026-12-18) */
export const devOutcomeOf = (dev, sheets) => {
  if (dev?.status === 'rejected') return 'dropped';
  if (dev?.status === 'articled' || asList(sheets).some(s => s?.stage === 'articled')) return 'articled';
  return 'open';
};

/** 의뢰 → 아이템화 날 — 의뢰 일자(없으면 등록 시각)부터 아이템화된 날까지
 *  아이템이 여럿이면 첫 아이템이 아이템화된 날까지 (의뢰가 닫힐 때 articledInfo.at 도 그날 — devArticledPatch)
 *  의뢰 쪽 날짜는 의뢰가 '아이템화 완료'일 때만 씀 — 닫혔다 다시 열린 의뢰는 statusEnteredAt.articled 가 옛 날짜로 남아 있음 (디버깅 2026-12-18) */
export const devLeadDays = (dev, sheets) => {
  const start = dev?.requestDate || dev?.createdAt;
  const firstItem = asList(sheets).filter(s => s?.stage === 'articled').map(s => str(s.stageEnteredAt?.articled)).filter(Boolean).sort()[0];
  const closedAt = dev?.status === 'articled' ? (dev.articledInfo?.at || dev.statusEnteredAt?.articled) : '';
  const d = daysBetween(start, closedAt || firstItem || '');
  return d == null || d < 0 ? null : d;
};
/** 아이템 하나의 의뢰 → 아이템화 날 (보관함 '아이템화 완료' 카드 — 아이템이 여럿인 의뢰) */
export const devItemLeadDays = (dev, sheet) => {
  const d = daysBetween(dev?.requestDate || dev?.createdAt, sheet?.stageEnteredAt?.articled);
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
 *    multiItem: { devs, items, articled },     // 아이템이 둘 이상인 의뢰 수 · 그 아이템 수 · 그중 아이템화 (2026-12-18)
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
  // 의뢰 단위로 셈 — 아이템이 여럿이면 하나라도 아이템화되면 아이템화 · 걸린 날은 첫 아이템까지 (대표님 결정 2026-12-18)
  const rows = devs.map(d => {
    const items = liveSheetsOfDev(d, designSheets);
    const outcome = devOutcomeOf(d, items);
    return { dev: d, items, outcome, lead: outcome === 'articled' ? devLeadDays(d, items) : null };
  });
  // 아이템이 둘 이상인 의뢰 — 아이템 수 · 아이템화된 아이템 수 (통계 칸 아래 한 줄)
  const multi = rows.filter(r => r.items.length > 1);
  const multiItem = {
    devs: multi.length,
    items: multi.reduce((n, r) => n + r.items.length, 0),
    articled: multi.reduce((n, r) => n + r.items.filter(s => s.stage === 'articled').length, 0),
  };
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
    drops, buyers, selfArticled, multiItem,
  };
};

// ── 의뢰를 고칠 때 연결된 곳 (설계서 · 생산 현황 샘플 오더) 에 넘길 값 ──
//  before: 저장 전 의뢰 · after: 저장한 폼 값 · sheet: 그 의뢰의 설계서 · order: 그 설계서의 샘플 오더
//  items: [{ sheet, order }] — 아이템이 여럿인 의뢰 (2026-12-18 — 아이템마다 설계서 · 샘플 오더 줄. 주면 sheet · order 대신)
//  반환 [{ target: 'sheet'|'order', sheetId | orderId, field, label, from, to }] — 바뀌는 칸만 (값이 이미 같으면 뺌)
export const devChangePlan = ({ before, after, sheet = null, order = null, items = null }) => {
  if (!before || !after) return [];
  const list = items || (sheet || order ? [{ sheet, order }] : []);
  const plan = [];
  const oldDue = str(before.targetSpec?.sampleDeadline);
  const newDue = str(after.targetSpec?.sampleDeadline);
  const oldBuyer = str(before.buyerName);
  const newBuyer = str(after.buyerName);
  list.forEach(({ sheet: s = null, order: o = null }, i) => {
    // 아이템이 여럿이면 설계서 줄에 '(아이템 2/2 · 원단명)' — 샘플 오더는 order# 로 구분돼서 그대로
    const tag = list.length > 1 ? ` (${[devItemLabel({ no: i + 1, total: list.length }), str(s?.fabricName)].filter(Boolean).join(' · ')})` : '';
    //  샘플이 이미 끝났으면(완료 · Drop) 설계서 납기도 그대로 (디버깅 2026-11-24 — 예전엔 끝난 샘플의 설계서 납기만 바꾸자고 했음)
    if (newDue && newDue !== oldDue && !isSampleOrderDone(o)) {
      if (s && str(s.deadline) !== newDue) plan.push({ target: 'sheet', sheetId: s.id, field: 'deadline', label: `설계서 납기${tag}`, from: str(s.deadline), to: newDue });
      if (o && str(o.finalDueDate) !== newDue) {
        plan.push({ target: 'order', orderId: o.id, field: 'finalDueDate', label: `샘플 오더(${o.orderNumber || '-'}) 납기`, from: str(o.finalDueDate), to: newDue });
      }
    }
    if (newBuyer && newBuyer !== oldBuyer && o && str(o.customer) !== newBuyer) {
      plan.push({ target: 'order', orderId: o.id, field: 'customer', label: `샘플 오더(${o.orderNumber || '-'}) 바이어`, from: str(o.customer), to: newBuyer });
    }
  });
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
//  items: 이 의뢰의 아이템 전부 (아이템이 여럿일 때 — 2026-12-18): articledInfo.at = 첫 아이템이 아이템화된 날 (의뢰 → 아이템화 걸린 날) ·
//         articledInfo.items = [{ sheetId, articleNo }] · linkedDesignSheetId = 첫 아이템
export const devArticledPatch = (dev, { sheet, fabric = null, at = new Date().toISOString(), items = null }) => {
  const list = (items || []).filter(Boolean);
  const multi = list.length > 1;
  const firstAt = multi ? list.map(s => str(s.stageEnteredAt?.articled)).filter(Boolean).sort()[0] : '';
  return {
    status: 'articled',
    linkedDesignSheetId: (multi ? list[0]?.id : sheet?.id) || null,
    articledInfo: !multi && dev?.articledInfo && dev.articledInfo.sheetId === sheet?.id ? dev.articledInfo : {
      sheetId: sheet?.id || null,
      articleNo: String(fabric?.article || sheet?.articleNo || ''),
      fabricId: fabric?.id || sheet?.linkedFabricId || null,
      at: firstAt || sheet?.stageEnteredAt?.articled || at,
      prevStatus: dev?.status || '',
      ...(multi ? { items: list.map(s => ({ sheetId: s.id, articleNo: str(s.id === sheet?.id ? (fabric?.article || s.articleNo) : s.articleNo) })) } : {}),
    },
    statusEnteredAt: {
      ...(dev?.statusEnteredAt || {}),
      confirmed: dev?.statusEnteredAt?.confirmed || at,
      articled: at,
    },
    updatedAt: at,
  };
};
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

/**
 * 아이템(설계서)이 바뀐 뒤 의뢰 문서 — 저장할 문서 (바꿀 게 없으면 null) (2026-12-18 — 설계서 훅 다섯 곳이 같이 씀:
 *  아이템화 · 아이템화 되돌리기 · Drop · 복원 · 삭제 · 연결 · 연결 해제)
 *  items: 바뀐 뒤 이 의뢰의 살아 있는 설계서 (Drop · 삭제 · 연결 해제한 것은 빼고, 방금 바뀐 것은 새 값으로)
 *  · Drop(rejected)된 의뢰는 안 건드림 (되살리는 건 [복원]으로만)
 *  · 아이템이 하나 이상이고 모두 아이템화 → '아이템화 완료' (대표님 결정 — 모든 아이템이 아이템화 또는 Drop되면 닫힘)
 *  · '아이템화 완료'인데 안 끝난 아이템이 생겼거나 아이템이 없음 → '개발 확정' (devReopenDoc)
 *  · 그 밖: linkedDesignSheetId(첫 아이템을 가리키는 예전 칸)가 살아 있는 아이템이 아니면 첫 아이템(없으면 null)으로.
 *    빈 칸은 그대로 (단계를 되돌려 일부러 비운 의뢰 — useDevRequest.updateDevStatus), fillLink 면 빈 칸도 채움 (복원 · 연결)
 *  sheet · fabric: 방금 아이템화된 설계서 · 원단 (articledInfo 에 남김)
 */
export const devDocAfterItems = (dev, items = [], { at = new Date().toISOString(), sheet = null, fabric = null, fillLink = false } = {}) => {
  if (!dev || dev.status === 'rejected') return null;
  const list = (items || []).filter(s => s && s.status !== 'dropped').sort(byItemOrder);
  const mainId = list[0]?.id || null;
  if (allItemsArticled(list)) {
    if (dev.status === 'articled') {
      // 이미 닫힌 의뢰 — 가리키는 설계서만 맞춤 (날짜는 그대로: 'N일째' · 걸린 날이 바뀌지 않게)
      return list.some(s => s.id === dev.linkedDesignSheetId) ? null : { ...dev, linkedDesignSheetId: mainId };
    }
    const last = (sheet && list.find(s => s.id === sheet.id)) || list[list.length - 1];
    return { ...dev, ...devArticledPatch(dev, { sheet: last, fabric, at, items: list }) };
  }
  if (dev.status === 'articled') return devReopenDoc(dev, { sheetId: mainId, at });
  const link = dev.linkedDesignSheetId || null;
  if ((link && list.some(s => s.id === link)) || (!link && !fillLink) || link === mainId) return null;
  return { ...dev, linkedDesignSheetId: mainId, updatedAt: at };
};

/** 아이템이 아닌 설계서(Drop된 것)를 지우거나 연결을 풀 때 — 의뢰가 그 설계서를 가리키고 있으면 그 칸만 고친 문서 (아니면 null)
 *  첫 아이템(그 설계서 빼고)을 가리키고, 없거나 Drop된 의뢰면 비움. 상태는 그대로
 *  (예전 [A4]처럼 지운 설계서를 계속 가리키면 의뢰 삭제가 영영 막힘 — 디버깅 2026-12-18. 아이템이면 devDocAfterItems 가 함) */
export const devUnpointDoc = (dev, sheetId, designSheets = [], at = new Date().toISOString()) => {
  if (!dev || !sheetId || dev.linkedDesignSheetId !== sheetId) return null;
  const first = dev.status === 'rejected' ? null : liveSheetsOfDev(dev, (designSheets || []).filter(s => s && s.id !== sheetId))[0] || null;
  return { ...dev, linkedDesignSheetId: first?.id || null, updatedAt: at };
};

/** 아이템 진행 글자 — '아이템 2개 중 1개 아이템화' (아이템이 하나 이하면 '') — 알림 · 의뢰 줄 */
export const devItemsProgressText = (items = []) => {
  const list = (items || []).filter(s => s && s.status !== 'dropped');
  if (list.length < 2) return '';
  return `아이템 ${list.length}개 중 ${list.filter(s => s.stage === 'articled').length}개 아이템화`;
};

// ── 개발 건 한 줄 (개발/설계 현황 표 · 샘플 진행 표 공용 — 리팩토링 2026-11-24) ──
//  row = { dev, sheet, linkedDev, item, others, ... }
//   item: { no, total } — 아이템이 여럿인 의뢰의 줄 (2026-12-18, devItemNo) · others: 같은 의뢰의 다른 아이템 [{ sheet, order, item }] (납기 연장)
export const rowOdNo = (row) => str(row?.dev?.devOrderNo || row?.sheet?.devOrderNo);
//  아이템이 여럿인 의뢰의 줄은 설계서 원단명 (의뢰 품목명은 같아서 줄끼리 구분이 안 됨)
export const rowTitle = (row) => (row?.dev
  ? ((row.item && str(row.sheet?.fabricName)) || row.dev.devItem || row.dev.targetSpec?.composition || '품목명 미입력')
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
 *    + 아이템이 여럿인 의뢰면 다른 아이템의 샘플 오더 · 설계서 (row.others — 2026-12-18)
 *    main = 줄에 보이는 납기를 가진 곳 (늘 바뀜). 나머지는 날짜가 같으면 기본 체크, 다르면 '따로 정한 날짜'(체크 꺼짐), 빈 칸은 뺌
 *    (의뢰를 고칠 때 '연결된 곳은 묻고 바꾼다'와 같은 뜻 — 대표님 결정 2026-11-24)
 */
export const extendTargetsOf = (row) => {
  if (!row) return [];
  if (dueKindOfRow(row) === 'analysis') {
    return [{ key: 'dev', label: '의뢰 분석 마감', from: str(row.dev?.targetSpec?.analysisDeadline), main: true, checked: true }];
  }
  const list = [];
  const tag = row.item ? `${devItemLabel(row.item)} ` : '';
  if (row.kind === 'prod' && row.order) list.push({ key: 'order', label: row.order.orderNumber ? `샘플 오더 ${row.order.orderNumber} 납기` : '샘플 오더 납기', from: str(row.order.finalDueDate) });
  if (row.sheet) list.push({ key: 'sheet', label: `${tag}설계서 납기`, from: str(row.sheet.deadline) });
  if (row.dev) list.push({ key: 'dev', label: '의뢰 샘플 납기', from: str(row.dev.targetSpec?.sampleDeadline) });
  // 같은 의뢰의 다른 아이템 (2026-12-18) — 끝난 샘플 · 아이템화된 설계서는 뺌. key 'order:<id>' · 'sheet:<id>' (App.extendDevDeadline)
  (row.others || []).forEach(({ sheet: s = null, order: o = null, item = null }) => {
    if (isSampleOrderDone(o) || s?.stage === 'articled') return;
    const otag = item ? `${devItemLabel(item)} ` : '다른 아이템 ';
    if (o) list.push({ key: `order:${o.id}`, label: `${otag}샘플 오더 ${o.orderNumber || ''} 납기`.replace(/\s+/g, ' '), from: str(o.finalDueDate) });
    if (s) list.push({ key: `sheet:${s.id}`, label: `${otag}설계서 납기`, from: str(s.deadline) });
  });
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
//  아이템 줄에서 연장한 기록(itemSheetId — 2026-12-18)은 그 아이템 줄과 같이 미룬 아이템 줄에만
const extensionForRow = (e, row) => {
  if (!e?.itemSheetId || !row?.sheet) return true;
  const sid = row.sheet.id;
  const oid = row.order?.id;
  return e.itemSheetId === sid || (e.targets || []).includes(`sheet:${sid}`) || (!!oid && (e.targets || []).includes(`order:${oid}`));
};
export const extensionsOfRow = (row, kind = null) => [
  ...(row?.dev?.deadlineExtensions || []),
  ...(row?.sheet?.deadlineExtensions || []),
].filter(e => e && (!kind || e.kind === kind) && extensionForRow(e, row))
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
