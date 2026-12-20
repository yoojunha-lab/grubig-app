// ============================================================
// 홈 대시보드 줄 → 생산 현황 입력 창 (대표님 요청 2026-12-20 '누르면 바로 수정할 수 있게 — 생산 현황 창처럼 띄워서')
//  줄 하나 = 할 일 하나 → 그 일을 고치는 생산 현황 창 하나 (현황표 칸 · 간트 막대를 눌렀을 때와 같은 창)
//   원사 사종 줄 · 사종 없음      → 원사 창 (YarnPopover)
//   공정 줄 (편직 · 사가공 · 원사염색 · 프리세팅 · 후가공 · 추가 공정) → 공정 창 (ProcessPopover — 프리세팅은 간트처럼 외주처 칸 없이)
//   생지 출고 대기               → 생지 출고 창 (후염 = 오더 전체)
//   염가공 LOT · 염색대기(LOT 없음) → LOT 창 (LotEditor)
//   외관검사 · 재가공             → 외관검사 창 (InspectionPopover)
//   브랜드 컨펌 · 시험성적서        → 컨펌 · 성적서 창 (ConfirmPopover)
//   pp sample · bulk swatch 보내기 → pp · 스와치 창 (PpSwatchPopover)
//   출고 대기                    → 출고 창 (ShipPopover)
//   그 밖 (L/D · 비축사 · 홈에 창이 없는 줄) → null = 부르는 쪽이 생산 현황 · LAB-DIP · 비축사 창으로
//  컬러는 줄의 colorId (dashboardModel.orderRows 가 컬러 줄마다 넣음 — 후염 생지 출고는 null = 오더 전체)
//   (예전엔 줄 id 글자를 잘라서 찾았음 — id 모양이 바뀌면 엉뚱한 창이 떠서 2026-12-20 검토 때 colorId 로)
// 반환: { kind: 'yarn'|'process'|'greige'|'lots'|'inspection'|'confirm'|'pp'|'ship', orderId, stepKey?, colorId? } | null
// ============================================================
export const dashEditTargetOf = (row) => {
  if (!row || row.source !== 'order' || !row.orderId) return null;
  const orderId = row.orderId;
  const colorId = row.colorId || null;
  switch (row.kind) {
    case 'yarnRow':
    case 'yarnNone':
      return { kind: 'yarn', orderId };
    case 'step':
      return row.stepKey ? { kind: 'process', orderId, stepKey: row.stepKey } : null;
    case 'greige':
      // 후염 = 오더 전체 한 줄 (colorId null)
      return { kind: 'greige', orderId, colorId };
    case 'lot':
    case 'dyeWait':
      return colorId ? { kind: 'lots', orderId, colorId } : null;
    case 'round':
    case 'redye':
      return colorId ? { kind: 'inspection', orderId, colorId } : null;
    case 'brand':
    case 'test':
      return colorId ? { kind: 'confirm', orderId, colorId } : null;
    case 'pp':
    case 'swatch':
      return colorId ? { kind: 'pp', orderId, colorId } : null;
    case 'ship':
      return colorId ? { kind: 'ship', orderId, colorId } : null;
    default:
      return null;
  }
};
