// ============================================================
// 원단 · 원사 엑셀의 칸 이름 — 양식 · 백업 · 한꺼번에 등록이 같이 씀 (2026-12-30 영어 → 화면과 같은 한국어)
//  · 파일을 만들 때는 label(한국어), 읽을 때는 label · 예전 영어 이름(key) · also 모두
//    (띄어쓰기 · 괄호 안 단위 · 대소문자는 안 봄) → 예전에 받은 영어 양식 · 백업 파일도 그대로 올려짐
//    모르는 칸은 이름 그대로 둠 — 더 예전 양식의 KnittingFee5k · KnitLoss1k … 도 useExcelIO 가 그대로 읽음
//  · must · help: 양식의 '적는 법' 시트에 한 줄씩 · tips: 등록 창(common/ExcelUploadModal)에 보이는 말 · wch: 칸 폭
//  · 칸 값을 읽는 방법(숫자 · % · 예/아니오)은 utils/excelIO
// ============================================================

// 양식의 예시 줄 — 이 말로 시작하면 등록하지 않음 (지우는 걸 잊고 올려도 가짜 원단 · 원사가 안 생기게)
export const EXAMPLE_MARK = '(예시)';
export const isExampleCell = (v) => String(v ?? '').trim().startsWith(EXAMPLE_MARK);

const COMMON_TIPS = [
  `첫 줄(칸 이름)은 그대로 두고 그 아래에 한 줄씩 적어요. ${EXAMPLE_MARK} 줄은 지우지 않아도 등록되지 않아요.`,
];

export const FABRIC_EXCEL = {
  name: '원단',
  columns: [
    { key: 'Article', label: 'Article', wch: 18, must: true, help: '이미 있는 Article이면 그 줄은 건너뛰어요' },
    { key: 'ItemName', label: '원단명', wch: 26 },
    { key: 'WidthFull', label: '외폭(")', must: true, help: '인치 — 비우면 그 줄은 등록하지 않아요' },
    { key: 'WidthCut', label: '내폭(")', must: true, help: '인치 — 외폭보다 크면 등록하지 않아요' },
    { key: 'GSM', label: 'GSM', must: true, help: '비우면 그 줄은 등록하지 않아요' },
    { key: 'CostGYd', label: '생산 G/YD', help: '비우면 GSM × 외폭으로 계산해요' },
    { key: 'KnitGrade', label: '편직 난이도', help: '원가 설정의 이름 그대로 (예: A) — 비우면 A' },
    { key: 'KnitKgRate', label: '편직 kg단가(원/kg)', wch: 18, help: "비우면 빈칸으로 등록하고 '원가 확인'으로 보여요" },
    { key: 'ProcessType', label: '가공 유형', help: '원가 설정의 이름 그대로 (예: 일반) — 비우면 일반' },
    { key: 'DyeingFee', label: '염가공료(원/kg)', wch: 16, help: "염색이 없으면 0 — 비우면 빈칸으로 등록하고 '원가 확인'으로 보여요" },
    { key: 'VisualInspector', label: '외관검사 검사소', wch: 16, help: '원가 설정의 이름 그대로 — 비우면 기본 검사소' },
    { key: 'RiskMarginPct', label: '위험마진(%)', help: '없으면 비워요' },
    { key: 'MoqYd', label: 'MOQ(YD)', help: '비우면 자동으로 계산해요' },
    { key: 'McqYd', label: 'MCQ(YD/컬러)', wch: 14, help: '비우면 자동으로 계산해요' },
    { key: 'GreigeRunning', label: '생지 러닝(Y)', wch: 13, help: '생지 러닝 아이템이면 Y' },
    { key: 'Remarks', label: '원단 비고', wch: 22, also: ['비고'] },
    ...[1, 2, 3, 4].flatMap(i => [
      { key: `Yarn${i}_Name`, label: `원사 ${i}`, wch: 20, must: i === 1, help: i === 1 ? '원사 라이브러리의 이름 (띄어쓰기 · 대소문자는 달라도 돼요)' : '' },
      { key: `Yarn${i}_Ratio`, label: `원사 ${i} 비율(%)`, wch: 14, must: i === 1, help: i === 1 ? '원사 비율을 모두 더하면 100이어야 등록돼요' : '' },
    ]),
  ],
  tips: [
    ...COMMON_TIPS,
    'Article · 외폭 · 내폭 · GSM · 원사 비율(더해서 100)은 꼭 있어야 등록돼요.',
    "염가공료 · 편직 kg단가를 비우면 '원가 확인'으로 알려 드려요. 염색이 없으면 0을 적어요.",
    '이미 있는 Article은 고치지 않고 건너뛰어요.',
    '예전에 받은 영어 양식 · 백업 파일도 그대로 올릴 수 있어요.',
  ],
};

export const YARN_EXCEL = {
  name: '원사',
  columns: [
    { key: 'Category', label: '분류', help: '비우면 새 원사는 소모' },
    { key: 'Name', label: '원사명', wch: 26, must: true, help: '이미 있는 원사면 새로 만들지 않고 그 원사를 고쳐요' },
    { key: 'Supplier', label: '공급처', wch: 16, also: ['업체명'], help: '공급처가 여럿이면 같은 원사명으로 줄을 더 적어요' },
    { key: 'Currency', label: '화폐(KRW/USD)', wch: 15, help: '비우면 새 공급처는 KRW' },
    { key: 'Price', label: '단가(/kg)', help: 'kg 단가' },
    { key: 'Tariff', label: '관세(%)', help: '수입 원사는 꼭 확인해요 — 비우면 새 공급처는 0%' },
    { key: 'Freight', label: '운반비(원/kg)', wch: 14, help: '국내 공급처만 — 수입은 원가 설정의 국가별 운반비를 써요' },
    { key: 'Import', label: '수입(Y)', help: '수입이면 Y · 수입을 끄려면 N' },
    { key: 'ImportCountry', label: '수입 국가', help: '원가 설정의 나라 이름 (예: 중국) — 수입인데 비우면 중국' },
    { key: 'IsDefault', label: '대표 공급처(Y)', wch: 15, also: ['기본 공급처'], help: '원가에 쓰는 공급처 하나에 Y' },
    { key: 'Remarks', label: '메모', wch: 20, also: ['비고'] },
    { key: 'Fibers', label: '섬유 조성', wch: 28, help: '예: Merino Wool 87 / Nylon 13 (더해서 100)' },
  ],
  tips: [
    ...COMMON_TIPS,
    '한 줄에 원사 하나 · 공급처 하나예요. 공급처가 여럿이면 같은 원사명으로 줄을 더 적어요.',
    '이미 있는 원사는 적은 칸만 바뀌고, 빈칸은 그대로예요.',
    '수입 원사는 수입 칸에 Y를 적고 수입 국가 · 관세를 꼭 확인해요.',
    '백업 파일을 고쳐서 다시 올려도 돼요. 예전에 받은 영어 양식도 그대로 읽어요.',
  ],
};

// 칸 이름 견주기 — '외폭 (")' = '외폭(")' = '외폭', 'yarn1_name' = 'Yarn1 Name'
const nameKey = (h) => String(h ?? '').replace(/[(（][^)）]*[)）]/g, '').replace(/[\s_]/g, '').toUpperCase();

/** 엑셀 첫 줄의 칸 이름 → key 로 바꾸는 함수 (모르는 칸은 이름 그대로) */
export const columnKeyFinder = (columns) => {
  const byName = new Map(columns.flatMap(c => [c.label, c.key, ...(c.also || [])].map(n => [nameKey(n), c.key])));
  return (heading) => byName.get(nameKey(heading)) || heading;
};
