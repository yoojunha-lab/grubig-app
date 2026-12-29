// ============================================================
// 두 PC가 같은 문서를 고칠 때 합치기 — 공용 (고객 상담 counselModel.mergeCounsel · LAB-DIP labdipModel.mergeLabdip, 2026-12-30)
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
