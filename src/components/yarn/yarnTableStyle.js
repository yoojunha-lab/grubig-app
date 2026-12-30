import { COUNSEL_GRID, COUNSEL_PAGE_SIZE } from '../counsel/counselTableStyle';

// ============================================================
// 원사 라이브러리 목록 모양 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  원사 하나 = 한 줄 · 대표 공급처 단가. 줄 · 격자 · 글자는 고객 상담 · 견적서 · 원단 관리 목록과 같음 (counselTableStyle 의 CT · COUNSEL_GRID)
//  상자가 좁으면(좁은 PC · [글자 크기] '크게' — hooks/useWideBox) 섬유 조성 · 메모 칸을 뺌 → 섬유 조성은 원사명 뒤에 작은 글자로, 메모는 ▸ 안에
// ============================================================

// 한 쪽에 보일 원사 수 (고객 상담 · 견적서 · 원단 관리와 같은 30)
export const YARN_PAGE_SIZE = COUNSEL_PAGE_SIZE;

export const YARN_LIST_WIDE = 1240;   // 이 폭부터 넓은 표
/** rate: 내수 환율 (달러 단가를 원화로 바꾼 환율 — 칸 이름에 마우스를 올리면) */
export const yarnListCols = (wide, rateText) => [
  { key: 'open', label: '', w: 'w-[26px]' },
  { key: 'category', label: '분류', w: wide ? 'w-[88px]' : 'w-[80px]' },
  { key: 'name', label: wide ? '원사명' : '원사명 · 섬유 조성', w: '' },
  wide && { key: 'fibers', label: '섬유 조성', w: 'w-[164px]', title: '원단 섬유 혼용률을 계산할 때 써요 — 비어 있으면 그 원단은 섬유 혼용률이 \'모름\'' },
  { key: 'supplier', label: '공급처', w: wide ? 'w-[148px]' : 'w-[128px]', title: '대표 공급처 — 원가는 이 업체 단가로 계산해요. 다른 공급처는 앞의 ▸ 를 누르면 보여요' },
  { key: 'price', label: '단가 /kg', w: 'w-[84px]', right: true, title: '대표 공급처 단가 — 공급처에 적은 화폐 그대로' },
  { key: 'tariff', label: '관세', w: 'w-[44px]', right: true, title: '수입 원사 관세 — 내수 단가에만 들어가요' },
  { key: 'freight', label: '운반비 ￦/kg', w: 'w-[96px]', right: true, title: '국내 업체는 적은 금액, 수입사는 원가 설정의 국가별 kg 구간 (초록 — 마우스를 올리면 구간)' },
  { key: 'dom', label: '내수 단가 ￦/kg', w: wide ? 'w-[122px]' : 'w-[116px]', right: true, title: `단가 + 관세 + 운반비 (달러 단가는 내수 환율 ${rateText} — 화면 맨 위에서 바꿔요)` },
  { key: 'date', label: '단가 수정일', w: 'w-[80px]' },
  wide && { key: 'memo', label: '메모', w: 'w-[168px]' },
  { key: 'work', label: '', w: 'w-[56px]' },
].filter(Boolean);
export const yarnListCls = (wide) => `w-full table-fixed text-left border-collapse ${wide ? 'min-w-[1240px]' : 'min-w-[930px]'} ${COUNSEL_GRID}`;
