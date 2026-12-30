// ============================================================
// 고객 상담 관리 표 · 작은 버튼 모양 (목록 · 상담 원단 · 견적 줄 공용)
//  대표님 요청 2026-12-29 'EZ-TEX처럼 간단하고 컴팩트하게 한눈에' — 줄 하나 = 한 줄 (넘치면 … · 마우스를 올리면 전체)
//  글자: 내용 12px / 나머지 11px / 배지 · 칩 10px (terminology §5-A 엑셀형 표 — 홈 대시보드 DASH_T와 같은 크기). 더 크게는 [글자 크기]
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 따로 (devTableStyle.js 와 같은 방식)
// ============================================================

// 목록 한 페이지에 보일 상담 수 (대표님 2026-12-30) — 넓은 목록 · 상세 왼쪽 목록 · 휴대폰 같이
export const COUNSEL_PAGE_SIZE = 30;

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
// 연한 격자 (대표님 2026-12-30 '연하게 격자 — 더 잘 구분해서') — 칸 사이 세로 선 · 줄 사이 가로 선. 넓은 목록 · 상세 왼쪽 목록 같이 (개발/설계 현황 · 생산 현황 표와 같은 slate-200)
export const COUNSEL_GRID = '[&_tr>*:not(:last-child)]:border-r [&_tr>*]:border-slate-200 [&_tbody>tr]:border-slate-200';
export const COUNSEL_TABLE_CLS = `w-full table-fixed text-left border-collapse min-w-[1210px] ${COUNSEL_GRID}`;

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
//  기본 정보(COUNSEL_INFO_GRID)는 둘째 칸이 날짜 · 이메일, 셋째 칸이 전화번호 (구분 | 상담일 | 고객사 / 담당자 | 이메일 | 전화번호 | 브랜드) · 견적 정보(INFO_GRID)는 첫 칸이 날짜
//   이메일 칸을 넓게, 구분 · 브랜드 칸은 좁게
export const COUNSEL_INFO_GRID = 'border-t border-l border-slate-200 grid [grid-template-columns:repeat(2,62px_minmax(0,1fr))] md:[grid-template-columns:64px_minmax(88px,0.85fr)_64px_minmax(136px,1.35fr)_64px_minmax(106px,1fr)_64px_minmax(70px,0.8fr)] xl:[grid-template-columns:84px_minmax(0,0.9fr)_84px_minmax(136px,1.35fr)_84px_minmax(0,1fr)_84px_minmax(0,0.8fr)]';
// 적을 때 추천이 뜨는 좁은 칸 — 브라우저가 오른쪽에 비워 두는 ▾ 자리를 없애서 이메일 · 전화번호가 덜 잘리게 (추천은 그대로 뜸)
export const NO_LIST_ARROW = '[&::-webkit-calendar-picker-indicator]:!hidden';
export const INFO_GRID = 'border-t border-l border-slate-200 grid [grid-template-columns:repeat(2,62px_minmax(0,1fr))] md:[grid-template-columns:repeat(4,84px_minmax(0,1fr))] lg:[grid-template-columns:64px_minmax(126px,1fr)_repeat(3,64px_minmax(0,1fr))] xl:[grid-template-columns:84px_minmax(136px,1fr)_repeat(3,84px_minmax(0,1fr))]';

// 목록 위 거르기 칸 (고객 상담 · 견적서) — 거른 칸은 남색 (무엇으로 걸렀는지 한눈에)
export const filterCls = (on) => `h-8 border rounded-md px-1.5 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none ${on ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-600'}`;
// 목록 위 흰 단추 (더보기 · 보관함 · 분석표 …) — 색은 놓는 곳에서 (공용 부품은 common/ListHead)
export const LIST_BTN = 'h-8 px-2 rounded-md border text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors';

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
  lineExtra: 'grubig.counsel.lineExtra.open',
};
