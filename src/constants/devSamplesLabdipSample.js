// ============================================================
// DEV 우회 로그인용 LAB-DIP 시료 재고 샘플 (생산 ▾ LAB-DIP → [시료 관리] — 2026-12-24)
//  실제 Firestore 에는 안 들어감 (App 의 DEV_BYPASS 일 때만). L/D 시료 투입은 devSamples.DEV_SAMPLE_LABDIPS 의 sampleUses
//  · PW1050 넉넉 (10 − L/D 1.5) / GB-2401 0.3 YD 노랑 (2.3 − L/D 2) / GB-2405 세어서 0 = 없음 (그 전 L/D 투입은 안 셈)
//  · 개발 건 F-26D006 (아직 원단 관리에 없음) / GB-2403은 일부러 안 넣음 — L/D 투입만 있는 '넣은 적 없음' 줄
// ============================================================
const link = { fabricId: '', devRequestId: null, designSheetId: null, devOrderNo: '' };
const by = 'DEV 검증용';
export const DEV_SAMPLE_LABDIP_SAMPLES = [
  {
    ...link, id: 'lds_fab%3Afab_dev_7', fabricId: 'fab_dev_7', article: 'PW1050', itemName: 'W/N=87/13 SINGLE STRIPE',
    memo: '생지 / 2층 선반', startAt: '2026-10-20T01:00:00.000Z', createdAt: '2026-10-20T01:00:00.000Z', updatedAt: '2026-10-20T01:00:00.000Z', authorName: by,
    moves: [{ id: 'mv_1', type: 'in', yd: 10, date: '2026-10-20', memo: '킹텍스에서 받은 생지', at: '2026-10-20T01:00:00.000Z', by }],
  },
  {
    ...link, id: 'lds_fab%3Afab_dev_1', fabricId: 'fab_dev_1', article: 'GB-2401', itemName: 'Wool Jersey',
    memo: '프리세팅한 것', startAt: '2026-10-01T01:00:00.000Z', createdAt: '2026-10-01T01:00:00.000Z', updatedAt: '2026-10-01T01:00:00.000Z', authorName: by,
    moves: [{ id: 'mv_1', type: 'in', yd: 2.3, date: '2026-10-01', memo: '', at: '2026-10-01T01:00:00.000Z', by }],
  },
  {
    ...link, id: 'lds_fab%3Afab_dev_5', fabricId: 'fab_dev_5', article: 'GB-2405', itemName: 'Cotton Single',
    memo: '', startAt: '2026-10-05T01:00:00.000Z', createdAt: '2026-10-05T01:00:00.000Z', updatedAt: '2026-11-02T01:00:00.000Z', authorName: by,
    moves: [
      { id: 'mv_1', type: 'in', yd: 4, date: '2026-10-05', memo: '', at: '2026-10-05T01:00:00.000Z', by },
      { id: 'mv_2', type: 'out', yd: 1.2, date: '2026-10-20', memo: '바이어 스와치로 보냄', at: '2026-10-20T01:00:00.000Z', by },
      { id: 'mv_3', type: 'count', yd: 0, date: '2026-11-02', memo: '선반 정리', at: '2026-11-02T01:00:00.000Z', by },
    ],
  },
  {
    ...link, id: 'lds_sheet%3Ads_dev_6', devRequestId: 'dr_dev_1', designSheetId: 'ds_dev_6', devOrderNo: 'F-26D006', article: 'PW1060', itemName: 'W/N/PU=64/32/4, BACK 다대 스트라이프',
    memo: '', startAt: '2026-11-10T01:00:00.000Z', createdAt: '2026-11-10T01:00:00.000Z', updatedAt: '2026-11-10T01:00:00.000Z', authorName: by,
    moves: [{ id: 'mv_1', type: 'in', yd: 6, date: '2026-11-10', memo: '샘플 편직분', at: '2026-11-10T01:00:00.000Z', by }],
  },
];
