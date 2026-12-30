import { useLayoutEffect } from 'react';

// ============================================================
// 적는 칸에 딸린 목록의 자리 — 칸 바로 아래, 자리가 모자라면 위 (2026-12-30)
//  목록은 document.body 에 그려 두고(포털) 화면 기준으로 놓음 → 스크롤되는 창 · 표 안에서도 잘리지 않음
//  스크롤 · 창 크기가 바뀌면 칸을 따라가고, 휴대폰 자판이 올라오면 자판 위 보이는 자리 안에서만
//  쓰는 곳: 생산 현황표 추천 목록(order/sheet/SheetCells) · 찾아 고르는 칸(common/SearchableSelect)
//  anchorRef(적는 칸) · listRef(목록 — 스크롤되는 상자. 처음에는 visibility: hidden 으로 그릴 것)
// ============================================================
const MARGIN = 8;
const GAP = 2;

export const useFloatingList = (anchorRef, listRef, { minWidth = 240, maxHeight = 288 } = {}) => {
  useLayoutEffect(() => {
    const place = (e) => {
      const anchor = anchorRef.current;
      const el = listRef.current;
      if (!anchor || !el) return;
      if (e?.target instanceof Node && el.contains(e.target)) return; // 목록 안을 스크롤하는 중
      const vv = window.visualViewport;
      const top0 = (vv ? vv.offsetTop : 0) + MARGIN;
      const bottom0 = (vv ? vv.offsetTop + vv.height : window.innerHeight) - MARGIN;
      const r = anchor.getBoundingClientRect();
      const w = Math.min(Math.max(r.width, minWidth), window.innerWidth - MARGIN * 2);
      const left = Math.max(MARGIN, Math.min(r.left, window.innerWidth - w - MARGIN));
      el.style.width = `${w}px`;
      el.style.left = `${left}px`;
      const want = Math.min(el.scrollHeight + 2, maxHeight); // + 2: 위아래 테두리
      const below = bottom0 - (r.bottom + GAP);
      const above = r.top - GAP - top0;
      const down = want <= below || below >= above;
      const h = Math.min(want, Math.max(down ? below : above, 80));
      el.style.maxHeight = `${h}px`;
      el.style.top = `${down ? r.bottom + GAP : r.top - GAP - h}px`;
      el.style.visibility = 'visible';
    };
    place();
    const vv = window.visualViewport;
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    vv?.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      vv?.removeEventListener('resize', place);
    };
  });
};
