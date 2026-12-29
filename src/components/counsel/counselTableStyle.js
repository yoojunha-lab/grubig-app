// ============================================================
// 고객 상담 관리 표 · 작은 버튼 모양 (목록 · 상담 원단 · 견적 줄 공용)
//  대표님 요청 2026-12-29 'EZ-TEX처럼 간단하고 컴팩트하게 한눈에' — 줄 하나 = 한 줄 (넘치면 … · 마우스를 올리면 전체)
//  글자: 내용 12px / 나머지 11px / 배지 · 칩 10px (terminology §5-A 엑셀형 표 — 홈 대시보드 DASH_T와 같은 크기). 더 크게는 [글자 크기]
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 따로 (devTableStyle.js 와 같은 방식)
// ============================================================

// 목록 칸 폭 (PC — 비고가 남는 폭)
export const COUNSEL_COLS = [
  { key: 'open', label: '', cls: 'w-[26px]' },
  { key: 'star', label: '', cls: 'w-[28px]' },
  { key: 'no', label: '상담 번호', cls: 'w-[104px]' },
  { key: 'date', label: '상담일', cls: 'w-[84px]' },
  { key: 'kind', label: '구분', cls: 'w-[70px]' },
  { key: 'buyer', label: '고객사', cls: 'w-[176px]' },
  { key: 'brand', label: '브랜드', cls: 'w-[92px]' },
  { key: 'contact', label: '담당자', cls: 'w-[100px]' },
  { key: 'market', label: '내수/수출', cls: 'w-[62px]' },
  { key: 'counselor', label: '상담자', cls: 'w-[80px]' },
  { key: 'fabrics', label: '상담 원단', cls: 'w-[62px] text-center' },
  { key: 'swatch', label: '스와치', cls: 'w-[118px]' },
  { key: 'quote', label: '견적', cls: 'w-[128px]' },
  { key: 'note', label: '비고', cls: '' },
  { key: 'work', label: '', cls: 'w-[58px]' },
];
export const COUNSEL_TABLE_CLS = 'w-full table-fixed text-left border-collapse min-w-[1210px]';

export const CT = {
  headRow: 'bg-slate-50 text-[11px] font-extrabold text-slate-500 border-b border-slate-200',
  th: 'px-1.5 py-1.5 whitespace-nowrap',
  td: 'px-1.5 py-[5px] align-middle leading-4',
  row: 'group border-b border-slate-100 cursor-pointer hover:bg-indigo-50/40',
  no: 'text-xs font-mono font-extrabold text-slate-800 whitespace-nowrap',
  mono: 'text-[11px] font-mono text-slate-600 whitespace-nowrap',
  text: 'text-[11px] text-slate-600 truncate',
  main: 'text-xs font-bold text-slate-800 truncate',
  open: 'bg-slate-50/70 border-b border-slate-200',      // 펼친 줄
  icon: 'p-1 rounded text-slate-400 disabled:opacity-30 disabled:cursor-not-allowed',
};

// '이름 | 값' 칸 묶음 (기본 정보 · 견적 정보) — 설계서 칸(SheetCells)과 같은 모양, 이름 칸은 좁게 해서 값 칸을 넓게. PC 4쌍 · 휴대폰 2쌍 (왼쪽 목록이 같이 뜨는 좁은 PC는 이름 칸을 좁게 · 첫 칸(날짜)은 '일'까지 보이게 조금 넓게)
//  기본 정보(COUNSEL_INFO_GRID)는 둘째 칸이 날짜 (구분 | 상담일 | 고객사) · 견적 정보(INFO_GRID)는 첫 칸이 날짜
export const COUNSEL_INFO_GRID = 'border-t border-l border-slate-200 grid [grid-template-columns:repeat(2,62px_minmax(0,1fr))] md:[grid-template-columns:repeat(4,84px_minmax(0,1fr))] lg:[grid-template-columns:64px_minmax(96px,1fr)_64px_minmax(126px,1fr)_repeat(2,64px_minmax(0,1fr))] xl:[grid-template-columns:84px_minmax(0,1fr)_84px_minmax(136px,1fr)_repeat(2,84px_minmax(0,1fr))]';
export const INFO_GRID = 'border-t border-l border-slate-200 grid [grid-template-columns:repeat(2,62px_minmax(0,1fr))] md:[grid-template-columns:repeat(4,84px_minmax(0,1fr))] lg:[grid-template-columns:64px_minmax(126px,1fr)_repeat(3,64px_minmax(0,1fr))] xl:[grid-template-columns:84px_minmax(136px,1fr)_repeat(3,84px_minmax(0,1fr))]';

// 칸 제목 줄의 작은 버튼 (높이 24px)
export const MINI_BTN = 'h-6 px-2 rounded text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
export const MINI_PLAIN = 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50';
export const MINI_MAIN = 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700';

// 상담 화면 접는 칸 — 펼침 · 접힘은 이 컴퓨터에 기억 (hooks/useFoldPref)
export const COUNSEL_FOLD_KEYS = {
  info: 'grubig.counsel.info.open',
  fabrics: 'grubig.counsel.fabrics.open',
  swatch: 'grubig.counsel.swatch.open',
  quote: 'grubig.counsel.quote.open',
  quoteCond: 'grubig.counsel.quoteCond.open',
  lineExtra: 'grubig.counsel.lineExtra.open',
};
