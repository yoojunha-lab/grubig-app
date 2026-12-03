// ============================================================
// 개발/설계 현황 두 표 공용 모양 — '개발 의뢰 현황' 표(pages/DevStatusPage) · '샘플 진행 (생산 현황)' 표(DevSampleProgress)
//  대표님 요청 2026-12-03 "개발 의뢰 현황이랑 샘플 진행이랑 글씨 크기가 다 달라서 싱크로나이즈" —
//  글자 크기 · 칸 폭 · 칸 순서 · 버튼 모양을 여기 한 곳에서. 한 곳만 고치면 두 표가 같이 바뀜
//  기준 = 샘플 진행 표 (같은 날 '글자 크기도 조금 키워줘'로 한 단계 키운 크기)
//  칸 순서 (두 표 같음): O/D No. · 바이어 · ARTICLE · 품목명 · 단계(생산 상황) · 납기 · 관리(바로 가기)
//  table-fixed + 같은 칸 폭 → 위아래 두 표의 칸 줄이 맞음 (품목명이 남는 폭을 가짐)
// ============================================================

// 표 (PC) — 최소 폭 = 고정 칸 1,105px + 품목명 최소 215px (화면이 좁거나 [글자 크기]를 키우면 표 안에서 가로 스크롤)
export const DEV_TABLE_CLS = 'w-full table-fixed text-left border-collapse min-w-[1320px]';

// 칸 폭 — 품목명은 남는 폭
export const DEV_COL = {
  odNo: 'w-[120px]',
  buyer: 'w-[130px]',
  article: 'w-[100px]',
  stage: 'w-[185px]',
  due: 'w-[120px]',
  actions: 'w-[450px]',
};

// 표 칸 글자 (PC)
export const DEV_T = {
  headRow: 'bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200 tracking-wider',
  th: 'px-2 py-1.5 border-r border-slate-200',
  thLast: 'px-2 py-1.5 text-right',
  row: 'border-b border-slate-100 hover:bg-slate-50/50 transition-colors',
  td: 'px-2 py-1.5 border-r border-slate-100',
  tdLast: 'px-2 py-1.5',
  odNo: 'text-xs font-mono font-extrabold text-violet-700',           // O/D No.
  odSub: 'text-[11px] font-mono font-bold text-slate-500',            // 그 아래 EZ-TEX order#
  buyer: 'text-xs font-bold text-slate-700',
  article: 'text-xs font-mono font-extrabold text-emerald-700',       // 설계서 Article
  title: 'text-sm font-bold text-slate-800',                          // 품목명 칸
  titleText: 'line-clamp-2 break-words',                              // 품목명 글자 — 길면 두 줄까지 (예전엔 한 줄 … 로 잘림)
  sheetName: 'flex items-center gap-1 text-[11px] font-semibold text-indigo-700 min-w-0', // 설계서 원단명
  note: 'text-[10px] text-slate-500',                                 // 📅 들어온 날 · N일째 · 샘플 진행 N일째
  due: 'text-sm',
  dueDate: 'font-mono font-bold text-slate-700',
  badge: 'inline-block w-fit text-[10px] font-bold px-1.5 py-0.5 rounded',  // D-day
  chip: 'inline-flex items-center gap-0.5 w-fit text-[10px] font-extrabold px-1.5 py-0.5 rounded border whitespace-nowrap', // 연장 · ← 에서 · 기계 현황
  btn: 'flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded', // 관리 · 바로 가기 버튼 (색은 따로)
  select: 'w-full max-w-[175px] text-[11px] font-bold border rounded px-1.5 py-0.5 bg-white focus:ring-2 outline-none cursor-pointer',
  empty: 'text-slate-400 font-normal',                                // '-' · 없음
};

// 모바일 카드
export const DEV_CARD = {
  list: 'block md:hidden p-3 space-y-2 bg-slate-50',
  box: 'bg-white rounded-lg border border-slate-200 p-3 shadow-sm',
  kindChip: 'text-[11px] font-bold px-2 py-0.5 rounded-full border',   // 의뢰 · 설계서 · 샘플 진행
  corner: 'text-[11px] font-bold text-slate-500',                     // 오른쪽 위 (order# 는 font-mono 를 더 붙임 · N일 경과)
  odNo: 'text-sm font-mono font-extrabold text-violet-700 mb-0.5',
  articleLabel: 'text-[10px] font-sans font-bold text-slate-400 mr-1',
  article: 'ml-2 text-emerald-700',
  title: 'text-base font-bold text-slate-800 mb-0.5',
  sheetName: 'flex items-center gap-1 text-xs font-semibold text-indigo-700 mb-0.5',
  buyer: 'text-xs text-slate-500 mb-2',
  dueDate: 'text-[11px] font-mono font-bold text-slate-600',
  badge: 'text-[10px] font-bold px-1.5 py-0.5 rounded',
  select: 'mb-2 w-full text-xs font-bold border rounded px-2 py-1.5 bg-white',
  btn: 'flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-bold rounded',
};
