import { useLayoutEffect, useRef, useState } from 'react';

// ============================================================
// 목록 상자가 넓은지 — 넓으면 칸을 더 보여 주고, 좁으면 칸 · 글자를 줄여서 가로로 안 넘치게 (2026-12-30)
//  화면 크기(xl:)로 정하면 [글자 크기] '아주 크게'에서 칸이 넘쳐, 실제 상자 폭(확대를 뺀 폭)으로 정함
//  쓰는 법: const [boxRef, wide] = useWideBox(1120); <div ref={boxRef} className="overflow-x-auto">…
//  상자가 안 보이는 동안(휴대폰 화면의 PC 표)은 그대로 둠
// ============================================================
export const useWideBox = (min) => {
  const ref = useRef(null);
  const [wide, setWide] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { if (el.clientWidth) setWide(el.clientWidth >= min); };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [min]);
  return [ref, wide];
};
