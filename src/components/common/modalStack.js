// ============================================================
// 겹쳐 뜬 창 가운데 맨 위 창 · Esc = 맨 위 창 하나만 닫기 (2026-12-30)
//  예전엔 Esc 로 닫히는 창과 안 닫히는 창이 섞여 있었고, 두 창이 한꺼번에 닫히지 않게 창마다 따로 막아야 했음
//  → ModalBackdrop 이 뜰 때 닫는 방법을 여기 적어 두고, Esc 를 누르면 맨 위 창의 것만 부름 (× · 바깥 누르기와 같은 닫기 — 고친 게 있으면 묻는 것도 같음)
//  · 닫는 방법을 안 준 창(설계서 창 · 사유 창)이 맨 위면 아무 일도 없음 — 아래 창이 대신 닫히지 않음
//  · 창보다 먼저 받는 것: 펼친 목록 · 고치던 칸(각자 preventDefault · stopPropagation) · 작은 창 PopoverShell(캡처 단계)
// ============================================================
const closers = new Map();   // 창(배경) 요소 → 지금 닫는 방법을 돌려주는 함수

const zOf = (el) => Number(getComputedStyle(el).zIndex) || 0;
//  z 숫자가 큰 쪽이 위, 같으면 나중에 그려진 쪽
const isAbove = (a, b) => {
  const gap = zOf(a) - zOf(b);
  return gap !== 0 ? gap > 0 : !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
};
const topModal = () => [...closers.keys()].reduce((top, el) => (!top || isAbove(el, top) ? el : top), null);

const onKey = (e) => {
  if (e.key !== 'Escape' || e.repeat || e.isComposing || e.defaultPrevented) return;
  const close = closers.get(topModal())?.();
  if (!close) return;
  e.preventDefault();
  close();
};

/** 창이 뜰 때 — 돌려주는 함수는 창이 사라질 때 부름 */
export const registerModal = (el, getClose) => {
  if (closers.size === 0) document.addEventListener('keydown', onKey);
  closers.set(el, getClose);
  return () => {
    closers.delete(el);
    if (closers.size === 0) document.removeEventListener('keydown', onKey);
  };
};

/** 이 작은 창(PopoverShell) 위에 다른 창이 떠 있는지 — 떠 있으면 Esc 는 그 창 것 */
export const isUnderModal = (el) => {
  const top = topModal();
  return !!top && !!el && isAbove(top, el);
};
