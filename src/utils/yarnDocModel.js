import { cleanYarnName } from './helpers';
import { defaultSupplierOf } from './costModel';
import { normalizeFibers } from './fiberContent';
import { mergeRows, sameValue, takeUntouched } from './mergeDocs';

// ============================================================
// 원사 '문서' 규칙 — 창에 띄울 모양 · 두 PC 합치기 · 단가 기록 (2026-12-30, 견적서 quoteDocModel · 고객 상담 counselModel과 같은 방식)
//  예전엔 창을 열었을 때의 값으로 원사 전체를 덮어써서, 창을 연 사이 다른 곳(다른 PC · 업체별 일괄변경 · 엑셀 등록)에서 바뀐
//  단가 · 운반비가 메모만 고쳐 저장해도 예전 값으로 되돌아갔음 — 원사 단가는 모든 원단 원가에 바로 들어가는 값
//  · 이 화면에서 안 고친 칸은 저장소 값 그대로 · 공급처는 한 줄씩 · 같은 곳을 둘 다 고쳤으면 clashes에 이름 → 부르는 쪽이 물어봄
// ============================================================

const str = (v) => String(v ?? '').trim();

// 대표 표시가 없는 예전 원사 — 원가를 계산하는 줄(첫 줄 — costModel.defaultSupplierOf)이 창에도 대표로 보이게
const withDefault = (suppliers) => (suppliers.some(s => s.isDefault) ? suppliers : suppliers.map((s, i) => ({ ...s, isDefault: i === 0 })));

/** 저장된 원사 → 창에 띄울 값 (공급처가 없던 아주 예전 원사는 원사에 적힌 단가로 한 줄) */
export const yarnFormOf = (yarn) => ({
  category: yarn?.category || '소모', name: yarn?.name || '', remarks: yarn?.remarks || '',
  fibers: normalizeFibers(yarn?.fibers).map(f => ({ ...f })),
  suppliers: yarn?.suppliers?.length > 0
    ? withDefault(yarn.suppliers)
    : [{ id: 'sup_legacy', name: yarn?.supplier || '기본업체', currency: yarn?.currency || 'KRW', price: yarn?.price || 0, tariff: yarn?.tariff || 0, freight: yarn?.freight || 0, history: yarn?.history || [], isDefault: true }],
});

// 비교할 모양 — 대표 표시 · 단가 기록은 줄에서 빼고 따로 (대표를 바꾼 것만으로 단가까지 부딪힌 걸로 안 보게)
const supplierShape = (s) => {
  const isImport = s?.isImport === true;
  return {
    id: String(s?.id ?? ''), name: str(s?.name).toUpperCase(), currency: s?.currency || 'KRW',
    price: s?.price === '' || s?.price == null ? '' : Number(s.price) || 0,
    tariff: Number(s?.tariff) || 0, freight: Number(s?.freight) || 0,
    isImport, importCountry: isImport ? str(s?.importCountry) : '',
  };
};
const shapeOf = (form) => ({
  category: str(form?.category).toUpperCase(), name: cleanYarnName(form?.name), remarks: str(form?.remarks),
  fibers: normalizeFibers(form?.fibers),
  defaultId: String(defaultSupplierOf(form)?.id ?? ''),
  suppliers: (form?.suppliers || []).map(supplierShape),
});

const SINGLES = [['category', '분류'], ['name', '원사명'], ['remarks', '메모'], ['fibers', '섬유 조성']];
const rowLabel = (s) => `공급처 ${str(s?.name) || '(이름 없음)'}`;
const byId = (list, id) => (list || []).find(s => String(s?.id) === String(id));

// 단가 기록 — 저장소 기록에서 이 화면에서 지운 것만 뺌 (그 사이 다른 곳에서 붙은 기록은 남음)
const historyKey = (h) => `${h?.date}|${h?.price}`;
const mergeHistory = (mine, before, stored) => {
  const removed = new Map();
  (before || []).forEach(h => removed.set(historyKey(h), (removed.get(historyKey(h)) || 0) + 1));
  (mine || []).forEach(h => removed.set(historyKey(h), (removed.get(historyKey(h)) || 0) - 1));
  return (stored || []).filter(h => {
    const left = removed.get(historyKey(h)) || 0;
    if (left > 0) removed.set(historyKey(h), left - 1);
    return left <= 0;
  });
};

/**
 * @param mine 이 창의 값  @param before 창을 열었을 때 값  @param stored 저장소의 지금 원사 (문서)
 * @returns {{ yarn, took: boolean, clashes: string[] }} took = 다른 곳에서 고친 값을 받은 칸이 있음 · clashes = 둘 다 고친 곳 (yarn에는 이 창의 값)
 */
export const mergeYarn = (mine, before, stored) => {
  const theirs = yarnFormOf(stored);
  const [m, b, s] = [mine, before, theirs].map(shapeOf);
  const yarn = { ...mine };
  const clashes = [];
  const bothEdited = (k) => !sameValue(m[k], b[k]) && !sameValue(s[k], b[k]) && !sameValue(m[k], s[k]);

  let took = takeUntouched(yarn, SINGLES.map(([k]) => [k]), { mine: m, before: b, stored: s, values: theirs });
  SINGLES.forEach(([k, label]) => { if (bothEdited(k)) clashes.push(label); });

  const merged = mergeRows(r => r?.id, {
    mine: m.suppliers, before: b.suppliers, stored: s.suppliers,
    mineRows: mine.suppliers || [], storedRows: theirs.suppliers,
  });
  if (merged.took) took = true;
  let rows = merged.rows;
  merged.clashRows.forEach(r => clashes.push(rowLabel(r)));

  // 두 곳에서 같은 업체를 새로 넣었으면 한 줄만 (한 원사에 같은 업체 두 줄 금지) — 값이 다르면 물어봄
  const nameOf = (r) => str(r?.name).toUpperCase();
  const mineNew = rows.filter(r => !byId(theirs.suppliers, r.id) && nameOf(r));
  rows = rows.filter(r => {
    if (byId(mine.suppliers, r.id)) return true;
    const twin = mineNew.find(x => nameOf(x) === nameOf(r));
    if (!twin) return true;
    if (!sameValue({ ...supplierShape(twin), id: '' }, { ...supplierShape(r), id: '' })) clashes.push(rowLabel(r));
    return false;
  });
  // 서로 다른 업체를 지워서 하나도 안 남으면 이 창의 줄을 그대로 두고 물어봄 (공급처가 없으면 단가도 없음)
  if (rows.length === 0 && mine.suppliers?.length > 0) {
    rows = mine.suppliers;
    clashes.push('공급처');
  }

  // 대표 공급처 — 이 창에서 안 바꿨으면 저장소 대표를 따름. 여기서 고른 대표를 그쪽에서 지웠으면 그 줄을 되살리고 물어봄
  const mineChose = m.defaultId !== b.defaultId;
  if (bothEdited('defaultId')) clashes.push('대표 공급처');
  if (!mineChose && s.defaultId !== b.defaultId) took = true;
  const defaultId = mineChose ? m.defaultId : s.defaultId;
  if (mineChose && !byId(rows, defaultId) && byId(mine.suppliers, defaultId)) {
    rows = [...rows, byId(mine.suppliers, defaultId)];
    clashes.push('대표 공급처');
  }
  const at = Math.max(0, rows.findIndex(r => String(r.id) === defaultId));
  yarn.suppliers = rows.map((r, i) => {
    const kept = byId(theirs.suppliers, r.id);
    return {
      ...r, isDefault: i === at,
      history: kept ? mergeHistory((byId(mine.suppliers, r.id) || kept).history, (byId(before?.suppliers, r.id) || kept).history, kept.history) : (r.history || []),
    };
  });
  return { yarn, took, clashes: [...new Set(clashes)] };
};

/**
 * 단가 기록 붙이기 — 예전 단가(old)와 다르면 오늘 날짜로 맨 앞에. 새로 넣은 공급처는 첫 단가를 기록
 * @param old 저장소의 같은 공급처 줄 (없으면 새 줄)
 */
export const withPriceHistory = (supplier, old, today) => {
  const history = [...(supplier.history || [])];
  const hasPrice = supplier.price !== '' && supplier.price !== undefined && supplier.price !== null;
  const changed = old ? Number(old.price) !== Number(supplier.price) : history.length === 0;
  return { ...supplier, history: hasPrice && changed ? [{ date: today, price: Number(supplier.price) }, ...history] : history };
};
