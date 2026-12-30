import { COUNSEL_GRID, COUNSEL_PAGE_SIZE } from '../counsel/counselTableStyle';

// ============================================================
// 견적서 목록 · 견적서 안쪽 표 모양 — 2026-12-30 고객 상담과 같게 (줄 · 글자 · 격자는 counselTableStyle의 CT · COUNSEL_GRID 그대로)
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 따로
// ============================================================

// 목록 한 페이지에 보일 견적 수 (고객 상담과 같은 30)
export const QUOTE_PAGE_SIZE = COUNSEL_PAGE_SIZE;

// 목록 칸 폭 (PC — 비고가 남는 폭)
export const QUOTE_COLS = [
  { key: 'open', label: '', cls: 'w-[26px]' },
  { key: 'date', label: '견적일', cls: 'w-[84px]' },
  { key: 'buyer', label: '바이어', cls: 'w-[200px]' },
  { key: 'attention', label: '담당자', cls: 'w-[120px]' },
  { key: 'market', label: '내수/수출', cls: 'w-[116px]' },
  { key: 'items', label: '품목', cls: 'w-[104px]' },
  { key: 'note', label: '비고', cls: '' },
  { key: 'author', label: '작성자', cls: 'w-[84px]' },
  { key: 'work', label: '', cls: 'w-[144px]' },
];
export const QUOTE_TABLE_CLS = `w-full table-fixed text-left border-collapse min-w-[1010px] ${COUNSEL_GRID}`;

// 기본 정보 '이름 | 값' 칸 — PC 4쌍 · 휴대폰 2쌍. 넷째 칸이 날짜(견적일)라 조금 넓게 (고객 상담 INFO_GRID와 같은 폭 규칙)
export const QUOTE_INFO_GRID = 'border-t border-l border-slate-200 grid [grid-template-columns:repeat(2,62px_minmax(0,1fr))] md:[grid-template-columns:repeat(4,84px_minmax(0,1fr))] lg:[grid-template-columns:repeat(3,64px_minmax(0,1fr))_64px_minmax(126px,1fr)] xl:[grid-template-columns:repeat(3,84px_minmax(0,1fr))_84px_minmax(136px,1fr)]';

// 작은 표시 (접혀 있어도 보이는 경고 · 바꾼 것)
export const QUOTE_TAG = 'shrink-0 inline-flex items-center gap-0.5 rounded border px-1 text-[10px] leading-4 font-bold whitespace-nowrap';

// 견적서 화면 접는 칸 — 펼침 · 접힘은 이 컴퓨터에 기억 (hooks/useFoldPref). 별도 견적은 줄이 있으면 펼치고 없으면 접음 (기억 안 함)
export const QUOTE_FOLD_KEYS = {
  info: 'grubig.quote.info.open',
  std: 'grubig.quote.std.open',
  cond: 'grubig.quote.cond.open',
};
