// GRUBIG ERP - [DEV 검증 전용] 인메모리 샘플 데이터
//  - App.jsx의 DEV_BYPASS(=import.meta.env.DEV + localStorage 플래그)일 때만 사용됨
//  - 프로덕션 빌드(vite build)에서는 import.meta.env.DEV===false 라 참조 분기가 죽은 코드로 제거됨
//  - 실제 Firestore 데이터와 무관한 가짜 데이터입니다.

export const DEV_SAMPLE_YARNS = [
  // XINAO = 수입사(중국) → 운반비가 원가 설정의 중국 kg 구간으로 계산되는지 확인용 (freight 2는 수입 해제 시 값)
  { id: 'y_dev_1', category: '소모',    name: '2/48 WOOL', remarks: '', fibers: [{ name: 'Wool', pct: 100 }], updatedAt: '2026-07-15', suppliers: [{ id: 's_dev_1', name: 'XINAO',  currency: 'KRW', price: 18000, tariff: 8, freight: 2, isImport: true, importCountry: 'CN', isDefault: true, history: [{ date: '2026-07-15', price: 18000 }, { date: '2026-05-02', price: 17000 }] }] },
  { id: 'y_dev_2', category: '면방',    name: 'CM 30S',    remarks: '', updatedAt: '2026-06-20', suppliers: [{ id: 's_dev_2', name: '대원',    currency: 'KRW', price: 9000,  tariff: 0, freight: 0, isDefault: true, history: [{ date: '2026-06-20', price: 9000 }] }] },
  { id: 'y_dev_3', category: 'SPANDEX', name: 'SPAN 40D',  remarks: '', fibers: [{ name: 'PU', pct: 100 }], suppliers: [{ id: 's_dev_3', name: '효성',    currency: 'KRW', price: 12000, tariff: 0, freight: 0, isDefault: true, history: [] }] },
  { id: 'y_dev_4', category: '화섬',    name: 'POLY 75D',  remarks: '', suppliers: [{ id: 's_dev_4', name: 'TORAY',  currency: 'KRW', price: 7000,  tariff: 8, freight: 1, isDefault: true, history: [] }] },
  // 단가 빈칸(0원) 원사 → '원가 확인 필요' 경고 확인용 (GB-2406)
  { id: 'y_dev_5', category: '화섬',    name: 'NYLON 70D', remarks: '', fibers: [{ name: 'Nylon', pct: 100 }], suppliers: [{ id: 's_dev_5', name: '태광',   currency: 'KRW', price: 0,     tariff: 0, freight: 0, isDefault: true, history: [] }] },
  // 선염 원사 — 생산 ▾ 계산기 ARTICLE 불러오기 확인용 (PW1050)
  { id: 'y_dev_6', category: '소모',    name: 'F/60Nm SW/N 87/13', remarks: '', fibers: [{ name: 'Merino Wool(17.5mic)', pct: 87 }, { name: 'Nylon', pct: 13 }], suppliers: [{ id: 's_dev_6', name: '대원', currency: 'KRW', price: 32000, tariff: 0, freight: 0, isDefault: true, history: [] }] },
  // 예전에 띄어쓰기만 다르게 저장된 같은 이름 원사(CM 30S ↔ CM30S) — 목록 '같은 이름 2개' 표시 · 이름 그대로 수정 허용 확인용 (2026-11-16)
  { id: 'y_dev_7', category: '면방',    name: 'CM30S',     remarks: '', suppliers: [{ id: 's_dev_7', name: '효성',    currency: 'KRW', price: 9500,  tariff: 0, freight: 0, isDefault: true, history: [] }] },
];

// calculateCost가 호출돼도 안전하도록 비용/로스 필드까지 채운 완전한 원단 샘플
const baseFabric = {
  date: '2026-06-01',
  costGYd: '',
  knittingFee1k: 3000, knittingFee3k: 2000, knittingFee5k: 2000,
  dyeingFee: 8800,
  extraFee1k: 900, extraFee3k: 700, extraFee5k: 500,
  losses: {
    tier1k: { knit: 5, dye: 10 },
    tier3k: { knit: 3, dye: 10 },
    tier5k: { knit: 3, dye: 9 },
  },
  marginTier: 3,
  brandExtra: { tier1k: 1000, tier3k: 700, tier5k: 500 },
  remarks: '',
};

// [원가 개편 2026-10] 새 원가 필드(편직 난이도·kg단가·가공 유형) 있는 품목과 없는 옛 품목을 섞어둠
//   - GB-2401 / GB-2404 : 옛 형식 (난이도 A · 가공 일반 · kg단가 = 옛 5,000YD 편직료로 계산되는지 확인)
//   - GB-2404           : 옛 기타비용(외관/이화학/운임 기본 3항목 + 품목 추가비용 1개) — 기본 3항목은 무시되는지 확인
//   - GB-2402 / 2403 / 2405 : 새 형식 (스판물 · 난이도 B · kg단가 구간)
export const DEV_SAMPLE_FABRICS = [
  { ...baseFabric, id: 'fab_dev_1', article: 'GB-2401', itemName: 'Wool Jersey',        widthFull: 60, widthCut: 58, gsm: 280, yarns: [{ yarnId: 'y_dev_1', ratio: 100 }] },
  { ...baseFabric, id: 'fab_dev_2', article: 'GB-2402', itemName: 'Cotton Span Rib',    widthFull: 44, widthCut: 42, gsm: 320, yarns: [{ yarnId: 'y_dev_2', ratio: 95 }, { yarnId: 'y_dev_3', ratio: 5 }],
    knitGrade: 'A', knitKgRate: 2000, knitKgRateTiers: [], processType: 'span', etcCosts: [] },
  { ...baseFabric, id: 'fab_dev_3', article: 'GB-2403', itemName: 'Poly Interlock',     widthFull: 62, widthCut: 60, gsm: 240, yarns: [{ yarnId: 'y_dev_4', ratio: 100 }],
    knitGrade: 'B', knitKgRate: 2200, knitKgRateTiers: [], processType: 'normal', etcCosts: [] },
  { ...baseFabric, id: 'fab_dev_4', article: 'GB-2404', itemName: 'Wool/Poly Melange',  widthFull: 58, widthCut: 56, gsm: 300, yarns: [{ yarnId: 'y_dev_1', ratio: 60 }, { yarnId: 'y_dev_4', ratio: 40 }],
    knittingFee5k: 2100,
    etcCosts: [
      { id: 'etc_visual', name: '외관검사', vals: { tier1k: 190, tier3k: 190, tier5k: 190 } },
      { id: 'etc_chem', name: '이화학검사', vals: { tier1k: 400, tier3k: 300, tier5k: 200 } },
      { id: 'etc_freight', name: '운임', vals: { tier1k: 500, tier3k: 300, tier5k: 200 } },
      { id: 'etc_3_x', name: '특수 포장', vals: { tier1k: 50, tier3k: 40, tier5k: 30 } },
    ] },
  { ...baseFabric, id: 'fab_dev_5', article: 'GB-2405', itemName: 'Cotton Single',      widthFull: 66, widthCut: 64, gsm: 180, yarns: [{ yarnId: 'y_dev_2', ratio: 100 }],
    knitGrade: 'A', knitKgRate: 2000, knitKgRateTiers: [{ fromKg: 1000, rate: 1800 }], processType: 'brushed', etcCosts: [] },
  // 선염 스트라이프 원단 — 생산 ▾ 계산기 ARTICLE 불러오기 확인용 (원사 하나: F/60Nm SW/N 87/13, 샘플 오더 F-26M030의 Article)
  { ...baseFabric, id: 'fab_dev_7', article: 'PW1050', itemName: 'W/N=87/13 SINGLE STRIPE', widthFull: 55, widthCut: 53, gsm: 145, yarns: [{ yarnId: 'y_dev_6', ratio: 100 }],
    knitGrade: 'A', knitKgRate: 2000, knitKgRateTiers: [], processType: 'normal', etcCosts: [] },
  // '원가 확인 필요' 경고 확인용 (2026-10 원가 검토 #2): 혼용률 95% · 단가 0원 원사(NYLON 70D) · 라이브러리에 없는 원사(엑셀 등록 TENCEL 40S)
  { ...baseFabric, id: 'fab_dev_6', article: 'GB-2406', itemName: 'Cotton/Nylon Mix (확인용)', widthFull: 60, widthCut: 58, gsm: 220,
    yarns: [{ yarnId: 'y_dev_2', ratio: 60 }, { yarnId: 'y_dev_5', ratio: 20 }, { yarnId: 'UNREGISTERED_TENCEL 40S', ratio: 15, tempName: 'TENCEL 40S' }],
    knitGrade: 'A', knitKgRate: 2000, knitKgRateTiers: [], processType: 'normal', etcCosts: [] },
];

// ── [DEV 검증 전용] 개발의뢰 / 설계서 샘플 (개발·설계 현황 화면 확인용) ──────────
//   기준일(테스트 가정) = 2026-06-22. 납기 지연(D+)/임박(D-3 이내)/정상/미설정 케이스를 모두 커버.
//   - dr_dev_1, dr_dev_2 : 설계서에 연결된 '확정' 의뢰 → 바이어명 조회용 (보관함에 표시)
//   - dr_dev_3~5         : 진행 중 의뢰 → 개발/설계 현황 단계 칸 표시용 (pending/analyzing/hold)
export const DEV_SAMPLE_DEV_REQUESTS = [
  {
    id: 'dr_dev_1', devOrderNo: 'F-26D006', buyerName: '효성TNC', status: 'confirmed',
    devItem: 'W/N/PU=64/32/4, BACK 다대 스트라이프', linkedDesignSheetId: 'ds_dev_6',
    targetSpec: { composition: 'W/N/PU=64/32/4', sampleDeadline: '2026-06-25' },
    createdAt: '2026-04-03T00:00:00.000Z', updatedAt: '2026-04-06T00:00:00.000Z',
  },
  {
    id: 'dr_dev_2', devOrderNo: 'F-26D011', buyerName: '피플앤네이쳐', status: 'confirmed',
    devItem: 'W/Tencel=45/55 변형인터록', linkedDesignSheetId: 'ds_dev_7',
    targetSpec: { composition: 'W/Tencel=45/55', sampleDeadline: '2026-07-01' },
    createdAt: '2026-04-03T00:00:00.000Z', updatedAt: '2026-04-06T00:00:00.000Z',
  },
  {
    id: 'dr_dev_3', devOrderNo: 'F-26D012', buyerName: 'BYC', status: 'pending',
    devItem: '면스판 변형 골지',
    targetSpec: { composition: 'CM30/SP=95/5', analysisDeadline: '2026-06-25' },
    createdAt: '2026-06-22T01:00:00.000Z', updatedAt: '2026-06-22T01:00:00.000Z',
  },
  {
    id: 'dr_dev_4', devOrderNo: 'F-26D013', buyerName: '한세실업', status: 'analyzing',
    devItem: '폴리 인터록 경량',
    targetSpec: { composition: 'POLY100', analysisDeadline: '2026-06-20' },
    createdAt: '2026-06-15T00:00:00.000Z', updatedAt: '2026-06-18T00:00:00.000Z',
  },
  {
    id: 'dr_dev_5', devOrderNo: 'F-26D014', buyerName: '신성통상', status: 'hold',
    devItem: '울 멜란지 더블',
    targetSpec: { composition: 'WOOL/POLY=60/40', sampleDeadline: '2026-07-05' },
    createdAt: '2026-06-10T00:00:00.000Z', updatedAt: '2026-06-19T00:00:00.000Z',
  },
];

export const DEV_SAMPLE_DESIGN_SHEETS = [
  // 자체개발 · 설계서 작성(draft) · 납기 미설정
  {
    id: 'ds_dev_1', stage: 'draft', status: 'active', fabricName: 'W/N/R=29/51/20 담보루',
    devOrderNo: '', eztexOrderNo: '', devRequestId: '', deadline: '', registeredDate: '2026-05-15',
    createdAt: '2026-05-15T00:00:00.000Z', updatedAt: '2026-05-18T00:00:00.000Z',
  },
  // 자체개발 · draft · 납기 정상(D-18)
  {
    id: 'ds_dev_2', stage: 'draft', status: 'active', fabricName: 'SW/N=89/11 F/50, 미니쥬리',
    devOrderNo: '', eztexOrderNo: '', devRequestId: '', deadline: '2026-07-10', registeredDate: '2026-05-14',
    createdAt: '2026-05-14T00:00:00.000Z', updatedAt: '2026-05-14T00:00:00.000Z',
  },
  // 자체개발 · EZ-TEX 등록 단계 · 번호 미입력 · 납기 임박(D-2)
  {
    id: 'ds_dev_3', stage: 'eztex', status: 'active', fabricName: 'ASK F/50 왕벌집(SW/P=38/62)',
    devOrderNo: '', eztexOrderNo: '', devRequestId: '', deadline: '2026-06-24', registeredDate: '2026-05-06',
    createdAt: '2026-05-06T00:00:00.000Z', updatedAt: '2026-06-15T00:00:00.000Z',
  },
  // 자체개발 · eztex · 번호 입력됨 · 납기 정상
  {
    id: 'ds_dev_4', stage: 'eztex', status: 'active', fabricName: 'ASK F/50 요꼬 STRIPE(SW/P=48/52)',
    devOrderNo: '', eztexOrderNo: 'EZ-2406-001', devRequestId: '', deadline: '2026-07-08', registeredDate: '2026-05-06',
    createdAt: '2026-05-06T00:00:00.000Z', updatedAt: '2026-06-10T00:00:00.000Z',
  },
  // 자체개발 · 샘플 진행(sampling) · 납기 지연(D+4)
  {
    id: 'ds_dev_5', stage: 'sampling', status: 'active', fabricName: 'W/P=28/72, 2/36 미니쥬리',
    devOrderNo: '', eztexOrderNo: 'EZ-2405-088', devRequestId: '', deadline: '2026-06-18', registeredDate: '2026-05-06',
    createdAt: '2026-05-06T00:00:00.000Z', updatedAt: '2026-06-12T00:00:00.000Z',
  },
  // 바이어(효성TNC) · sampling · 납기 임박(D-3)
  //  생산 현황 샘플 오더 F-26S055 와 연결 (오더 linkedSheetId) — 생산 현황 '설계서' 표시 · 아이템화(Article PW1060) 확인용
  {
    id: 'ds_dev_6', stage: 'sampling', status: 'active', fabricName: 'W/N/PU=64/32/4, BACK 다대 스트라이프',
    devOrderNo: 'F-26D006', eztexOrderNo: 'F-26S055', articleNo: 'PW1060', devRequestId: 'dr_dev_1', deadline: '2026-06-25', registeredDate: '2026-04-03',
    createdAt: '2026-04-03T00:00:00.000Z', updatedAt: '2026-06-13T00:00:00.000Z',
    // 옛 형식 원가 입력 (새 원가 필드 없음) — 설계서 원가 표가 기본값(A·일반·옛 편직료)으로 계산되는지 확인용
    yarns: [{ yarnId: 'y_dev_1', ratio: 64 }, { yarnId: 'y_dev_4', ratio: 36 }, { yarnId: '', ratio: 0 }, { yarnId: '', ratio: 0 }],
    costInput: { ...baseFabric, widthFull: 58, widthCut: 56, gsm: 260, finishing: [], riskMarginPct: 0 },
  },
  // 바이어(피플앤네이쳐) · draft · 납기 정상(D-9)
  {
    id: 'ds_dev_7', stage: 'draft', status: 'active', fabricName: 'W/Tencel=45/55 변형인터록',
    devOrderNo: 'F-26D011', eztexOrderNo: '', devRequestId: 'dr_dev_2', deadline: '2026-07-01', registeredDate: '2026-04-03',
    createdAt: '2026-04-03T00:00:00.000Z', updatedAt: '2026-05-25T00:00:00.000Z',
  },
];

// ── [DEV 검증 전용] 생산 오더 샘플 (생산 현황 현황표·간트 확인용) ─────────────
//   대표님 엑셀 생산 현황표의 실제 행을 본뜸. 기준일(테스트 가정) ≈ 2026-09-28.
//   - F-26M020 : (v9 — 2026-10-11 기능 확인용) 편직 기계 2대 + 최초 예상 종료 기록 + 선가공 · 생지 부분출고 ·
//                시험성적서 · 브랜드 컨펌 기록 · 외관검사(불량컨펌중) · 가납기 일수 + 컬러별 LOT + 날짜 메모
//                (v10 확인: BLACK 컬러별 외관검사 → LOT 마다 1차로 옮겨짐 · WHITE LOT1 1차 재가공 → 2차 투입 전(재가공중) · 배색량)
//   - F-26M016 : 컨펌 합격 → 출고 완료/대기 · (v11 확인) 예전 원사 일정 → 사종 한 줄로 옮겨짐
//   - F-26M041 : (v10 — 2026-10-14) 후염 · 생지 출고 오더에 한 번(kg) · 선가공 완료 · LOT 배색량 · 외관검사 1차 불량→재가공→2차 출고완료 ·
//                출고 모두 끝 + 마무리 2/3 → '마무리 대기' (EZTEX 종결을 체크하면 자동 완료)
//   - F-26M030 : 선염 스트라이프 (생산 ▾ 계산기 확인용) · (v11) 원사 사종 3줄(입고완료 · 발주완료 · 발주대기) + 원사염색 진행중 · 가납기 원사
//   - F-26S055 : 샘플, 생지출고 완료 + LOT 1개 진행 — 설계서 ds_dev_6(F-26D006)과 연결된 샘플 오더
//   - O-LEGACY-01 : v7(차수 구조) 옛 형식 → 화면에서 v8로 자동 변환되는지 확인용
const devStep = (patch = {}) => ({ vendor: '', startDate: '', endDate: '', status: 'pending', doneDate: '', notes: '', ...patch });
const devSteps = (patch = {}) => ({
  yarn: devStep(), yarn_processing: devStep(), knitting: { ...devStep(), dailyKg: null },
  presetting: devStep(), finishing: devStep(), physical_test: devStep(), ...patch,
});
const devLot = (id, no, machineKg, qtyKg, startDate, endDate, status, rolls = null) =>
  ({ id, no, machineKg, qtyKg, startDate, endDate, status, rolls, notes: '' });
const devColor = (id, name, orderKg, patch = {}) => ({
  id, name, orderKg, workKg: null, greigeOutDate: '', greigeOutDone: false, lots: [], confirmRounds: [],
  shipDate: '', shipDone: false, notes: '', ...patch,
});

export const DEV_SAMPLE_ORDERS = [
  {
    id: 'ord_dev_m020', schemaVersion: 9, orderNumber: 'F-26M020', articleNo: 'PW1024A', detail: 'SW/PES=37/63 GRID',
    customer: '네셔널 지오그래픽', type: 'main', finalDueDate: '2026-10-16', lossRate: 10, status: 'active',
    notes: 'BLACK 기계 대수 재확인 필요', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '킹텍스',
    inspectVendor: '세화검사',
    steps: devSteps({
      // 기계 2대(하루 75kg) · 예상 종료일을 9/30 → 10/8 로 바꾼 기록
      knitting: {
        ...devStep({
          vendor: '한성섬유', startDate: '2026-08-27', endDate: '2026-10-08', status: 'in_progress', notes: '2호기 9/15부터 투입',
          endHistory: [{ date: '2026-09-30', at: '2026-09-20' }],
        }),
        dailyKg: 75,
        machines: [{ id: 'mc_m020_1', name: '1호기', dailyKg: 45 }, { id: 'mc_m020_2', name: '2호기', dailyKg: 30 }],
      },
      presetting: devStep({ vendor: '킹텍스', startDate: '2026-10-09', endDate: '2026-10-10' }),
    }),
    colors: [
      devColor('c_m020_or', 'ORANGE', 38.9, {
        greigeOuts: [{ id: 'g_m020_or1', date: '2026-08-26', kind: 'full', memo: '', done: true }],
        lots: [devLot('l_m020_or1', 1, 300, 42.8, '2026-09-10', '2026-09-15', 'done', 6)],
        testReport: { needed: true, expectedDate: '2026-10-15', events: [{ id: 'ev_m020_or_t1', status: 'issuing', date: '2026-10-02' }] },
        brandConfirm: { events: [{ id: 'ev_m020_or_b1', status: 'sent', date: '2026-09-22' }] },
      }),
      devColor('c_m020_wh', 'WHITE', 484.5, {
        greigeOuts: [
          { id: 'g_m020_wh1', date: '2026-09-03', kind: 'partial', memo: 'LOT1분', done: true, kg: 270 },
          { id: 'g_m020_wh2', date: '2026-09-20', kind: 'full', memo: '나머지', done: true, kg: 270 },
        ],
        lots: [
          {
            ...devLot('l_m020_wh1', 1, 300, 266.5, '2026-09-15', '2026-09-18', 'done', 3),
            dyeKg: 266.5,
            // 외관검사 1차 불량 → 재가공 (염가공소 재투입) → 2차 아직 투입 전
            inspections: [
              {
                id: 'r_m020_wh1_1', startDate: '2026-09-19', endDate: '2026-09-20', notes: '이염 3롤 — 재가공',
                events: [
                  { id: 'e_m020_wh1_1', status: 'inspecting', date: '2026-09-19' },
                  { id: 'e_m020_wh1_2', status: 'defect', date: '2026-09-20' },
                  { id: 'e_m020_wh1_3', status: 'redye', date: '2026-09-22' },
                ],
              },
              { id: 'r_m020_wh1_2', startDate: '2026-10-15', endDate: '2026-10-16', notes: '', events: [] },
            ],
          },
          { ...devLot('l_m020_wh2', 2, 300, 266.5, '2026-09-24', '2026-09-30', 'in_progress'), dyeKg: 266.5 },
        ],
      }),
      devColor('c_m020_dg', 'DARK GREY', 270.2, {
        greigeOuts: [{ id: 'g_m020_dg1', date: '2026-09-09', kind: 'full', memo: '', done: true }],
        lots: [devLot('l_m020_dg1', 1, 300, 297.2, '2026-10-01', '2026-10-06', 'pending')],
      }),
      devColor('c_m020_kh', 'KHAKI', 508.3, {
        greigeOuts: [
          { id: 'g_m020_kh1', date: '2026-09-30', kind: 'partial', memo: '1차 250kg (롤 10개)', done: true },
          { id: 'g_m020_kh2', date: '2026-10-14', kind: 'full', memo: '나머지', done: false },
        ],
      }),
      devColor('c_m020_bk', 'BLACK', 1119.3, {
        greigeOuts: [{ id: 'g_m020_bk1', date: '2026-09-12', kind: 'full', memo: '', done: true }],
        lots: [
          { ...devLot('l_m020_bk1', 1, 500, 410.4, '2026-09-15', '2026-09-19', 'done', 3), dyeKg: 410 },
          { ...devLot('l_m020_bk2', 2, 500, 410.4, '2026-09-25', '2026-09-30', 'done'), dyeKg: 410 },
          { ...devLot('l_m020_bk3', 3, 500, 410.4, '2026-10-02', '2026-10-07', 'done'), dyeKg: 410 },
        ],
        brandConfirm: { events: [{ id: 'ev_m020_bk_b1', status: 'sent', date: '2026-10-01' }, { id: 'ev_m020_bk_b2', status: 'confirmed', date: '2026-10-05' }] },
        inspection: {
          startDate: '2026-10-08', endDate: '2026-10-10', notes: '이염 2롤 확인 중',
          events: [{ id: 'ev_m020_bk_i1', status: 'inspecting', date: '2026-10-08' }, { id: 'ev_m020_bk_i2', status: 'defect', date: '2026-10-09' }],
        },
      }),
    ],
    dailyNotes: [
      { id: 'n_m020_1', date: '2026-09-15', colorId: 'c_m020_bk', text: '염색 12시 오후 가공예정 — 가공 끝나면 롤 라벨 확인하고 라인에 출고 요청', tone: 'dyeing' },
      { id: 'n_m020_2', date: '2026-09-16', colorId: 'c_m020_bk', text: 'black x 3 roll', tone: 'dyeing' },
      { id: 'n_m020_3', date: '2026-09-18', colorId: 'c_m020_or', text: 'orange x 3 roll 추가 배색요청', tone: 'dyeing' },
      { id: 'n_m020_4', date: '2026-09-21', colorId: 'c_m020_kh', text: '편직대기', tone: 'knitting' },
    ],
    // 가납기: 기준일 8/20 + 편직 36일 = 9/25 (예상 종료가 늦음) + 염가공 13일 = 10/8 + 외관검사 5일 = 10/13
    provisionalDue: { yarn: '', knitting: '2026-09-25', dyeing: '2026-10-08', visual_inspection: '2026-10-13' },
    provisionalPlan: { base: '2026-08-20', days: { yarn: null, knitting: 36, dyeing: 13, visual_inspection: 5 } },
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-08-20T00:00:00.000Z', updatedAt: '2026-09-25T00:00:00.000Z',
  },
  {
    id: 'ord_dev_m016', schemaVersion: 8, orderNumber: 'F-26M016', articleNo: 'PW1037', detail: 'SW/PES=48/52 AIR STRIPE',
    customer: '케일', type: 'main', finalDueDate: '2026-09-30', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '킹텍스',
    steps: devSteps({
      // (v11 확인) 예전 원사 일정 한 세트 → 읽을 때 사종 한 줄로 (발주완료 8/5 · 입고완료 8/14)
      yarn: devStep({ vendor: '효성', startDate: '2026-08-05', endDate: '2026-08-15', status: 'done', doneDate: '2026-08-14', notes: 'SW 40/1 · PES 75D' }),
      knitting: { ...devStep({ vendor: '한성섬유', startDate: '2026-08-18', endDate: '2026-08-29', status: 'done', doneDate: '2026-08-29' }), dailyKg: null },
    }),
    colors: [
      devColor('c_m016_bk', 'BLACK', 92.5, {
        greigeOutDate: '2026-09-01', greigeOutDone: true,
        lots: [devLot('l_m016_bk1', 1, 300, 101.8, '2026-09-03', '2026-09-08', 'done')],
        confirmRounds: [{ round: 1, sentDate: '2026-09-10', resultDate: '2026-09-15', result: 'pass' }],
        shipDate: '2026-09-21', shipDone: true,
      }),
      devColor('c_m016_gg', 'GOLD GREEN', 37, {
        greigeOutDate: '2026-09-01', greigeOutDone: true,
        lots: [devLot('l_m016_gg1', 1, 300, 40.7, '2026-09-03', '2026-09-08', 'done')],
        confirmRounds: [
          { round: 1, sentDate: '2026-09-10', resultDate: '2026-09-15', result: 'fail' },
          { round: 2, sentDate: '2026-09-22', resultDate: '', result: '' },
        ],
        shipDate: '2026-09-30',
      }),
      devColor('c_m016_br', 'BROWN', 55.5, {
        greigeOutDate: '2026-09-01', greigeOutDone: true,
        lots: [devLot('l_m016_br1', 1, 300, 61.1, '2026-09-03', '2026-09-08', 'done')],
        confirmRounds: [{ round: 1, sentDate: '2026-09-10', resultDate: '2026-09-15', result: 'pass' }],
        shipDate: '2026-09-29',
      }),
    ],
    dailyNotes: [
      { id: 'n_m016_1', date: '2026-09-17', colorId: 'c_m016_bk', text: '9/17 라인 출고 요청', tone: 'ship' },
      { id: 'n_m016_2', date: '2026-09-18', colorId: 'c_m016_bk', text: '라인 택배 발송', tone: 'ship' },
    ],
    // 가납기: 편직은 하루 늦게 완료 / 염가공은 가납기 안에 완료
    provisionalDue: { yarn: '', knitting: '2026-08-28', dyeing: '2026-09-10', visual_inspection: '' },
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-08-10T00:00:00.000Z', updatedAt: '2026-09-22T00:00:00.000Z',
  },
  {
    id: 'ord_dev_s055', schemaVersion: 8, orderNumber: 'F-26S055', articleNo: '', detail: 'F/50 SINGLE 이중지 2',
    customer: '그루빅', type: 'sample', finalDueDate: '2026-10-05', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '킹텍스',
    linkedSheetId: 'ds_dev_6', // 설계서(F-26D006)에서 만든 샘플 오더
    steps: devSteps({
      knitting: { ...devStep({ vendor: '대성니트', startDate: '2026-09-08', endDate: '2026-09-15', status: 'done', doneDate: '2026-09-15' }), dailyKg: null },
    }),
    colors: [
      devColor('c_s055_1', '', 30, {
        greigeOutDate: '2026-09-16', greigeOutDone: true,
        lots: [devLot('l_s055_1', 1, 300, 33, '2026-09-18', '2026-09-29', 'in_progress')],
      }),
    ],
    dailyNotes: [
      { id: 'n_s055_1', date: '2026-09-16', colorId: 'c_s055_1', text: '킹텍스 생지 전달', tone: 'greige' },
      { id: 'n_s055_2', date: '2026-09-18', colorId: 'c_s055_1', text: '9/18 배색', tone: 'greige' },
    ],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-09-05T00:00:00.000Z', updatedAt: '2026-09-18T00:00:00.000Z',
  },
  // (v10 — 2026-10-14) 후염: 생지 출고 오더에 한 번 · 선가공 · 배색량 · 외관검사 1차 불량→재가공→2차 · 출고 끝 + 마무리 2/3 → '마무리 대기'
  {
    id: 'ord_dev_m041', schemaVersion: 10, orderNumber: 'F-26M041', articleNo: 'GB-2403', detail: 'Poly Interlock 후염',
    customer: '케일', type: 'main', finalDueDate: '2026-10-20', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: 'fab_dev_3', linkedFabricArticle: 'GB-2403', dyeVendor: '킹텍스', inspectVendor: '세화검사',
    dyeMethod: 'piece',
    greigeOuts: [{ id: 'g_m041_1', date: '2026-09-22', kind: 'full', memo: '전 컬러 한 번에', done: true, kg: 660 }],
    closing: {
      yarnStock: { done: true, date: '2026-10-12', memo: '남은 원사 35kg 편직처 보관' },
      eztexStock: { done: true, date: '2026-10-13', memo: '' },
      eztexClosed: { done: false, date: '', memo: '' },
    },
    closingAuto: null,
    steps: devSteps({
      knitting: {
        ...devStep({ vendor: '한성섬유', startDate: '2026-09-10', endDate: '2026-09-20', status: 'done', doneDate: '2026-09-20' }),
        dailyKg: 66, machines: [{ id: 'mc_m041_1', name: '1호기', dailyKg: 66 }],
      },
      presetting: devStep({ startDate: '2026-09-23', endDate: '2026-09-24', status: 'done', doneDate: '2026-09-24', notes: '185℃' }),
    }),
    colors: [
      devColor('c_m041_nv', 'NAVY', 300, {
        lots: [{
          ...devLot('l_m041_nv1', 1, null, null, '2026-09-25', '2026-09-29', 'done'),
          dyeKg: 330,
          inspections: [{
            id: 'r_m041_nv1_1', startDate: '2026-09-30', endDate: '2026-10-01', notes: '',
            events: [
              { id: 'e_m041_nv1_1', status: 'inspecting', date: '2026-09-30' },
              { id: 'e_m041_nv1_2', status: 'ready', date: '2026-10-01' },
              { id: 'e_m041_nv1_3', status: 'shipped', date: '2026-10-05' },
            ],
          }],
        }],
        brandConfirm: { events: [{ id: 'ev_m041_nv_b1', status: 'sent', date: '2026-09-30' }, { id: 'ev_m041_nv_b2', status: 'confirmed', date: '2026-10-02' }] },
        shipDate: '2026-10-05', shipDone: true, shipAuto: { filledDate: '2026-10-05' },
      }),
      devColor('c_m041_bk', 'BLACK', 300, {
        lots: [{
          ...devLot('l_m041_bk1', 1, null, null, '2026-09-25', '2026-09-29', 'done'),
          dyeKg: 330,
          inspections: [
            {
              id: 'r_m041_bk1_1', startDate: '2026-09-30', endDate: '2026-10-01', notes: '얼룩 — 재가공',
              events: [
                { id: 'e_m041_bk1_1', status: 'inspecting', date: '2026-09-30' },
                { id: 'e_m041_bk1_2', status: 'defect', date: '2026-10-01' },
                { id: 'e_m041_bk1_3', status: 'redye', date: '2026-10-02' },
              ],
            },
            {
              id: 'r_m041_bk1_2', startDate: '2026-10-07', endDate: '2026-10-08', notes: '2차 합격',
              events: [
                { id: 'e_m041_bk1_4', status: 'inspecting', date: '2026-10-07' },
                { id: 'e_m041_bk1_5', status: 'ready', date: '2026-10-08' },
                { id: 'e_m041_bk1_6', status: 'shipped', date: '2026-10-10' },
              ],
            },
          ],
        }],
        brandConfirm: { events: [{ id: 'ev_m041_bk_b1', status: 'sent', date: '2026-10-08' }, { id: 'ev_m041_bk_b2', status: 'confirmed', date: '2026-10-09' }] },
        shipDate: '2026-10-10', shipDone: true, shipAuto: { filledDate: '2026-10-10' },
      }),
    ],
    dailyNotes: [],
    provisionalDue: { yarn: '', knitting: '2026-09-20', dyeing: '2026-09-30', visual_inspection: '2026-10-03' },
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-09-05T00:00:00.000Z', updatedAt: '2026-10-13T00:00:00.000Z',
  },
  // 선염 스트라이프 (생산 ▾ 계산기 '오더 불러오기' 확인용 — 대표님 캡처 컬러·kg, 2026-10-07)
  {
    id: 'ord_dev_m030', schemaVersion: 11, orderNumber: 'F-26M030', articleNo: 'PW1050', detail: 'F/60Nm SW/N 87/13 선염 STRIPE',
    customer: '그루빅', type: 'main', finalDueDate: '2026-11-20', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '', dyeMethod: 'yarn',
    // (v11 — 2026-10-14) 원사 사종 줄: 입고완료 · 발주완료(입고 예정 지남) · 발주대기 + 원사염색 진행중
    yarnStock: false,
    yarnOrders: [
      { id: 'yo_m030_1', name: 'F/60Nm SW/N 87/13', vendor: '대한방직', expectedDate: '2026-10-08', notes: '520kg',
        events: [{ id: 'ev_m030_1a', status: 'ordered', date: '2026-09-29' }, { id: 'ev_m030_1b', status: 'arrived', date: '2026-10-07' }] },
      { id: 'yo_m030_2', name: 'NY 70D', vendor: '효성', expectedDate: '2026-10-12', notes: '',
        events: [{ id: 'ev_m030_2a', status: 'ordered', date: '2026-10-02' }] },
      { id: 'yo_m030_3', name: 'PU 40D', vendor: '', expectedDate: '2026-10-25', notes: '', events: [] },
    ],
    steps: devSteps({
      yarn_dyeing: devStep({ vendor: '동진염색', startDate: '2026-10-13', endDate: '2026-10-22', status: 'in_progress', notes: '3컬러' }),
    }),
    provisionalDue: { yarn: '2026-10-20', knitting: '', dyeing: '', visual_inspection: '' },
    colors: [
      devColor('c_m030_ap', 'APRICOT/BARK BROWN', 106.8),
      devColor('c_m030_dl', 'DEEP LIME/BARK BROWN', 151),
      devColor('c_m030_nc', 'NAVY CHARCOAL/BARK BROWN', 127.4),
    ],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-07T00:00:00.000Z', updatedAt: '2026-10-07T00:00:00.000Z',
  },
  // (v12 — 2026-10-19) 구분 잠금 · 샘플 종류 확인용
  //  F-26S060: 예전 샘플 (v11 — 설계서 · 원단 연결 없음) → '종류 미정' (눌러서 한 번 고르기)
  //  F-26S061: 재샘플인데 아이템을 안 고름 (article# 글자만) → '아이템 선택' · 완료 막힘
  //  F-26S062: 생산 현황에서 바로 만든 신제품 (설계서 없음) → ⋯ 메뉴 [새 설계서 작성] · [작성 중인 설계서 연결]
  {
    id: 'ord_dev_s060', schemaVersion: 11, orderNumber: 'F-26S060', articleNo: '', detail: 'CM/N 70/30 RIB (예전 샘플)',
    customer: '케일', type: 'sample', finalDueDate: '2026-11-05', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '',
    steps: devSteps({}),
    colors: [devColor('c_s060_1', 'BLACK', 25)],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-08T00:00:00.000Z', updatedAt: '2026-10-08T00:00:00.000Z',
  },
  {
    id: 'ord_dev_s061', schemaVersion: 12, orderNumber: 'F-26S061', articleNo: 'GB-2402', detail: 'Cotton Span Rib 재샘플',
    customer: '세웅상사', type: 'sample', sampleKind: 'resample', finalDueDate: '2026-11-10', lossRate: 10, status: 'active',
    notes: '컬러 2개 추가 샘플', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '킹텍스',
    steps: devSteps({}),
    colors: [devColor('c_s061_1', 'NAVY', 20), devColor('c_s061_2', 'IVORY', 20)],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-15T00:00:00.000Z', updatedAt: '2026-10-15T00:00:00.000Z',
  },
  {
    id: 'ord_dev_s062', schemaVersion: 12, orderNumber: 'F-26S062', articleNo: '', detail: 'W/P=50/50 하이게이지 신규',
    customer: '네셔널 지오그래픽', type: 'sample', sampleKind: 'new', finalDueDate: '2026-11-15', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: null, linkedFabricArticle: '', dyeVendor: '',
    steps: devSteps({}),
    colors: [devColor('c_s062_1', 'GREY MELANGE', 30)],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-16T00:00:00.000Z', updatedAt: '2026-10-16T00:00:00.000Z',
  },
  // (v12 — 2026-10-19 두 번째 요청) 진행 안 함 · 마무리 안 됨 확인용
  //  F-26M050: 편직 [재고 사용](생지 재고) — 원사 · 편직 칸 회색, 컬러는 바로 '생지출고대기' (편직처·사종 줄은 참고로 남음)
  //  F-26M051: 컨펌 · 성적서 / 외관검사 '안 함' — LOT 끝 → 바로 '출고대기' (예전에 넣은 브랜드 '전달' 기록은 남아 있음)
  //  F-26M052: 10/16 [체크 없이 완료] — 마무리 3개 중 1개만 → '마무리 안 됨'에 나옴
  //  F-26M009: 10/5 완료 (마무리 기능 전) — '마무리 안 됨'에서 빠짐
  {
    id: 'ord_dev_m050', schemaVersion: 12, orderNumber: 'F-26M050', articleNo: 'GB-2405', detail: 'Cotton Single 러닝 생지',
    customer: '케일', type: 'main', sampleKind: '', finalDueDate: '2026-11-08', lossRate: 10, status: 'active',
    notes: '러닝 생지 재고 400kg 사용', linkedFabricId: 'fab_dev_5', linkedFabricArticle: 'GB-2405', dyeVendor: '킹텍스',
    yarnOrders: [{ id: 'yo_m050_1', name: 'CM 30s', vendor: '대한방직', expectedDate: '2026-10-22', notes: '', events: [] }],
    steps: devSteps({
      knitting: { ...devStep({ vendor: '대성니트', startDate: '2026-10-20', endDate: '2026-10-27' }), dailyKg: null, stock: true },
    }),
    provisionalDue: { yarn: '2026-10-20', knitting: '2026-10-25', dyeing: '2026-11-01', visual_inspection: '' },
    colors: [devColor('c_m050_1', 'NAVY', 180), devColor('c_m050_2', 'IVORY', 150)],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-17T00:00:00.000Z', updatedAt: '2026-10-17T00:00:00.000Z',
  },
  {
    id: 'ord_dev_m051', schemaVersion: 12, orderNumber: 'F-26M051', articleNo: 'GB-2403', detail: 'Poly Interlock 컨펌 · 검사 없음',
    customer: '세웅상사', type: 'main', sampleKind: '', finalDueDate: '2026-10-30', lossRate: 10, status: 'active',
    notes: '', linkedFabricId: 'fab_dev_3', linkedFabricArticle: 'GB-2403', dyeVendor: '킹텍스', dyeMethod: 'piece',
    skipConfirm: true, skipInspection: true,
    greigeOuts: [{ id: 'go_m051_1', date: '2026-10-08', kind: 'full', memo: '', done: true, kg: 220 }],
    steps: devSteps({
      knitting: { ...devStep({ vendor: '대성니트', startDate: '2026-10-01', endDate: '2026-10-07', status: 'done', doneDate: '2026-10-07' }), dailyKg: null },
    }),
    provisionalDue: { yarn: '', knitting: '', dyeing: '', visual_inspection: '2026-10-25' },
    colors: [
      devColor('c_m051_1', 'BLACK', 200, {
        lots: [devLot('l_m051_1', 1, 220, 200, '2026-10-09', '2026-10-15', 'done')],
        brandConfirm: { events: [{ id: 'bc_m051_1', status: 'sent', date: '2026-10-16' }] },
      }),
    ],
    dailyNotes: [],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-16T00:00:00.000Z',
  },
  {
    id: 'ord_dev_m052', schemaVersion: 12, orderNumber: 'F-26M052', articleNo: 'GB-2401', detail: 'Wool Jersey (체크 없이 완료)',
    customer: '네셔널 지오그래픽', type: 'main', sampleKind: '', finalDueDate: '2026-10-15', lossRate: 10, status: 'completed',
    notes: '', linkedFabricId: 'fab_dev_1', linkedFabricArticle: 'GB-2401', dyeVendor: '킹텍스',
    closing: { yarnStock: { done: true, date: '2026-10-16', memo: '' }, eztexStock: { done: false, date: '', memo: '' }, eztexClosed: { done: false, date: '', memo: '' } },
    steps: devSteps({}),
    colors: [devColor('c_m052_1', 'CHARCOAL', 120, { shipDate: '2026-10-14', shipDone: true })],
    dailyNotes: [],
    changeLog: [
      { id: 'cl_m052_2', ts: '2026-10-16T05:00:00.000Z', userEmail: 'dev@grubig.kr', action: 'order_update', summary: '오더상태 진행중→완료' },
      { id: 'cl_m052_1', ts: '2026-10-16T04:59:00.000Z', userEmail: 'dev@grubig.kr', action: 'order_update', summary: '마무리 원사재고정리 체크' },
    ],
    createdBy: 'dev@grubig.kr', createdAt: '2026-09-20T00:00:00.000Z', updatedAt: '2026-10-16T05:00:00.000Z',
  },
  {
    id: 'ord_dev_m009', schemaVersion: 12, orderNumber: 'F-26M009', articleNo: 'GB-2402', detail: 'Cotton Span Rib (예전 완료)',
    customer: '케일', type: 'main', sampleKind: '', finalDueDate: '2026-10-01', lossRate: 10, status: 'completed',
    notes: '', linkedFabricId: 'fab_dev_2', linkedFabricArticle: 'GB-2402', dyeVendor: '킹텍스',
    steps: devSteps({}),
    colors: [devColor('c_m009_1', 'BLACK', 90, { shipDate: '2026-10-03', shipDone: true })],
    dailyNotes: [],
    changeLog: [
      { id: 'cl_m009_1', ts: '2026-10-05T02:00:00.000Z', userEmail: 'dev@grubig.kr', action: 'order_update', summary: '오더상태 진행중→완료' },
    ],
    createdBy: 'dev@grubig.kr', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-10-05T02:00:00.000Z',
  },
  // v7 옛 형식 (차수 구조) — 자동 변환 확인용. schemaVersion 없음
  {
    id: 'O-LEGACY-01', orderNumber: 'O-LEGACY-01', articleNo: 'GB-2402', customer: '세웅상사', type: 'main',
    startStage: 'knitting', quantityYd: 1000, quantityKg: 0, gsm: 320, widthFull: 44,
    finalDueDate: '2026-10-20', status: 'delayed_risk', notes: '옛 형식 오더 (차수 구조)',
    colors: [{ name: 'NAVY', quantity: 600 }, { name: 'IVORY', quantity: 400 }],
    processes: [
      { id: 'p_k', processType: 'knitting', isActive: true, sequenceOrder: 3, startDate: '2026-09-20', durationDays: 10,
        batches: [
          { id: 'b_k1', batchNumber: 1, status: 'done', plannedStartDate: '2026-09-20', plannedEndDate: '2026-09-25', actualEndDate: '2026-09-25', notes: '1차 편직' },
          { id: 'b_k2', batchNumber: 2, status: 'in_progress', plannedStartDate: '2026-09-26', plannedEndDate: '2026-09-30' },
        ] },
      { id: 'p_d', processType: 'dyeing', isActive: true, sequenceOrder: 4, durationDays: 8,
        batches: [
          { id: 'b_d1', batchNumber: 1, status: 'pending', colors: [
            { color: 'NAVY', quantity: 180, plannedStartDate: '2026-10-01', plannedEndDate: '2026-10-05', brandConfirms: [{ round: 1, sentDate: '', resultDate: '', result: '' }], shippingSample: { sentDate: '', yards: 0 } },
            { color: 'IVORY', quantity: 120, plannedStartDate: '2026-10-03', plannedEndDate: '2026-10-07' },
          ] },
        ] },
    ],
    changeLog: [], createdBy: 'dev@grubig.kr', createdAt: '2026-09-18T00:00:00.000Z', updatedAt: '2026-09-18T00:00:00.000Z',
  },
];

// ── [DEV 검증 전용] 생산 ▾ LAB-DIP 샘플 (2026-10-27) ─────────────────────────────
//   공장 목록(염가공처) — 공장 고르기 확인용
export const DEV_SAMPLE_DYEING_FACTORIES = ['킹텍스', '동진염색'];
//   단계가 다 나오게: 예전 기록(완료) / 공장 진행중(D-2) / 섞임(컨펌·컨펌대기 10일·리젝) / EZ-TEX(도착·납기 지남) / 완료(컨펌·Drop)
const ldRound = (fields = {}) => ({
  no: 1, requestDate: '', factoryDue: '', requestNote: '', letters: 2, startIdx: 0, factoryNo: '', receivedDate: '',
  sentDate: '', sentMethod: '', result: '', resultDate: '', confirmedLetter: '', buyerComment: '', ...fields,
});
const ldColor = (id, name, fields = {}, round = {}) => ({
  id, name, pantone: '', swatch: false, memo: '', comment: '', droppedAt: '', rounds: [ldRound(round)], ...fields,
});
const ldBase = {
  schemaVersion: 2, mode: 'factory', eztexNo: '', buyerDue: '', style: '', woolManual: false, lightSources: [],
  remarks: '', memo: '', legacy: false, legacyDone: false, authorName: 'DEV 검증용',
};
export const DEV_SAMPLE_LABDIPS = [
  // 예전 '영업 ▾ Lab-Dip 발송' 기록 (schemaVersion 없음) → '완료' 탭 '예전 기록'
  {
    id: 'labdip_dev_old1', buyerName: 'BYC', article: 'PW1000', style: 'BYC-2601', date: '2026-09-01',
    sentDate: '2026-09-02', sentMethod: '퀵서비스', remarks: '재발송 건',
    colors: [
      { id: 'c_old_1', name: 'NAVY', baseNo: '25S038', letters: 3, comment: '' },
      { id: 'c_old_2', name: 'CHARCOAL', baseNo: '25S041', letters: 2, comment: 'A안 추천' },
    ],
    authorName: '김영업', createdAt: '2026-09-01T02:00:00.000Z', updatedAt: '2026-09-02T02:00:00.000Z',
  },
  // 완료 — 컨펌 1 · Drop 1
  {
    ...ldBase, id: 'labdip_dev_23', ldNo: 'GB26023', buyerName: 'BYC', factory: '킹텍스',
    sampleUses: [{ id: 'first', yd: 1, date: '2026-10-01', colors: [], at: '2026-10-01T01:00:00.000Z', by: 'DEV 검증용' }],
    requestDate: '2026-10-01', factoryDue: '2026-10-07',
    fabricId: 'fab_dev_5', article: 'GB-2405', itemName: 'Cotton Single', gsm: 180, widthCut: 64, widthFull: 66, woolType: 'none',
    colors: [
      ldColor('c23_1', 'RED', { pantone: '18-1664 TCX' }, { factoryNo: '26S090', receivedDate: '2026-10-07', sentDate: '2026-10-08', sentMethod: '퀵서비스', result: 'confirm', resultDate: '2026-10-15', confirmedLetter: 'A' }),
      ldColor('c23_2', 'YELLOW', { droppedAt: '2026-10-15' }, { factoryNo: '26S091', receivedDate: '2026-10-07', sentDate: '2026-10-08', sentMethod: '퀵서비스' }),
    ],
    createdAt: '2026-10-01T01:00:00.000Z', updatedAt: '2026-10-15T01:00:00.000Z',
  },
  // 섞임 — 컨펌 "B" · 컨펌대기(10/17 발송) · 리젝(더 붉게 → 2차 의뢰 전)
  {
    ...ldBase, id: 'labdip_dev_24', ldNo: 'GB26024', buyerName: '효성TNC', factory: '동진염색',
    sampleUses: [{ id: 'first', yd: 2, date: '2026-10-10', colors: [], at: '2026-10-10T01:00:00.000Z', by: 'DEV 검증용' }],
    requestDate: '2026-10-10', factoryDue: '2026-10-17', lightSources: ['D65'],
    fabricId: 'fab_dev_1', article: 'GB-2401', itemName: 'Wool Jersey', gsm: 280, widthCut: 58, widthFull: 60, woolType: 'regular',
    colors: [
      ldColor('c24_1', 'NAVY', { pantone: '19-4052 TCX' }, { letters: 3, factoryNo: '26S105', receivedDate: '2026-10-16', sentDate: '2026-10-17', sentMethod: '택배', result: 'confirm', resultDate: '2026-10-22', confirmedLetter: 'B' }),
      ldColor('c24_2', 'CHARCOAL', { pantone: '19-0201 TCX' }, { factoryNo: '26S106', receivedDate: '2026-10-16', sentDate: '2026-10-17', sentMethod: '택배' }),
      ldColor('c24_3', 'BEIGE', { swatch: true, comment: 'B안 추천' }, { letters: 3, factoryNo: '26S107', receivedDate: '2026-10-16', sentDate: '2026-10-17', sentMethod: '택배', result: 'reject', resultDate: '2026-10-22', buyerComment: '더 붉게' }),
    ],
    createdAt: '2026-10-10T01:00:00.000Z', updatedAt: '2026-10-22T01:00:00.000Z',
  },
  // 공장 진행중 — 선염 SW 원단 (원사 F/60Nm SW/N 87/13 → 슈퍼워시), PANTONE · 바이어 스와치
  {
    ...ldBase, id: 'labdip_dev_25', ldNo: 'GB26025', buyerName: '피플앤네이쳐', factory: '킹텍스',
    sampleUses: [{ id: 'first', yd: 1.5, date: '2026-10-24', colors: [], at: '2026-10-24T01:00:00.000Z', by: 'DEV 검증용' }],
    requestDate: '2026-10-24', factoryDue: '2026-10-29', buyerDue: '2026-11-03', lightSources: ['D65', 'TL84'],
    fabricId: 'fab_dev_7', article: 'PW1050', itemName: 'W/N=87/13 SINGLE STRIPE', gsm: 145, widthCut: 53, widthFull: 55, woolType: 'superwash',
    remarks: '선염 원사 L/D — 원사로 떠 주세요',
    colors: [
      ldColor('c25_1', 'APRICOT', { pantone: '14-1230 TCX' }, { letters: 3 }),
      ldColor('c25_2', 'BARK BROWN', { swatch: true, memo: '스와치보다 살짝 밝게' }),
    ],
    createdAt: '2026-10-24T01:00:00.000Z', updatedAt: '2026-10-24T01:00:00.000Z',
  },
  // 바이어 발송만 (EZ-TEX 의뢰) — BLACK 도착(발송 전) · WHITE 공장 진행중(납기 지남)
  {
    ...ldBase, id: 'labdip_dev_26', ldNo: 'GB26026', mode: 'direct', eztexNo: 'LD-2611', buyerName: '한세실업', factory: '킹텍스',
    sampleUses: [{ id: 'first', yd: 1, date: '2026-10-20', colors: [], at: '2026-10-20T01:00:00.000Z', by: 'DEV 검증용' }],
    requestDate: '2026-10-20', factoryDue: '2026-10-24',
    fabricId: 'fab_dev_3', article: 'GB-2403', itemName: 'Poly Interlock', gsm: 240, widthCut: 60, widthFull: 62, woolType: 'none',
    colors: [
      ldColor('c26_1', 'BLACK', {}, { factoryNo: 'K-3321', receivedDate: '2026-10-26' }),
      ldColor('c26_2', 'WHITE'),
    ],
    createdAt: '2026-10-20T01:00:00.000Z', updatedAt: '2026-10-26T01:00:00.000Z',
  },
];

// ── [DEV 검증 전용] 영업 ▾ 고객 상담 관리 샘플 (2026-12-13 — docs/counsel.md) ──
//   스와치 미발송(상담 원단 = 스와치 원단) · 스와치 보냄 + 견적 미완료(지워진 원단 1개 — '원단 없음') · 상담만(스와치 · 견적 없음)
const csFab = (fabricId, article, itemName, width = '', weight = '') => ({ fabricId, article, itemName, width, weight });
export const DEV_SAMPLE_COUNSELS = [
  {
    id: 'cs_20261211-001', counselNo: '20261211-001', counselDate: '2026-12-11', schemaVersion: 1,
    buyerName: 'ICHIOKA', brand: '', marketType: 'export', counselor: '길태현', note: '',
    fabrics: [csFab('fab_dev_1', 'GB-2401', 'Wool Jersey'), csFab('fab_dev_3', 'GB-2403', 'Poly Interlock'), csFab('fab_dev_7', 'PW1050', 'W/N=87/13 SINGLE STRIPE')],
    swatch: { sendDate: '', done: false, fabrics: [csFab('fab_dev_1', 'GB-2401', 'Wool Jersey'), csFab('fab_dev_3', 'GB-2403', 'Poly Interlock'), csFab('fab_dev_7', 'PW1050', 'W/N=87/13 SINGLE STRIPE')] },
    quote: { date: '', validityOption: '2weeks', done: false, note: '', quoteIds: [] },
    favoriteBy: [], authorName: '길태현', createdAt: '2026-12-11T06:07:00.000Z', updatedAt: '2026-12-11T06:07:00.000Z',
  },
  {
    id: 'cs_20261208-002', counselNo: '20261208-002', counselDate: '2026-12-08', schemaVersion: 1,
    buyerName: '케일(CAYL)', contact: '샘플 담당자', brand: 'CAYL', marketType: 'domestic', counselor: 'DEV 검증용', note: "'분기 방문 상담'\n신제품 들고 감.",
    fabrics: [],
    swatch: { sendDate: '2026-12-09', done: true, fabrics: [csFab('fab_dev_2', 'GB-2402', 'Cotton Span Rib'), csFab('fab_dev_5', 'GB-2405', 'Cotton Single'), csFab('fab_dev_gone', 'PW9999', '지운 원단 (확인용)', '50.0/52.0', '150 g/㎡ 181 g/yd')] },
    quote: { date: '2026-12-08', validityOption: '2weeks', done: false, note: '타겟 단가 확인 후 재견적', quoteIds: [] },
    favoriteBy: ['dev@grubig.kr'], authorName: 'DEV 검증용', createdAt: '2026-12-08T08:37:00.000Z', updatedAt: '2026-12-09T01:00:00.000Z',
  },
  {
    id: 'cs_20261208-001', counselNo: '20261208-001', counselDate: '2026-12-08', schemaVersion: 1,
    buyerName: '영원무역', brand: '', marketType: 'domestic', counselor: 'DEV 검증용', note: '티셔츠감 · 스웨터 느낌 제품 추천',
    fabrics: [csFab('fab_dev_4', 'GB-2404', 'Wool/Poly Melange')],
    swatch: { sendDate: '', done: false, fabrics: [] },
    quote: { date: '', validityOption: '2weeks', done: false, note: '', quoteIds: [] },
    favoriteBy: [], authorName: 'DEV 검증용', createdAt: '2026-12-08T05:51:00.000Z', updatedAt: '2026-12-08T05:51:00.000Z',
  },
];

// ── [DEV 검증 전용] 예전 가설계서 샘플 (메뉴는 2026-12-28 없앰 — 고객 상담 원단기타견적 [예전 가설계서에서] 확인용) ──
export const DEV_SAMPLE_TEMP_SHEETS = [
  {
    id: 'temp_dev_1', fabricName: 'C/SP 40/1 SINGLE JERSEY', buyerName: '영원무역', quoteSpec: '', marketType: 'domestic',
    yarns: [{ yarnId: '', ratio: 95, tempName: 'COTTON 40수', priceOverride: 6500 }, { yarnId: '', ratio: 5, tempName: 'SPAN 20D', priceOverride: 12000 }],
    costInput: { widthFull: 62, widthCut: 60, gsm: 180, dyeingFee: 7500, knitGrade: 'A', knitKgRate: 1500, processType: 'normal', finishing: [], etcCosts: [], riskMarginPct: 3 },
    quoteMarginRate: { '1k': 22, '3k': 18, '5k': 15 }, createdAt: '2026-12-02T02:00:00.000Z', updatedAt: '2026-12-10T02:00:00.000Z',
  },
];

// ── [DEV 검증 전용] 개발 ▾ 분석표 샘플 (2026-12-20 — docs/dev-flow.md '분석표') ─────────────
//  F-26D011(설계서 작성 중 — 설계서 옆 분석표 칸) · F-26D013(분석 중) · 의뢰 없는 참고 스와치(대표님 예시 210g/yd 75D 75% · 25D 25%)
//  F-26D012(의뢰 접수)는 일부러 비워 둠 — 분석표를 처음 저장하면 '분석 중'으로 넘어가는지 보려고
const devYarnRow = (key, v = {}) => ({
  key, type: '', color: '', count: '', countUnit: '', twist: '', weightG: '', ratio: '', loopCm: '', memo: '', measureStrands: '', measureLengthCm: '', measureWeightG: '', ...v,
});
const devFabric = (v = {}) => ({
  composition: '', weightGyd: '', gsm: '', widthInch: '', wale: '', course: '', structure: '', knitFactory: '', machineType: '', gauge: '', machineInch: '', needleCount: '', ...v,
});
export const DEV_SAMPLE_ANALYSES = [
  {
    schema: 2, id: 'sa_20261218-001', analysisNo: '20261218-001', analysisDate: '2026-12-18',
    devRequestId: 'dr_dev_2', devOrderNo: 'F-26D011', buyerName: '피플앤네이쳐', artNo: 'PN-KT2407',
    source: 'buyer', sampleNote: '바이어 원본 스와치 (오리지널 샘플) 15×15cm', analyst: 'DEV 검증용',
    fabric: devFabric({ weightGyd: '323.3', gsm: '240', widthInch: '58', wale: '38', course: '52', structure: '변형 인터록', machineType: '더블', gauge: '24', machineInch: '34' }),
    sample: { lengthCm: '15', widthCm: '15', weightG: '5.4' },
    loop: { sampleWidthCm: '', stitches: '' },
    yarns: [
      devYarnRow('A', { type: 'WOOL', color: 'NAVY', count: '2/48', countUnit: 'Nm', twist: 'S 520', weightG: '3.95', measureStrands: '5', measureLengthCm: '62', measureWeightG: '0.129' }),
      devYarnRow('B', { type: 'TENCEL', color: 'NAVY', count: '40수', twist: 'Z 780', weightG: '1.40', measureStrands: '5', measureLengthCm: '62.5', measureWeightG: '0.046' }),
      devYarnRow('C'), devYarnRow('D'), devYarnRow('E'),
    ],
    notes: '앞뒤 같은 조직 · 텐셀 쪽 광택 있음. 바이어 요청: 중량 조금 가볍게',
    plans: [
      { id: 'plan_dev_1', name: '안 1', memo: '울을 1/60Nm로 가볍게', rows: { A: { yarnId: '', count: '1/60Nm', countUnit: '', loopCm: '', draftFrom: '', draftTo: '' } }, target: { gyd: '', key: '' } },
    ],
    authorName: 'DEV 검증용', createdAt: '2026-12-18T02:00:00.000Z', updatedAt: '2026-12-18T02:00:00.000Z',
  },
  {
    schema: 2, id: 'sa_20261219-001', analysisNo: '20261219-001', analysisDate: '2026-12-19',
    devRequestId: 'dr_dev_4', devOrderNo: 'F-26D013', buyerName: '한세실업', artNo: '',
    source: 'buyer', sampleNote: '', analyst: 'DEV 검증용',
    fabric: devFabric({ weightGyd: '190', widthInch: '60', wale: '42', course: '58', structure: '인터록' }),
    sample: { lengthCm: '', widthCm: '', weightG: '' },
    loop: { sampleWidthCm: '', stitches: '' },
    yarns: [
      devYarnRow('A', { type: 'POLYESTER', color: 'WHITE', count: '75D/72F', ratio: '100' }),
      devYarnRow('B'), devYarnRow('C'), devYarnRow('D'), devYarnRow('E'),
    ],
    notes: '', plans: [],
    authorName: 'DEV 검증용', createdAt: '2026-12-19T02:00:00.000Z', updatedAt: '2026-12-19T02:00:00.000Z',
  },
  {
    schema: 2, id: 'sa_20261220-001', analysisNo: '20261220-001', analysisDate: '2026-12-20',
    devRequestId: null, devOrderNo: '', buyerName: '', artNo: '',
    source: 'reference', sampleNote: '참고 스와치 — 나일론 스판 싱글', analyst: 'DEV 검증용',
    fabric: devFabric({ weightGyd: '210', widthInch: '58', wale: '40', course: '60', structure: '싱글 저지' }),
    sample: { lengthCm: '', widthCm: '', weightG: '' },
    loop: { sampleWidthCm: '10', stitches: '' },
    yarns: [
      devYarnRow('A', { type: 'NYLON', count: '75D', ratio: '75', measureStrands: '10', measureLengthCm: '44.1', measureWeightG: '0.0368' }),
      devYarnRow('B', { type: 'PU', count: '25D', ratio: '25', measureStrands: '10', measureLengthCm: '15' }),
      devYarnRow('C'), devYarnRow('D'), devYarnRow('E'),
    ],
    notes: '',
    plans: [
      { id: 'plan_dev_2', name: '안 1', memo: '나일론만 150D로', rows: { A: { yarnId: '', count: '150D', countUnit: '', loopCm: '', draftFrom: '', draftTo: '' } }, target: { gyd: '', key: '' } },
    ],
    authorName: 'DEV 검증용', createdAt: '2026-12-20T02:00:00.000Z', updatedAt: '2026-12-20T02:00:00.000Z',
  },
];
