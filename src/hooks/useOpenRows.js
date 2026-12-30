import { useCallback, useState } from 'react';

// ============================================================
// 표에서 ▸로 펼친 줄들 — 고객 상담 · 견적서 · 개발/설계 현황 · 원단 관리 · 원사 라이브러리 목록 공용 (버튼은 components/common/ExpandButton)
//  펼친 것은 기억하지 않음 (화면을 다시 열면 모두 접힘)
//  toggle 은 늘 같은 함수 — 줄을 memo 로 그리는 표(원단 관리)에서 다른 줄이 괜히 다시 그려지지 않게
// ============================================================
export const useOpenRows = () => {
  const [openIds, setOpenIds] = useState(() => new Set());
  const toggle = useCallback((id) => setOpenIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  /** 한꺼번에 — 펼칠 줄들만 남김 (빈 목록이면 모두 접기) */
  const setAll = useCallback((ids) => setOpenIds(new Set(ids)), []);
  return { openIds, toggle, setAll };
};
