import { compareArticle } from './helpers';
import { liveSheetOfDev } from './devFlowModel';
import {
  labdipDevLink, labdipDevOptions, fieldsFromDev, fieldsFromFabric,
  cleanSampleUses, stampSampleUses, sampleUseRoundNo, sampleYdOrNull, roundLdNo,
} from './labdipModel';

// ============================================================
// LAB-DIP 시료 재고 (생산 ▾ LAB-DIP → [시료 관리]) — 대표님 요청 2026-12-24
//  '아이템별로 몇 야드씩 재고가 있는지 넣어놓고 — 없는 건 없고 있는 건 있고 얼마나 있는지 확인해서 투입'
// ------------------------------------------------------------
//  시료 = 염색 전 원단 (L/D를 의뢰할 때 공장에 넣음). 아이템 하나에 숫자 하나 (생지 · 프리세팅은 메모로 — 대표님 결정)
//  Firestore labdipSamples — { id, fabricId, devRequestId, designSheetId, devOrderNo, article, itemName, memo, startAt,
//    moves: [{ id, type: 'in' | 'out' | 'count', yd, date, memo, at, by }] }
//  · 재고 = 넣기 − 쓰기 − L/D 시료 투입(labdips.sampleUses). L/D 투입은 L/D에만 적고 여기서는 읽기만
//    → L/D를 고치거나 지우면 재고가 저절로 다시 맞춰짐
//  · [세어서 맞추기](count) = 그때 실제로 센 YD가 기준 — 그 전 기록(넣기 · 쓰기 · L/D 투입)은 더 안 셈
//  · startAt = 이 시료를 처음 넣은 시각 — 그 전에 저장한 L/D 투입은 안 셈 (처음 넣는 YD = 지금 실제로 있는 YD)
//  · 순서는 적은 시각(at)으로 — 같은 시료의 앞 기록보다 늘 뒤 (sampleTimeAfter — PC 시계가 느려도). 날짜(date)는 보여 주기만
//  · 어느 아이템인지는 sampleItemOf 한 곳 — 시료 · L/D 모두 (원단 → 개발 건이 아이템화되면 그 원단 → 개발 건 → 적은 ARTICLE)
//    지워진 원단은 같은 Article 원단으로, 의뢰로만 이은 것은 아이템이 여럿이 되면 먼저 만든 아이템으로
//  · 화면 · 저장이 모두 이 함수들을 씀 (React 없음 — Node에서도 시험 가능)
// ============================================================

export const SAMPLE_COLLECTION = 'labdipSamples';

/** 이만큼 이하로 남으면 노랑 '얼마 안 남음' (대표님 2026-12-24 — 0.3 YD) */
export const SAMPLE_LOW_YD = 0.3;

export const SAMPLE_MOVES = {
  in: { label: '넣기', done: '넣음', dateLabel: '넣은 날', ydLabel: '넣을 YD' },
  out: { label: '쓰기', done: '씀', dateLabel: '쓴 날', ydLabel: '쓴 YD' },
  count: { label: '세어서 맞추기', done: '세어서 맞춤', dateLabel: '센 날', ydLabel: '실제로 센 YD' },
};

export const SAMPLE_STATES = {
  ok: { label: '있음', text: 'text-slate-800', chip: 'bg-teal-50 text-teal-700 border-teal-200' },
  low: { label: '얼마 안 남음', text: 'text-amber-700', chip: 'bg-amber-100 text-amber-800 border-amber-300' },
  none: { label: '없음', text: 'text-red-600', chip: 'bg-red-50 text-red-700 border-red-200' },
  over: { label: '재고보다 많이 씀', text: 'text-red-600', chip: 'bg-red-50 text-red-700 border-red-200' },
};

export const SAMPLE_TABS = [
  { key: 'all', label: '전체', match: () => true },
  { key: 'have', label: '있음', match: (r) => r.state === 'ok' || r.state === 'low' },
  { key: 'low', label: '얼마 안 남음', match: (r) => r.state === 'low' },
  { key: 'none', label: '없음', match: (r) => r.state === 'none' || r.state === 'over' },
];

const str = (v) => (v === undefined || v === null ? '' : String(v));
const sameId = (a, b) => !!str(a) && str(a) === str(b);
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const upper = (v) => str(v).trim().toUpperCase();
const LAST = '\uffff'; // 아직 저장 안 한 줄 — 맨 뒤
const lastAtOf = (rows) => rows.reduce((last, r) => (str(r?.at) > last ? str(r.at) : last), '');
const sumYd = (uses) => uses.reduce((sum, u) => sum + u.yd, 0);
/** 기록 하나 뒤에 남는 YD — 넣기는 더하고, 쓰기 · L/D 투입은 빼고, 세어서 맞추기는 센 값 그대로 */
const balanceAfter = (balance, kind, yd) => round2(kind === 'count' ? yd : balance + (kind === 'in' ? yd : -yd));

/** 적는 시각 — 지금. 단 같은 시료의 앞 기록(lastAt)보다는 늘 뒤 (PC 시계가 조금 느려도 순서가 안 바뀌게) */
export const sampleTimeAfter = (now, lastAt) => {
  const last = new Date(lastAt || '').getTime();
  return Number.isFinite(last) && lastAt >= now ? new Date(last + 1).toISOString() : now;
};

/** '12 YD' · '0.3 YD' · '−2 YD' */
export const sampleYdText = (yd) => {
  const n = round2(yd);
  return `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })} YD`;
};

/** 재고 상태 — 'ok' | 'low'(0.3 YD 이하) | 'none' | 'over'(재고보다 많이 씀) */
export const sampleStateOf = (yd) => {
  if (yd === null || yd === undefined) return 'none';
  const n = round2(yd);
  if (n < 0) return 'over';
  if (n === 0) return 'none';
  return n <= SAMPLE_LOW_YD ? 'low' : 'ok';
};

// ── 어느 아이템인지 ───────────────────────────────────────────
/** 연결 칸만 (시료 문서 · L/D · 고르기 칸이 같은 이름을 씀) */
export const sampleRefOf = (src) => ({
  fabricId: str(src?.fabricId),
  devRequestId: str(src?.devRequestId) || null,
  designSheetId: str(src?.designSheetId) || null,
  devOrderNo: str(src?.devOrderNo),
  article: upper(src?.article),
  itemName: str(src?.itemName).trim(),
});

/**
 * 시료 · L/D → 아이템 { key, article, itemName, devLink } (아무것도 안 골랐으면 null)
 *  key 가 같으면 같은 아이템. 이름은 늘 지금 원단 관리 · 설계서 값 (지워졌으면 적어 둔 값)
 *  ctx: { savedFabrics, devRequests, designSheets, goneFabrics } — goneFabrics: 시료가 있는데 원단 관리에서 지워진 원단 Map(원단 id → Article)
 */
export const sampleItemOf = (src, ctx = {}) => {
  const ref = sampleRefOf(src);
  const fabrics = ctx.savedFabrics || [];
  const byArticle = (article) => (article ? fabrics.find(f => upper(f?.article) === article) || null : null);
  const ofFabric = (id, devLink = null) => {
    // 지워진 원단이면 이름은 시료에 적힌 것 (L/D마다 적은 ARTICLE이 달라도 한 아이템으로) — 같은 Article로 다시 등록했으면 그 원단으로 이어 봄
    const oldArticle = ctx.goneFabrics?.get(str(id)) || devLink?.articledArticle || ref.article;
    const f = fabrics.find(x => sameId(x?.id, id)) || byArticle(oldArticle);
    return { key: `fab:${str(f?.id) || id}`, article: upper(f?.article) || oldArticle, itemName: str(f?.itemName).trim() || ref.itemName, devLink };
  };
  if (ref.fabricId) return ofFabric(ref.fabricId);

  const found = labdipDevLink(ref, ctx);
  // 의뢰로만 이은 것은 설계서가 생기기 전에 넣은 것 — 그 뒤 아이템이 여럿이 됐으면 먼저 만든 아이템 것 (대표님 OK 2026-12-24)
  const link = found?.manyItems ? labdipDevLink({ ...ref, designSheetId: liveSheetOfDev(found.dev, ctx.designSheets).id }, ctx) : found;
  if (link) {
    const { dev, sheet } = link;
    const fabricId = str(sheet ? sheet.linkedFabricId : dev?.articledInfo?.fabricId);
    if (fabricId) return ofFabric(fabricId, link);
    const fresh = sheet || dev ? fieldsFromDev({ dev, sheet }) : {};
    return {
      key: sheet ? `sheet:${sheet.id}` : dev ? `dev:${dev.id}` : ref.designSheetId ? `sheet:${ref.designSheetId}` : `dev:${ref.devRequestId}`,
      article: upper(fresh.article) || ref.article,
      itemName: str(fresh.itemName) || ref.itemName,
      devLink: link,
    };
  }
  if (!ref.article) return null;
  // 연결 없이 ARTICLE만 적음 — 원단 관리에 같은 Article이 있으면 그 원단 (지워진 원단의 시료면 그 시료)
  const fabricId = str(byArticle(ref.article)?.id) || [...(ctx.goneFabrics || [])].find(([, article]) => article === ref.article)?.[0];
  return fabricId ? ofFabric(fabricId) : { key: `art:${ref.article}`, article: ref.article, itemName: ref.itemName, devLink: null };
};

/** 저장할 연결 칸 — ARTICLE만 적었는데 원단 관리에 그 원단이 있으면 원단으로 이어 둠 (나중에 Article을 바꿔도 따라가게) */
export const sampleRefForItem = (src, item) => {
  const ref = { ...sampleRefOf(src), article: item.article, itemName: item.itemName };
  return item.key.startsWith('fab:') && !item.devLink ? { ...ref, fabricId: item.key.slice(4) } : ref;
};

/** 새 시료 문서 id — 아이템마다 하나 (두 PC가 같은 아이템을 동시에 처음 넣어도 한 문서로) */
export const sampleDocId = (key) => `lds_${encodeURIComponent(key)}`;

// ── 읽기 ──────────────────────────────────────────────────────
export const normalizeSample = (raw) => ({
  ...(raw || {}),
  ...sampleRefOf(raw),
  id: str(raw?.id),
  memo: str(raw?.memo),
  startAt: str(raw?.startAt) || str(raw?.createdAt),
  moves: (Array.isArray(raw?.moves) ? raw.moves : [])
    .filter(m => m && SAMPLE_MOVES[m.type])
    .map((m, i) => ({ id: str(m.id) || `mv_${i}`, type: m.type, yd: round2(m.yd), date: str(m.date), memo: str(m.memo), at: str(m.at), by: str(m.by) })),
});

/**
 * 기록을 시간 순서로 — 줄마다 그 뒤 남은 YD
 *  uses: L/D 투입 줄 [{ id, yd, date, at, by, ldId, ldNo, roundNo }] (at 이 없으면 아직 저장 전 — 맨 뒤)
 *  반환 [{ id, kind: 'in' | 'out' | 'count' | 'ld', yd, date, memo, by, at, balance, skipped, … }]
 *   skipped = 시료를 처음 넣기 전에 저장한 L/D 투입 (재고에 안 셈)
 */
export const sampleTimeline = (sample, uses = []) => {
  const rows = [
    ...(sample?.moves || []).map(m => ({ ...m, kind: m.type })),
    ...(uses || []).map(u => ({ ...u, kind: 'ld', memo: '' })),
  ].map((r, i) => ({ r, i })).sort((a, b) => {
    const x = a.r.at || LAST;
    const y = b.r.at || LAST;
    return x === y ? a.i - b.i : (x < y ? -1 : 1);
  }).map(x => x.r);
  let balance = 0;
  return rows.map(r => {
    const skipped = r.kind === 'ld' && !!r.at && !!sample?.startAt && r.at < sample.startAt;
    if (!skipped) balance = balanceAfter(balance, r.kind, r.yd);
    return { ...r, skipped, balance };
  });
};
const lastBalance = (timeline) => (timeline.length ? timeline[timeline.length - 1].balance : 0);

/** 지금 남은 YD (시료가 등록 안 됐으면 null) */
export const sampleStockYd = (sample, uses = []) => (sample ? lastBalance(sampleTimeline(sample, uses)) : null);

/**
 * 시료 장부 — 시료 문서 · L/D 투입을 아이템마다 묶음 (화면에서 한 번 만들어 같이 씀)
 *  반환 { ctx, entries: [{ item, sample, extra }], sampleByKey: Map, usesByKey: Map, refByKey: Map }
 *   extra = 같은 아이템 시료 문서가 둘 (개발 건으로 넣은 시료 + 원단으로 넣은 시료가 나중에 같은 원단이 됨 — 드묾)
 */
export const buildSampleBook = ({ samples = [], labdips = [], savedFabrics = [], devRequests = [], designSheets = [] } = {}) => {
  const list = (samples || []).filter(Boolean).map(normalizeSample)
    .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.id.localeCompare(b.id));
  const liveIds = new Set((savedFabrics || []).map(f => str(f?.id)));
  const goneFabrics = new Map(list.filter(s => s.fabricId && s.article && !liveIds.has(s.fabricId)).map(s => [s.fabricId, s.article]));
  const ctx = { savedFabrics, devRequests, designSheets, goneFabrics };
  const entries = [];
  const sampleByKey = new Map();
  list.forEach(sample => {
    const item = sampleItemOf(sample, ctx) || { key: `id:${sample.id}`, article: sample.article, itemName: sample.itemName, devLink: null };
    const extra = sampleByKey.has(item.key);
    if (!extra) sampleByKey.set(item.key, sample);
    entries.push({ item, sample, extra });
  });
  const usesByKey = new Map();
  const refByKey = new Map();
  (labdips || []).forEach(raw => {
    const uses = cleanSampleUses(raw?.sampleUses);
    if (!uses.length) return;
    const item = sampleItemOf(raw, ctx);
    if (!item) return;
    if (!refByKey.has(item.key)) refByKey.set(item.key, { item, ref: sampleRefOf(raw) });
    const rows = usesByKey.get(item.key) || [];
    rows.push(...uses.map(u => {
      const roundNo = sampleUseRoundNo(u);
      return { ...u, id: `${raw.id}:${u.id}`, date: u.date || str(raw.requestDate), ldId: str(raw.id), ldNo: roundLdNo(raw.ldNo, roundNo) || str(raw.ldNo), roundNo };
    }));
    usesByKey.set(item.key, rows);
  });
  return { ctx, entries, sampleByKey, usesByKey, refByKey };
};

/** 고른 아이템의 지금 재고 — { item, sample, yd, state, lastAt(마지막에 적은 시각) } (아이템을 안 골랐으면 null) */
export const sampleInfoOf = (src, book) => {
  const item = sampleItemOf(src, book.ctx);
  if (!item) return null;
  const sample = book.sampleByKey.get(item.key) || null;
  const uses = book.usesByKey.get(item.key) || [];
  const yd = sampleStockYd(sample, uses);
  return { item, sample, yd, state: sampleStateOf(yd), lastAt: lastAtOf([...(sample?.moves || []), ...uses]) };
};

/** 이 L/D 원단의 시료를 마지막으로 넣고 쓰고 센 시각 (없으면 '') — L/D 투입 시각이 그보다 앞서지 않게. data: buildSampleBook 에 주는 것 */
export const lastSampleMoveAt = (ld, data) => sampleInfoOf(ld, buildSampleBook({ ...data, labdips: [] }))?.lastAt || '';

/**
 * L/D 작성 화면 시료 칸 — 지금 재고(저장된 값) · 지금 적은 투입 YD로 저장하면 남을 재고
 *  savedLd: 저장돼 있던 이 L/D 문서 (새 L/D면 null)
 *  반환 { …sampleInfoOf, after, note } (원단을 안 골랐으면 null)
 *   note: '' 고친 투입이 없음 | 'after' 저장하면 after YD 남음 | 'before' 넣기 · 맞추기 전에 쓴 시료라 재고 그대로 | 'unregistered' 재고에 넣은 적 없음
 */
export const labdipSampleStatus = (ld, savedLd, book) => {
  const info = sampleInfoOf(ld, book);
  if (!info) return null;
  const mine = cleanSampleUses(ld?.sampleUses);
  const saved = cleanSampleUses(savedLd?.sampleUses);
  const ydList = (list) => JSON.stringify(list.map(u => [u.id, u.yd]).sort());
  const savedKey = savedLd ? sampleItemOf(savedLd, book.ctx)?.key : '';
  const changed = ydList(mine) !== ydList(saved) || (mine.length > 0 && !!savedLd && savedKey !== info.item.key);
  if (!info.sample) return { ...info, after: null, note: changed && mine.length ? 'unregistered' : '' };
  const others = (book.usesByKey.get(info.item.key) || []).filter(u => !savedLd || u.ldId !== str(savedLd.id));
  const after = sampleStockYd(info.sample, [...others, ...stampSampleUses(mine, saved)]);
  // 투입 합계는 바뀌었는데 재고가 그대로면 — 넣기 · 맞추기 전에 쓴 시료
  const moreYd = round2(sumYd(mine) - (savedKey === info.item.key ? sumYd(saved) : 0));
  return { ...info, after, note: !changed ? '' : after === info.yd && moreYd !== 0 ? 'before' : 'after' };
};

// ── 목록 ──────────────────────────────────────────────────────
const rowOf = ({ item, sample, ref, uses = [], extra = false }) => {
  const timeline = sample ? sampleTimeline(sample, uses) : [];
  const yd = sample ? lastBalance(timeline) : null;
  const last = (list) => (list.length ? list[list.length - 1] : null);
  const moves = timeline.filter(r => r.kind !== 'ld');
  const spent = sample ? timeline.filter(r => r.kind === 'ld' || r.kind === 'out')
    : uses.map(u => ({ ...u, kind: 'ld' })).sort((a, b) => (a.at || LAST).localeCompare(b.at || LAST));
  return {
    key: extra ? `${item.key}#${sample.id}` : item.key,
    item, sample, ref, extra,
    registered: !!sample,
    yd,
    state: sampleStateOf(yd),
    timeline,
    lastAt: lastAtOf([...(sample?.moves || []), ...uses]),
    lastIn: last(moves.filter(r => r.kind === 'in')),
    lastCount: last(moves.filter(r => r.kind === 'count')),
    lastUse: last(spent),
    memo: sample?.memo || '',
    text: [item.article, item.itemName, item.devLink?.devNo, item.devLink?.buyer, sample?.memo, ...uses.map(u => u.ldNo)].map(str).join(' ').toUpperCase(),
  };
};
/** 시료 줄 순서 — Article 순서 (목록 · 찾기 같은 규칙) */
export const bySampleArticle = (a, b) => compareArticle(a.item.article, b.item.article) || a.key.localeCompare(b.key);

/** 시료 목록 줄 (Article 순서) — 넣어 둔 시료 + L/D에 투입했는데 시료를 넣은 적 없는 아이템 */
export const buildSampleRows = (book) => [
  ...book.entries.map(e => rowOf({ item: e.item, sample: e.sample, ref: sampleRefOf(e.sample), uses: e.extra ? [] : book.usesByKey.get(e.item.key) || [], extra: e.extra })),
  ...[...book.refByKey.entries()].filter(([key]) => !book.sampleByKey.has(key))
    .map(([key, { item, ref }]) => rowOf({ item, sample: null, ref, uses: book.usesByKey.get(key) || [] })),
].sort(bySampleArticle);

/** 찾기 — 시료를 넣은 적 없는 원단 · 개발 건도 '없음' 줄로 (term: 대문자, 빈칸이면 []) */
export const findUnregisteredRows = (book, rows, term) => {
  if (!term) return [];
  const known = new Set(rows.map(r => r.key));
  const found = new Map();
  const add = (ref) => {
    const item = sampleItemOf(ref, book.ctx);
    if (!item || known.has(item.key) || found.has(item.key)) return;
    const row = rowOf({ item, sample: null, ref });
    if (row.text.includes(term)) found.set(item.key, row);
  };
  (book.ctx.savedFabrics || []).filter(f => str(f?.article).trim()).forEach(f => add(sampleRefOf(fieldsFromFabric(f))));
  labdipDevOptions(book.ctx).options.forEach(o => add(sampleRefOf(fieldsFromDev(o))));
  return [...found.values()].sort(bySampleArticle);
};

// ── 저장 ──────────────────────────────────────────────────────
/** 입력 확인 — 문제가 있으면 알림 글자, 없으면 '' */
export const sampleMoveProblem = (type, yd) => {
  if (type === 'count') {
    const n = Number(str(yd).replace(/,/g, '').trim());
    if (str(yd).trim() === '' || !Number.isFinite(n) || n < 0) return '실제로 센 YD를 넣어 주세요. (하나도 없으면 0)';
    return n > 0 && round2(n) === 0 ? '0.01 YD부터 적을 수 있어요. (하나도 없으면 0)' : '';
  }
  return sampleYdOrNull(yd) === null ? `${SAMPLE_MOVES[type]?.ydLabel || 'YD'}를 넣어 주세요. (예: 5 또는 0.5)` : '';
};
export const sampleMoveYd = (yd) => round2(str(yd).replace(/,/g, '').trim());

/** 이 입력을 저장하면 남을 YD (지금 yd 는 등록 전이면 null) */
export const sampleAfterMove = (nowYd, type, yd) => balanceAfter(nowYd || 0, type, sampleMoveYd(yd));

/**
 * 기록 한 줄 붙이기 — doc: 저장소의 지금 문서 (없으면 null → 새 시료)
 *  existed: 화면에 있던 시료 — 그 사이 다른 사람이 지웠으면(doc 없음) undefined (되살리지 않음, '먼저 지운 기록' 알림)
 *  lastAt: 화면에서 본 마지막 기록 시각 (L/D 투입까지) — 적는 시각은 늘 그 뒤
 */
export const withSampleMove = (doc, { move, ref, now, by, existed = false, lastAt = '' }) => {
  if (!doc && existed) return undefined;
  const at = sampleTimeAfter(now, lastAtOf([...(doc?.moves || []), { at: lastAt }]));
  return {
    ...(doc || { memo: '', startAt: at, createdAt: now, authorName: by }),
    // 이미 있는 시료 — 이름은 지금 이름으로, 원단 연결은 비어 있을 때만 채움 (ARTICLE만 적어 넣었던 시료 → 나중에 Article을 바꿔도 따라감)
    ...(doc ? { article: ref.article, itemName: ref.itemName, fabricId: str(doc.fabricId) || ref.fabricId } : ref),
    moves: [...(doc?.moves || []), { ...move, at, by }],
    updatedAt: now,
    updatedBy: by,
  };
};
