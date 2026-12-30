// ============================================================
// DEV 우회 로그인용 견적서 샘플 (영업 ▾ 견적서 — 2026-12-30)
//  실제 Firestore 에는 안 들어감 (App 의 DEV_BYPASS 일 때만)
//  · 지금 방식(소량 견적) 내수 — 단가가 빈 구간 · 지운 원단이 섞인 견적 ([현재 원가로 다시 계산] 확인)
//  · 지금 방식 수출 · 도매상 M 견적서 (견적 환율이 지금 환율과 다름)
//  · 예전 6구간 · 예전 800YD (별도 견적 750YD 줄 — 다시 계산하면 이익율이 달라짐) · 아주 옛날 추가 마크업 견적 1건씩
// ============================================================
const FABRICS = {
  fab_dev_1: { article: 'GB-2401', itemName: 'Wool Jersey', widthFull: 60, widthCut: 58, gsm: 280, gYd: 390, mcqYd: 300 },
  fab_dev_2: { article: 'GB-2402', itemName: 'Cotton Span Rib', widthFull: 44, widthCut: 42, gsm: 320, gYd: 327, mcqYd: 300 },
  fab_dev_3: { article: 'GB-2403', itemName: 'Poly Interlock', widthFull: 62, widthCut: 60, gsm: 240, gYd: 346, mcqYd: 300 },
  fab_dev_5: { article: 'GB-2405', itemName: 'Cotton Single', widthFull: 66, widthCut: 64, gsm: 180, gYd: 276, mcqYd: 370 },
  fab_dev_gone: { article: 'PW9999', itemName: '지운 원단 (확인용)', widthFull: 52, widthCut: 50, gsm: 150, gYd: 181, mcqYd: 560 },
};
// 품목 한 줄 — prices: { 구간: 기준원가 }
const line = (fabricId, prices, extra = {}) => ({
  fabricId, ...FABRICS[fabricId], ...Object.fromEntries(Object.entries(prices).map(([k, v]) => [`basePrice${k}`, v])), costWarnings: [], ...extra,
});
const stamp = (date, authorName) => ({ date, authorName, validityOption: '2weeks', createdAt: `${date}T01:00:00.000Z`, updatedAt: `${date}T01:00:00.000Z` });
const TIERS_RATE = { 300: 25, 500: 25, 700: 23, '1k': 20, '3k': 20, '5k': 20 };
const TIERS_ADD = { 300: 2000, 500: 2000, 700: 1500, '1k': 1000, '3k': 800, '5k': 500 };
const MOQ_RATE = { '1k': 20, '2k': 20, '3k': 20, '5k': 20 };
const MOQ_ADD = { '1k': 1000, '2k': 900, '3k': 800, '5k': 500 };
const MOQ_SHOWN = ['1k', '2k', '3k', '5k'];

export const DEV_SAMPLE_QUOTES = [
  {
    id: 'quote_dev_moq', ...stamp('2026-12-28', 'DEV 검증용'), buyerName: 'CAYL', attention: 'MS. KIM', remarks: '타겟 단가 12,000원',
    marketType: 'domestic', currency: 'KRW', exchangeRate: 1400, priceModel: 'moq', salesChannel: 'brand', priceUnit: 'YD', showSurchargeTable: false,
    bulkMarginRate: MOQ_RATE, marginAdd: MOQ_ADD, marginAddCurrency: 'KRW', shownTiers: MOQ_SHOWN,
    items: [
      line('fab_dev_1', { '1k': 14200, '2k': 13800, '3k': 13500, '5k': 13100 }, { moqYd: 1000, marginRate: MOQ_RATE }),
      line('fab_dev_3', { '1k': 6900, '3k': 6500, '5k': 6300 }, { moqYd: 1000, marginRate: { ...MOQ_RATE, '1k': 28 } }),
      line('fab_dev_gone', { '1k': 5100, '2k': 5300, '3k': 4900, '5k': 4700 }, { moqYd: 1200, marginRate: MOQ_RATE }),
    ],
    customItems: [],
  },
  {
    id: 'quote_dev_m', ...stamp('2026-12-22', '길태현'), buyerName: 'ICHIOKA', attention: 'MR. SATO', remarks: '',
    marketType: 'export', currency: 'USD', exchangeRate: 1320, priceModel: 'moq', salesChannel: 'wholesale', priceUnit: 'M', showSurchargeTable: true,
    bulkMarginRate: MOQ_RATE, marginAdd: MOQ_ADD, marginAddCurrency: 'KRW', shownTiers: MOQ_SHOWN,
    items: [
      line('fab_dev_2', { '1k': 6.1, '2k': 5.9, '3k': 5.8, '5k': 5.6 }, { moqYd: 1000, marginRate: MOQ_RATE }),
      line('fab_dev_5', { '1k': 3.4, '2k': 3.3, '3k': 3.2, '5k': 3.05 }, { moqYd: 1100, marginRate: MOQ_RATE }),
    ],
    customItems: [],
  },
  {
    id: 'quote_dev_tiers', ...stamp('2026-11-18', 'DEV 검증용'), buyerName: '영원무역', attention: '', remarks: '예전 6구간 견적',
    marketType: 'domestic', currency: 'KRW', exchangeRate: 1390,
    bulkMarginRate: TIERS_RATE, marginAdd: TIERS_ADD, marginAddCurrency: 'KRW', shownTiers: ['500', '700', '1k', '3k'],
    items: [line('fab_dev_1', { 300: 17800, 500: 16400, 700: 15500, '1k': 14200, '3k': 13500, '5k': 13100 }, { marginRate: TIERS_RATE })],
    customItems: [],
  },
  {
    id: 'quote_dev_800', ...stamp('2026-10-12', '길태현'), buyerName: 'NIKE', attention: 'MR. JOHN', remarks: '예전 800YD 견적',
    marketType: 'domestic', currency: 'KRW', exchangeRate: 1380,
    bulkMarginRate: { 300: 25, 500: 25, 800: 23, '1k': 20, '3k': 20, '5k': 20 }, marginAdd: { 300: 2000, 500: 2000, 800: 1500, '1k': 1000, '3k': 800, '5k': 500 },
    marginAddCurrency: 'KRW', shownTiers: ['500', '800', '1k', '3k'],
    items: [line('fab_dev_3', { 300: 9100, 500: 8300, 800: 7400, '1k': 6900, '3k': 6500, '5k': 6300 }, { marginRate: { 300: 25, 500: 25, 800: 23, '1k': 20, '3k': 20, '5k': 20 } })],
    customItems: [{ id: 'cq_dev_1', fabricId: 'fab_dev_3', ...FABRICS.fab_dev_3, qty: 750, colors: 3, basePrice: 7900, show: true, costWarnings: [] }],
  },
  {
    id: 'quote_dev_legacy', ...stamp('2026-06-20', 'DEV 검증용'), buyerName: 'OLD BUYER', attention: '', remarks: '아주 옛날 견적 (추가 마크업)',
    marketType: 'export', currency: 'USD', exchangeRate: 1350, extraMargin: 5,
    items: [line('fab_dev_1', { '1k': 13.2, '3k': 12.4, '5k': 11.9 }), line('fab_dev_5', { '1k': 4.3, '3k': 4.1, '5k': 3.95 })],
  },
];
