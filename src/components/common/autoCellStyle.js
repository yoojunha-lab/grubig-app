// ============================================================
// 자동 계산 칸 — ERP 전체 한 규칙 (대표님 2026-12-20 '입력한 값을 토대로 자동으로 계산해 줄 수 있는 칸은 파랑으로 칠해줘')
//  · 비어 있어서 계산한 값을 쓰는 칸 = 하늘색 바탕 + 진한 파랑 굵은 글자 (칸에 보이는 '= 240' — 비워 두면 이 값)
//  · 직접 적으면 흰 칸 (적은 값을 써요)
//  · 직접 적은 값이 계산한 값과 3% 넘게 다르면 칸 오른쪽에 작게 '자동 240' (autoGapText)
//  계산만 보여 주는 칸(적는 칸이 아닌 것 — 분석표 '→ 중량' CalcCell)도 같은 하늘색
//  · 자동으로 나오는 칸의 **이름 칸**은 늘 파랑 (값을 적었든 안 적었든 — '이 칸은 자동으로 나와요', 대표님 2026-12-20 2차)
//    값 칸(하늘색)보다 조금 진한 바탕 + 진한 파랑 글자 — 설계서 서식 칸 SheetCells.Th auto · 표 머리 칸 AUTO_LABEL · 칸 위 이름 AUTO_LABEL_PILL
//  쓰는 곳: 설계서 서식 칸 SheetCells.TInput(auto · autoGap) — 분석표 ② · ④ 칸 · 설계서 생산 G/YD /
//          분석표 NumCell · CountInput(auto) — 루프장 · 드래프트 · 설계 번수 / 설계서 단가 탭 원단 MOQ · MCQ (FabricLotQtyInputs)
//  (docs/terminology.md §5-B '자동 계산 칸은 파랑')
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 글자 · 함수는 따로 (devTableStyle.js 와 같은 방식)
// ============================================================

// 비어 있어서 계산한 값을 쓰는 칸 — 바탕 + 흐린 글자(placeholder)를 진한 파랑 굵게
export const AUTO_FILL = 'bg-sky-50/70 placeholder-sky-800 placeholder:font-bold';
// 테두리가 있는 작은 칸 (표 안 숫자 칸 · 단가 탭 칸)
export const AUTO_BORDER = 'border-sky-200';
// 계산만 보여 주는 칸(못 적는 칸) 바탕 — 칸 부품(Td)의 흰 바탕을 이기게 ! (분석표 '→ 중량' · 설계서 섬유 혼용률 · 침수 계산 값)
export const AUTO_CALC_BG = '!bg-sky-50/70';
// 계산한 값 글자 (진한 파랑 굵게)
export const AUTO_VALUE_TEXT = 'text-sky-800 font-bold';
// 자동으로 나오는 칸의 이름 칸 (설계서 서식 칸 Th auto · 표 머리 칸 th) — 값 칸보다 조금 진하게
export const AUTO_LABEL = 'bg-sky-100 text-sky-900';
// 칸 위에 붙는 작은 이름 (설계서 단가 탭 원단 MOQ · MCQ) — 같은 색 작은 띠
export const AUTO_LABEL_PILL = 'bg-sky-100 text-sky-900 rounded px-1';
// 이름 칸 마우스 글자 (이름 칸에 따로 설명이 없을 때)
export const AUTO_LABEL_TITLE = '자동으로 나오는 칸 — 비워 두면 계산한 값(하늘색)을 써요 · 직접 적으면 적은 값';
// 안내 줄 글자 (SheetCells.AutoLegend)
export const AUTO_LEGEND_TEXT = '파랑 이름 칸 = 비워 두면 자동으로 계산돼요';
// 직접 적은 값 옆 '자동 240'
export const AUTO_GAP_TEXT = 'text-[10px] font-mono font-bold text-sky-700 whitespace-nowrap';
// 이만큼(%) 넘게 다르면 '자동 240'을 보여 줘요
export const AUTO_GAP_PCT = 3;

/** 빈 칸인지 (0은 적은 값) */
export const isBlankValue = (v) => v == null || String(v).trim() === '';

// 계산한 값이 있는지 — 숫자는 0 · 계산 못 함(NaN)이면 없음 (2026-12-20 디버깅 — 0도 파랑이 되던 것)
const hasAutoValue = (v) => (typeof v === 'number' ? Number.isFinite(v) && v !== 0 : v !== false && !isBlankValue(v));

/** 파랑으로 칠할지 — 칸이 비어 있고 계산한 값이 있을 때 */
export const autoFillOn = (value, autoValue) => isBlankValue(value) && hasAutoValue(autoValue);

/**
 * 직접 적은 값이 계산한 값과 다를 때 보여 줄 글자 — '자동 240' (같으면 '')
 *  숫자: 3% 넘게 다르면 · 글자(혼용률): 띄어쓰기 · 대소문자 빼고 다르면
 *  label: 보여 줄 계산 값 글자 (안 주면 auto 그대로 — 숫자는 쉼표 · 소수점을 맞춰서 넘겨 주세요)
 */
export const autoGapText = (typed, auto, label = auto) => {
  if (isBlankValue(typed) || isBlankValue(auto)) return '';
  const a = Number(auto);
  const b = Number(typed);
  if (Number.isFinite(a) && Number.isFinite(b)) {
    if (!(a > 0)) return '';
    return Math.abs(b / a - 1) * 100 > AUTO_GAP_PCT ? `자동 ${label}` : '';
  }
  const norm = (s) => String(s).replace(/\s+/g, '').toUpperCase();
  return norm(typed) === norm(auto) ? '' : `자동 ${label}`;
};
