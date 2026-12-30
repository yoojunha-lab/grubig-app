// ============================================================
// 팝업 창 버튼 · 입력 칸 모양 (글자만 — 창 틀은 ModalFrame.jsx, 2026-12-30)
//  맨 아래 줄: [삭제]는 왼쪽 끝에 떨어뜨림 (평소 회색, 마우스를 올리면 빨강) · 오른쪽에 [취소] · 진한 버튼 하나(저장)
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 따로 (sheetCellStyle.js 와 같은 방식)
// ============================================================
const BTN = 'shrink-0 h-9 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors';
export const MODAL_CANCEL = `${BTN} px-4 bg-white border border-slate-300 text-slate-600 hover:bg-slate-50`;
export const MODAL_SAVE = `${BTN} px-5 bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-wait`;
export const MODAL_DELETE = `${BTN} px-3 bg-white border border-slate-200 text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-600`;

// 고르는 창의 줄 끝 단추 '고르기 · 추가 · 불러오기' (PickTableModal · quote/FabricPickerModal)
export const PICK_CHIP = 'inline-flex items-center gap-1 h-6 px-2 rounded border text-[11px] font-bold whitespace-nowrap transition-colors';
export const PICK_BTN = `${PICK_CHIP} text-rose-600 bg-white border-rose-200 hover:text-white hover:bg-rose-600 hover:border-rose-600`;

// 입력 칸 (이름이 위에 있는 칸 — 원사 창 · 수축 시험 칸)
export const MODAL_INPUT = 'w-full h-8 border border-slate-200 rounded-md px-2 text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 ring-indigo-100 placeholder:text-slate-400 placeholder:font-normal placeholder:font-sans';

// '이름 | 값' 칸 묶음 (칸은 design-sheet/SheetCells 의 Th · Td) — PC 한 줄에 2쌍 · 3쌍, 휴대폰 1쌍
export const MODAL_GRID_2 = 'border-t border-l border-slate-200 grid [grid-template-columns:84px_minmax(0,1fr)] md:[grid-template-columns:84px_minmax(0,1fr)_84px_minmax(0,1fr)]';
export const MODAL_GRID_3 = 'border-t border-l border-slate-200 grid [grid-template-columns:84px_minmax(0,1fr)] md:[grid-template-columns:repeat(3,84px_minmax(0,1fr))]';
