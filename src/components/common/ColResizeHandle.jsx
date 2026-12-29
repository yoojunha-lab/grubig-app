// ============================================================
// 표 머리글 경계선 손잡이 — 끌어서 칸 폭 조절 (hooks/useColWidths 와 같이)
// ------------------------------------------------------------
//  머리글 <th> 는 relative/sticky 여야 함 (손잡이가 그 안에 붙음)
//  edge: 'right' = 이 칸의 오른쪽 끝(기본) / 'left' = 왼쪽 끝 — 앞 칸의 폭 (경계선 어느 쪽을 잡아도 되게 둘 다 둠)
//  오른쪽 손잡이는 경계선(1~2px 테두리)까지 덮음 — 선 바로 위를 잡아도 되게
//  props: label(폭이 바뀌는 칸 이름), handlers(useColWidths.handleProps(폭이 바뀌는 칸)), edge
// ============================================================
export const ColResizeHandle = ({ label = '', handlers, edge = 'right' }) => (
  <span
    {...handlers}
    onClick={e => e.stopPropagation()}
    title={`${label ? `${label} — ` : ''}끌어서 칸 폭 조절 · 두 번 누르면 원래 폭`}
    className={`absolute top-0 z-10 h-full cursor-col-resize touch-none select-none after:absolute after:inset-y-1 after:w-0.5 after:rounded after:bg-transparent hover:after:bg-teal-500 active:after:bg-teal-600 ${
      edge === 'left' ? 'left-0 w-1.5 after:left-0' : '-right-0.5 w-2.5 after:right-0.5'
    }`}
  />
);

export default ColResizeHandle;
