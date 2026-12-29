// ============================================================
// 긴 목록을 페이지로 나누기 (대표님 요청 2026-12-30 — 상담 목록 30개 · 원단 추가 창 20개)
//  계산만 — 버튼은 components/common/Pager. 페이지는 1부터
// ============================================================

/** 모두 몇 페이지인지 (없어도 1) */
export const pageCountOf = (total, size) => Math.max(1, Math.ceil((Number(total) || 0) / size));

/** 있는 페이지로 맞춤 — 거르거나 지워서 줄어든 뒤 없는 페이지에 남지 않게 */
export const clampPage = (page, total, size) => Math.min(Math.max(1, Math.floor(Number(page)) || 1), pageCountOf(total, size));

/** 그 페이지에 보일 것만 */
export const pageSlice = (list, page, size) => {
  const p = clampPage(page, list.length, size);
  return list.slice((p - 1) * size, p * size);
};

/** index 번째(0부터) 것이 있는 페이지 */
export const pageOfIndex = (index, size) => Math.floor(Math.max(0, index) / size) + 1;

/**
 * 버튼에 보일 페이지 번호 — 많으면 처음 · 끝 · 지금 둘레만, 사이는 '…' (null)
 *  slots: 자리 수(5 이상 홀수) — 페이지를 넘겨도 자리 수가 같아서 버튼이 안 움직임. 예) 7자리 · 20페이지 중 9 → 1 … 8 9 10 … 20
 */
export const pageNumbers = (page, pages, slots = 7) => {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i + 1);
  const near = slots - 2;                      // 한쪽 끝에 붙었을 때 이어서 보일 수
  const range = (from, n) => Array.from({ length: n }, (_, i) => from + i);
  if (page < near) return [...range(1, near), null, pages];
  if (page > pages - near + 1) return [1, null, ...range(pages - near + 1, near)];
  const mid = slots - 4;
  return [1, null, ...range(page - Math.floor(mid / 2), mid), null, pages];
};
