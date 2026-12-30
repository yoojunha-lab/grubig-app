import { COUNSEL_GRID } from '../counsel/counselTableStyle';

// ============================================================
// 개발/설계 현황 목록 모양 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  개발 건 하나 = 한 줄 · 단계 칸 여섯(의뢰 접수 ~ 샘플 진행)이 표 하나에
//  줄 · 격자 · 글자는 고객 상담 · 견적서 목록과 같음 (counselTableStyle 의 CT · COUNSEL_GRID) — 여기는 칸 폭과 이 목록에만 있는 작은 모양
//  (예전엔 '개발 의뢰 현황' · '샘플 진행' 표 둘이 따로였고 한 줄이 두세 줄 높이였음)
//  상자가 좁으면(좁은 PC · [글자 크기] '아주 크게' — hooks/useWideBox) 칸을 좁게 하고 ARTICLE 칸을 뺌 → Article 은 품목명 앞에 초록 글자로
// ============================================================

export const DEV_LIST_WIDE = 1120;   // 이 폭부터 넓은 표
export const devListCols = (wide) => [
  { key: 'open', label: '', cls: 'w-[26px]' },
  { key: 'odNo', label: 'O/D No.', cls: wide ? 'w-[86px]' : 'w-[78px]' },
  { key: 'buyer', label: '바이어 · 담당', cls: wide ? 'w-[150px]' : 'w-[112px]' },
  wide && { key: 'article', label: 'ARTICLE', cls: 'w-[84px]', title: '설계서의 Article 칸' },
  { key: 'title', label: '품목명 · 설계서', cls: '' },
  { key: 'stage', label: '단계', cls: wide ? 'w-[176px]' : 'w-[152px]', title: '지금 단계와 며칠째인지 — 샘플 진행은 생산 현황의 지금 상황' },
  { key: 'due', label: '납기', cls: wide ? 'w-[184px]' : 'w-[150px]', title: '의뢰 접수 · 분석 중 = 분석 마감, 그 뒤 = 샘플 납기 (단계 이름 줄에 적혀 있어요)' },
  { key: 'next', label: '다음 할 일', cls: wide ? 'w-[218px]' : 'w-[152px]' },
  { key: 'more', label: '', cls: 'w-[34px]' },
].filter(Boolean);
export const devListCls = (wide) => `w-full table-fixed text-left border-collapse ${wide ? 'min-w-[1120px]' : 'min-w-[900px]'} ${COUNSEL_GRID}`;

// 줄 안의 작은 것 — 단추 · 고르는 칸 높이는 PC 24px · 휴대폰 28px
export const DEV_ROW = {
  odNo: 'text-xs font-mono font-extrabold text-violet-700 whitespace-nowrap',
  article: 'text-xs font-mono font-extrabold text-emerald-700 uppercase whitespace-nowrap',
  title: 'text-sm font-bold text-slate-800',
  sheetName: 'text-[11px] font-semibold text-indigo-700',
  sub: 'text-[11px] text-slate-500 whitespace-nowrap',
  chip: 'inline-flex items-center gap-0.5 text-[10px] leading-4 font-extrabold px-1.5 rounded border whitespace-nowrap',
  btn: 'h-7 md:h-6 px-2 inline-flex items-center justify-center gap-1 rounded border text-[11px] font-bold whitespace-nowrap transition-colors disabled:opacity-50',
  field: 'h-7 md:h-6 rounded border text-[11px] font-bold bg-white outline-none focus:ring-2',
};

// ── 다른 표가 같이 쓰는 예전 모양 — 비축사 관리(StockYarnPage) · L/D 시료 관리(LabdipSamplePanel) ──
export const DEV_T = {
  headRow: 'bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200 tracking-wider',
  th: 'px-2 py-1.5 border-r border-slate-200',
  thLast: 'px-2 py-1.5 text-right',
  td: 'px-2 py-1.5 border-r border-slate-100',
  tdLast: 'px-2 py-1.5',
  chip: 'inline-flex items-center gap-0.5 w-fit text-[10px] font-extrabold px-1.5 py-0.5 rounded border whitespace-nowrap',
  btn: 'flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded', // 색은 따로
};
