import { useLayoutEffect, useRef } from 'react';

// ============================================================
// 상세 왼쪽 목록 — 지금 보는 줄이 목록 상자 안에서 보이게 (고객 상담 · 견적서 공용)
//  이전/다음으로 넘어가도 따라감 · 페이지를 넘기면 맨 위부터 (보는 줄이 그 페이지에 있으면 그 줄이 보이게)
//  상자만 움직임 — scrollIntoView 는 페이지까지 움직여서 안 씀. 상자 안 머리줄(thead sticky)에 가리지 않게 그만큼 뺌
//  반환: boxRef(스크롤 상자) · currentRef(지금 보는 줄)
// ============================================================
export const useCurrentRowInView = (currentId, page) => {
  const boxRef = useRef(null);
  const currentRef = useRef(null);
  useLayoutEffect(() => { if (boxRef.current) boxRef.current.scrollTop = 0; }, [page]);   // 아래 '보이게'보다 먼저
  useLayoutEffect(() => {
    const box = boxRef.current;
    const row = currentRef.current;
    if (!box || !row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const head = box.querySelector('thead')?.getBoundingClientRect().height || 0;
    if (r.top < b.top + head) box.scrollTop -= b.top + head - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [currentId, page]);
  return { boxRef, currentRef };
};
