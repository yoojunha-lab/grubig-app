// ============================================================
// 홈 대시보드 표 모양 — 칸 폭 · 표 (DashboardPage · DashboardParts 공용)
//  글자 · 머리 줄 모양은 개발/설계 현황 표와 같은 components/dashboard/devTableStyle (DEV_T)
// ============================================================
// 칸 폭 (PC — 내용 칸이 남는 폭)
export const DASH_COLS = [
  { key: 'status', label: '상태', cls: 'w-[118px]' },
  { key: 'no', label: 'order#', cls: 'w-[124px]' },
  { key: 'article', label: 'article', cls: 'w-[92px]' },
  { key: 'buyer', label: '바이어', cls: 'w-[104px]' },
  { key: 'vendor', label: '업체', cls: 'w-[104px]' },
  { key: 'what', label: '내용', cls: '' },
  { key: 'qty', label: '수량', cls: 'w-[118px]' },
  { key: 'date', label: '예정일', cls: 'w-[104px]' },
  { key: 'day', label: '늦음 · 남음', cls: 'w-[104px]' },
  { key: 'due', label: '납기', cls: 'w-[84px]' },
  { key: 'ext', label: '연장', cls: 'w-[76px]' },
];
export const DASH_TABLE_CLS = 'w-full table-fixed text-left border-collapse min-w-[1200px]';
