// ============================================================
// 화면 설정 기억 (이 컴퓨터 — localStorage) 읽기
//  같은 화면을 둘로 나눴을 때(생산 현황 메인 / 샘플 — 2026-12-30) 새 이름으로 저장한 값이 아직 없으면 예전 같이 쓰던 값에서 시작
//  → 나눈 첫날에도 칸 숨김 · 칸 폭 · 정렬이 쓰던 그대로. 한쪽을 바꾸면 그때부터 그쪽만 따로 저장됨 (예전 값은 고치지 않음)
//  쓰는 곳: pages/OrderListPage · order/sheet/ProductionSheet · order/gantt/OrderGantt · hooks/useZoomPref · hooks/useColWidths
// ============================================================
/** 저장된 글자 그대로 — 없거나 못 읽는 환경이면 null */
export const readPref = (key, oldKey = '') => {
  try {
    return localStorage.getItem(key) ?? (oldKey ? localStorage.getItem(oldKey) : null);
  } catch {
    return null;
  }
};
