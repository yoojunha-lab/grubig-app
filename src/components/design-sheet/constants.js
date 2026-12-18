export const FIELD_LABELS = {
  fabricName: '원단명', eztexOrderNo: 'EZ-TEX O/D NO.', articleNo: 'Article', deadline: '납기', devOrderNo: '개발번호',
  'knitting.factory': '편직처', 'knitting.structure': '조직', 'knitting.machineType': '기종',
  'knitting.gauge': '게이지', 'knitting.machineInch': '인치', 'knitting.needleCount': '침수',
  'knitting.feederCount': '피더수', 'knitting.remarks': '편직 특이사항',
  // 설계서 보강 (2026-11-29)
  'knitting.greigeWidth': '생지 폭', 'knitting.greigeWeight': '생지 중량(g/yd)', 'knitting.greigeRollKg': '롤 무게(kg)',
  'knitting.spandexSlot': '스판 원사', 'knitting.spandexFeed': '스판 투입', 'knitting.spandexFeedNote': '스판 투입(직접)',
  'knitting.spandexDraft': '스판 드래프트', 'knitting.needleDial': '침 배열(다이얼)', 'knitting.needleCylinder': '침 배열(실린더)',
  'dyeing.dyeMethod': '염색 방식', 'dyeing.presetting': '프리세팅', 'dyeing.presetTemp': '프리셋 온도',
  'finishing.coursesPerInch': '가공 후 코스(/인치)', 'finishing.walesPerInch': '가공 후 웨일(/인치)',
  'dyeing.factory': '염가공처', 'dyeing.dyedWidth': '염색 후 폭', 'dyeing.tenterWidth': '텐타폭',
  'dyeing.tenterTemp': '텐타온도', 'dyeing.fabricSpeed': '포속', 'dyeing.overFeeder': '오버피더',
  'dyeing.processMethod': '가공방법', 'dyeing.remarks': '염가공 특이사항',
  'finishing.factory': '후가공업체', 'finishing.type': '후가공종류', 'finishing.method': '후가공방법', 'finishing.remarks': '후가공 특이사항',
  'actualData.greigeWeight': '생지중량', 'actualData.finishedWidthCut': '내폭', 'actualData.finishedWidthFull': '외폭',
  'actualData.finishedGsm': 'GSM', 'actualData.remarks': '실측 메모',
  'costInput.widthFull': '외폭(Cost)', 'costInput.widthCut': '내폭(Cost)', 'costInput.gsm': 'GSM(Cost)',
  'costInput.costGYd': 'G/YD', 'costInput.knittingFee1k': '편직비1K', 'costInput.knittingFee3k': '편직비3K',
  'costInput.knittingFee5k': '편직비5K', 'costInput.dyeingFee': '염가공료',
  'costInput.knitGrade': '편직 난이도', 'costInput.knitKgRate': '편직 kg단가', 'costInput.processType': '가공 유형',
  'costInput.visualInspector': '외관검사 검사소', // 2026-12-09 — 이력 값은 검사소 이름
  'costInput.extraFee1k': '부대비1K', 'costInput.extraFee3k': '부대비3K', 'costInput.extraFee5k': '부대비5K',
  'costInput.marginTier': '도매(Conv) 마진 단계',
  // 원가 표의 나머지 항목 (2026-10-06부터 이력에 남김 — 값은 바뀌기 전 내용을 요약한 글자)
  'costInput.riskMarginPct': '위험마진(%)', 'costInput.knitKgRateTiers': '편직 kg단가 구간',
  'costInput.finishing': '후가공(원가)', 'costInput.etcCosts': '품목별 추가비용',
  // 원단 관리 · 설계서 보관함 합침 (2026-12-13) — 설계서에도 원단 MOQ · MCQ · 원단 비고 칸
  'costInput.moqYd': '원단 MOQ(YD)', 'costInput.mcqYd': 'MCQ(YD/컬러)', fabricRemarks: '원단 비고',
  // 생지 러닝 아이템 (2026-12-18 — 설계서 '단가' 탭 체크, 값은 '켬' · '끔')
  'costInput.greigeRunning': '생지 러닝',
  // 2026-11-24부터 이력에 남김 (개발 고도화 3단계)
  'knitting.hasOpenWidth': '개폭선', 'knitting.isOpenWidth': '오픈개폭', 'knitting.feeders': '조직도(피더 줄)',
  'knitting.structureDiagram': '조직도 메모',
  status: '상태',
};

// 조직도 피더 줄 칸 (2026-11-30 — 칸마다 사유 · 이력: 'knitting.feeders.1.loopLength' → 'F2 루프장')
const FEEDER_FIELD_LABELS = { yarnSlot: '사용 원사', symbol: '조직 부호', loopLength: '루프장' };

/** 변경 이력 항목 이름 — 이름표에 없으면 원사 혼용률(yarns.0.ratio → '원사1 혼용률') · 피더 줄 칸('F2 루프장') 또는 키 그대로 */
export const fieldLabel = (key) => {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const m = /^yarns\.(\d+)\.ratio$/.exec(String(key));
  if (m) return `원사${Number(m[1]) + 1} 혼용률`;
  const f = /^knitting\.feeders\.(\d+)\.(yarnSlot|symbol|loopLength)$/.exec(String(key));
  if (f) return `F${Number(f[1]) + 1} ${FEEDER_FIELD_LABELS[f[2]]}`;
  const y = /^yarns\.(\d+)\.yarnId$/.exec(String(key));
  return y ? `원사${Number(y[1]) + 1}` : key;
};

/**
 * 이력 한 건의 사유 한 줄 이름 — 칸마다 사유가 있는 새 이력(2026-11-30~)이면 그 한 줄은 원가 칸 것
 *  (스펙 칸 사유는 줄마다 HistoryFieldLine 이 보여 줌. 2026-12-18부터 원가 칸 사유는 저장할 때 '바꾼 칸의 사유' 창 '원가 칸' 줄 —
 *   번호 · 납기 칸은 사유를 안 물음. 그 전 이력은 '원가 · 번호 칸 변경 사유' 칸 값)
 */
export const historyReasonLabel = (entry) => (entry?.reasons ? '원가 칸 사유' : '사유');

// 저장할 때 사유 창 · 칸 이력 창의 칸 이름 — 설계서 화면에 보이는 이름 그대로 (2026-11-30)
//  (변경 이력 목록은 실측 칸과 헷갈리지 않게 '내폭(Cost)'처럼 적지만, 설계서 칸 옆에서는 화면 이름이 알아보기 쉬움)
const SPEC_FIELD_LABELS = {
  'costInput.widthCut': '내폭', 'costInput.widthFull': '외폭', 'costInput.gsm': 'GSM', 'costInput.costGYd': '생산 G/YD',
  'finishing.coursesPerInch': '코스(/inch)', 'finishing.walesPerInch': '웨일(/inch)',
  'knitting.feederCount': '피더', 'dyeing.tenterWidth': '텐타 기계폭', 'dyeing.tenterTemp': '텐타 온도',
  'finishing.factory': '후가공 업체', 'finishing.type': '후가공 종류', 'finishing.method': '후가공 방법',
};
export const specFieldLabel = (key) => {
  if (SPEC_FIELD_LABELS[key]) return SPEC_FIELD_LABELS[key];
  const r = /^yarns\.(\d+)\.ratio$/.exec(String(key));
  if (r) return `Yarn #${Number(r[1]) + 1} 비율`;
  const y = /^yarns\.(\d+)\.yarnId$/.exec(String(key));
  if (y) return `Yarn #${Number(y[1]) + 1} 원사`;
  return fieldLabel(key);
};
