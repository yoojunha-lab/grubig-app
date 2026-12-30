// ============================================================
// 비축사 (생산 ▾ 비축사 — 대표님 요청 2026-12-20 '원사는 오더 없이 비축사로 시키는 경우가 있어서 따로 등록 · 스케줄 관리')
// ------------------------------------------------------------
//  오더와 상관없이 미리 발주해 두는 원사. Firestore 컬렉션 stockYarns
//  { id, name(사종), yarnId(원사 라이브러리 — 고르면), color(컬러 · 로트), vendor(원사처), orderKg(발주 kg),
//    orderDate(발주일), expectedDate(입고 예정일), events: [{ id, status, date }] (발주대기 · 발주완료 · 입고완료 · 중지),
//    arrivals: [{ id, date, kg, memo }] (입고 기록 — 부분 입고), purpose(용도), notes,
//    expectHistory: [{ id, from, to, reason, by, at }] (입고 예정 연장 기록), createdAt, updatedAt, updatedBy, authorName }
//  · 상태는 오더 원사 사종 줄과 같은 4가지 (constants/production YARN_ORDER_STATUSES)
//  · 입고 기록 합이 발주 kg 이상이 되면 저장할 때 '입고완료'를 자동으로 (마지막 입고일) — 그 전은 '부분 입고'
//  · 오더 연결: 오더 원사 사종 줄에 stockYarnId · stockKg(이 오더에 쓸 kg) — 원사 창 [비축사에서 가져오기]
//     연결된 사종 줄은 비축사를 따라옴 (원사처 · 입고 예정일 · 상태 — applyStockToOrder). 생산 ▾ 비축사에서만 고침
// ============================================================
import { YARN_ORDER_STATUSES } from '../constants/production';
import { todayYmd, diffDaysYmd, round1, fmtKg } from './orderCalculations';
import { mergeRows, sameValue, takeUntouched } from './mergeDocs';

export const STOCK_COLLECTION = 'stockYarns';
const str = (v) => (v === null || v === undefined ? '' : String(v));
const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const kgOrNull = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? round1(n) : null;
};
const STATUS_KEYS = new Set(YARN_ORDER_STATUSES.map(s => s.key));

export const STOCK_TABS = [
  { key: 'open', label: '진행중', match: (s) => ['waiting', 'ordered'].includes(stockStatusOf(s)) },
  { key: 'arrived', label: '입고완료', match: (s) => stockStatusOf(s) === 'arrived' },
  { key: 'stopped', label: '중지', match: (s) => stockStatusOf(s) === 'stopped' },
  { key: 'all', label: '전체', match: () => true },
];

export const makeBlankStockYarn = (today = todayYmd()) => ({
  id: '',
  name: '',
  yarnId: '',
  color: '',
  vendor: '',
  orderKg: '',
  orderDate: today,
  expectedDate: '',
  events: [],
  arrivals: [],
  purpose: '',
  notes: '',
  expectHistory: [],
});

export const makeArrival = (today = todayYmd()) => ({ id: newId('arr'), date: today, kg: '', memo: '' });

const cleanEvents = (list) => (Array.isArray(list) ? list : [])
  .filter(e => e && STATUS_KEYS.has(e.status))
  .map((e, i) => ({ id: str(e.id) || `ev_${i}`, status: e.status, date: str(e.date) }));
const cleanArrivals = (list) => (Array.isArray(list) ? list : [])
  .filter(a => a && (kgOrNull(a.kg) !== null || str(a.date) || str(a.memo).trim()))
  .map((a, i) => ({ id: str(a.id) || `arr_${i}`, date: str(a.date), kg: kgOrNull(a.kg), memo: str(a.memo).trim() }));

/** 저장된 문서 → 화면 값 (빈 칸 채움) */
export const normalizeStockYarn = (raw) => {
  const base = makeBlankStockYarn('');
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    name: str(raw.name),
    color: str(raw.color),
    vendor: str(raw.vendor),
    orderKg: raw.orderKg ?? '',
    orderDate: str(raw.orderDate),
    expectedDate: str(raw.expectedDate),
    events: cleanEvents(raw.events),
    arrivals: (Array.isArray(raw.arrivals) ? raw.arrivals : []).map((a, i) => ({
      id: str(a?.id) || `arr_${i}`, date: str(a?.date), kg: a?.kg ?? '', memo: str(a?.memo),
    })),
    purpose: str(raw.purpose),
    notes: str(raw.notes),
    expectHistory: Array.isArray(raw.expectHistory) ? raw.expectHistory : [],
  };
};

// ── 상태 ──
export const stockArrivedKg = (s) => round1((s?.arrivals || []).reduce((sum, a) => sum + (kgOrNull(a?.kg) || 0), 0));
const lastEvent = (s) => {
  const ev = s?.events || [];
  return ev.length ? ev[ev.length - 1] : null;
};
/** 지금 상태 — 'waiting' | 'ordered' | 'arrived' | 'stopped' (기록이 없으면 발주대기, 입고 합이 발주 kg 이상이면 입고완료) */
export const stockStatusOf = (s) => {
  const last = lastEvent(s)?.status || 'waiting';
  if (last === 'stopped' || last === 'arrived') return last;
  const orderKg = kgOrNull(s?.orderKg);
  if (orderKg && stockArrivedKg(s) >= orderKg) return 'arrived';
  return last;
};
/** 그 상태가 된 날 (기록 날짜 — 입고 합으로 입고완료면 마지막 입고일) */
export const stockStatusDate = (s) => {
  const status = stockStatusOf(s);
  const last = lastEvent(s);
  if (last && last.status === status) return str(last.date);
  if (status === 'arrived') return [...(s?.arrivals || [])].map(a => str(a.date)).filter(Boolean).sort().pop() || '';
  return '';
};
/** 부분 입고 중 (입고 기록이 있는데 아직 입고완료 전) */
export const isStockPartial = (s) => stockArrivedKg(s) > 0 && !['arrived', 'stopped'].includes(stockStatusOf(s));
export const isStockOpen = (s) => ['waiting', 'ordered'].includes(stockStatusOf(s));
/** 입고 예정일이 지났는데 아직 입고 전 */
export const isStockLate = (s, today = todayYmd()) => isStockOpen(s) && !!s?.expectedDate && s.expectedDate < today;
export const stockLateDays = (s, today = todayYmd()) => (isStockLate(s, today) ? diffDaysYmd(s.expectedDate, today) : 0);

/** 사종 한 줄 글자 — 'Merino 2/48 · NAVY' */
export const stockLabel = (s) => [str(s?.name).trim() || '사종?', str(s?.color).trim()].filter(Boolean).join(' · ');
/** 수량 글자 — '600 / 1,000kg' (입고 기록이 없으면 '1,000kg') */
export const stockQtyText = (s) => {
  const orderKg = kgOrNull(s?.orderKg);
  const arrived = stockArrivedKg(s);
  if (arrived > 0) return `${fmtKg(arrived)} / ${orderKg ? fmtKg(orderKg) : '?'}kg`;
  return orderKg ? `${fmtKg(orderKg)}kg` : '';
};

// ── 저장 ──
/**
 * 저장할 모양 — 빈 입고 줄은 버림, 입고 합이 발주 kg 이상이면 '입고완료' 기록을 자동으로 붙임 (마지막 입고일)
 *  입고 기록이 생겼는데 상태가 발주대기면 '발주완료'도 (입고는 발주한 뒤니까)
 */
export const cleanStockYarnForSave = (s) => {
  const arrivals = cleanArrivals(s?.arrivals);
  let events = cleanEvents(s?.events);
  const orderKg = kgOrNull(s?.orderKg);
  const arrivedKg = round1(arrivals.reduce((sum, a) => sum + (a.kg || 0), 0));
  const lastStatus = events.length ? events[events.length - 1].status : 'waiting';
  const lastArrival = arrivals.map(a => a.date).filter(Boolean).sort().pop() || todayYmd();
  if (arrivedKg > 0 && lastStatus === 'waiting') {
    const firstArrival = arrivals.map(a => a.date).filter(Boolean).sort()[0] || lastArrival;
    events = [...events, { id: newId('ev'), status: 'ordered', date: str(s?.orderDate) || firstArrival }];
  }
  const nowStatus = events.length ? events[events.length - 1].status : 'waiting';
  if (orderKg && arrivedKg >= orderKg && !['arrived', 'stopped'].includes(nowStatus)) {
    events = [...events, { id: newId('ev'), status: 'arrived', date: lastArrival }];
  }
  return {
    name: str(s?.name).trim(),
    yarnId: str(s?.yarnId),
    color: str(s?.color).trim().toUpperCase(),
    vendor: str(s?.vendor).trim(),
    orderKg,
    orderDate: str(s?.orderDate),
    expectedDate: str(s?.expectedDate),
    events,
    arrivals,
    purpose: str(s?.purpose).trim(),
    notes: str(s?.notes).trim(),
    expectHistory: Array.isArray(s?.expectHistory) ? s.expectHistory : [],
  };
};

/** 저장 전 확인 — 틀리면 알림 글자 */
export const validateStockYarn = (clean) => {
  if (!clean.name) return '사종을 넣어 주세요.';
  if (clean.arrivals.some(a => !a.date)) return '입고 기록에 날짜가 빈 줄이 있어요.';
  if (clean.arrivals.some(a => a.kg === null)) return '입고 기록에 kg이 빈 줄이 있어요.';
  return '';
};

/** 비교용 모양 ('저장할까요?') — 자동으로 붙는 기록은 id 가 매번 달라서 상태 · 날짜만 */
export const stockSnapshot = (s) => {
  const clean = cleanStockYarnForSave(s);
  return JSON.stringify({ ...clean, events: clean.events.map(e => [e.status, e.date]), arrivals: clean.arrivals.map(a => [a.date, a.kg, a.memo]) });
};

// ── 창을 열어 둔 사이 다른 곳에서 바뀐 비축사와 합치기 (2026-12-30 — 고객 상담 · 견적서 · LAB-DIP · 원사와 같은 방식, utils/mergeDocs) ──
//  예전엔 비축사 창을 연 채 홈에서 상태를 바꾸고 돌아와 저장하면 창의 옛 상태로 되돌아갔음 (연결된 오더까지)
const MERGE_FIELDS = [
  [['name', 'yarnId'], '사종'], [['color'], '컬러 · 로트'], [['vendor'], '원사처'], [['orderKg'], '발주 kg'], [['orderDate'], '발주일'],
  [['expectedDate'], '입고 예정일'], [['events'], '상태'], [['purpose'], '용도'], [['notes'], '메모'],
];
//  비교할 모양 — 상태 기록은 상태 · 날짜만 (id 는 자동으로 붙어서 다를 수 있음). 저절로 붙는 기록(입고완료)은 넣지 않음 (저장할 때 다시 계산)
const mergeShape = (s) => ({
  name: str(s?.name).trim(), yarnId: str(s?.yarnId), color: str(s?.color).trim().toUpperCase(), vendor: str(s?.vendor).trim(),
  orderKg: kgOrNull(s?.orderKg), orderDate: str(s?.orderDate), expectedDate: str(s?.expectedDate),
  events: cleanEvents(s?.events).map(e => [e.status, e.date]), purpose: str(s?.purpose).trim(), notes: str(s?.notes).trim(),
  arrivals: (s?.arrivals || []).map(a => ({ id: str(a?.id), date: str(a?.date), kg: kgOrNull(a?.kg), memo: str(a?.memo).trim() })),
});
/**
 * 이 창에서 안 고친 칸은 저장소 값(그 사이 다른 곳에서 고친 것) 그대로 — 입고 기록은 한 줄씩. 입고 예정 연장 기록은 늘 저장소 것
 * @param mine 창의 값  @param before 창이 기준으로 삼은 값 (normalizeStockYarn)  @param stored 저장소 비축사 (normalizeStockYarn)
 * @returns {{ stock, took: boolean, clashes: string[] }} took = 다른 곳에서 고친 값을 받음 · clashes = 둘 다 고친 칸 (stock 에는 창의 값)
 */
export const mergeStock = (mine, before, stored) => {
  const [m, b, s] = [mine, before, stored].map(mergeShape);
  const stock = { ...mine, expectHistory: stored?.expectHistory || [] };
  const clashes = [];
  let took = false;
  MERGE_FIELDS.forEach(([keys, label]) => {
    if (takeUntouched(stock, [keys], { mine: m, before: b, stored: s, values: stored })) { took = true; return; }
    const differs = (x, y) => keys.some(k => !sameValue(x[k], y[k]));
    if (differs(m, b) && differs(s, b) && differs(m, s)) clashes.push(label);
  });
  const rows = mergeRows(a => a.id, { mine: m.arrivals, before: b.arrivals, stored: s.arrivals, mineRows: mine.arrivals || [], storedRows: stored.arrivals || [] });
  stock.arrivals = rows.rows;
  if (rows.took) took = true;
  if (rows.clashRows.length > 0) clashes.push('입고 기록');
  return { stock, took, clashes };
};

/** 상태 바꾸기 (그날 날짜로 기록 한 줄 — 지금 상태와 같으면 그대로) */
export const withStockStatus = (s, status, date = todayYmd()) => {
  if (!STATUS_KEYS.has(status) || stockStatusOf(s) === status) return s;
  return { ...s, events: [...(s.events || []), { id: newId('ev'), status, date }] };
};

/** 입고 예정 연장 — 기록을 남기고 입고 예정일을 바꿈 */
export const applyStockExtension = (s, { to, reason, by = '', at = new Date().toISOString() }) => {
  if (!s || !to) return s;
  return {
    ...s,
    expectedDate: to,
    expectHistory: [...(s.expectHistory || []), { id: newId('sx'), label: '입고 예정', from: str(s.expectedDate), to, reason: str(reason).trim(), by, at }],
  };
};

// ── 오더 연결 ──
/** 이 비축사를 쓰는 오더 사종 줄 [{ order, row, kg }] */
export const stockLinksOf = (orders, stockId) => (orders || []).flatMap(o => (o.yarnOrders || [])
  .filter(y => y.stockYarnId && String(y.stockYarnId) === String(stockId))
  .map(y => ({ order: o, row: y, kg: kgOrNull(y.stockKg) })));
/** 오더에 나눠 준 kg 합 · 남은 kg (발주 kg 이 없으면 null) */
export const stockAllocation = (s, links) => {
  const used = round1((links || []).reduce((sum, l) => sum + (l.kg || 0), 0));
  const orderKg = kgOrNull(s?.orderKg);
  return { used, remain: orderKg === null ? null : round1(orderKg - used) };
};

/** 원사 창에 넣을 사종 줄 (비축사 값 그대로 + 연결) */
export const yarnRowFromStock = (s, kg, rowId) => ({
  id: rowId,
  name: str(s.name).trim(),
  vendor: str(s.vendor).trim(),
  expectedDate: str(s.expectedDate),
  events: stockRowEvents(s, rowId),
  notes: '',
  stockYarnId: s.id,
  stockKg: kgOrNull(kg),
});
// 비축사 상태 → 사종 줄 기록 (id 는 줄마다 따로 — 줄 안에서 겹치지 않게)
const stockRowEvents = (s, rowId) => {
  const events = cleanEvents(s?.events).map(e => ({ id: `${rowId}_${e.id}`, status: e.status, date: e.date }));
  const status = stockStatusOf(s);
  const last = events.length ? events[events.length - 1].status : 'waiting';
  if (status !== last) events.push({ id: `${rowId}_auto_${status}`, status, date: stockStatusDate(s) });
  return events;
};

/**
 * 비축사가 바뀌면 연결된 오더 사종 줄을 따라오게 — 원사처 · 입고 예정일 · 상태 기록 (사종 이름 · kg · 메모는 그대로)
 *  바뀐 게 없으면 같은 오더(그대로)를 돌려줌 → updateOrder 가 저장을 건너뜀
 */
export const applyStockToOrder = (order, s) => {
  if (!order || !s) return order;
  let changed = false;
  const yarnOrders = (order.yarnOrders || []).map(y => {
    if (!y.stockYarnId || String(y.stockYarnId) !== String(s.id)) return y;
    const next = { ...y, vendor: str(s.vendor).trim(), expectedDate: str(s.expectedDate), events: stockRowEvents(s, y.id) };
    const same = next.vendor === y.vendor && next.expectedDate === y.expectedDate
      && JSON.stringify(next.events.map(e => [e.status, e.date])) === JSON.stringify((y.events || []).map(e => [e.status, e.date]));
    if (same) return y;
    changed = true;
    return next;
  });
  return changed ? { ...order, yarnOrders } : order;
};

/** 비축사 연결 풀기 (사종 줄은 지금 값 그대로 남음) */
export const unlinkStockFromOrder = (order, stockId) => {
  if (!order) return order;
  let changed = false;
  const yarnOrders = (order.yarnOrders || []).map(y => {
    if (!y.stockYarnId || String(y.stockYarnId) !== String(stockId)) return y;
    changed = true;
    const { stockYarnId: _s, stockKg: _k, ...rest } = y;
    return rest;
  });
  return changed ? { ...order, yarnOrders } : order;
};

/** 찾기 글자 */
export const stockSearchText = (s, links = []) => [
  s?.name, s?.color, s?.vendor, s?.purpose, s?.notes, ...links.map(l => l.order?.orderNumber),
].map(v => str(v)).join(' ').toUpperCase();

/**
 * 비축사 입력 창 제안 목록 — 비축사 화면 · 홈 대시보드 공용 (2026-12-20)
 *  yarnNameOptions: 원사 라이브러리 이름 / vendorOptions: 원사처 마스터 + 다른 비축사에서 쓴 원사처
 */
export const stockEditOptions = ({ yarnLibrary = [], yarnSuppliers = [], stockYarns = [] } = {}) => ({
  yarnNameOptions: [...new Set((yarnLibrary || []).map(y => str(y?.name).trim()).filter(Boolean))],
  vendorOptions: [...new Set([
    ...(yarnSuppliers || []).map(v => (typeof v === 'string' ? v : v?.name)),
    ...(stockYarns || []).map(s => s?.vendor),
  ].map(v => str(v).trim()).filter(Boolean))],
});
