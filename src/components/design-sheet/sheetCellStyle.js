// ============================================================
// 설계서 서식 칸 글자 · 폭 규칙 (함수 · 글자만 — 칸 부품은 SheetCells.jsx, 2026-12-20)
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 따로 (devTableStyle.js 와 같은 방식)
// ============================================================

//  span: PC 칸 수 · sm: 폰 칸 수 (안 주면 PC와 같음 — 설계서 탭 칸 묶음은 폰 4칸 · PC 8칸, index.css .sheet-cell, 2026-12-18)
export const cellSpan = (span, sm) => ({ '--span': span, ...(sm ? { '--span-sm': sm } : {}) });

// 값 칸 기본 글자 (12px · 조금 굵게) — 칸마다 크기 · 굵기를 따로 주면 (원단명 text-sm · 숫자 font-black …) 기본값은 빼요
//  (Tailwind 는 같은 속성 클래스 둘이면 어느 쪽이 이길지 순서를 못 믿어서 — 2026-12-18)
const TEXT_SIZE_CLS = /(^|\s)text-(xs|sm|base|lg|xl|\[\d+px\])(?=\s|$)/;
const FONT_WEIGHT_CLS = /(^|\s)font-(normal|medium|semibold|bold|extrabold|black)(?=\s|$)/;
export const valueText = (cls = '') => `${TEXT_SIZE_CLS.test(cls) ? '' : 'text-xs'} ${FONT_WEIGHT_CLS.test(cls) ? '' : 'font-semibold'}`;

// 칸 묶음 제목 — 왼쪽 색 막대 + 한국어 제목 + 회색 영어 (설계서 · 단가 탭 · 분석표 같은 모양)
//  묶음 사이를 조금 띄움 (mt-4 — 맨 처음 제목은 0, 2026-12-18 가독성)
export const SECTION_TITLE = 'text-sm font-extrabold text-slate-800 mt-4 first:mt-0 mb-2 flex items-center gap-2 flex-wrap';

// 머리판 버튼 — 보조는 흰 버튼(아이콘만 색) · 저장만 색 버튼 (2026-12-18 화면 정리 — 설계서 창 · 분석표 창 같은 모양)
export const HEAD_BTN = 'h-9 px-3.5 text-xs font-bold rounded-lg border transition-colors flex items-center gap-1.5';
export const HEAD_BTN_PLAIN = 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-sm';
export const HEAD_BTN_DANGER = 'bg-white border-red-200 text-red-600 hover:bg-red-50 shadow-sm';
