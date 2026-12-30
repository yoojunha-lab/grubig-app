import { compareArticle } from './helpers';
import { getQuoteTierKeys, normalizeQuote, quoteMarket } from './quoteModel';
import { buyerPatch, partnerOfName } from './counselModel';
import { sameValue, takeUntouched } from './mergeDocs';

// ============================================================
// GRUBIG ERP - 견적서 '문서' 규칙 (저장 비교 · 두 PC 합치기 · 찾기 · 거르기 · 정렬 · 바이어 칸) — 2026-12-30
//  단가 계산은 quoteModel.js, 여기는 문서를 저장하고 목록에서 찾는 규칙만 (고객 상담 counselModel과 같은 모양)
// ============================================================

const str = (v) => String(v ?? '').trim();

// ------------------------------------------------------------
// 1. 저장 안 한 변경 비교
// ------------------------------------------------------------

// 칸 순서가 달라도 같은 값이면 같게 (저장소에서 온 문서는 칸 순서가 바뀌어 옴) · 없는 칸은 뺌
const ordered = (v) => {
  if (Array.isArray(v)) return v.map(ordered);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => [k, ordered(v[k])]));
};

/** 비교할 모양 — 번호 · 작성자 · 저장한 때는 빼고, 화면에서 고치는 칸만 */
export const quoteCompareShape = (quote) => {
  const { id: _id, createdAt: _createdAt, authorName: _authorName, updatedAt: _updatedAt, updatedBy: _updatedBy, ...rest } = normalizeQuote(quote) || {};
  return ordered({
    ...rest,
    buyerName: rest.buyerName || '', attention: rest.attention || '', remarks: rest.remarks || '',
    exchangeRate: rest.exchangeRate ?? null, items: rest.items || [], customItems: rest.customItems || [],
  });
};

// ------------------------------------------------------------
// 2. 두 PC가 같은 견적을 고칠 때 합치기
//  · 여기서 안 고친 칸은 저장소 값(그 사이 다른 PC가 고친 것)을 그대로 둠 (mergeDocs.takeUntouched)
//  · 품목은 한 줄씩 — 한쪽이 원단을 더 넣고 다른 쪽이 이익율을 고쳐도 둘 다 남음
//  · 단가의 바탕(시장 · 통화 · 환율 · 단위 · 방식 · 구간)이 서로 다르면 줄을 섞지 않고 견적 단가 전체를 한 묶음으로
//    (내수 원가 줄과 수출 원가 줄이 한 견적에 섞이지 않게). 외관검사 · 시험성적서 제외가 다르면 그 칸(기준 / 별도)을 한 묶음으로
//  · 같은 곳을 둘 다 고쳤으면 clashes에 이름을 적어 돌려줌 → 부르는 쪽이 물어봄 (단가가 말없이 바뀌지 않게)
// ------------------------------------------------------------

const PRICE_BASE = ['marketType', 'currency', 'exchangeRate', 'priceUnit', 'priceModel', 'marginAddCurrency'];
const STD = { label: '기준 견적', rows: 'items', excludes: ['excludeVisual', 'excludeChem'], terms: ['bulkMarginRate', 'marginAdd', 'shownTiers'], keyOf: (r) => r?.fabricId };
const CUSTOM = { label: '별도 견적', rows: 'customItems', excludes: ['customExcludeVisual', 'customExcludeChem'], terms: [], keyOf: (r) => r?.id };
const sectionKeys = (sec) => [...sec.excludes, ...sec.terms, sec.rows];
const PRICE_KEYS = [...PRICE_BASE, ...sectionKeys(STD), ...sectionKeys(CUSTOM)];
const SINGLES = [['date', '견적일'], ['validityOption', '유효기간'], ['remarks', '비고'], ['salesChannel', '거래 구분'], ['showSurchargeTable', '서차지 표 넣기']];

// 줄 이름표 — 예전 견적에는 같은 원단이 두 줄이거나 줄 id가 없을 수 있어서 몇 번째인지도 붙임
const rowKeys = (rows, keyOf) => {
  const seen = new Map();
  return (rows || []).map(r => {
    const k = String(keyOf(r));
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    return `${k}#${n}`;
  });
};

// 한 줄씩 합치기 — mine/before/stored는 비교 모양, mineRows/storedRows는 실제로 넣을 줄
const mergeRows = (keyOf, { mine, before, stored, mineRows, storedRows }) => {
  const index = (rows) => new Map(rowKeys(rows, keyOf).map((k, i) => [k, rows[i]]));
  const was = index(before);
  const theirs = index(stored);
  const theirRows = new Map(rowKeys(stored, keyOf).map((k, i) => [k, storedRows[i]]));
  const mineKeys = rowKeys(mine, keyOf);
  const rows = [];
  let took = false;
  let clash = false;
  mineKeys.forEach((k, i) => {
    const edited = !sameValue(mine[i], was.get(k));
    const same = sameValue(mine[i], theirs.get(k));
    if (edited || same) {
      // 내가 고친 줄 — 그쪽도 고쳤거나 지웠으면(다른 값이면) 부딪힘
      if (edited && !same && !sameValue(theirs.get(k), was.get(k))) clash = true;
      rows.push(mineRows[i]);
      return;
    }
    took = true;                                          // 안 고친 줄 — 그쪽에서 고친 값으로 (지웠으면 빠짐)
    if (theirRows.has(k)) rows.push(theirRows.get(k));
  });
  const have = new Set(mineKeys);
  theirRows.forEach((row, k) => {
    if (have.has(k)) return;
    if (!was.has(k)) { rows.push(row); took = true; }     // 그쪽에서 새로 넣은 줄
    else if (!sameValue(theirs.get(k), was.get(k))) clash = true;   // 나는 뺐는데 그쪽은 고침
  });
  return { rows, took, clash };
};

/**
 * @param mine   이 화면의 견적  @param before 불러왔을 때 모양 (quoteCompareShape)  @param stored 저장소 견적
 * @returns {{ quote, took: boolean, clashes: string[] }} took = 다른 쪽 값을 받은 칸이 있음 · clashes = 둘 다 고친 곳 (quote에는 이 화면 값)
 */
export const mergeQuote = (mine, before, stored) => {
  const m = quoteCompareShape(mine);
  const s = quoteCompareShape(stored);
  const values = normalizeQuote(stored);
  const quote = { ...mine };
  const clashes = [];
  if (sameValue(s, before)) return { quote, took: false, clashes };
  const ctx = { mine: m, before, stored: s, values };
  const bothEdited = (keys) => keys.some(k => !sameValue(m[k], before?.[k])) && keys.some(k => !sameValue(s[k], before?.[k])) && !keys.every(k => sameValue(m[k], s[k]));
  let took = false;
  // 한 묶음 통째로 — 안 고쳤으면 저장소 값, 둘 다 고쳤으면 부딪힘
  const takeGroup = (keys, label) => {
    if (takeUntouched(quote, [keys], ctx)) took = true;
    if (bothEdited(keys)) clashes.push(label);
  };

  SINGLES.forEach(([key, label]) => takeGroup([key], label));
  if (m.buyerName === s.buyerName) takeGroup(['attention'], '담당자');
  else takeGroup(['buyerName', 'attention'], '바이어');

  const sameBase = PRICE_BASE.every(k => sameValue(m[k], s[k])) && sameValue(getQuoteTierKeys(m), getQuoteTierKeys(s));
  if (!sameBase) takeGroup(PRICE_KEYS, '견적 단가');
  else [STD, CUSTOM].forEach(sec => {
    if (!sec.excludes.every(k => sameValue(m[k], s[k]))) { takeGroup(sectionKeys(sec), sec.label); return; }
    if (sec.terms.length) {
      if (takeUntouched(quote, sec.terms.map(k => [k]), ctx)) took = true;
      if (sec.terms.some(k => bothEdited([k]))) clashes.push('단가 조건');
    }
    const merged = mergeRows(sec.keyOf, { mine: m[sec.rows], before: before?.[sec.rows] || [], stored: s[sec.rows], mineRows: mine[sec.rows] || [], storedRows: values[sec.rows] || [] });
    quote[sec.rows] = merged.rows;
    if (merged.took) took = true;
    if (merged.clash) clashes.push(sec.label);
  });
  return { quote, took, clashes };
};

/** 저장할 때 기준 견적 품목 순서 — Article 순 (원단 목록과 같은 규칙). 별도 견적은 넣은 순서 그대로 */
export const sortQuoteItems = (items) => [...(items || [])].sort((a, b) => compareArticle(a.article, b.article));

// ------------------------------------------------------------
// 3. 목록 — 찾기 · 거르기 · 정렬
// ------------------------------------------------------------

export const quoteRowCounts = (q) => ({ std: (q?.items || []).length, custom: (q?.customItems || []).length });

/** 찾기 글자 — 바이어 · 담당자 · 비고 · 작성자 · 견적일 · Article · 원단명 */
export const quoteSearchText = (q) => [
  q.buyerName, q.attention, q.remarks, q.authorName, q.date,
  ...[...(q.items || []), ...(q.customItems || [])].flatMap(r => [r?.article, r?.itemName]),
].filter(Boolean).join(' ').toUpperCase();

export const blankQuoteFilters = () => ({ term: '', from: '', to: '', market: 'all', author: 'all' });
export const hasQuoteFilters = (f) => {
  const b = blankQuoteFilters();
  return Object.keys(b).some(k => f[k] !== b[k]);
};

/** 거르기 — 찾기는 띄어 쓴 낱말이 모두 들어 있는 견적 ('NIKE GB100' = 그 바이어의 그 원단). items: [{ id, q, text }] */
export const filterQuotes = (items, f) => {
  const words = str(f.term).toUpperCase().split(/\s+/).filter(Boolean);
  return (items || []).filter(({ q, text }) => {
    if (!words.every(w => text.includes(w))) return false;
    if (f.from && !(str(q.date) >= f.from)) return false;
    if (f.to && !(str(q.date) && str(q.date) <= f.to)) return false;
    if (f.market !== 'all' && quoteMarket(q) !== f.market) return false;
    if (f.author !== 'all' && str(q.authorName) !== f.author) return false;
    return true;
  });
};

/** 최신순 — 견적일, 같은 날은 나중에 만든 것 먼저 */
export const sortQuotes = (items) => [...(items || [])].sort((a, b) =>
  str(b.q.date).localeCompare(str(a.q.date)) || (Number(b.id) || 0) - (Number(a.id) || 0));

/** 작성자 이름들 — 많이 쓴 순 */
export const quoteAuthors = (quotes) => {
  const count = new Map();
  (quotes || []).forEach(q => { const n = str(q?.authorName); if (n) count.set(n, (count.get(n) || 0) + 1); });
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n);
};

// ------------------------------------------------------------
// 4. 바이어 칸 — 고르면 담당자가 거래처 값으로 (고객 상담 counselModel.buyerPatch와 같은 규칙, 담당자는 견적서처럼 대문자)
// ------------------------------------------------------------

export const quoteBuyerPatch = (q, partner) => {
  const { buyerName, contact } = buyerPatch({ buyerName: q?.buyerName, contact: q?.attention }, partner);
  return { buyerName, attention: contact.toUpperCase() };
};

/** 바이어를 직접 적고 칸을 나갔을 때 — 거래처에 있는 이름이면 고른 것과 같음. 없는 이름이면 앞 거래처에서 자동으로 온 담당자만 지움 (이름은 화면에 보이는 대로 대문자 — 바이어에게 나가는 견적서와 같게) */
export const typedQuoteBuyerPatch = (q, before, partners) => {
  const buyerName = str(q?.buyerName);
  const partner = partnerOfName(partners, buyerName);
  if (partner) return quoteBuyerPatch({ ...q, buyerName: before }, partner);
  const auto = str(partnerOfName(partners, before)?.contact).toUpperCase();
  const moved = str(before).toUpperCase() !== buyerName.toUpperCase();
  return { buyerName: buyerName.toUpperCase(), attention: moved && auto && auto === str(q?.attention).toUpperCase() ? '' : q?.attention || '' };
};
