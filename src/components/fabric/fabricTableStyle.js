import { COST_TABLE_TIERS } from '../../constants/costing';
import { COUNSEL_GRID, COUNSEL_PAGE_SIZE } from '../counsel/counselTableStyle';

// ============================================================
// 원단 관리 목록 모양 (2026-12-30 대표님 'UI/UX 리뷰해서 적용 — 보기 쉽고 직관적으로')
//  원단 하나 = 한 줄 · 단가 네 칸까지. 줄 · 격자 · 글자는 고객 상담 · 견적서 목록과 같음 (counselTableStyle 의 CT · COUNSEL_GRID)
//  상자가 좁으면(좁은 PC · [글자 크기] '크게' — hooks/useWideBox) 바이어 · 사용 원사 칸을 뺌 → 원사는 원단명 뒤에 작은 글자로, 바이어는 ▸ 안에
// ============================================================

// 한 쪽에 보일 원단 수 (고객 상담 · 견적서와 같은 30 — 예전 20)
export const FABRIC_PAGE_SIZE = COUNSEL_PAGE_SIZE;

export const FABRIC_LIST_WIDE = 1290;   // 이 폭부터 넓은 표
// group: 윗줄에 묶음 이름이 붙는 칸 ('lot' 최소 수량 · 'cost' 영업 기준원가) — 나머지는 이름이 두 줄 높이
export const fabricListCols = (wide) => [
  { key: 'open', label: '', w: 'w-[26px]' },
  { key: 'article', label: 'ARTICLE', w: wide ? 'w-[106px]' : 'w-[84px]' },
  { key: 'name', label: wide ? '원단명' : '원단명 · 사용 원사', w: '' },
  { key: 'sheet', label: '설계서', w: wide ? 'w-[124px]' : 'w-[116px]', title: '연결된 설계서의 개발번호. 설계서 없는 원단은 마우스를 올리면 [설계서 만들기]' },
  wide && { key: 'buyer', label: '바이어', w: 'w-[92px]' },
  { key: 'width', label: '폭', w: 'w-[62px]', title: '내폭/외폭 (인치)' },
  { key: 'gsm', label: 'GSM', w: 'w-[42px]', right: true },
  wide && { key: 'yarn', label: '사용 원사', w: 'w-[216px]' },
  { key: 'moq', group: 'lot', label: 'MOQ', w: 'w-[66px]', right: true },
  { key: 'mcq', group: 'lot', label: 'MCQ', w: 'w-[62px]', right: true },
  ...COST_TABLE_TIERS.map(t => ({ key: t.key, group: 'cost', tier: t, label: t.short, w: wide ? 'w-[70px]' : 'w-[62px]', right: true, title: t.sub ? `${t.label} — ${t.sub} (견적서 MOQ~1,999YD)` : t.label })),
  { key: 'work', label: '', w: 'w-[56px]' },
].filter(Boolean);
export const fabricListCls = (wide) => `w-full table-fixed text-left border-collapse ${wide ? 'min-w-[1290px]' : 'min-w-[930px]'} ${COUNSEL_GRID}`;
