// ============================================================
// 두 PC가 같은 문서를 고칠 때 합치기 — 공용 (고객 상담 counselModel.mergeCounsel · LAB-DIP labdipModel.mergeLabdip · 견적서 quoteDocModel.mergeQuote · 원사 yarnDocModel.mergeYarn
//   · 비축사 stockYarnModel.mergeStock · PI piDocModel.mergePI · 선염 계산기 yarnDyeCalc.mergeCalc, 2026-12-30)
//  문서를 통째로 덮어쓰는 저장이라, 열어 둔 화면에서 안 고친 칸은 저장소 값(다른 PC가 그 사이 고친 것)을 그대로 둬야 함
//  세 가지를 비교: before(불러왔을 때) · mine(지금 화면) · stored(저장소) — 모두 '저장할 모양'으로
// ============================================================

export const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 묶음마다: 여기서 하나도 안 고쳤고(처음 모양 그대로) 저장소가 다르면 저장소 값으로 바꿈
 * @param out    고칠 대상 (화면 값의 복사본)
 * @param groups [['칸'], ['같이', '움직이는', '칸']]
 * @param values 저장소에서 실제로 넣을 값
 * @returns {boolean} 하나라도 받았으면 true
 */
export const takeUntouched = (out, groups, { mine, before, stored, values }) => {
  const same = (a, b, k) => sameValue(a?.[k], b?.[k]);
  const taken = groups.filter(keys => keys.every(k => same(mine, before, k)) && !keys.every(k => same(mine, stored, k)));
  taken.flat().forEach(k => { out[k] = values[k]; });
  return taken.length > 0;
};

/**
 * 같은 곳을 둘 다 고쳤을 때 묻는 글 (window.confirm — 견적서 · 원사 · 비축사 · PI · 선염 계산기)
 * @param what 문서 이름 ('견적서')  @param by 그 사이 저장한 사람 이름 (모르면 비움)
 */
export const clashQuestion = (what, clashes, by = '') => (
  `그 사이 ${by ? `${by} 님도` : '다른 곳에서도'} 이 ${what}의 같은 곳을 고쳤어요: ${clashes.join(' · ')}\n\n`
  + '[확인] 지금 화면 값으로 저장 (그쪽에서 고친 값은 없어져요)\n[취소] 저장하지 않고 그대로 두기'
);
/** 저장 알림 뒤에 붙이는 말 — 다른 곳에서 고친 칸을 같이 남겼을 때 */
export const TOOK_NOTE = ' (그 사이 다른 곳에서 고친 칸도 그대로 남겼어요)';

// 줄 이름표 — 예전 문서에는 같은 이름표가 두 줄이거나 id가 없을 수 있어서 몇 번째인지도 붙임
const rowKeys = (rows, keyOf) => {
  const seen = new Map();
  return (rows || []).map(r => {
    const k = String(keyOf(r));
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    return `${k}#${n}`;
  });
};

/**
 * 줄이 여러 개인 칸을 한 줄씩 합치기 (견적 품목 · 원사 공급처) — 한쪽이 줄을 더하고 다른 쪽이 다른 줄을 고쳐도 둘 다 남음
 * @param keyOf 줄 → 이름표(id)
 * @param rows  mine · before · stored = 비교할 모양 / mineRows · storedRows = 실제로 넣을 줄 (같은 차례)
 * @returns {{ rows, took: boolean, clashRows: Object[] }} took = 다른 쪽 줄을 받음 · clashRows = 둘 다 고친 줄 (rows에는 이 화면 줄 — 이 화면에서 뺀 줄이면 그쪽 줄)
 */
export const mergeRows = (keyOf, { mine, before, stored, mineRows, storedRows }) => {
  const index = (rows) => new Map(rowKeys(rows, keyOf).map((k, i) => [k, rows[i]]));
  const was = index(before);
  const theirs = index(stored);
  const theirRows = new Map(rowKeys(stored, keyOf).map((k, i) => [k, storedRows[i]]));
  const mineKeys = rowKeys(mine, keyOf);
  const rows = [];
  const clashRows = [];
  let took = false;
  mineKeys.forEach((k, i) => {
    const edited = !sameValue(mine[i], was.get(k));
    const same = sameValue(mine[i], theirs.get(k));
    if (edited || same) {
      // 내가 고친 줄 — 그쪽도 고쳤거나 지웠으면(다른 값이면) 부딪힘
      if (edited && !same && !sameValue(theirs.get(k), was.get(k))) clashRows.push(mineRows[i]);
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
    else if (!sameValue(theirs.get(k), was.get(k))) clashRows.push(row);   // 나는 뺐는데 그쪽은 고침
  });
  return { rows, took, clashRows };
};
