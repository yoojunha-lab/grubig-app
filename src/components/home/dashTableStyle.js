// ============================================================
// 홈 대시보드 표 모양 — 칸 폭 · 표 (DashboardPage · DashboardParts 공용)
//  두 칸 화면 (대표님 요청 2026-12-20 'EZ-TEX처럼 두 칸으로 — 글자가 작아도 한 번에 잘 보이게')
//  · 공정 묶음 하나 = 작은 표 하나 · 줄 하나 = 한 줄 (내용 칸만 늘어남 · 나머지는 고정 폭)
//  · 글자: 내용 · order# 12px / 나머지 11px / 배지 10px (terminology §5-A 엑셀형 표) — 더 크게는 [글자 크기]
// ============================================================
// 칸 폭 (PC — 내용 칸이 남는 폭)
export const DASH_COLS = [
  { key: 'status', label: '상태', cls: 'w-[86px]' },
  { key: 'no', label: 'order#', cls: 'w-[104px]' },   // F-26S061 + '샘플' 이 한 줄에 다 (2026-12-20 — 번호가 잘리던 것)
  { key: 'article', label: 'article', cls: 'w-[60px]' },
  { key: 'what', label: '내용 · 수량', cls: '' },
  { key: 'vendor', label: '업체', cls: 'w-[70px]' },
  { key: 'date', label: '예정일 · 늦음', cls: 'w-[110px]' },
  { key: 'due', label: '납기', cls: 'w-[44px]' },
  { key: 'ext', label: '연장', cls: 'w-[34px]' },
];
// 편직 칸만 — article 칸을 넓혀 원단명까지 (대표님 요청 2026-12-21 '편직 내용 · 수량 칸을 줄이고 Article 이 없으면 원단명')
//  편직 줄은 내용이 짧고('편직' + kg) 아이템화 전 샘플 오더가 많아 Article 이 비어 있음 → 원단명으로 알아봄
//  article · 내용 칸 둘 다 폭을 안 정해서 남는 폭을 반반 나눔 (table-fixed)
//  묶음이 좁으면(740px 아래) article 칸을 좁혀 내용 · kg 이 안 잘리게 — index.css .dash-knit-article (묶음 폭 기준 @container)
const KNIT_COLS = DASH_COLS.map(c => (c.key === 'article' ? { ...c, label: 'article · 원단명', cls: 'dash-knit-article' } : c));
/** article 칸이 넓은 공정인지 (편직) — 넓은 칸은 Article 번호 옆에 원단명도 같이 보임 (DashboardParts ArticleText) */
export const isWideArticleLane = (laneKey) => laneKey === 'knit';
/** 공정 칸 → 표 칸 목록 (칸 순서는 모든 공정이 같고 폭만 — 편직만 다름) */
export const dashColsOf = (laneKey) => (isWideArticleLane(laneKey) ? KNIT_COLS : DASH_COLS);
// 공정 묶음 표를 감싸는 상자 — 폭을 재는 기준 (index.css @container)
export const DASH_BOX_CLS = 'dash-lane-box';
export const DASH_TABLE_CLS = 'w-full table-fixed text-left border-collapse min-w-[600px]';
// 아래 공정 묶음을 두 칸으로 놓는 화면 폭 (그보다 좁으면 한 칸 — 내용 칸이 너무 좁아지지 않게)
export const DASH_TWO_COL = 'min-[1400px]:grid-cols-2';
// 칸 머리 줄 · 칸 (공정 묶음 표 — 개발 표 DEV_T 보다 한 단계 촘촘)
export const DASH_T = {
  headRow: 'bg-slate-50 text-[10px] font-extrabold text-slate-500 border-b border-slate-200',
  th: 'px-1.5 py-1 font-extrabold',
  td: 'px-1.5 py-1 align-middle',
  row: 'group border-b border-slate-100 cursor-pointer hover:bg-teal-50/40',
};
// 공정 묶음 하나가 넘치면 안에서 내려 봄 (줄 12개쯤 — [이 칸만 크게]면 제한 없음)
export const DASH_PANEL_MAX_H = 'max-h-[400px]';
