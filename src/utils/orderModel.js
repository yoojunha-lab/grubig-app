// GRUBIG ERP - 생산 오더 데이터 모델 (v8: 엑셀형 현황표)
// ------------------------------------------------------------
// 순수 함수만 모음 (Firestore/React 의존 없음). 화면·훅은 모두 이 파일의 구조를 따른다.
//
// ■ v8 오더 문서 구조 (orders 컬렉션, 문서 ID = order.id)
//   {
//     id, schemaVersion: 8,
//     orderNumber, articleNo, detail, customer(buyer), type('main'|'sample'),
//     sampleKind('new' 신제품 | 'resample' 재샘플 | '' 메인·종류 미정 — 2026-10-19 v12. 구분은 만들 때 정하고 잠김),
//     finalDueDate, lossRate(%), status('active'|'on_hold'|'completed'), notes(예전 오더 메모 — v17 부터 컬러 메모로 옮기고 늘 ''),
//     linkedFabricId, linkedFabricArticle, dyeVendor(염색소), inspectVendor(외관검사 검사처 — 오더 공통),
//     gsm, widthFull (원단 스펙 — 원단 보관함에서 고르면 채워짐, 없으면 LOT 창에서 직접 — 배색량 → 예상 YD 환산용),
//     linkedSheetId(설계서 id — 설계서 EZ-TEX O/D NO. 등록으로 만든 샘플 오더. 연결은 오더 쪽에만 저장),
//     dropInfo(설계서 Drop으로 닫힌 샘플 { prevStatus: Drop 전 오더상태, at } — 없으면 null. status 는 'completed'),
//     dyeMethod: 'yarn'(선염 — 생지 출고 컬러마다) | 'piece'(후염 — 생지 출고 오더에 한 번) | ''(안 고름 — 컬러마다)  (2026-10-14)
//     greigeOuts: [{ id, date, kind, memo, done, kg }]  (후염 오더의 생지 출고 — 오더 전체 한 번에)
//     closing: { yarnStock, eztexStock, eztexClosed } 각 { done, date, memo }  (오더 마무리 체크 — 2026-10-14)
//     closingAuto: 마무리 3개를 다 체크해서 자동으로 '완료'가 된 오더 { prevStatus, at } — 체크를 풀면 prevStatus 로 (없으면 null)
//     shipCompleteAuto: 출고가 다 끝나서 자동으로 '완료'가 된 오더 { prevStatus, at } — 출고가 다시 남으면 prevStatus 로 (2026-11-09 v13)
//     yarnStock: 원사 [재고 사용] (오더 전체 — 체크하면 원사 발주는 끝난 것으로 봄, 2026-10-14 v11)
//     skipConfirm: 컨펌 · 성적서 '안 함' (오더 전체 — 브랜드 컨펌 · 시험성적서 둘 다, 2026-10-19 v12)
//     skipInspection: 외관검사 '안 함' (오더 전체, 2026-10-19 v12) — 둘 다 이미 넣은 기록은 지우지 않고 진행 계산에서만 뺌
//     skipKc · skipGb: 그 시험성적서만 '안 함' (엑셀 'X') · skipRepair: 수선감 '안 함' (오더 전체 — 2026-12-20 v15 엑셀 정리표 2차)
//     skipYarnProcessing · skipPresetting · skipFinishing: 사가공 · 선가공 · 후가공 '안 함' (오더 전체 — 2026-12-29 v17, constants STEP_SKIPS)
//     yarnOrders: [{ id, name(사종), vendor(원사처), expectedDate(입고 예정일), events: [{ id, status, date }], notes,
//                    stockYarnId?(비축사 연결 — 있으면 원사처 · 입고 예정일 · 상태가 비축사를 따라옴), stockKg?(이 오더에 쓸 kg) }]
//       (원사 사종 줄 — 상태 발주대기·발주완료·입고완료·중지, 드롭다운을 바꿀 때마다 그날 날짜로 기록. 기록이 없으면 발주대기)
//     extensions: [{ id, target, label, from, to, reason, by, at }]  (홈 대시보드 [연장] 기록 — utils/dueExtension, 2026-12-20 v14)
//     steps: { yarn(예전 원사 일정 — v11 부터 화면에서 안 씀, 읽을 때 사종 한 줄로 옮김), yarn_dyeing(원사염색 — 선염, 원사 칸에서),
//              yarn_processing, knitting, presetting, finishing, physical_test }
//            각 { vendor, startDate(예상 시작일), endDate(예상 종료일), status, doneDate, notes,
//                 endHistory: [{ date: 예전 예상 종료일, at: 바꾼 날 }] (오래된 것이 앞 — [0] = 최초 예상 종료일) }
//            + knitting.machines: [{ id, name('1호기'), dailyKg }] (기계별 일일 생산량), knitting.dailyKg = 기계 합계
//            + knitting.stock: 편직 [재고 사용] — 생지 재고로 진행 (편직 · 원사 모두 건너뜀, 2026-10-19 v12)
//            presetting = 선가공 (예전 이름 '프리세팅' — 염가공 바로 앞 공정 칸, 오더 공통 · 2026-12-29 v17)
//     colors: [{ id, name, orderKg, workKg(null=자동),
//                orderYd(오더 YD) · orderKgAuto(오더kg 이 오더 YD × 1야드 무게로 계산한 값인지 — 직접 고치면 false) ·
//                requiredYd(재요척 YD — 비우면 오더 YD)  (2026-12-20 v16 엑셀 정리표 3차)
//                shipOuts: [{ id, date, kind('full'|'partial'), yd, memo, done, auto }]  (출고 — 검사소 PASS = 출고, 여러 번, 전체/부분 · v16)
//                  auto = 외관검사 LOT 가 모두 '출고완료'라 자동으로 체크한 줄 { added(줄을 새로 만듦), prevDate } — 손으로 고치면 null
//                greigeOuts: [{ id, date, kind('full'|'partial'), memo, done, kg }]  (생지 출고 — 선염·안 고른 오더, 여러 번, 전체/부분)
//                greigeOutDate, greigeOutDone (← greigeOuts 에서 계산해 같이 저장하는 값: 마지막 출고일 · 전체 출고 끝)
//                lots: [{ id, no, startDate(투입), endDate(완료예정), status, notes,
//                         dyeKg(배색량 — 염색소에 배색할 생지 kg, 2026-10-14),
//                         doneKg · doneYd(염색 완료 kg · YD — C급 포함) · redye(재염 — 배색 bal. 에서 빠짐)  (2026-12-20 v16),
//                         inspections: [{ id, startDate(예상 시작일), endDate(예상 종료일), events: [{ id, status, date }], notes }] }]
//                  (외관검사 — LOT별 1차·2차… [0] = 1차. 탕·수량·롤은 예전 값만 남음)
//                testReport: { needed(시험성적서 체크), expectedDate(발행 예상일), events: [{ id, status, date }] }  (= KC 줄 — 국내 시험성적서)
//                testReportGb: 같은 모양 (GB 줄 — 중국 시험성적서, 2026-12-20 v15) — 줄 목록은 constants TEST_TRACKS
//                ppSample: { yd, addYd(추가 sample YD — 엑셀 '7+3'), sentDate } · repairYd(수선감 YD) · bulkSwatch: { sentDate }  (2026-12-20 v15)
//                brandConfirm: { events: [{ id, status('sent'|'confirmed'|'rejected'), date }] }
//                  (상태 드롭다운을 바꿀 때마다 그날 날짜로 한 줄 — 마지막 줄 = 지금 상태. 예전 confirmRounds 는 자동 변환)
//                shipDate, shipDone (← shipOuts 에서 계산해 같이 저장하는 값: 출고 끝이면 출고한 날 · 아니면 다음 출고 예정일 / 전체 출고 끝),
//                notes(컬러 메모) · notesDate(메모를 마지막으로 고친 날 'YYYY-MM-DD' — 예전 메모는 고치기 전까지 '')  (2026-12-29 v17),
//                legacyYd?(예전 v2~v7 YD — 읽을 때 오더 YD 로) }]
//     dailyNotes: [{ id, date, colorId(''=오더 전체), text, tone }]
//     provisionalDue: { yarn, knitting, dyeing, visual_inspection }   // 가납기 ('YYYY-MM-DD', '' = 없음)
//     provisionalPlan: { base: 기준일, days: { yarn, knitting, dyeing, visual_inspection } }  // 가납기 일수 (null = 날짜만)
//       가납기 = 앞 공정 가납기(첫 공정은 기준일) + 일수 (대표님 요청 2026-10-11) — 기준일이 비면 오더 등록일
//     changeLog, createdBy, createdAt, updatedAt
//   }
//
// ■ 기존(v7 이전) 오더는 normalizeOrder()가 읽을 때 자동 변환한다.
//   - 차수(batches) 날짜를 합쳐 공정 전체 일정으로 (가장 빠른 시작 ~ 가장 늦은 종료)
//   - 염가공 차수의 컬러별 항목 → 컬러별 LOT
//   - 레거시 필드(processes, quantityYd 등)는 문서에 그대로 남겨둔다 (삭제하지 않음)
//   - 변환은 결정적(deterministic): 같은 문서는 항상 같은 id로 변환되어 화면 key가 흔들리지 않음

import {
  ORDER_STEPS, ORDER_STEP_KEYS, DEFAULT_LOSS_RATE,
  normalizeStatus, getStatusLabel, getStepMeta, getStepDefs, withSubSteps, ORDER_STATUSES,
  ORDER_KINDS, SAMPLE_KIND_KEYS, UNKNOWN_ORDER_KIND,
  PROVISIONAL_DUE_STEPS, PROVISIONAL_DUE_KEYS, PROCESS_THEME, isCustomStepKey,
  TEST_REPORT_STATUSES, BRAND_CONFIRM_STATUSES, INSPECTION_STATUSES, YARN_ORDER_STATUSES, findStatusMeta,
  TEST_TRACKS, TEST_TRACK_KEYS, TEST_PASSED_STATUSES, STEP_SKIPS, findStepSkip,
  DEFAULT_DYE_METHOD, DYE_METHODS, CLOSING_ITEMS, CLOSING_KEYS, CLOSING_SINCE, KG_CONVERSION_COEFFICIENT, PRESETTING_KEY, YARN_DYEING_KEY,
  REPAIR_RATE, REPAIR_MIN_YD,
} from '../constants/production';
import { addDaysYmd, diffDaysYmd, todayYmd, toYmd, round1, calcKgFromYd, shortDate, fmtKg } from './orderCalculations';

// v9 (2026-10-11): 컬러별 외관검사 · 생지 출고 기록(전체/부분) · 시험성적서/브랜드 컨펌 상태 기록 · 편직 기계 · 가납기 일수
// v10 (2026-10-14): 외관검사 LOT별 1차·2차 · LOT 배색량 · 선염/후염(후염 = 생지 출고 오더에 한 번) · 생지 출고 kg ·
//                   오더 마무리 체크 · 프리세팅은 LOT 창에서
// v11 (2026-10-14): 원사 = 사종 줄(발주대기·발주완료·입고완료·중지) + 재고 사용 + 원사염색(선염) — 예전 원사 일정은 사종 한 줄로
// v12 (2026-10-19): 샘플 종류 sampleKind (신제품 · 재샘플) — 구분(메인 · 신제품 · 재샘플)은 만들 때 정하고 잠김
//                   예전 샘플은 읽을 때: 설계서 연결 = 신제품 / 원단 연결 = 재샘플 / 둘 다 없음 = 종류 미정
//                   + 편직 재고 사용(knitting.stock) · 컨펌 · 성적서 / 외관검사 '안 함'(skipConfirm · skipInspection)
//                     (같은 날 두 번째 요청 — 배포 전이라 같은 버전에 넣음)
// v13 (2026-11-09): 출고가 다 끝나면 마무리와 상관없이 자동 '완료' (shipCompleteAuto) — 마무리는 [마무리 안 됨]에서
//                   (예전 화면이 새 규칙 표시를 모른 채 저장하지 않게 버전을 올림 — 예전 화면은 새로고침 안내)
// v14 (2026-12-20): 원사 사종 줄 비축사 연결 (stockYarnId · stockKg — 생산 ▾ 비축사) + 연장 기록 extensions (홈 대시보드 [연장])
//                   (예전 화면은 사종 줄 칸을 골라 저장해서 비축사 연결이 지워지므로 버전을 올림)
// v15 (2026-12-20): 엑셀 정리표 2차 — 시험성적서 KC · GB 두 줄(testReportGb) · '바이어 승인' 상태 · pp sample · 수선감 · bulk swatch ·
//                   진행 안 함 skipKc · skipGb · skipRepair (예전 화면은 '바이어 승인' 기록과 GB 줄을 몰라 저장하면 지워질 수 있어서 버전을 올림)
// v16 (2026-12-20): 엑셀 정리표 3차 — 오더 YD · 재요척 · 오더kg 자동(orderKgAuto) · 출고 줄(shipOuts — 예전 출고일 · 완료는 '전체' 한 줄) ·
//                   LOT 염색 완료 kg · YD · 재염 (예전 화면은 출고 줄 · 재염을 몰라 저장하면 출고 칸과 줄이 어긋나서 버전을 올림)
// v17 (2026-12-29): 메모를 컬러마다(+ 고친 날 notesDate — 예전 오더 메모는 첫 컬러 메모로) · 사가공 · 선가공 · 후가공 '안 함'
//                   (예전 화면은 오더 메모 칸에 저장하고 '안 함'을 몰라서 버전을 올림)
//  예전 문서는 읽을 때 자동으로 맞춤 (오더 단위 외관검사 → 컬러별 → LOT별, 예전 컨펌 라운드 → 상태 기록, 오더 메모 → 첫 컬러 메모)
export const ORDER_SCHEMA_VERSION = 17;

// 공정 목록 기본값 (추가 공정이 없을 때)
const DEFAULT_STEP_DEFS = getStepDefs([]);

// ============================================================
// 1. 빈 구조 생성
// ============================================================
const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const STEP_DEFAULTS = { vendor: '', startDate: '', endDate: '', status: 'pending', doneDate: '', notes: '' };

// 배열 칸은 공정마다 새로 만듦 (같은 배열을 여러 공정이 나눠 쓰지 않게)
export const createStep = (key) => (
  key === 'knitting'
    ? { ...STEP_DEFAULTS, endHistory: [], dailyKg: null, machines: [], stock: false }
    : { ...STEP_DEFAULTS, endHistory: [] }
);

// 편직 기계 한 대 (일일 생산량 kg)
export const createMachine = (name = '', dailyKg = null) => ({ id: uid('mc'), name, dailyKg });

export const createSteps = () => Object.fromEntries(ORDER_STEP_KEYS.map(k => [k, createStep(k)]));

const COLOR_DEFAULTS = {
  name: '',
  orderKg: null,
  workKg: null,          // null = 자동(오더kg × (1 + 로스율)), 숫자 = 직접 입력값
  orderYd: null,         // 오더 YD (2026-12-20 v16 — 넣으면 오더kg 자동)
  orderKgAuto: false,    // 오더kg 이 오더 YD 에서 계산한 값인지 (회색) — 직접 고치면 false (굵게)
  requiredYd: null,      // 재요척 YD (비우면 오더 YD) — 염색 완료 bal. · 수선감 자동의 기준
  greigeOuts: [],        // 생지 출고 기록 (편직처 → 염색소) [{ id, date, kind, memo, done }]
  greigeOutDate: '',     // ↑ 에서 계산 (마지막 출고일) — 예전 화면·리포트 호환
  greigeOutDone: false,  // ↑ 에서 계산 (전체 출고 끝)
  lots: [],
  confirmRounds: [],     // 예전 브랜드 컨펌 라운드 (읽기 전용 — brandConfirm 으로 변환)
  repairYd: null,        // 수선감 YD (2026-12-20 v15) — 비우면 재요척 × 0.7% 자동 (getRepairInfo — v16)
  shipOuts: [],          // 출고 줄 (2026-12-20 v16) — shipDate · shipDone 은 여기서 계산
  shipDate: '',
  shipDone: false,
  notes: '',             // 컬러 메모 (2026-12-29 v17 — 예전엔 오더에 하나)
  notesDate: '',         // 메모를 마지막으로 고친 날 (예전 메모는 고치기 전까지 빈칸)
};

// 시험성적서 · 브랜드 컨펌 빈 값 (컬러마다 새 객체)
export const createTestReport = () => ({ needed: false, expectedDate: '', events: [] });
export const createBrandConfirm = () => ({ events: [] });
// pp sample · bulk swatch 빈 값 (2026-12-20 v15 엑셀 정리표 2차)
export const createPpSample = () => ({ yd: null, addYd: null, sentDate: '' });
export const createBulkSwatch = () => ({ sentDate: '' });

export const createColor = (name = '') => ({
  ...COLOR_DEFAULTS, id: uid('col'), name, greigeOuts: [], shipOuts: [], lots: [], confirmRounds: [],
  testReport: createTestReport(), testReportGb: createTestReport(), brandConfirm: createBrandConfirm(),
  ppSample: createPpSample(), bulkSwatch: createBulkSwatch(),
});

// 상태 기록 한 줄 (드롭다운을 바꾼 날 — 고칠 수 있음)
export const createStatusEvent = (status, date = todayYmd()) => ({ id: uid('ev'), status, date });

// 상태 기록 종류별 상태 목록 (칸 이름 → 상태 목록). inspection = LOT 외관검사 차수의 기록
export const TRACK_STATUSES = {
  testReport: TEST_REPORT_STATUSES,
  testReportGb: TEST_REPORT_STATUSES,
  brandConfirm: BRAND_CONFIRM_STATUSES,
  inspection: INSPECTION_STATUSES,
  yarnOrder: YARN_ORDER_STATUSES,
};

// 원사 사종 한 줄 (원사 칸 — 상태 기록이 없으면 발주대기)
export const createYarnOrder = (name = '') => ({ id: uid('yo'), name, vendor: '', expectedDate: '', events: [], notes: '' });

// 생지 출고 한 번 (첫 출고는 '전체', 그 뒤는 '부분'이 보통). kg = 그 출고 생지 무게 (모르면 비워 둠)
export const createGreigeOut = (kind = 'full', date = '') => ({ id: uid('go'), date, kind, memo: '', done: false, kg: null });
// 출고 한 번 (컬러 — 검사소 PASS = 출고, 2026-12-20 v16). yd = 그 출고 YD (모르면 비워 둠)
export const createShipOut = (kind = 'full', date = '') => ({ id: uid('so'), date, kind, memo: '', done: false, yd: null, auto: null });

// LOT 기본값 — machineKg·qtyKg·rolls 는 예전 오더 값만 그대로 남김 (화면에서는 안 씀)
//  dyeKg = 배색량 (염색소에 배색할 생지 kg — 대표님 요청 2026-10-14) / inspections = 외관검사 차수 (1차·2차…)
//  doneKg · doneYd = 염색 완료 kg · YD (C급 포함) / redye = 재염 (2026-12-20 v16 엑셀 정리표 3차)
const LOT_DEFAULTS = {
  no: 1, machineKg: null, qtyKg: null, startDate: '', endDate: '', status: 'pending', rolls: null, notes: '', dyeKg: null,
  doneKg: null, doneYd: null, redye: false,
};

export const createLot = (no = 1, startDate = '') => ({ ...LOT_DEFAULTS, id: uid('lot'), no, startDate, inspections: [] });

// 외관검사 한 차수 (LOT 마다 1차 · 2차 …)
export const createInspectionRound = () => ({ id: uid('ir'), startDate: '', endDate: '', events: [], notes: '' });

// 오더 마무리 체크 빈 값 { yarnStock: { done, date, memo }, … }
export const createClosing = () => Object.fromEntries(CLOSING_KEYS.map(k => [k, { done: false, date: '', memo: '' }]));

// 가납기 빈 값 { yarn: '', knitting: '', dyeing: '', visual_inspection: '' }
export const createProvisionalDue = () => Object.fromEntries(PROVISIONAL_DUE_KEYS.map(k => [k, '']));

// 가납기 일수 빈 값 { base: '', days: { yarn: null, … } }
export const createProvisionalPlan = () => ({
  base: '',
  days: Object.fromEntries(PROVISIONAL_DUE_KEYS.map(k => [k, null])),
});

// 새 오더 (현황표 [+ 오더 추가]) — order#를 입력해야 저장된다
//  kind: 'main' | 'new'(신제품) | 'resample'(재샘플) — [+ 오더 추가] 메뉴에서 고른 구분 (대표님 요청 2026-10-19)
export const createEmptyOrder = (userEmail = '', kind = 'main') => {
  const now = new Date().toISOString();
  const kindMeta = ORDER_KINDS.find(k => k.key === kind) || ORDER_KINDS[0];
  return {
    id: uid('ord'),
    schemaVersion: ORDER_SCHEMA_VERSION,
    orderNumber: '',
    articleNo: '',
    detail: '',
    customer: '',
    type: kindMeta.type,
    sampleKind: kindMeta.sampleKind,
    finalDueDate: '',
    lossRate: DEFAULT_LOSS_RATE,
    status: 'active',
    notes: '',
    linkedFabricId: null,
    linkedFabricArticle: '',
    linkedSheetId: null,
    dropInfo: null,
    dyeVendor: '',
    inspectVendor: '',
    dyeMethod: DEFAULT_DYE_METHOD,   // 새 오더는 후염 (대표님 결정 2026-10-14)
    greigeOuts: [],
    closing: createClosing(),
    closingAuto: null,
    shipCompleteAuto: null,
    yarnStock: false,
    skipConfirm: false,
    skipInspection: false,
    skipKc: false,
    skipGb: false,
    skipRepair: false,
    ...Object.fromEntries(STEP_SKIPS.map(s => [s.skipField, false])),
    yarnOrders: [],
    steps: createSteps(),
    colors: [createColor('')],
    dailyNotes: [],
    provisionalDue: createProvisionalDue(),
    provisionalPlan: createProvisionalPlan(),
    changeLog: [],
    createdBy: userEmail || '',
    createdAt: now,
    updatedAt: now,
  };
};

// ============================================================
// 2. 정규화 (v8 문서 기본값 채우기 + 레거시 자동 변환)
// ============================================================
const str = (v) => (v === null || v === undefined ? '' : String(v));
const numOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(typeof v === 'string' ? v.replace(/,/g, '').trim() : v);
  return typeof v === 'string' && !v.trim() ? null : (Number.isFinite(n) ? n : null);
};
const sameName = (a, b) => str(a).trim().toLowerCase() === str(b).trim().toLowerCase();
const maxYmd = (list) => list.filter(Boolean).sort().pop() || '';
const minYmd = (list) => list.filter(Boolean).sort()[0] || '';
const normalizeOrderStatus = (s) => (s === 'completed' ? 'completed' : s === 'on_hold' ? 'on_hold' : 'active');

// 설계서 Drop으로 닫힌 샘플 표시 { prevStatus, at } — '완료'로 닫힌 오더에만 남김 (그 밖은 null)
const normalizeDropInfo = (raw, status) => {
  if (status !== 'completed' || !raw || typeof raw !== 'object') return null;
  return { prevStatus: normalizeOrderStatus(raw.prevStatus), at: str(raw.at) };
};

// 샘플 종류 (v12 — 대표님 요청 2026-10-19). 메인 오더는 ''
//  v12 전 샘플: 설계서와 연결 = 신제품 / 원단 관리 원단과 연결 = 재샘플 / 둘 다 없음 = '' (종류 미정 — 한 번 고르면 잠김)
//  v12 오더는 저장된 값 그대로 (읽을 때마다 연결을 보고 바뀌지 않게)
const normalizeSampleKind = (raw, schema) => {
  if (raw.type !== 'sample') return '';
  if (SAMPLE_KIND_KEYS.includes(raw.sampleKind)) return raw.sampleKind;
  if (schema >= 12) return '';
  if (raw.linkedSheetId) return 'new';
  if (raw.linkedFabricId) return 'resample';
  return '';
};

// 예전 예상 종료일 기록 [{ date, at }] — 날짜가 없는 줄은 버림
const normalizeEndHistory = (list) => (Array.isArray(list) ? list : [])
  .filter(h => h && typeof h === 'object' && str(h.date))
  .map(h => ({ date: str(h.date), at: str(h.at) }));

// 편직 기계 목록 [{ id, name, dailyKg }] — 이름도 생산량도 없는 줄은 버림, 생산량은 0보다 큰 숫자만
const cleanMachines = (list, idBase = 'mc') => (Array.isArray(list) ? list : [])
  .filter(m => m && typeof m === 'object')
  .map((m, i) => {
    const kg = numOrNull(m.dailyKg);
    return { id: m.id || `${idBase}_m${i}`, name: str(m.name).trim(), dailyKg: kg !== null && kg > 0 ? kg : null };
  })
  .filter(m => m.name || m.dailyKg !== null);

// 기계 일일 생산량 합계 (넣은 기계가 없으면 null)
export const sumMachinesKg = (machines) => {
  const list = (machines || []).map(m => numOrNull(m?.dailyKg)).filter(v => v !== null && v > 0);
  return list.length ? round1(list.reduce((s, v) => s + v, 0)) : null;
};

// idBase: 기계 id 를 만들 기준 (같은 문서는 항상 같은 id → 화면 key 가 흔들리지 않게)
const normalizeStep = (key, raw, idBase = key) => {
  const base = createStep(key);
  const s = raw && typeof raw === 'object' ? raw : {};
  const out = {
    ...base,
    ...s,
    vendor: str(s.vendor),
    startDate: str(s.startDate),
    endDate: str(s.endDate),
    status: normalizeStatus(s.status),
    doneDate: str(s.doneDate),
    notes: str(s.notes),
    endHistory: normalizeEndHistory(s.endHistory),
  };
  if (key === 'knitting') {
    // 예전 오더(기계 목록 없이 일일 생산량 하나) → '1호기' 한 대로
    //  기계가 하나도 없는데 일일 생산량이 남아 있으면 예전 값 (v9 에서는 기계를 다 빼면 일일 생산량도 null 이 됨)
    let machines = cleanMachines(s.machines, idBase);
    const legacy = numOrNull(s.dailyKg);
    if (!machines.length && legacy !== null && legacy > 0) {
      machines = [{ id: `${idBase}_m0`, name: '1호기', dailyKg: legacy }];
    }
    out.machines = machines;
    out.dailyKg = sumMachinesKg(machines);
    out.stock = !!s.stock; // 편직 [재고 사용] — 생지 재고 (2026-10-19)
  }
  return out;
};

// 0 보다 큰 숫자만 (그 밖은 null) — 배색량 · 생지 출고 kg · 출고 YD · pp · 오더 YD (예전 posOrNull 합침 — 2026-12-20 검토)
const positiveOrNull = (v) => {
  const n = numOrNull(v);
  return n !== null && n > 0 ? n : null;
};

// 숫자 칸 합계 (0 보다 큰 값만 — 하나도 없으면 null) — LOT · 생지 출고 · 출고 (예전 sumKg · sumYd 합침)
const sumPositive = (list, key) => {
  const v = list.map(x => positiveOrNull(x?.[key])).filter(n => n !== null);
  return v.length ? round1(v.reduce((a, b) => a + b, 0)) : null;
};

// 상태 기록 정리 — 그 칸에 없는 상태는 버림 (id 가 없으면 결정적으로 만듦)
const normalizeEvents = (list, track, idBase) => {
  const allowed = (TRACK_STATUSES[track] || []).map(s => s.key);
  return (Array.isArray(list) ? list : [])
    .filter(e => e && typeof e === 'object' && allowed.includes(e.status))
    .map((e, i) => ({ id: e.id || `${idBase}_e${i}`, status: e.status, date: str(e.date) }));
};

// LOT 외관검사 차수 정리 (1차 · 2차 … — 빈 차수도 남김: 대표님이 일부러 추가했거나 '재가공'으로 생긴 다음 차수)
const normalizeRounds = (list, lotId) => (Array.isArray(list) ? list : [])
  .filter(r => r && typeof r === 'object')
  .map((r, i) => {
    const id = r.id || `${lotId}_r${i}`;
    return {
      id,
      startDate: str(r.startDate),
      endDate: str(r.endDate),
      events: normalizeEvents(r.events, 'inspection', id),
      notes: str(r.notes),
    };
  });

const normalizeLot = (raw, fallbackId, index) => {
  const l = raw && typeof raw === 'object' ? raw : {};
  const id = l.id || fallbackId;
  return {
    ...LOT_DEFAULTS,
    ...l,
    id,
    no: numOrNull(l.no) ?? index + 1,
    machineKg: numOrNull(l.machineKg),
    qtyKg: numOrNull(l.qtyKg),
    startDate: str(l.startDate),
    endDate: str(l.endDate),
    status: normalizeStatus(l.status),
    rolls: numOrNull(l.rolls),
    notes: str(l.notes),
    dyeKg: positiveOrNull(l.dyeKg),
    doneKg: positiveOrNull(l.doneKg),
    doneYd: positiveOrNull(l.doneYd),
    redye: !!l.redye,
    inspections: normalizeRounds(l.inspections, id),
  };
};

// 생지 출고 목록 정리 [{ id, date, kind, memo, done, kg }]
const cleanGreigeList = (list, idBase) => (Array.isArray(list) ? list : [])
  .filter(g => g && typeof g === 'object')
  .map((g, i) => ({
    id: g.id || `${idBase}_g${i}`,
    date: str(g.date),
    kind: g.kind === 'partial' ? 'partial' : 'full',
    memo: str(g.memo),
    done: !!g.done,
    kg: positiveOrNull(g.kg),
  }));

// 컬러 생지 출고 기록 정리 — 예전 오더(출고일·출고 체크 한 칸)는 '전체 출고' 한 줄로
const normalizeGreigeOuts = (c, colorId) => {
  if (Array.isArray(c.greigeOuts)) return cleanGreigeList(c.greigeOuts, colorId);
  if (str(c.greigeOutDate) || c.greigeOutDone) {
    return [{ id: `${colorId}_g0`, date: str(c.greigeOutDate), kind: 'full', memo: '', done: !!c.greigeOutDone, kg: null }];
  }
  return [];
};

// 생지 출고 상태 { entries, fullDone(전체 출고 끝), partialDone(부분만 나감), lastDate(마지막 출고·예정일), doneCount,
//                 doneKg(출고 체크한 kg 합계), totalKg(적어 둔 kg 합계 — 예정 포함), null = kg 안 적음 }
//  holder: 컬러 또는 { greigeOuts } (후염 오더는 오더 — getGreigeStateFor)
export const getGreigeState = (holder) => {
  const entries = holder?.greigeOuts || [];
  const done = entries.filter(g => g.done);
  const fullDone = done.some(g => g.kind === 'full');
  return {
    entries,
    fullDone,
    partialDone: !fullDone && done.length > 0,
    lastDate: maxYmd(entries.map(g => g.date)),
    doneCount: done.length,
    doneKg: sumPositive(done, 'kg'),
    totalKg: sumPositive(entries, 'kg'),
  };
};

// 후염 오더인지 (생지 출고를 오더에 한 번 — 대표님 요청 2026-10-14)
export const isPieceDyed = (order) => order?.dyeMethod === 'piece';

// 그 컬러의 생지 출고 상태 — 후염 오더는 오더 전체 출고 기록, 그 밖(선염·안 고름)은 컬러 기록
export const getGreigeStateFor = (order, color) => getGreigeState(isPieceDyed(order) ? order : color);

// 생지 출고 목표 kg — 후염은 오더 전체 생지kg 합계, 그 밖은 그 컬러 생지kg (color 가 없으면 오더 합계)
export const getGreigeTargetKg = (order, color = null) => (
  isPieceDyed(order) || !color ? getOrderTotals(order).workKg : getWorkKg(color, getLossRate(order))
);

/**
 * 생지 출고 bal. (대표님 요청 2026-12-20 엑셀 정리표 ⑧) — 출고 kg − 생지kg
 *  { done: 체크한 출고만 getBalance | null, planned: 체크 안 한 줄(예상)까지 더한 값 | null(예상 줄 kg 이 없으면) } — 둘 다 없으면 null
 *  holderState: getGreigeState 결과 (입력 창은 편집 중인 줄로 부름)
 */
export const getGreigeBalance = (order, color = null, holderState = null) => {
  const st = holderState || getGreigeState(isPieceDyed(order) || !color ? order : color);
  const target = getGreigeTargetKg(order, color);
  const done = getBalance(target, st.doneKg);
  const planned = st.totalKg !== null && st.totalKg !== st.doneKg ? getBalance(target, st.totalKg) : null;
  return done || planned ? { done, planned } : null;
};

/**
 * 생지가 모자란데 '전체' 출고를 새로 체크하는지 (대표님 OK 2026-12-20 — 잘못 눌러 생지 출고가 끝난 것으로 넘어가지 않게 한 번 묻기)
 *  colorId: 컬러 출고(선염 · 안 고름) / null: 후염 오더 출고. nextEntries: 저장하려는 출고 줄 목록
 *  → 모자라면 getBalance 결과(state 'short'), 아니면 null (kg 을 안 적었으면 묻지 않음)
 */
export const getGreigeFullShort = (order, colorId, nextEntries) => {
  const color = colorId ? (order?.colors || []).find(c => c.id === colorId) : null;
  if (colorId && !color) return null;
  const before = getGreigeState(color || order);
  const after = getGreigeState({ greigeOuts: nextEntries || [] });
  if (!after.fullDone || before.fullDone) return null;
  const b = getBalance(getGreigeTargetKg(order, color), after.doneKg);
  return b && b.state === 'short' ? b : null;
};

// greigeOuts → 예전 칸(greigeOutDate · greigeOutDone) 맞추기
const withGreigeSummary = (color) => {
  const st = getGreigeState(color);
  return { ...color, greigeOutDate: st.lastDate, greigeOutDone: st.fullDone };
};

// ---------- 출고 줄 (대표님 결정 2026-12-20 엑셀 정리표 3차 ④ — 검사소 PASS = 출고, 생지 출고와 같은 모양) ----------
//  줄마다 날짜 · 전체/부분 · YD · 메모 · 출고 체크. 체크 안 한 줄 = 예상(엑셀 '11/18 예상'). '전체' 줄 체크 = 출고 끝
//  shipDate · shipDone 은 줄에서 계산해 같이 저장 (예전 화면 · 리포트 · 홈 · 출고 끝 = 자동 완료가 그대로 읽음)

// 자동 표시 { added, prevDate } 정리 (없으면 null)
const cleanShipAuto = (a) => (a && typeof a === 'object' ? { added: !!a.added, prevDate: str(a.prevDate) } : null);

// 출고 목록 정리 [{ id, date, kind, memo, done, yd, auto }]
const cleanShipList = (list, idBase) => (Array.isArray(list) ? list : [])
  .filter(g => g && typeof g === 'object')
  .map((g, i) => ({
    id: g.id || `${idBase}_s${i}`,
    date: str(g.date),
    kind: g.kind === 'partial' ? 'partial' : 'full',
    memo: str(g.memo),
    done: !!g.done,
    yd: positiveOrNull(g.yd),
    auto: cleanShipAuto(g.auto),
  }));

// 컬러 출고 줄 — 예전 컬러(출고일 · 출고 체크 한 칸)는 '전체' 한 줄로 (외관검사가 자동으로 체크한 출고 shipAuto 는 자동 표시로)
const normalizeShipOuts = (c, colorId) => {
  if (Array.isArray(c.shipOuts)) return cleanShipList(c.shipOuts, colorId);
  if (str(c.shipDate) || c.shipDone) {
    const legacyAuto = c.shipDone && c.shipAuto && typeof c.shipAuto === 'object'
      ? { added: false, prevDate: str(c.shipAuto.filledDate) ? '' : str(c.shipDate) }
      : null;
    return [{ id: `${colorId}_s0`, date: str(c.shipDate), kind: 'full', memo: '', done: !!c.shipDone, yd: null, auto: legacyAuto }];
  }
  return [];
};

/**
 * 출고 상태 { entries, fullDone(출고 끝), partialDone(부분만 나감), doneCount, doneYd(체크한 YD 합계), totalYd(적어 둔 YD — 예상 포함),
 *            lastDoneDate(마지막 출고한 날), nextDate(아직 안 나간 줄 중 가장 이른 날), shipDate(출고 끝 = 마지막 출고한 날 · 아니면 다음 예정일) }
 *  holder: 컬러 또는 { shipOuts } (입력 창은 편집 중인 줄로)
 */
export const getShipState = (holder) => {
  const entries = holder?.shipOuts || [];
  const done = entries.filter(g => g.done);
  const fullDone = done.some(g => g.kind === 'full');
  const lastDoneDate = maxYmd(done.map(g => g.date));
  const nextDate = minYmd(entries.filter(g => !g.done).map(g => g.date));
  return {
    entries,
    fullDone,
    partialDone: !fullDone && done.length > 0,
    doneCount: done.length,
    doneYd: sumPositive(done, 'yd'),
    totalYd: sumPositive(entries, 'yd'),
    lastDoneDate,
    nextDate,
    shipDate: fullDone ? lastDoneDate : nextDate,
  };
};

// shipOuts → 출고 칸 요약(shipDate · shipDone) 맞추기 (예전 자동 표시 shipAuto 는 줄의 auto 로 옮겨서 지움)
const withShipSummary = (color) => {
  const st = getShipState(color);
  return { ...color, shipDate: st.shipDate, shipDone: st.fullDone, shipAuto: null };
};

// 시험성적서 한 줄 (KC · GB 같은 모양) — idBase 는 줄마다 달라야 기록 id 가 겹치지 않음 (KC = 컬러 id · GB = 컬러 id + '_g')
const normalizeTestReport = (raw, idBase) => {
  const t = raw && typeof raw === 'object' ? raw : {};
  return { needed: !!t.needed, expectedDate: str(t.expectedDate), events: normalizeEvents(t.events, 'testReport', `${idBase}_t`) };
};
const testIdBase = (colorId, track) => (track === 'testReport' ? colorId : `${colorId}_g`);

// pp sample · bulk swatch (2026-12-20 v15) — YD 는 0 보다 큰 수만 (positiveOrNull)
const normalizePpSample = (raw) => {
  const t = raw && typeof raw === 'object' ? raw : {};
  return { yd: positiveOrNull(t.yd), addYd: positiveOrNull(t.addYd), sentDate: str(t.sentDate) };
};
const normalizeBulkSwatch = (raw) => ({ sentDate: str(raw && typeof raw === 'object' ? raw.sentDate : '') });

// 브랜드 컨펌 — 예전 1차·2차 라운드(발송일·결과일·합격/불합격)는 전달 → 컨펌/리젝 기록으로
const normalizeBrandConfirm = (raw, c, idBase) => {
  if (raw && typeof raw === 'object') {
    return { events: normalizeEvents(raw.events, 'brandConfirm', `${idBase}_b`) };
  }
  const events = [];
  (Array.isArray(c.confirmRounds) ? c.confirmRounds : []).forEach(r => {
    if (!r) return;
    if (str(r.sentDate)) events.push({ status: 'sent', date: str(r.sentDate) });
    if (r.result === 'pass') events.push({ status: 'confirmed', date: str(r.resultDate) });
    if (r.result === 'fail') events.push({ status: 'rejected', date: str(r.resultDate) });
  });
  return { events: normalizeEvents(events, 'brandConfirm', `${idBase}_b`) };
};

// 예전(v9) 컬러별 외관검사 정리 — 읽을 때 LOT 외관검사(1차)로 옮기기 전까지만
const normalizeInspection = (raw, idBase) => {
  const t = raw && typeof raw === 'object' ? raw : {};
  return {
    startDate: str(t.startDate),
    endDate: str(t.endDate),
    events: normalizeEvents(t.events, 'inspection', `${idBase}_i`),
    notes: str(t.notes),
  };
};

// 예전 컬러별 외관검사에 입력이 있는지 (투입일·종료예정일·상태·메모 중 하나라도)
const legacyInspectionHasData = (i) => !!(i && (i.startDate || i.endDate || (i.events || []).length || i.notes));

/**
 * 예전(v9) 컬러별 외관검사 → 그 컬러 LOT 마다 1차 검사로 (대표님 요청 2026-10-14 'LOT마다 1차 2차')
 *  · LOT 가 있으면 외관검사 기록이 없는 LOT 마다 같은 값 (상태 기록까지)
 *  · LOT 가 없던 컬러는 상태 기록이 있을 때만 LOT1 을 만들어 옮김 (검사를 했으면 염색은 끝난 것 — 완료)
 *    예상 일정·메모만 있던 컬러는 LOT 를 만들지 않고 예전 값을 inspectionV9 에 보관 (화면엔 안 보임 — 아직 염색 전이라
 *    LOT 가 생기면 그때 LOT 마다 계획. 빈 LOT1 이 생겨 'LOT 1개'·염가공 미완료로 보이지 않게 — 2026-10-14 검토)
 *  · migrate=false(v10 문서)면 컬러 칸만 지움. id 는 결정적 (같은 문서는 항상 같은 id)
 */
const moveColorInspectionToLots = (color, migrate) => {
  const { inspection, ...rest } = color;
  if (!migrate || !legacyInspectionHasData(inspection)) return rest;
  if (!(rest.lots || []).length && !(inspection.events || []).length) {
    return { ...rest, inspectionV9: { startDate: inspection.startDate, endDate: inspection.endDate, notes: inspection.notes } };
  }
  const roundFor = (lotId) => ({
    id: `${lotId}_r0`,
    startDate: inspection.startDate,
    endDate: inspection.endDate,
    notes: inspection.notes,
    events: (inspection.events || []).map((e, i) => ({ id: `${lotId}_r0_e${i}`, status: e.status, date: e.date })),
  });
  const lots = rest.lots || [];
  if (!lots.length) {
    const lotId = `${color.id}_l0`;
    const status = (inspection.events || []).length ? 'done' : 'pending';
    return { ...rest, lots: [normalizeLot({ id: lotId, no: 1, status, inspections: [roundFor(lotId)] }, lotId, 0)] };
  }
  return {
    ...rest,
    lots: lots.map(l => ((l.inspections || []).length ? l : { ...l, inspections: normalizeRounds([roundFor(l.id)], l.id) })),
  };
};

// 예전 오더 단위 외관검사(공정 칸) → 컬러 외관검사 모양 (v8 이전 오더를 읽을 때 — 입력이 없으면 null)
const legacyInspectionOf = (step) => {
  if (!step || typeof step !== 'object') return null;
  const st = normalizeStatus(step.status);
  if (!(step.startDate || step.endDate || step.notes || step.vendor || st !== 'pending')) return null;
  const events = [];
  if (st === 'in_progress') events.push({ status: 'inspecting', date: str(step.startDate) });
  if (st === 'issue') events.push({ status: 'defect', date: str(step.endDate || step.startDate) });
  if (st === 'done') events.push({ status: 'ready', date: str(step.doneDate || step.endDate) });
  return { startDate: str(step.startDate), endDate: str(step.endDate), events, notes: str(step.notes) };
};

const normalizeColor = (raw, fallbackId) => {
  const c = raw && typeof raw === 'object' ? raw : {};
  const id = c.id || fallbackId;
  const greigeOuts = normalizeGreigeOuts(c, id);
  const greige = getGreigeState({ greigeOuts });
  const shipOuts = normalizeShipOuts(c, id);
  const ship = getShipState({ shipOuts });
  const orderKg = numOrNull(c.orderKg);
  return {
    ...COLOR_DEFAULTS,
    ...c,
    id,
    name: str(c.name),
    orderKg,
    workKg: numOrNull(c.workKg),
    // 오더 YD — 예전(v2~v7) 오더의 원래 YD(legacyYd)는 오더 YD 칸이 없던 문서에서만 (2026-12-20 v16)
    //  한 번 저장된 문서는 오더 YD 칸이 늘 있어서, 지운 오더 YD 가 예전 YD 로 다시 살아나지 않음 (2026-12-20 검토)
    orderYd: 'orderYd' in c ? positiveOrNull(c.orderYd) : positiveOrNull(c.legacyYd),
    orderKgAuto: !!c.orderKgAuto && orderKg !== null,
    requiredYd: positiveOrNull(c.requiredYd),
    greigeOuts,
    greigeOutDate: greige.lastDate,
    greigeOutDone: greige.fullDone,
    lots: (Array.isArray(c.lots) ? c.lots : []).map((l, li) => normalizeLot(l, `${id}_l${li}`, li)),
    confirmRounds: (Array.isArray(c.confirmRounds) ? c.confirmRounds : []).map((r, ri) => ({
      round: numOrNull(r?.round) ?? ri + 1,
      sentDate: str(r?.sentDate),
      resultDate: str(r?.resultDate),
      result: r?.result === 'pass' || r?.result === 'fail' ? r.result : '',
    })),
    testReport: normalizeTestReport(c.testReport, testIdBase(id, 'testReport')),
    testReportGb: normalizeTestReport(c.testReportGb, testIdBase(id, 'testReportGb')),
    brandConfirm: normalizeBrandConfirm(c.brandConfirm, c, id),
    ppSample: normalizePpSample(c.ppSample),
    repairYd: positiveOrNull(c.repairYd),
    bulkSwatch: normalizeBulkSwatch(c.bulkSwatch),
    inspection: normalizeInspection(c.inspection, id),
    // 출고 (v16 — 줄에서 계산. 예전 shipAuto 는 줄의 auto 로 옮김)
    shipOuts,
    shipDate: ship.shipDate,
    shipDone: ship.fullDone,
    shipAuto: null,
    notes: str(c.notes),
    notesDate: str(c.notes).trim() ? str(c.notesDate) : '',
  };
};

// 오더 마무리 체크 { yarnStock: { done, date, memo }, … } (예전 오더는 모두 빈칸)
const normalizeClosing = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(CLOSING_KEYS.map(k => {
    const it = src[k] && typeof src[k] === 'object' ? src[k] : {};
    return [k, { done: !!it.done, date: str(it.date), memo: str(it.memo) }];
  }));
};

// 자동 '완료' 표시 { prevStatus: 자동 완료 전 상태(진행중 · 보류), at } — 마무리 체크 3개(closingAuto) · 출고 끝(shipCompleteAuto)
//  되돌릴 때 prevStatus 로 (완료로는 안 돌아감)
const autoPrevStatus = (status) => (status === 'on_hold' ? 'on_hold' : 'active');
const makeAutoDone = (status) => ({ prevStatus: autoPrevStatus(status), at: new Date().toISOString() });
// 읽을 때 — '완료'인 오더에만 남김
const normalizeAutoDone = (raw, status) => {
  if (status !== 'completed' || !raw || typeof raw !== 'object') return null;
  return { prevStatus: autoPrevStatus(raw.prevStatus), at: str(raw.at) };
};

const normalizeDyeMethod = (v) => (DYE_METHODS.some(m => m.key === v) ? v : '');

// 원사 사종 줄 정리 (id 가 없으면 결정적으로 만듦 — 같은 문서는 항상 같은 id)
const normalizeYarnOrders = (list, idBase) => (Array.isArray(list) ? list : [])
  .filter(y => y && typeof y === 'object')
  .map((y, i) => {
    const id = y.id || `${idBase}_y${i}`;
    return {
      id,
      name: str(y.name).trim(),
      vendor: str(y.vendor).trim(),
      expectedDate: str(y.expectedDate),
      events: normalizeEvents(y.events, 'yarnOrder', id),
      notes: str(y.notes),
      // 비축사 연결 (2026-12-20 v14) — 있을 때만 (연결 없는 줄 모양은 예전과 같게)
      ...(str(y.stockYarnId) ? { stockYarnId: str(y.stockYarnId), stockKg: numOrNull(y.stockKg) } : {}),
    };
  });

// v11 전 오더: 원사 공정 한 세트(원사처 · 예상 시작/종료일 · 상태 · 메모) → 사종 한 줄 (입력이 있을 때만)
//  상태: 대기 → 발주대기 / 진행중·문제 → 발주완료(예상 시작일) / 완료 → 발주완료 + 입고완료(완료일)
//  사종 이름은 비워 둠 (예전엔 사종을 따로 적지 않았음 — 메모에 남아 있음). 예전 값은 steps.yarn 에 그대로 남김
const legacyYarnOrders = (step, id) => {
  if (!isStepUsed(step)) return [];
  const st = normalizeStatus(step.status);
  const rowId = `${id}_y0`;
  const events = [];
  if (st !== 'pending') events.push({ id: `${rowId}_e0`, status: 'ordered', date: str(step.startDate) });
  if (st === 'done') events.push({ id: `${rowId}_e1`, status: 'arrived', date: str(step.doneDate || step.endDate) });
  return [{
    id: rowId,
    name: '',
    vendor: str(step.vendor).trim(),
    expectedDate: str(step.endDate),
    events,
    notes: [str(step.notes), st === 'issue' ? '(예전 원사 상태: 문제)' : ''].filter(Boolean).join(' '),
  }];
};

// 가납기: 정해진 4공정만, 날짜 글자로 (예전 오더는 없음 → 모두 빈칸)
const normalizeProvisionalDue = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(PROVISIONAL_DUE_KEYS.map(k => [k, str(src[k])]));
};

// 가납기 일수: 0 이상 정수만 (그 밖은 null = 일수 안 씀)
const normalizeProvisionalPlan = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  const days = src.days && typeof src.days === 'object' ? src.days : {};
  return {
    base: str(src.base),
    days: Object.fromEntries(PROVISIONAL_DUE_KEYS.map(k => {
      const n = numOrNull(days[k]);
      return [k, n !== null && n >= 0 ? Math.round(n) : null];
    })),
  };
};

const normalizeV8 = (raw) => {
  const id = raw.id;
  const steps = Object.fromEntries(ORDER_STEP_KEYS.map(k => [k, normalizeStep(k, raw.steps?.[k], `${id}_${k}`)]));
  // 추가 공정(cs_…) 값도 그대로 정리해서 남김 (설정에서 지운 공정도 문서의 값은 지우지 않음)
  Object.keys(raw.steps || {}).filter(isCustomStepKey).forEach(k => {
    steps[k] = normalizeStep(k, raw.steps[k], `${id}_${k}`);
  });
  let colors = (Array.isArray(raw.colors) ? raw.colors : []).map((c, i) => normalizeColor(c, `${id}_c${i}`));
  if (colors.length === 0) colors = [normalizeColor({}, `${id}_c0`)];
  // v8 이전 오더: 오더 단위 외관검사 → 컬러별로 (아래에서 다시 LOT 별로)
  //  · 입력이 있는 컬러에만 (없으면 첫 줄) — 빈 컬러 줄에 일정이 생겨 남은 일·가납기가 늘지 않게
  //  · 일정·메모는 모두에게, 상태는 이미 출고했거나 LOT 이 모두 끝난 컬러에만 (염색 중인 컬러가 '검사중'으로 보이지 않게)
  const schema = Number(raw.schemaVersion) || 0;
  const isV9 = schema >= 9;
  const legacyInsp = isV9 ? null : legacyInspectionOf(raw.steps?.visual_inspection);
  if (legacyInsp) {
    const withData = colors.filter(colorHasWork);
    const targets = new Set((withData.length ? withData : colors.slice(0, 1)).map(c => c.id));
    colors = colors.map(c => {
      if (!targets.has(c.id) || legacyInspectionHasData(c.inspection)) return c;
      const lots = c.lots || [];
      const finished = c.shipDone || (lots.length > 0 && lots.every(l => normalizeStatus(l.status) === 'done'));
      return { ...c, inspection: normalizeInspection({ ...legacyInsp, events: finished ? legacyInsp.events : [] }, c.id) };
    });
  }
  // v10 전 오더: 컬러별 외관검사 → LOT 마다 1차 검사로 (v10 문서는 컬러 칸만 지움)
  colors = colors.map(c => moveColorInspectionToLots(c, schema < 10));
  // v17 전 오더: 오더 메모 하나 → 첫 컬러 메모로 (대표님 결정 2026-12-29 '메모는 컬러마다'). 고친 날은 모르니 빈칸
  //  맨 위가 빈 컬러 줄이면 입력이 있는 첫 컬러로 (이름 없는 줄에 메모만 덩그러니 남지 않게)
  const orderMemo = str(raw.notes).trim();
  if (schema < 17 && orderMemo) {
    const memoAt = Math.max(0, colors.findIndex(colorHasWork));
    colors = colors.map((c, i) => (i === memoAt
      ? { ...c, notes: [orderMemo, c.notes.trim()].filter(Boolean).join('\n') }
      : c));
  }
  const lossRate = numOrNull(raw.lossRate);
  const status = normalizeOrderStatus(raw.status);
  const { newerSchema: _oldFlag, ...rest } = raw;
  return {
    ...rest,
    // 이 화면보다 새 형식으로 저장된 오더 (다른 PC가 새 버전) — useOrder 가 수정을 막음 (새로고침 안내)
    ...(Number(raw.schemaVersion) > ORDER_SCHEMA_VERSION ? { newerSchema: true } : {}),
    schemaVersion: ORDER_SCHEMA_VERSION,
    orderNumber: str(raw.orderNumber),
    articleNo: str(raw.articleNo),
    detail: str(raw.detail),
    customer: str(raw.customer),
    type: raw.type === 'sample' ? 'sample' : 'main',
    sampleKind: normalizeSampleKind(raw, schema),
    finalDueDate: str(raw.finalDueDate),
    lossRate: lossRate === null ? DEFAULT_LOSS_RATE : lossRate,
    status,
    notes: schema < 17 ? '' : str(raw.notes),   // 오더 메모는 위에서 첫 컬러 메모로 옮김 (v17)
    linkedFabricId: raw.linkedFabricId || null,
    linkedFabricArticle: str(raw.linkedFabricArticle),
    linkedSheetId: raw.linkedSheetId || null,
    dropInfo: normalizeDropInfo(raw.dropInfo, status),
    dyeVendor: str(raw.dyeVendor),
    inspectVendor: str(raw.inspectVendor) || (isV9 ? '' : str(raw.steps?.visual_inspection?.vendor)),
    dyeMethod: normalizeDyeMethod(raw.dyeMethod),   // 예전 오더는 '' (안 고름 — 컬러마다 출고)
    greigeOuts: cleanGreigeList(raw.greigeOuts, `${id}_o`),
    closing: normalizeClosing(raw.closing),
    closingAuto: normalizeAutoDone(raw.closingAuto, status),
    shipCompleteAuto: normalizeAutoDone(raw.shipCompleteAuto, status),
    // 원사 (v11) — v11 전 오더는 예전 원사 일정을 사종 한 줄로
    yarnStock: !!raw.yarnStock,
    // 컨펌 · 성적서 / 외관검사 '안 함' (오더 전체 — 2026-10-19)
    skipConfirm: !!raw.skipConfirm,
    skipInspection: !!raw.skipInspection,
    // 그 시험성적서만 · 수선감 '안 함' (오더 전체 — 2026-12-20 v15)
    skipKc: !!raw.skipKc,
    skipGb: !!raw.skipGb,
    skipRepair: !!raw.skipRepair,
    // 사가공 · 선가공 · 후가공 '안 함' (오더 전체 — 2026-12-29 v17)
    ...Object.fromEntries(STEP_SKIPS.map(s => [s.skipField, !!raw[s.skipField]])),
    yarnOrders: Array.isArray(raw.yarnOrders) || schema >= 11
      ? normalizeYarnOrders(raw.yarnOrders, id)
      : legacyYarnOrders(steps.yarn, id),
    steps,
    colors,
    dailyNotes: (Array.isArray(raw.dailyNotes) ? raw.dailyNotes : [])
      .filter(n => n && n.date)
      .map((n, i) => ({ id: n.id || `${id}_n${i}`, date: str(n.date), colorId: str(n.colorId), text: str(n.text), tone: str(n.tone) })),
    provisionalDue: normalizeProvisionalDue(raw.provisionalDue),
    provisionalPlan: normalizeProvisionalPlan(raw.provisionalPlan),
    changeLog: Array.isArray(raw.changeLog) ? raw.changeLog : [],
  };
};

// ---------- 레거시(v7 이전) 변환 ----------

// v3~v7 공정 체인: startDate 비면 이전 활성 공정 종료일, 종료일 = 시작 + durationDays
const legacyEnrich = (processes) => {
  const sorted = processes
    .filter(p => p && p.isActive)
    .slice()
    .sort((a, b) => (a.sequenceOrder || 0) - (b.sequenceOrder || 0));
  const map = {};
  let prevEnd = '';
  sorted.forEach(p => {
    const effectiveStart = p.startDate || prevEnd || '';
    const dur = Number(p.durationDays) || 0;
    const effectiveEnd = effectiveStart && dur > 0 ? addDaysYmd(effectiveStart, dur) : '';
    if (effectiveEnd) prevEnd = effectiveEnd;
    map[p.processType] = { ...p, effectiveStart, effectiveEnd };
  });
  return map;
};

// 여러 상태 → 하나로: 문제 우선, 전부 완료면 완료, 하나라도 진행/완료면 진행중
const aggregateStatus = (statuses) => {
  if (!statuses.length) return 'pending';
  if (statuses.includes('issue')) return 'issue';
  if (statuses.every(s => s === 'done')) return 'done';
  if (statuses.some(s => s === 'in_progress' || s === 'done')) return 'in_progress';
  return 'pending';
};

const legacyStep = (key, p) => {
  const step = createStep(key);
  if (!p) return step;

  if (key === 'yarn') {
    const yarnOrders = Array.isArray(p.yarnOrders) ? p.yarnOrders : [];
    const deliveries = yarnOrders.filter(y => !y.useKnitterStock).flatMap(y => y.deliveries || []);
    const arrival = deliveries.map(d => d.actualArrivalDate || d.expectedArrivalDate || d.plannedArrivalDate);
    const statuses = deliveries.map(d => normalizeStatus(d.status));
    step.startDate = str(p.startDate || p.effectiveStart);
    step.endDate = maxYmd(arrival) || str(p.effectiveEnd);
    step.status = aggregateStatus(statuses);
    step.doneDate = step.status === 'done' ? maxYmd(deliveries.map(d => d.actualArrivalDate)) : '';
    step.vendor = [...new Set(yarnOrders.map(y => str(y.supplier).trim()).filter(Boolean))].join(', ');
    step.notes = yarnOrders
      .map(y => `${y.yarnTypeName || '사종'}${y.totalQuantity ? ` ${y.totalQuantity}kg` : ''}${y.useKnitterStock ? '(편직처 보유)' : ''}`)
      .join(', ');
    return step;
  }

  const batches = Array.isArray(p.batches) ? p.batches : [];
  const starts = batches.map(b => b.actualStartDate || b.plannedStartDate);
  const ends = batches.map(b => b.actualEndDate || b.expectedEndDate || b.plannedEndDate);
  step.startDate = minYmd(starts) || str(p.startDate || p.effectiveStart);
  step.endDate = maxYmd(ends) || str(p.effectiveEnd);
  step.status = aggregateStatus(batches.map(b => normalizeStatus(b.status)));
  step.doneDate = step.status === 'done' ? maxYmd(batches.map(b => b.actualEndDate)) : '';
  step.notes = batches
    .map(b => [b.notes, b.delayReason].map(str).filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' / ');
  if (key === 'knitting') {
    const caps = batches.map(b => numOrNull(b.dailyCapacityOverride)).filter(v => v);
    step.dailyKg = caps.length ? caps[0] : null;
  }
  return step;
};

const migrateLegacy = (raw) => {
  const id = raw.id;
  const processes = Array.isArray(raw.processes) ? raw.processes : [];
  const eff = legacyEnrich(processes);

  const steps = Object.fromEntries(ORDER_STEP_KEYS.map(k => [k, legacyStep(k, eff[k])]));
  // 예전 외관검사 공정 → normalizeV8 이 컬러별 외관검사로 옮김
  if (eff.visual_inspection) steps.visual_inspection = legacyStep('visual_inspection', eff.visual_inspection);

  // 컬러 수량 단위
  //  - v2~v7: quantityYd(오더 전체 YD) + colors[].quantity(YD) → gsm·폭이 있을 때만 KG 환산, 원래 YD는 legacyYd로 보존
  //  - 1단계(최초) 오더: quantityYd 없이 totalQuantity + unit('kg'|'yd'), colors[].quantity 도 그 단위
  //    unit 이 kg 이면 그대로 오더kg 로 사용 (YD 로 잘못 표시하지 않음)
  const hasYd = raw.quantityYd !== undefined && raw.quantityYd !== null;
  const hasV1Total = !hasYd && raw.totalQuantity !== undefined && raw.totalQuantity !== null;
  const v1Kg = hasV1Total && str(raw.unit || 'kg').trim().toLowerCase() !== 'yd';
  const totalYd = hasYd ? raw.quantityYd : (hasV1Total && !v1Kg ? raw.totalQuantity : null);
  const legacyColors = Array.isArray(raw.colors) ? raw.colors : [];
  let colors;
  if (legacyColors.length === 0) {
    const kg = v1Kg
      ? numOrNull(raw.totalQuantity) || null
      : numOrNull(raw.quantityKg) || calcKgFromYd(totalYd, raw.gsm, raw.widthFull) || null;
    colors = [normalizeColor({ name: '', orderKg: kg, legacyYd: v1Kg ? null : numOrNull(totalYd) }, `${id}_c0`)];
  } else {
    colors = legacyColors.map((c, i) => normalizeColor({
      name: str(c?.name ?? c?.color),
      orderKg: v1Kg
        ? numOrNull(c?.quantity) || null
        : calcKgFromYd(c?.quantity, raw.gsm, raw.widthFull) || null,
      legacyYd: v1Kg ? null : numOrNull(c?.quantity),
    }, `${id}_c${i}`));
  }

  // 염가공 차수 → 컬러별 LOT (+ 컬러별 브랜드 컨펌 / Shipping Sample)
  const dye = eff.dyeing;
  if (dye) {
    const lotsByColor = new Map(colors.map(c => [c.id, []]));
    const pushLot = (color, lot) => {
      const list = lotsByColor.get(color.id);
      list.push(normalizeLot({ ...lot, no: list.length + 1 }, `${color.id}_l${list.length}`, list.length));
    };
    (dye.batches || []).forEach(b => {
      const bLabel = `구 ${b.batchNumber || ''}차`.trim();
      const bStart = str(b.actualStartDate || b.plannedStartDate || dye.effectiveStart);
      const bEnd = str(b.actualEndDate || b.expectedEndDate || b.plannedEndDate || dye.effectiveEnd);
      const bColors = Array.isArray(b.colors) ? b.colors : [];
      if (bColors.length === 0) {
        pushLot(colors[0], {
          qtyKg: numOrNull(b.quantity),
          startDate: bStart,
          endDate: bEnd,
          status: normalizeStatus(b.status),
          notes: [bLabel + (colors.length > 1 ? ' (컬러 미지정)' : ''), str(b.notes)].filter(Boolean).join(' '),
        });
        return;
      }
      bColors.forEach(bc => {
        const target = colors.find(c => sameName(c.name, bc.color)) || colors[0];
        pushLot(target, {
          qtyKg: numOrNull(bc.quantity),
          startDate: str(bc.plannedStartDate) || bStart,
          endDate: str(bc.actualEndDate || bc.plannedEndDate) || bEnd,
          status: bc.actualEndDate ? 'done' : normalizeStatus(b.status),
          notes: [bLabel, target.name && !sameName(target.name, bc.color) ? `(${bc.color})` : '', str(b.notes)].filter(Boolean).join(' '),
        });
        const idx = colors.findIndex(c => c.id === target.id);
        const rounds = (Array.isArray(bc.brandConfirms) ? bc.brandConfirms : [])
          .filter(r => r && (r.sentDate || r.resultDate || r.result));
        const ship = bc.shippingSample || {};
        colors[idx] = {
          ...colors[idx],
          brandConfirm: null, // 아래에서 붙인 라운드로 normalizeV8 이 다시 만듦 (이미 만든 빈 기록이 남지 않게)
          confirmRounds: [...colors[idx].confirmRounds, ...rounds.map((r, ri) => ({
            round: colors[idx].confirmRounds.length + ri + 1,
            sentDate: str(r.sentDate),
            resultDate: str(r.resultDate),
            result: r.result === 'pass' || r.result === 'fail' ? r.result : '',
          }))],
          shipDate: colors[idx].shipDate || str(ship.sentDate),
          shipDone: colors[idx].shipDone || !!ship.sentDate,
          // 출고 줄은 normalizeV8 이 위 출고일 · 출고 체크로 다시 만듦 (위에서 만든 빈 줄 [] 이 남으면 출고 완료가 사라짐 — 2026-12-20 검토)
          shipOuts: null,
        };
      });
    });
    colors = colors.map(c => ({ ...c, lots: lotsByColor.get(c.id) || [] }));
  }

  return normalizeV8({
    ...raw,                    // 레거시 필드(processes, quantityYd, startStage 등) 보존
    schemaVersion: 8,          // v8 모양으로 만든 뒤 normalizeV8 이 v9 로 (외관검사 → 컬러별)
    migratedFromLegacy: true,
    detail: raw.detail || raw.orderName || '',
    lossRate: DEFAULT_LOSS_RATE,
    dyeVendor: '',
    steps,
    colors,
    dailyNotes: [],
  });
};

/**
 * Firestore에서 읽은 오더 문서를 v8 구조로 정규화.
 * - v8 문서: 누락 필드 기본값 채움
 * - v7 이전 문서: 자동 변환 (원본 레거시 필드는 그대로 유지)
 */
export const normalizeOrder = (raw) => {
  if (!raw || typeof raw !== 'object') return raw;
  if (Number(raw.schemaVersion) >= 8) return normalizeV8(raw); // v8 · v9 (v8 은 normalizeV8 안에서 v9 로 맞춤)
  return migrateLegacy(raw);
};

// ============================================================
// 3. 계산 (수량 / 공정 / LOT / 컨펌 / 단계)
// ============================================================

export const getLossRate = (order) => {
  const n = numOrNull(order?.lossRate);
  return n === null ? DEFAULT_LOSS_RATE : n;
};

export const isWorkKgManual = (color) => numOrNull(color?.workKg) !== null;

// 생지kg (예전 이름 '작지수량' — 데이터 칸은 workKg 그대로): 직접 입력값 우선, 없으면 오더수량 × (1 + 로스율)
export const getWorkKg = (color, lossRate) => {
  const manual = numOrNull(color?.workKg);
  if (manual !== null) return manual;
  const orderKg = numOrNull(color?.orderKg);
  if (orderKg === null) return null;
  return round1(orderKg * (1 + (Number(lossRate) || 0) / 100));
};

export const getOrderTotals = (order) => {
  const lossRate = getLossRate(order);
  let orderKg = 0;
  let workKg = 0;
  let orderYd = 0;
  (order?.colors || []).forEach(c => {
    orderKg += Number(c.orderKg) || 0;
    workKg += Number(getWorkKg(c, lossRate)) || 0;
    orderYd += Number(c.orderYd) || 0;
  });
  // orderYd: 오더 YD 합계 (3차 — 하나도 안 넣었으면 0)
  return { orderKg: round1(orderKg), workKg: round1(workKg), orderYd: round1(orderYd) };
};

// 공정 칸에 뭐라도 입력돼 있으면 "사용하는 공정" (편직 [재고 사용] 체크도 — 2026-10-19)
export const isStepUsed = (step) => !!(step && (
  step.vendor || step.startDate || step.endDate || step.notes || step.dailyKg || step.stock ||
  (step.machines || []).some(m => m?.name || m?.dailyKg) ||
  normalizeStatus(step.status) !== 'pending'
));

// 편직 하루 생산량 (기계별 합계, 예전 오더는 일일 생산량 하나)
//  기계 목록이 있으면 그 합계만 (기계를 다 뺐으면 null), 기계 목록 자체가 없는 예전 값만 일일 생산량 하나
export const getKnittingDailyKg = (step) => (
  Array.isArray(step?.machines) ? sumMachinesKg(step.machines) : numOrNull(step?.dailyKg)
);

/**
 * 편직 소요일 계산 (기계별 일일 생산량 — 대표님 요청 2026-10-11)
 *  daily = 기계 합계 kg/일, total = 총 생지kg, days = 올림(total ÷ daily)
 *  end = 예상 시작일 + days - 1 (시작일이 없으면 '')
 *  반환 { daily, total, days, end } — 계산할 수 없으면 days 0
 */
export const getKnittingPlan = (order, step = order?.steps?.knitting) => {
  const daily = getKnittingDailyKg(step);
  const total = getOrderTotals(order).workKg;
  if (!daily || daily <= 0 || !total) return { daily: daily || null, total, days: 0, end: '' };
  // 소수점 오차 보정 (2.1 ÷ 0.3 = 7.000…01 → 8일이 되지 않게)
  const days = Math.max(1, Math.ceil(total / daily - 1e-9));
  return { daily, total, days, end: step?.startDate ? addDaysYmd(step.startDate, days - 1) : '' };
};

// 편직 계산 종료일: 예상 시작일 + 총 생지kg ÷ 하루 생산량 (예상 종료일을 직접 넣지 않았을 때 참고용)
export const getKnittingEstimatedEnd = (order) => getKnittingPlan(order).end;

// 최초 예상 종료일 비교 — 예상 종료일을 바꾼 적이 있으면 { first: 최초 날짜, current, diff(+ = 늦어짐), count: 바꾼 횟수 }
export const getEndShift = (step) => {
  const hist = step?.endHistory || [];
  if (!hist.length) return null;
  const first = hist[0].date;
  const current = str(step?.endDate);
  return { first, current, diff: current ? diffDaysYmd(first, current) : null, count: hist.length };
};

// 공정 종료일 (직접 입력 우선, 편직은 예상 종료일로 보조)
export const getStepEnd = (order, key) => {
  const step = order?.steps?.[key];
  if (!step) return '';
  if (step.endDate) return step.endDate;
  if (key === 'knitting') return getKnittingEstimatedEnd(order);
  return '';
};

// ---------- 편직 재고 사용 · 컨펌 / 외관검사 '안 함' (대표님 요청 2026-10-19) ----------

// 편직 [재고 사용] — 생지 재고로 진행: 편직 · 원사(사종 · 사가공 · 원사염색) 모두 건너뜀 (오더 전체)
export const isKnitStock = (order) => !!order?.steps?.knitting?.stock;
// 생지 재고로 건너뛰는 오더 공정 (진행 계산 · 가납기 · 남은 일 · 간트 · 리포트에서 뺌)
export const KNIT_STOCK_SKIPPED_STEPS = ['knitting', 'yarn_processing', YARN_DYEING_KEY];
/**
 * 편직 재고 사용 때문에 안 하는 공정인지 — 편직 · 사가공 · 원사염색
 *  + 편직 앞(원사 다음 등)에 둔 추가 공정도 (대표님 결정 2026-10-19 — 사가공과 같게)
 *  stepDefs(흐름 순서 공정 목록)를 주면 추가 공정 위치까지 봄. 안 주면 기본 3공정만
 */
export const isStepSkippedByStock = (order, key, stepDefs = null) => {
  if (!isKnitStock(order)) return false;
  if (KNIT_STOCK_SKIPPED_STEPS.includes(key)) return true;
  if (!stepDefs || !isCustomStepKey(key)) return false;
  const keys = stepDefs.map(s => s.key);
  const at = keys.indexOf(key);
  const knitAt = keys.indexOf('knitting');
  return at !== -1 && knitAt !== -1 && at < knitAt;
};
// 편직 재고 사용으로 건너뛴 칸 표시 글자 — 편직 = '재고 사용', 나머지(원사 · 사가공 · 원사염색 · 편직 앞 추가 공정) = '생지 재고'
export const stockSkipLabel = (key) => (key === 'knitting' ? '재고 사용' : '생지 재고');
// 사가공 · 선가공 · 후가공 [안 함] (오더 전체 — 대표님 요청 2026-12-29, constants STEP_SKIPS)
export const isStepSkipOn = (order, key) => {
  const meta = findStepSkip(key);
  return !!(meta && order?.[meta.skipField]);
};
/**
 * 이 오더가 안 하는 공정인지 — 편직 재고 사용(생지 재고)으로 건너뜀 또는 [안 함]
 *  공정이 빠져야 하는 곳(컬러 단계 · 가납기 · 간트 · 남은 일 · 홈 · 리포트 · 간트 메뉴)은 모두 이것으로
 */
export const isStepSkipped = (order, key, stepDefs = null) => (
  isStepSkippedByStock(order, key, stepDefs) || isStepSkipOn(order, key)
);
// 안 하는 공정 칸 글자 — '재고 사용' · '생지 재고' · '안 함'
export const stepSkipLabel = (order, key, stepDefs = null) => (
  isStepSkippedByStock(order, key, stepDefs) ? stockSkipLabel(key) : isStepSkipOn(order, key) ? '안 함' : ''
);
// 원사를 새로 들이지 않는 오더 — 원사 [재고 사용] 또는 편직 [재고 사용](생지 재고). 원사 상태 · 간트 원사 막대 · 리포트 공용
export const isYarnFromStock = (order) => !!order?.yarnStock || isKnitStock(order);
// 생지 출고 길 '대성니트 → 킹텍스' (생지 출고 창 · 간트 설명) — 편직 재고 사용이면 '생지 재고 → 킹텍스' (2026-10-19 검토)
export const greigeRoute = (order) => (
  `${isKnitStock(order) ? '생지 재고' : (order?.steps?.knitting?.vendor || '편직처')} → ${order?.dyeVendor || '염색소'}`
);
// 컨펌 · 성적서 '안 함' (브랜드 컨펌 · 시험성적서 둘 다) / 외관검사 '안 함' — 오더 전체, 기록은 남기고 진행 계산에서만 뺌
export const isConfirmSkipped = (order) => !!order?.skipConfirm;
export const isInspectionSkipped = (order) => !!order?.skipInspection;

// 수선감 '안 함' (오더 전체 — 2026-12-20 v15)
export const isRepairSkipped = (order) => !!order?.skipRepair;

// '안 함' 켜고 끄기 — patch: { confirm?, inspection?, kc?, gb?, repair?, yarnProcessing?, presetting?, finishing?: boolean } (주는 것만)
const SKIP_FIELDS = {
  confirm: 'skipConfirm', inspection: 'skipInspection', kc: 'skipKc', gb: 'skipGb', repair: 'skipRepair',
  ...Object.fromEntries(STEP_SKIPS.map(s => [s.key, s.skipField])),
};
export const applySkip = (order, patch) => {
  const next = { ...order };
  Object.entries(SKIP_FIELDS).forEach(([k, field]) => {
    if (patch && k in patch) next[field] = !!patch[k];
  });
  return next;
};

// '진행 안 함' 체크 묶음 (constants/production SKIP_ITEMS — knit · confirm · kc · gb · inspection · repair)이 켜져 있는지
export const isSkipOn = (order, key) => (
  key === 'knit' ? isKnitStock(order) : SKIP_FIELDS[key] ? !!order?.[SKIP_FIELDS[key]] : false
);

// '안 함'으로 진행 계산에서 빠진 기록 수 (오더 전체 — '넣어 둔 기록 N줄은 그대로')
//  컨펌: 모든 컬러의 시험성적서(KC · GB) · 브랜드 컨펌 기록 줄 / kc · gb: 그 시험성적서 기록 줄 /
//  외관검사: 모든 컬러 LOT 의 검사 차수 중 입력이 있는 것 (자동으로 생긴 빈 차수는 빼고) / 수선감: 수선감 YD 를 적은 컬러 /
//  사가공 · 선가공 · 후가공: 공정 칸에 넣어 둔 게 있으면 1
export const countSkippedRecords = (order, key) => (order?.colors || []).reduce((n, c) => {
  const testEvents = (track) => (c[track]?.events || []).length;
  if (key === 'confirm') return n + TEST_TRACK_KEYS.reduce((m, k) => m + testEvents(k), 0) + (c.brandConfirm?.events || []).length;
  const line = TEST_TRACKS.find(t => t.skip === key);
  if (line) return n + testEvents(line.key);
  if (key === 'inspection') return n + (c.lots || []).reduce((m, l) => m + (l.inspections || []).filter(roundHasData).length, 0);
  if (key === 'repair') return n + (c.repairYd ? 1 : 0);
  return n;
}, 0) + (STEP_SKIPS.some(s => s.key === key && isStepUsed(order?.steps?.[s.step])) ? 1 : 0);

// 진행 계산에 쓰는 외관검사 요약 — '안 함'(오더 전체)이면 기록이 없는 것처럼 (getColorInspection 과 같은 모양)
//  컬러 단계 · 염가공 가납기(재가공) · LOT 칸 색 · 상세창이 같이 씀 — 기록이 남아 있어도 영향 없게 (2026-10-19 검토)
export const getEffectiveInspection = (order, color) => (
  isInspectionSkipped(order) ? getColorInspection(null) : getColorInspection(color)
);

// ---------- 원사 (사종 줄 · 재고 사용 · 원사염색 — 대표님 요청 2026-10-14 v11) ----------

// 사종 줄 지금 상태 (기록이 없으면 발주대기) / 그 상태가 마지막으로 기록된 날
export const getYarnOrderStatus = (y) => {
  const ev = y?.events || [];
  return ev.length ? ev[ev.length - 1].status : 'waiting';
};
export const getYarnOrderStatusDate = (y) => {
  const ev = y?.events || [];
  return ev.length ? str(ev[ev.length - 1].date) : '';
};
// 그 상태를 마지막으로 고른 날 (예: 발주완료한 날, 입고완료한 날) — 없으면 ''
const yarnEventDate = (y, status) => str((y?.events || []).filter(e => e.status === status && e.date).pop()?.date);
export const getYarnOrderEventDate = yarnEventDate;

// 원사염색을 쓸 수 있는 오더 — 선염이거나 이미 넣은 원사염색이 있을 때 (대표님 결정: [+ 원사염색]은 선염 오더에서)
export const canUseYarnDyeing = (order) => order?.dyeMethod === 'yarn' || isStepUsed(order?.steps?.[YARN_DYEING_KEY]);

/**
 * 사종 줄 표시용 (현황표 칸 · 상세창 · 원사 창 · 간트 공용)
 *  { status, statusDate(마지막 기록 날), stopped, arrived,
 *    late(입고 예정일이 지났는데 아직 발주대기·발주완료 — 완료된 오더는 아님) }
 */
export const getYarnRowInfo = (order, y, today = todayYmd()) => {
  const status = getYarnOrderStatus(y);
  const open = status === 'waiting' || status === 'ordered';
  return {
    status,
    statusDate: getYarnOrderStatusDate(y),
    stopped: status === 'stopped',
    arrived: status === 'arrived',
    late: open && !!y?.expectedDate && order?.status !== 'completed' && y.expectedDate < today,
  };
};

/**
 * 원사 상태 한눈에
 *  { stock(재고 사용), items(사종 줄), active(중지 뺀 줄), counts{ waiting, ordered, arrived, stopped },
 *    dyeStep, dyeUsed(원사염색 입력 있음), dyeDone, used(원사 칸에 뭐라도 있음),
 *    orderingDone(재고 사용 · 또는 중지 뺀 사종이 모두 입고완료), done(발주 끝 + 원사염색 끝),
 *    currentEnd{ date, done, by('arrival' 입고 예정 · 'dyeing' 원사염색 예상 종료 · 'done' · 'stock' 원사 재고 사용 · 'greige' 생지 재고) }
 *    — 가납기 '원사' 비교 날짜 }
 *  · 사종이 모두 중지면 발주는 안 끝난 것으로 봄 (새 사종을 넣거나 재고 사용을 체크)
 *  · 끝났으면: 가장 늦게 입고완료한 날 · 원사염색 완료일 중 늦은 날
 *  · 아직이면: 안 들어온 사종 입고 예정일 · (안 끝난) 원사염색 예상 종료일 중 가장 늦은 날
 */
export const getYarnState = (order) => {
  // 편직 [재고 사용](생지 재고)이면 원사가 필요 없음 → 재고 사용처럼 끝난 것으로 (원사염색도 건너뜀 — 2026-10-19)
  const greige = isKnitStock(order);
  const stock = isYarnFromStock(order);
  const items = order?.yarnOrders || [];
  const counts = { waiting: 0, ordered: 0, arrived: 0, stopped: 0 };
  items.forEach(y => { counts[getYarnOrderStatus(y)] = (counts[getYarnOrderStatus(y)] || 0) + 1; });
  const active = items.filter(y => getYarnOrderStatus(y) !== 'stopped');
  const dyeStep = order?.steps?.[YARN_DYEING_KEY] || null;
  const dyeUsed = isStepUsed(dyeStep);
  const dyeDone = greige || !dyeUsed || normalizeStatus(dyeStep.status) === 'done';
  const orderingDone = stock || (active.length > 0 && active.every(y => getYarnOrderStatus(y) === 'arrived'));
  const used = stock || items.length > 0 || dyeUsed;
  const done = used && orderingDone && dyeDone;
  const dyeEnd = dyeUsed && !greige ? str(dyeDone ? (dyeStep.doneDate || dyeStep.endDate) : dyeStep.endDate) : '';
  let currentEnd = { date: '', done: false, by: '' };
  if (done) {
    // by (가납기 칸 글자 — DONE_BY_TEXT): 'greige' = 생지 재고(편직 재고 사용) / 'stock' = 원사 재고 사용 (원사염색 완료일이 없을 때만)
    //  / 'done' = 완료 날짜로 (재고 사용이어도 원사염색을 했으면 그 완료일과 비교 — '완료 10/8')
    const date = maxYmd([...(stock ? [] : active.map(y => yarnEventDate(y, 'arrived'))), dyeEnd]);
    const by = greige ? 'greige' : stock && !dyeEnd ? 'stock' : 'done';
    currentEnd = { date, done: true, by };
  } else if (used) {
    const waitingRows = stock ? [] : active.filter(y => getYarnOrderStatus(y) !== 'arrived');
    const arrival = maxYmd(waitingRows.map(y => y.expectedDate));
    const dyePending = dyeDone ? '' : dyeEnd;
    const date = maxYmd([arrival, dyePending]);
    currentEnd = { date, done: false, by: date && date === dyePending && date !== arrival ? 'dyeing' : 'arrival' };
  }
  // greige: 편직 재고 사용(생지 재고) 때문에 원사가 필요 없음 (원사 칸에 '생지 재고') / issue: 원사염색 '문제' (칸 빨강)
  const issue = dyeUsed && !greige && normalizeStatus(dyeStep.status) === 'issue';
  return { stock, greige, items, active, counts, dyeStep, dyeUsed, dyeDone, used, orderingDone, done, issue, currentEnd };
};

// ---------- LOT ----------
// LOT = 염색기(탕)를 한 번 돌리는 단위. 탕·수량·롤은 쓰지 않음 (대표님 요청 2026-10-11) — 투입일·완료예정·상태·메모
//  + 배색량(염색소에 배색할 생지 kg → LOSS 를 뺀 예상 가공지 kg · 예상 YD — 2026-10-14) + 외관검사 차수

// 컬러의 염가공 상태 (LOT 없으면 null)
export const getLotsStatus = (lots = []) => (lots.length ? aggregateStatus(lots.map(l => normalizeStatus(l.status))) : null);

/**
 * LOT 요약 { count, done, inProgress, issue, start(가장 이른 투입), end(가장 늦은 완료예정),
 *           dyeKg(배색량 합계 — 재염 LOT 는 빼요, 없으면 null), redyeKg(재염 LOT 배색량 합계), redyeCount,
 *           doneKg · doneYd(염색 완료 kg · YD 합계 — 재염 LOT 도 셈, 없으면 null) }
 *  재염 (대표님 결정 2026-12-20 엑셀 정리표 3차 ⑥) = 이미 배색한 생지를 다시 염색 → 생지 대비 배색 bal. 에서 빼고 '(재염 50kg)'으로 따로
 */
export const getLotOverview = (lots = []) => {
  const st = lots.map(l => normalizeStatus(l.status));
  const fresh = lots.filter(l => !l.redye);
  const redye = lots.filter(l => l.redye);
  return {
    count: lots.length,
    done: st.filter(x => x === 'done').length,
    inProgress: st.filter(x => x === 'in_progress').length,
    issue: st.filter(x => x === 'issue').length,
    start: minYmd(lots.map(l => l.startDate)),
    end: maxYmd(lots.map(l => l.endDate)),
    dyeKg: sumPositive(fresh, 'dyeKg'),
    redyeKg: sumPositive(redye, 'dyeKg'),
    redyeCount: redye.length,
    doneKg: sumPositive(lots, 'doneKg'),
    doneYd: sumPositive(lots, 'doneYd'),
  };
};

// ---------- 배색량 → 예상 가공지 kg · 예상 YD (대표님 결정 2026-10-14) ----------
//  예상 가공지 kg = 배색량 ÷ (1 + 로스율) — 생지kg(= 오더kg × (1 + 로스율))을 전부 배색하면 정확히 오더kg 이 나오게
//  예상 YD = 예상 가공지 kg ÷ 1야드 무게 (gsm × 전폭(인치) × 0.02322576 g)

// 1야드 무게(g) — 스펙이 없으면 null
export const gramsPerYd = (spec) => {
  const g = positiveOrNull(spec?.gsm);
  const w = positiveOrNull(spec?.widthFull);
  return g && w ? g * w * KG_CONVERSION_COEFFICIENT : null;
};

/**
 * 배색량 → { dyeKg, finishedKg(예상 가공지 kg), yd(예상 YD — 스펙이 없으면 null) } (배색량이 없으면 null)
 *  lossRate: 오더 로스율(%) / spec: { gsm, widthFull } (resolveYieldSpec)
 */
export const getDyeYield = (dyeKg, lossRate, spec) => {
  const kg = positiveOrNull(dyeKg);
  if (kg === null) return null;
  const finished = kg / (1 + (Number(lossRate) || 0) / 100);
  const g = gramsPerYd(spec);
  return { dyeKg: kg, finishedKg: round1(finished), yd: g ? Math.round((finished * 1000) / g) : null };
};

// ---------- bal. = 실적 − 목표 (대표님 결정 2026-12-20 엑셀 정리표 — 모든 bal. 부호 하나로) ----------
//  모자라면 −(short) · 딱 맞으면 0(even) · 넘치면 +(over → 'OVER'). 글자는 숫자만 간단히 ('−120kg' · '+7.8kg OVER')
//  쓰는 곳: 배색(생지kg 대비 LOT 배색 합계) · 생지 출고(생지kg 대비 출고 kg) · 염색 완료(재요척 대비)
//  출고만 반대로 '오더 − 출고 = 남은 수량' (대표님 결정 2026-12-29 — getShipBalance)
//  색은 constants/production.BAL_STATES (short 주황 · even 회색 · over 빨강)

/** { target, actual, bal(실적 − 목표), state: 'short'|'even'|'over' } — 목표나 실적이 없으면(0 이하) null */
export const getBalance = (target, actual) => {
  const t = positiveOrNull(target);
  const a = positiveOrNull(actual);
  if (t === null || a === null) return null;
  const bal = round1(a - t);
  return { target: t, actual: a, bal, state: bal < 0 ? 'short' : bal > 0 ? 'over' : 'even' };
};

// bal. 글자 — '−120kg' / '+7.8kg OVER' / even(딱 맞음)은 evenText ('배색 끝' 등)
export const describeBalance = (b, { unit = 'kg', evenText = '0' } = {}) => {
  if (!b) return '';
  if (b.state === 'short') return `−${fmtKg(-b.bal)}${unit}`;
  if (b.state === 'over') return `+${fmtKg(b.bal)}${unit} OVER`;
  return evenText;
};

// ---------- 배색 bal. (예전 이름 '남은 배색량' — 대표님 요청 2026-10-14 → 글자 2026-12-20) ----------
//  배색 bal. = 배색량 합계 − 생지kg (컬러마다). 배색량을 하나도 안 넣었거나 생지kg 이 없으면 null

/**
 * { greigeKg(생지kg), dyeKg(배색량 합계), bal(배색 − 생지: − = 더 배색할 kg, + = 넘게 배색한 kg), state } — 계산할 수 없으면 null
 *  LOT 창은 편집 중인 배색 합계를 넣어서 부름 (입력하는 동안 바로 바뀌게)
 */
export const getDyeRemain = (greigeKg, dyeKg) => {
  const b = getBalance(greigeKg, dyeKg);
  return b ? { ...b, greigeKg: b.target, dyeKg: b.actual } : null;
};

// 저장된 컬러 기준 배색 bal. (현황표 LOT 칸 · 상세창 · 간트)
export const getColorDyeRemain = (order, color) => getDyeRemain(
  getWorkKg(color, getLossRate(order)),
  getLotOverview(color?.lots || []).dyeKg,
);

// 배색 bal. 글자 — '−120kg' / '배색 끝' / '+7.8kg OVER'
export const describeDyeRemain = (r) => describeBalance(r, { evenText: '배색 끝' });

// ---------- 오더 YD · 재요척 · 오더kg 자동 (대표님 결정 2026-12-20 엑셀 정리표 3차 ② ③) ----------
//  오더 YD 를 넣으면 오더kg = 오더 YD × 1야드 무게(원단 스펙 — LOT 예상 YD 와 같은 gramsPerYd) — 엑셀은 모든 컬러 약 0.17kg/yd
//  스펙은 화면이 resolveYieldSpec(useOrderEditHelpers.yieldSpecOf)으로 넘김. 스펙이 없으면 kg 은 손으로

// 저장된 kg 와 YD 계산이 이만큼(kg) 안쪽이면 같은 값 (getOrderKgInfo)
const KG_SAME_TOLERANCE = 0.055;

// YD → kg (스펙이 없거나 YD 가 없으면 null)
export const kgFromYd = (yd, spec) => {
  const v = positiveOrNull(yd);
  const g = gramsPerYd(spec);
  return v !== null && g ? round1((v * g) / 1000) : null;
};

/**
 * 오더kg 칸 정보 { auto(YD 에서 계산한 값 — 회색), calcKg(지금 스펙으로 계산한 값 | null), differs(저장된 kg 과 계산이 다름), gPerYd }
 *  differs 면 칸에 ↺ (자동이면 '스펙이 바뀌어 다름', 직접이면 'YD 로 계산')
 */
export const getOrderKgInfo = (color, spec) => {
  const calcKg = kgFromYd(color?.orderYd, spec);
  const kg = numOrNull(color?.orderKg);
  const g = gramsPerYd(spec);
  return {
    auto: !!color?.orderKgAuto && kg !== null,
    calcKg,
    // 0.06kg 아래 차이는 같은 값 — 예전 오더는 YD → kg 를 소수 둘째 자리(1.95)나 반올림 없이(196.218) 저장해 둬서
    //  소수 한 자리 계산(2.0 · 196.2)과 끝자리만 최대 0.055kg 다름 (2026-12-20 검토 — 0.05 딱 차이도 같은 값)
    differs: calcKg !== null && (kg === null || Math.abs(kg - calcKg) > KG_SAME_TOLERANCE),
    gPerYd: g ? round1(g) : null,
  };
};

/**
 * 오더kg 칸 설명 글자 (현황표 칸 · 상세창 같은 글자 — 2026-12-20 검토)
 *  { title(마우스를 올리면), label(상세창 칸 이름 옆) } — 원단 스펙을 몰라 1야드 g 이 없으면 숫자 없이 ('1야드 g' 빈 글자가 보이던 것)
 *  info: getOrderKgInfo
 */
export const describeOrderKg = (color, info) => {
  const per = info?.gPerYd ? `1야드 ${fmtKg(info.gPerYd)}g` : '';
  if (info?.auto) {
    return {
      title: per
        ? `자동: 오더 YD ${fmtKg(color?.orderYd)} × ${per} (원단 스펙)`
        : '자동: 오더 YD 로 계산한 값 (지금은 원단 스펙이 없어 다시 계산할 수 없어요)',
      label: per ? `(자동 · ${per})` : '(자동)',
    };
  }
  if (info?.differs) return { title: `직접 입력한 오더kg (오더 YD 로 계산하면 ${fmtKg(info.calcKg)}kg)`, label: '(직접 입력)' };
  return { title: '오더kg', label: '' };
};

// 재요척 YD (비우면 오더 YD) — 염색 완료 bal. · 수선감 자동의 기준
export const getRequiredYd = (color) => positiveOrNull(color?.requiredYd) ?? positiveOrNull(color?.orderYd);

/**
 * 수선감 { yd, auto(자동 계산 값인지), base(계산 기준 재요척 YD) } — '수선감 안 함'이거나 값을 낼 수 없으면 null
 *  직접 넣은 값(repairYd)이 있으면 그 값, 없으면 재요척 × 0.7% (최소 10YD · 소수 한 자리 — 2026-12-20 3차)
 */
export const getRepairInfo = (order, color) => {
  if (isRepairSkipped(order)) return null;
  const manual = positiveOrNull(color?.repairYd);
  const base = getRequiredYd(color);
  if (manual !== null) return { yd: manual, auto: false, base };
  if (base === null) return null;
  return { yd: Math.max(REPAIR_MIN_YD, round1(base * REPAIR_RATE)), auto: true, base };
};

/**
 * 염색 완료 bal. (대표님 결정 2026-12-20 엑셀 정리표 3차 ⑤ — 염색처 스폰징 후 완료 수량)
 *  { doneYd, doneKg, targetYd(재요척 — 비우면 오더 YD), yd: getBalance(재요척, 완료 YD), kg: getBalance(오더kg, 완료 kg) } — 완료를 하나도 안 넣었으면 null
 *  overview: getLotOverview 결과 (LOT 창은 편집 중인 줄로 부름)
 */
export const getDyeDoneBalance = (color, overview = null) => {
  const ov = overview || getLotOverview(color?.lots || []);
  if (ov.doneYd === null && ov.doneKg === null) return null;
  const targetYd = getRequiredYd(color);
  return {
    doneYd: ov.doneYd,
    doneKg: ov.doneKg,
    targetYd,
    yd: getBalance(targetYd, ov.doneYd),
    kg: getBalance(color?.orderKg, ov.doneKg),
  };
};

/** 염색 완료 줄 설명 { yd, kg } (현황표 칸 · 상세창 같은 글자) — done: getDyeDoneBalance */
export const describeDyeDone = (color, done) => ({
  yd: done?.targetYd != null
    ? `완료 ${fmtKg(done.doneYd)}yd − ${positiveOrNull(color?.requiredYd) ? '재요척' : '오더'} ${fmtKg(done.targetYd)}yd`
    : '오더 YD 를 넣으면 bal. 을 알려 드려요',
  kg: positiveOrNull(color?.orderKg)
    ? `완료 ${fmtKg(done?.doneKg)}kg − 오더 ${fmtKg(color.orderKg)}kg`
    : '오더kg 을 넣으면 bal. 을 알려 드려요',
});

/**
 * 출고 balance = 오더 YD − 출고 YD (남은 수량 — 대표님 요청 2026-12-29, 마이너스 = 오더보다 더 나감 → 빨강)
 *  ⚠️ 배색 · 생지 출고 · 염색 완료 bal.(실적 − 목표)과 부호가 반대 — 출고만 이렇게 (예전 2026-12-20 엔 출고도 출고 − 오더였음)
 *  { orderYd, shippedYd(체크한 출고 합계 — 없으면 0), bal, state: 'left'|'zero'|'minus',
 *    noYd(체크했는데 YD 를 안 적은 출고 줄 수 — 그만큼 balance 가 덜 빠짐), planned: { shippedYd, bal, state } | null(체크 안 한 예상 줄까지) }
 *  오더 YD 가 없으면 null. 체크한 출고가 YD 없이만 있으면 bal = null (얼마 남았는지 모름)
 *  pp · 수선감은 넣지 않음 (2차 결정 ① — 옆에 참고). shipState: getShipState 결과 (입력 창은 편집 중인 줄로)
 */
export const getShipBalance = (color, shipState = null) => {
  const orderYd = positiveOrNull(color?.orderYd);
  if (orderYd === null) return null;
  const st = shipState || getShipState(color);
  const leftOf = (shippedYd) => {
    const bal = round1(orderYd - shippedYd);
    return { shippedYd, bal, state: bal < 0 ? 'minus' : bal > 0 ? 'left' : 'zero' };
  };
  const noYd = st.entries.filter(g => g.done && positiveOrNull(g.yd) === null).length;
  const done = st.doneYd === null && noYd > 0 ? { shippedYd: null, bal: null, state: '' } : leftOf(st.doneYd || 0);
  const planned = st.totalYd !== null && st.totalYd !== st.doneYd ? leftOf(st.totalYd) : null;
  return { orderYd, ...done, noYd, planned };
};

// 출고 balance 글자 — '1,234yd' · '0yd' · '−120yd' (b: getShipBalance 결과 또는 그 planned)
export const describeShipBalance = (b, unit = 'yd') => (
  !b || b.bal === null || b.bal === undefined ? '' : `${b.bal < 0 ? '−' : ''}${fmtKg(Math.abs(b.bal)) || '0'}${unit}`
);

// 출고 balance 설명 (마우스 올리면) — 현황표 balance 칸 · 상세창 · 출고 창 공용
export const explainShipBalance = (b) => {
  if (!b) return '오더 YD 를 넣으면 balance(오더 − 출고)를 알려 드려요';
  const head = b.bal === null
    ? `오더 ${fmtKg(b.orderYd)}yd — 체크한 출고에 YD 가 없어요 (출고 칸에서 YD 를 적어 주세요)`
    : `오더 ${fmtKg(b.orderYd)}yd − 출고 ${fmtKg(b.shippedYd) || '0'}yd = ${describeShipBalance(b)}${b.state === 'minus' ? ' (오더보다 더 나감)' : ''}`;
  return [
    head,
    b.bal !== null && b.noYd > 0 ? `YD 를 안 적은 출고 ${b.noYd}건은 빠졌어요` : '',
    b.planned ? `예상 출고까지 빼면 ${describeShipBalance(b.planned)}` : '',
  ].filter(Boolean).join(' · ');
};

// 출고가 염색 완료 YD 보다 많은지 (숫자를 안 고친 걸 놓치지 않게 — 노란 '!', 엑셀 BLACK 출고 6,131 > 완료 5,931)
//  → 넘친 YD (아니면 null). 체크한 출고만
export const getShipOverDone = (color, shipState = null) => {
  const st = shipState || getShipState(color);
  const doneYd = getLotOverview(color?.lots || []).doneYd;
  if (st.doneYd === null || doneYd === null) return null;
  const over = round1(st.doneYd - doneYd);
  return over > 0 ? over : null;
};

/**
 * 오더 YD 보다 모자란데 '전체' 출고를 새로 체크하는지 (생지 출고 getGreigeFullShort 와 같은 규칙 — 한 번 묻기)
 *  nextEntries: 저장하려는 출고 줄 → 모자라면 getBalance 결과(state 'short'), 아니면 null (YD 를 안 적었으면 안 물음)
 */
export const getShipFullShort = (order, colorId, nextEntries) => {
  const color = (order?.colors || []).find(c => c.id === colorId);
  if (!color) return null;
  const before = getShipState(color);
  const after = getShipState({ shipOuts: nextEntries || [] });
  if (!after.fullDone || before.fullDone) return null;
  const b = getBalance(color.orderYd, after.doneYd);
  return b && b.state === 'short' ? b : null;
};

// 배색 bal. 설명 (마우스 올리면) — '생지 533kg − 배색 49.8kg → 483.2kg 더 배색해야 해요'
export const explainDyeRemain = (r) => {
  if (!r) return '';
  const head = `생지 ${fmtKg(r.greigeKg)}kg · 배색 ${fmtKg(r.dyeKg)}kg`;
  if (r.state === 'short') return `${head} → ${fmtKg(-r.bal)}kg 더 배색해야 해요`;
  if (r.state === 'over') return `${head} → 생지보다 ${fmtKg(r.bal)}kg 더 배색했어요`;
  return `${head} → 배색 끝`;
};

/**
 * 예상 YD 환산에 쓸 원단 스펙 { gsm, widthFull, source(어디서 가져왔는지), kind } — 없으면 null
 *  ① 연결된 원단(원단 보관함) → ② 오더에 저장된 값(LOT 창에서 직접 넣었거나 예전에 고른 원단) → ③ 같은 Article 원단 → ④ 설계서 최종 스펙(샘플)
 */
export const resolveYieldSpec = (order, { linkedFabric = null, articleFabric = null, sheet = null } = {}) => {
  const pick = (gsm, widthFull) => (positiveOrNull(gsm) && positiveOrNull(widthFull)
    ? { gsm: positiveOrNull(gsm), widthFull: positiveOrNull(widthFull) }
    : null);
  const tries = [
    [linkedFabric && pick(linkedFabric.gsm, linkedFabric.widthFull), `원단 보관함 ${str(linkedFabric?.article)}`.trim(), 'fabric'],
    [pick(order?.gsm, order?.widthFull), order?.specManual ? '직접 넣은 값' : '오더에 저장된 값', 'order'],
    [articleFabric && pick(articleFabric.gsm, articleFabric.widthFull), `원단 보관함 ${str(articleFabric?.article)}`.trim(), 'fabric'],
    [sheet && pick(sheet.costInput?.gsm, sheet.costInput?.widthFull), '설계서 최종 스펙', 'sheet'],
  ];
  const hit = tries.find(t => t[0]);
  return hit ? { ...hit[0], source: hit[1], kind: hit[2] } : null;
};

// ---------- LOT 외관검사 (1차 · 2차 … — 대표님 요청 2026-10-14) ----------
//  차수마다 예상 시작일 · 예상 종료일 · 상태 기록 · 메모. 마지막 차수 = 지금 차수, 그 차수의 마지막 기록 = 지금 상태
//  상태 '' (기록 없음) 와 'waiting' 은 둘 다 '투입 전'

const INSPECTION_DONE = ['ready', 'shipped'];

// 차수의 지금 상태 ('' = 기록 없음)
export const getRoundStatus = (round) => {
  const ev = round?.events || [];
  return ev.length ? ev[ev.length - 1].status : '';
};
const isActiveStatus = (s) => !!s && s !== 'waiting';
export const isRoundDone = (round) => INSPECTION_DONE.includes(getRoundStatus(round));
// 차수에 입력이 있는지 (예상 일정 · 기록 · 메모)
export const roundHasData = (round) => !!(round && (round.startDate || round.endDate || (round.events || []).length || round.notes));
// 실제로 검사를 시작한 날 (투입 전이 아닌 첫 기록)
export const getRoundStartedDate = (round) => str((round?.events || []).find(e => isActiveStatus(e.status) && e.date)?.date);
// 검사가 끝난 날 — 마지막 줄부터 거슬러 이어진 출고준비완료·출고완료의 첫 날 (중간에 불량컨펌중이 있었으면 그 뒤)
export const getRoundDoneDate = (round) => {
  const events = round?.events || [];
  let date = '';
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (!INSPECTION_DONE.includes(events[i].status)) break;
    if (events[i].date) date = events[i].date;
  }
  return str(date);
};
// 그 상태를 고른 날 (지금 상태 기록의 날짜)
export const getRoundStatusDate = (round) => {
  const ev = round?.events || [];
  return ev.length ? str(ev[ev.length - 1].date) : '';
};

export const getLotRounds = (lot) => lot?.inspections || [];
export const getLotCurrentRound = (lot) => {
  const rounds = getLotRounds(lot);
  return rounds.length ? rounds[rounds.length - 1] : null;
};
// LOT 의 지금 외관검사 상태 ('' = 차수 없음 또는 기록 없음)
export const getLotInspectionStatus = (lot) => getRoundStatus(getLotCurrentRound(lot));
export const isLotInspectionUsed = (lot) => getLotRounds(lot).length > 0;
export const isLotInspectionDone = (lot) => isRoundDone(getLotCurrentRound(lot));

/**
 * 컬러의 외관검사 요약 (LOT 기준)
 *  rows: [{ lot, round(지금 차수), roundNo, status, used, done, redyeing }]
 *   redyeing: 재가공 중 — 지금 차수가 '재가공'이거나, 앞 차수가 '재가공'이고 지금 차수(2차…)가 아직 투입 전
 *  allDone: LOT 가 모두 출고준비완료·출고완료 / allShipped: LOT 가 모두 출고완료 (→ 컬러 출고 칸 자동 완료)
 */
export const getColorInspection = (color) => {
  const lots = color?.lots || [];
  const rows = lots.map(lot => {
    const rounds = getLotRounds(lot);
    const round = rounds.length ? rounds[rounds.length - 1] : null;
    const status = getRoundStatus(round);
    const prevStatus = rounds.length > 1 ? getRoundStatus(rounds[rounds.length - 2]) : '';
    return {
      lot, round, roundNo: rounds.length, status,
      used: rounds.length > 0,
      done: INSPECTION_DONE.includes(status),
      redyeing: status === 'redye' || (!isActiveStatus(status) && prevStatus === 'redye'),
    };
  });
  return {
    rows,
    used: rows.some(r => r.used),
    allDone: rows.length > 0 && rows.every(r => r.done),
    allShipped: rows.length > 0 && rows.every(r => r.status === 'shipped'),
    doneCount: rows.filter(r => r.done).length,
    shippedCount: rows.filter(r => r.status === 'shipped').length,
    anyDefect: rows.some(r => r.status === 'defect'),
    anyRedye: rows.some(r => r.redyeing),
    anyInspecting: rows.some(r => r.status === 'inspecting'),
  };
};

// 외관검사를 쓰는 컬러인지 (LOT 중 하나라도 검사 차수가 있으면)
export const isInspectionUsed = (color) => (color?.lots || []).some(isLotInspectionUsed);

// ---------- 상태 기록 (시험성적서 · 브랜드 컨펌 …) ----------

// 지금 상태 = 마지막 줄 (없으면 null / '')
export const getTrackEvent = (color, track) => {
  const events = color?.[track]?.events || [];
  return events.length ? events[events.length - 1] : null;
};
export const getTrackStatus = (color, track) => getTrackEvent(color, track)?.status || '';
export const getTrackStatusMeta = (color, track) => findStatusMeta(TRACK_STATUSES[track], getTrackStatus(color, track));

/**
 * 상태 기록 → 차수 (간트 막대 · 요약용)
 *  시작 상태(전달 · 발행중 · 재투입)로 한 차수가 시작되고 결과(컨펌·리젝 / 합격·불합격·재합격)로 끝남
 *  [{ no, start, end, startStatus, result('' = 아직), startEventId }]
 */
export const getTrackRounds = (events, track) => {
  const list = TRACK_STATUSES[track] || [];
  const rounds = [];
  let cur = null;
  (events || []).forEach(e => {
    const meta = findStatusMeta(list, e.status);
    if (!meta) return;
    if (meta.startsRound) {
      if (cur) rounds.push(cur);
      cur = { start: e.date, end: '', startStatus: e.status, result: '', startEventId: e.id };
      return;
    }
    if (!cur) cur = { start: e.date, end: '', startStatus: '', result: '', startEventId: e.id };
    cur.end = e.date;
    cur.result = e.status;
    rounds.push(cur);
    cur = null;
  });
  if (cur) rounds.push(cur);
  return rounds.map((r, i) => ({ ...r, no: i + 1 }));
};

// ---------- 시험성적서 줄 (KC · GB — 대표님 결정 2026-12-20 엑셀 정리표 2차 ⑦) ----------
// 이 오더에서 그 줄을 안 하는지 — 컨펌 · 성적서 '안 함'(전체) 또는 그 시험만 '안 함'(skipKc · skipGb)
export const isTestLineSkipped = (order, track) => {
  if (isConfirmSkipped(order)) return true;
  const meta = TEST_TRACKS.find(t => t.key === track);
  return !!(meta && order?.[meta.skipField]);
};
/**
 * 컬러의 시험성적서 줄 (TEST_TRACKS 순서 — KC · GB)
 *  [{ ...줄 정보(key · code · label · skip · title), needed(그 컬러 체크), skipped(오더 '안 함'), active(체크 + 안 함 아님),
 *     event(지금 기록), status, passed(합격 · 재합격 · 바이어 승인), expectedDate, events }]
 *  order 가 없으면 '안 함'은 모름 (컬러만으로 판단)
 */
export const getTestLines = (order, color) => TEST_TRACKS.map(t => {
  const rec = color?.[t.key] || {};
  const skipped = isTestLineSkipped(order, t.key);
  const needed = !!rec.needed;
  const event = getTrackEvent(color, t.key);
  const status = event?.status || '';
  return {
    ...t, needed, skipped, active: needed && !skipped, event, status,
    passed: TEST_PASSED_STATUSES.includes(status), expectedDate: str(rec.expectedDate), events: rec.events || [],
  };
});
// 시험성적서 합격인지 — 해야 하는 줄(체크했고 '안 함' 아님)이 모두 합격 · 재합격 · 바이어 승인. 해야 하는 줄이 없으면 true
//  (order 를 주면 KC · GB '안 함'도 봄 — 2026-12-20 v15)
export const isTestReportPassed = (color, order = null) => getTestLines(order, color).every(l => !l.active || l.passed);

// ---------- 컬러 줄 현재 단계 (COLOR_STAGES 키) ----------
// 컬러별 사실(출고·컨펌·LOT·생지출고) 우선 → 오더 공통 공정(편직·원사) 순으로 판단
export const getColorStage = (order, color) => {
  if (!order || !color) return 'waiting';
  if (order.status === 'completed') return 'completed';
  if (order.status === 'on_hold') return 'on_hold';
  // 출고완료는 출고 칸 기준 (외관검사 '출고완료'를 고르면 출고 칸도 같이 체크됨 — 출고 칸을 손으로 풀면 출고 전으로)
  if (color.shipDone) return 'shipped';

  const steps = order.steps || {};
  // [안 함] 공정(사가공 · 선가공 · 후가공 — 2026-12-29)은 기록이 남아 있어도 없는 것처럼
  const st = (k) => (isStepSkipOn(order, k) ? 'pending' : normalizeStatus(steps[k]?.status));
  const used = (k) => !isStepSkipOn(order, k) && isStepUsed(steps[k]);
  const lots = color.lots || [];
  const lotSt = lots.map(l => normalizeStatus(l.status));
  const lotsAllDone = lotSt.length > 0 && lotSt.every(s => s === 'done');
  // '안 함' (오더 전체 — 2026-10-19): 외관검사 안 함 = 검사 기록이 없는 것처럼 / 컨펌 안 함 = 브랜드 컨펌 · 시험성적서 둘 다 없는 것처럼
  const insp = getEffectiveInspection(order, color);
  const skipConfirm = isConfirmSkipped(order);
  const brand = skipConfirm ? '' : getTrackStatus(color, 'brandConfirm');
  // 시험성적서 줄 (KC · GB — 해야 하는 줄만, 2026-12-20 v15)
  const tests = getTestLines(order, color).filter(l => l.active);
  const testPassed = tests.every(l => l.passed);
  const testActive = tests.some(l => l.status === 'issuing' || l.status === 'resubmit');
  const testFail = tests.some(l => l.status === 'fail');
  const confirmActive = brand === 'sent' || testActive; // 컨펌·성적서 진행 중

  // 대표님이 추가한 공정(cs_…)이 '문제'면 그 오더 컬러 모두 문제 (언제든)
  const customIssue = Object.keys(steps).some(k => isCustomStepKey(k) && st(k) === 'issue');
  if (lotSt.includes('issue') || brand === 'rejected' || testFail || customIssue) return 'issue';
  // 외관검사 (LOT별 지금 차수) — 불량컨펌중 > 재가공 > (모두 끝) > 검사중
  if (insp.anyDefect) return 'defect';
  if (insp.anyRedye) return 'redye';
  if (insp.allDone) {
    // 검사는 끝났어도 컨펌·성적서가 남았으면 출고 못 함 → 컨펌중 / 컨펌대기
    if (confirmActive) return 'confirm';
    if (!testPassed) return 'confirm_wait';
    return 'ship_wait';
  }
  if (insp.anyInspecting) return 'inspection';
  // 브랜드 컨펌(+ 성적서 합격)을 받았어도 LOT 가 아직 염색 중이면 염가공 쪽으로 — LOT 가 다 끝났거나 LOT 계획이 없을 때만
  //  출고대기 · 검사대기 (대표님 결정 2026-10-19 검토 — 예전엔 LOT2 가 염색 중인데 '출고대기'로 보였음)
  if (brand === 'confirmed' && testPassed && (lotsAllDone || lots.length === 0)) {
    return insp.used ? 'inspect_wait' : 'ship_wait'; // 외관검사 일정이 있으면 검사대기
  }
  if (confirmActive) return 'confirm';

  if (lotsAllDone) {
    if (['finishing', 'physical_test'].some(k => st(k) === 'issue')) return 'issue';
    if (st('finishing') === 'in_progress') return 'finishing';
    if (st('physical_test') === 'in_progress') return 'inspection';
    // 후가공 외주처·일정만 입력되고 아직 시작 전 → 후가공대기 / 시험성적서가 아직(체크한 컬러) → 컨펌대기
    if (used('finishing') && st('finishing') !== 'done') return 'finish_wait';
    if (!testPassed) return 'confirm_wait';
    return insp.used ? 'inspect_wait' : 'ship_wait';
  }
  if (lotSt.some(s => s === 'in_progress' || s === 'done')) return 'dyeing';
  // 선가공 (염색 전 — 오더 공통): 생지 출고 → 선가공대기(가공처 · 일정만 넣음) → 선가공중 → 염색대기 → 염색중
  if (st(PRESETTING_KEY) === 'issue') return 'issue';
  if (st(PRESETTING_KEY) === 'in_progress') return 'presetting';
  const greige = getGreigeStateFor(order, color);
  if (greige.fullDone) return used(PRESETTING_KEY) && st(PRESETTING_KEY) !== 'done' ? 'preset_wait' : 'dye_wait';
  // 생지가 준비된 뒤 출고 기록이 없을 때 — 선가공까지 끝났으면 생지는 이미 나간 것이라 염색대기 (생지 출고 체크를 빠뜨려도, 2026-12-30 검토)
  const greigeReady = st(PRESETTING_KEY) === 'done' ? 'dye_wait' : 'greige_wait';
  // 편직 [재고 사용] — 생지 재고라 원사 · 편직을 건너뛰고 바로 생지 출고 (2026-10-19)
  if (isKnitStock(order)) return greige.partialDone ? 'greige_partial' : greigeReady;

  if ([YARN_DYEING_KEY, 'yarn_processing', 'knitting'].some(k => st(k) === 'issue')) return 'issue';
  if (st('knitting') === 'in_progress') return 'knitting';
  if (greige.partialDone) return 'greige_partial';
  if (st('knitting') === 'done') return greigeReady;
  // 원사 (v11 — 사종 줄 · 원사염색): 원사염색 진행중 → 원사염색중 / 발주완료한 사종(입고 전)이 있으면 → 원사진행
  //  편직 일정만 미리 넣어 둔 오더도 원사가 진행 중이면 원사 단계로 (편직대기보다 먼저)
  if (st(YARN_DYEING_KEY) === 'in_progress') return 'yarn_dyeing';
  const yarn = getYarnState(order);
  if ((!yarn.stock && yarn.counts.ordered > 0) || st('yarn_processing') === 'in_progress') return 'yarn';
  if (isStepUsed(steps.knitting)) return 'knit_wait';
  if (lots.length) return 'dye_wait';
  return 'waiting';
};

// ---------- 현황표 줄 색 (대표님 요청 2026-12-29 ⑨ ⑩ ⑪ — 색은 constants ROW_TONES) ----------
/**
 * 컬러 줄 색 — 'knit'(편직 진행 = 노랑) · 'dye'(염색 진행 = 초록) · 'dyed'(염색 완료 = 파랑) · ''(색 없음)
 *  · 편직이 진행되면(진행중 · 문제 · 완료) 노랑 → 염색을 시작할 때까지 (편직이 끝나고 염색 전이어도 노랑)
 *  · LOT 가 하나라도 진행(진행중 · 문제 · 일부 완료)되면 초록 — 편직과 염색이 같이 진행 중이어도 초록
 *  · LOT 가 모두 완료면 파랑 — 재염 LOT 가 남았거나 외관검사 '재가공'이면 다시 초록 / 출고가 끝난 컬러도 파랑
 *  · 편직 재고 사용(생지 재고)은 편직을 안 하니 염색 전까지 색 없음 / 완료된 오더는 줄 전체 회색이라 색 없음
 */
export const getColorRowTone = (order, color) => {
  if (!order || order.status === 'completed') return '';
  if (color?.shipDone || isDyeingDone(order, color)) return 'dyed';
  if ((getLotsStatus(color?.lots) || 'pending') !== 'pending') return 'dye';
  if (isKnitStock(order)) return '';
  return normalizeStatus(order.steps?.knitting?.status) === 'pending' ? '' : 'knit';
};
// 오더 공통 칸(order# · buyer · 납기 · 편직 …) 색 — 한 컬러라도 염색을 시작했으면 초록, 모두 끝났으면 파랑 (빈 컬러 줄은 안 봄)
export const getOrderRowTone = (order) => {
  const colors = order?.colors || [];
  const filled = colors.filter(colorHasWork);
  const tones = (filled.length ? filled : colors).map(c => getColorRowTone(order, c));
  if (tones.length && tones.every(t => t === 'dyed')) return 'dyed';
  if (tones.some(t => t === 'dye' || t === 'dyed')) return 'dye';
  return tones.includes('knit') ? 'knit' : '';
};

// ---------- 끝난 칸(진한 회색) 규칙 한 곳 — 현황표 칸 · 상세창 상자 공용 (대표님 요청 2026-12-29 ①) ----------
//  출고가 끝난 컬러는 앞 공정 기록이 덜 채워졌어도 끝난 것으로 (출고했으면 앞 공정은 지난 일)

// 염색 끝 — LOT 모두 완료 (외관검사 '재가공'으로 다시 들어갔으면 아님, 외관검사 '안 함'이면 남은 재가공 기록은 안 봄)
export const isDyeingDone = (order, color) => (
  getLotsStatus(color?.lots) === 'done' && !getEffectiveInspection(order, color).anyRedye
);
// 생지 출고 끝 — 후염(또는 color 를 안 주면)은 오더 전체, 선염 · 안 고름은 그 컬러
export const isGreigeDone = (order, color = null) => (
  !color || isPieceDyed(order)
    ? getGreigeState(order).fullDone || isShippingDone(order)
    : getGreigeState(color).fullDone || !!color.shipDone
);
// 컬러 칸마다 끝났는지 { greige, dyeing, confirm, inspection, ship }
export const getColorDoneFlags = (order, color) => {
  const shipped = !!color?.shipDone;
  const insp = getEffectiveInspection(order, color);
  return {
    greige: isGreigeDone(order, color),
    dyeing: (color?.lots || []).length > 0 && (shipped || isDyeingDone(order, color)),
    confirm: shipped || (getTrackStatus(color, 'brandConfirm') === 'confirmed' && isTestReportPassed(color, order)),
    inspection: insp.allShipped || (insp.used && shipped),
    ship: shipped,
  };
};

// 외주처 자동완성 목록 — 마스터 목록(문자열 또는 { name }) + 다른 오더들이 쓴 값 (빈값·중복 제거)
//  pick(order) → 그 오더에서 쓴 값 (예: o => o.steps?.knitting?.vendor), excludeOrderId: 지금 고치는 오더는 빼고
export const collectVendorOptions = (masterList, orders = [], pick = null, excludeOrderId = null) => {
  const fromMaster = (Array.isArray(masterList) ? masterList : []).map(v => (typeof v === 'string' ? v : v?.name));
  const fromOrders = pick ? (orders || []).filter(o => o && o.id !== excludeOrderId).map(pick) : [];
  return [...new Set([...fromMaster, ...fromOrders].map(v => String(v ?? '').trim()).filter(Boolean))];
};

// 납기 D-day (양수 = 남은 일수, 0 = 오늘, 음수 = 지남). 납기 없으면 null
export const getDday = (finalDueDate) => (finalDueDate ? diffDaysYmd(todayYmd(), finalDueDate) : null);

// ---------- 가납기 (대략적인 공정별 목표 날짜 — 원사·편직·염가공·외관검사) ----------

// 외관검사가 끝난 컬러인지 (LOT 가 모두 출고준비완료·출고완료, 또는 출고 칸 완료)
export const isInspectionDone = (color) => !!color?.shipDone || getColorInspection(color).allDone;
// 끝난 날 — LOT 마다 지금 차수가 끝난 날 중 가장 늦은 날 (출고준비완료 → 불량컨펌중 → 출고준비완료 면 마지막 출고준비완료)
//  끝나지 않았으면 출고일 → 가장 늦은 예상 종료일
export const getInspectionDoneDate = (color) => {
  const lots = color?.lots || [];
  if (lots.length && lots.every(isLotInspectionDone)) {
    const d = maxYmd(lots.map(l => getRoundDoneDate(getLotCurrentRound(l))));
    if (d) return d;
  }
  return str(color?.shipDate) || maxYmd(lots.map(l => getLotCurrentRound(l)?.endDate));
};

/**
 * 가납기와 비교할 그 공정의 "현재 날짜".
 *  - 원사 (v11): 재고 사용 또는 사종이 모두 입고완료 + 원사염색 완료면 완료 (가장 늦은 입고·원사염색 완료일),
 *    아니면 안 들어온 사종 입고 예정일 · 원사염색 예상 종료일 중 가장 늦은 날 (getYarnState)
 *  - 편직 등 공정: 완료면 완료일(없으면 종료일), 아니면 종료일 (편직은 일일 생산량으로 계산한 예상 종료일도)
 *  - 염가공: 모든 컬러 LOT 중 가장 늦은 완료예정일. LOT 가 전부 완료면 완료
 *    단, 외관검사에서 '재가공'으로 염가공소에 다시 들어간 LOT 가 있으면 아직 완료 아님 (2026-10-14)
 *  - 외관검사: LOT 기준 (아래)
 * 반환 { date('' = 일정 없음), done, estimated(편직 예상 종료) }
 */
export const getStepCurrentEnd = (order, key) => {
  if (key === 'yarn') {
    // 원사 (v11): 재고 사용 · 사종 줄(중지 뺀 줄이 모두 입고완료) + 원사염색(넣었으면 완료까지) — getYarnState
    const y = getYarnState(order);
    return { date: y.currentEnd.date, done: y.currentEnd.done, estimated: false, by: y.currentEnd.by };
  }
  if (key === 'visual_inspection') {
    // 외관검사 '안 함'(오더 전체 — 2026-10-19)이면 끝난 것으로 (가납기 칸에 '안 함')
    if (isInspectionSkipped(order)) return { date: '', done: true, estimated: false, by: 'skip' };
    // 외관검사 (LOT별) — 컬러가 모두 끝나야(LOT 모두 출고준비완료·출고완료 또는 출고) 완료: 가장 늦게 끝난 날
    //  아직이면 안 끝난 LOT 지금 차수의 가장 늦은 예상 종료일 (일정이 없으면 '일정 미입력')
    const colors = (order?.colors || []).filter(colorHasWork);
    if (colors.length && colors.every(isInspectionDone)) {
      return { date: maxYmd(colors.map(getInspectionDoneDate)), done: true, estimated: false };
    }
    if (!colors.some(isInspectionUsed)) return { date: '', done: false, estimated: false };
    return {
      date: maxYmd(colors
        .filter(c => !isInspectionDone(c))
        .flatMap(c => (c.lots || []).filter(l => !isLotInspectionDone(l)).map(l => getLotCurrentRound(l)?.endDate))),
      done: false,
      estimated: false,
    };
  }
  if (key === 'dyeing') {
    const lots = (order?.colors || []).flatMap(c => c.lots || []);
    if (!lots.length) return { date: '', done: false, estimated: false };
    // 외관검사 불량으로 재가공 중인 LOT 는 염가공이 다시 진행 중 — 다음 차수 검사 예상 시작일까지 (없으면 원래 완료예정)
    //  외관검사 '안 함'(오더 전체)이면 남아 있는 재가공 기록은 보지 않음 (2026-10-19 검토)
    const redyeing = (order?.colors || []).flatMap(c => getEffectiveInspection(order, c).rows).filter(r => r.redyeing);
    const done = lots.every(l => normalizeStatus(l.status) === 'done') && redyeing.length === 0;
    const redyeDates = redyeing.map(r => (r.status === 'redye' ? '' : str(r.round?.startDate)));
    return { date: maxYmd([...lots.map(l => l.endDate), ...redyeDates]), done, estimated: false };
  }
  // 편직 [재고 사용] (생지 재고 — 2026-10-19)이면 편직 · 사가공 · 원사염색은 끝난 것으로
  //  (가납기 칸 글자 — 편직 '재고 사용' · 나머지 '생지 재고', DONE_BY_TEXT)
  if (isStepSkippedByStock(order, key)) {
    return { date: '', done: true, estimated: false, by: key === 'knitting' ? 'stock' : 'greige' };
  }
  // [안 함] 공정 (사가공 · 선가공 · 후가공 — 2026-12-29)
  if (isStepSkipOn(order, key)) return { date: '', done: true, estimated: false, by: 'skip' };
  const step = order?.steps?.[key];
  if (!step) return { date: '', done: false, estimated: false };
  if (normalizeStatus(step.status) === 'done') {
    return { date: str(step.doneDate || step.endDate), done: true, estimated: false };
  }
  const end = getStepEnd(order, key);
  return { date: end, done: false, estimated: !!end && !step.endDate };
};

/**
 * 가납기 비교 (현황표 가납기 칸 · 상세창 · 입력 창 · 간트 깃발 공용)
 *  state: 'none'(가납기 없음) | 'unplanned'(일정 미입력) | 'ok'(맞음·여유) | 'late'(현재 일정이 늦음)
 *         | 'overdue'(가납기가 지났는데 아직 완료 아님) | 'done'(가납기 안에 완료) | 'done_late'(늦게 완료)
 *  diff : late·done_late·ok = 현재 날짜 - 가납기 (양수 = 늦음) / overdue = 가납기가 지난 날 수
 *  완료된 오더는 아직 완료 체크가 안 된 공정도 끝난 것으로 봄 (빨간 경고가 남지 않게)
 */
export const getProvisionalDueInfo = (order, key, today = todayYmd()) => {
  const due = str(order?.provisionalDue?.[key]);
  const cur = getStepCurrentEnd(order, key);
  const done = cur.done || order?.status === 'completed';
  const base = { key, due, current: cur.date, done, estimated: cur.estimated, by: cur.by || '', diff: null };
  if (!due) return { ...base, state: 'none' };
  if (done) {
    if (!cur.date) return { ...base, state: 'done' };
    const diff = diffDaysYmd(due, cur.date);
    return { ...base, diff, state: diff > 0 ? 'done_late' : 'done' };
  }
  if (cur.date) {
    const diff = diffDaysYmd(due, cur.date);
    if (diff > 0) return { ...base, diff, state: 'late' };
    if (due < today) return { ...base, diff: diffDaysYmd(due, today), state: 'overdue' };
    return { ...base, diff, state: 'ok' };
  }
  if (due < today) return { ...base, diff: diffDaysYmd(due, today), state: 'overdue' };
  return { ...base, state: 'unplanned' };
};

// 재고 사용 · 안 함으로 끝난 공정의 가납기 글자 ('완료' 대신 — 2026-10-19)
//  stock = 재고 사용 (편직 재고 사용 · 원사 재고 사용) / greige = 생지 재고 (편직 재고 사용으로 원사 · 사가공 · 원사염색이 필요 없음)
//  / skip = 안 함 (외관검사 '안 함')
const DONE_BY_TEXT = { stock: '재고 사용', greige: '생지 재고', skip: '안 함' };

// 가납기 비교 글자 — text: 뱃지 (예: '3일 늦음') / short: 간트 깃발 꼬리 (예: '+3')
export const describeProvisionalDue = (info) => {
  const d = Number(info?.diff) || 0;
  switch (info?.state) {
    case 'ok':        return { text: d < 0 ? `${-d}일 여유` : '맞음', short: '' };
    case 'late':      return { text: `${d}일 늦음`, short: `+${d}` };
    case 'overdue':   return { text: `${d}일 지남`, short: '지남' };
    case 'done':      return { text: DONE_BY_TEXT[info.by] || '완료', short: '✓' };
    case 'done_late': return { text: `${d}일 늦게 완료`, short: `+${d}` };
    case 'unplanned': return { text: '일정 미입력', short: '' };
    default:          return { text: '', short: '' };
  }
};

// 가납기와 비교한 "현재" 설명 (예: '예상 종료 10/28', '예상 종료 10/28 (생산량 계산)', 'LOT 완료예정 11/5', '완료 10/20', '일정 없음')
export const describeStepCurrent = (info) => {
  if (info?.done && DONE_BY_TEXT[info.by]) return DONE_BY_TEXT[info.by];
  if (!info?.current) return info?.done ? '완료' : '일정 없음';
  const d = shortDate(info.current);
  if (info.done) return `완료 ${d}`;
  if (info.key === 'yarn') return info.by === 'dyeing' ? `원사염색 예상 종료 ${d}` : `입고 예정 ${d}`;
  if (info.key === 'dyeing') return `LOT 완료예정 ${d}`;
  if (info.key === 'visual_inspection') return `외관검사 예상 종료 ${d}`;
  return `예상 종료 ${d}${info.estimated ? ' (생산량 계산)' : ''}`;
};

// 가납기 기준일 — 저장한 기준일, 없으면 오더 등록일 (새 줄이면 오늘)
export const getProvisionalBase = (order) => {
  const saved = str(order?.provisionalPlan?.base);
  if (saved) return saved;
  const created = order?.createdAt ? new Date(order.createdAt) : null;
  return created && !Number.isNaN(created.getTime()) ? toYmd(created) : todayYmd();
};

/**
 * 가납기 일수 → 날짜 이어서 계산 (대표님 요청 2026-10-11 '각 단계별로 일 수를 쓰면 자동으로 날짜')
 *  가납기 = 앞 공정 가납기(첫 공정은 기준일) + 일수
 *  일수가 없는 공정은 날짜를 그대로 두고, 그 날짜가 다음 공정의 기준 / 날짜도 일수도 없는 공정은 건너뜀
 *  rows: { [key]: { days: number|null, date } } → 같은 모양 (일수가 있는 공정만 날짜가 바뀜)
 */
export const chainProvisionalDates = (base, rows) => {
  let anchor = str(base);
  const out = {};
  PROVISIONAL_DUE_KEYS.forEach(k => {
    const r = rows?.[k] || { days: null, date: '' };
    const days = numOrNull(r.days);
    const date = days !== null && days >= 0 && anchor ? addDaysYmd(anchor, Math.round(days)) : str(r.date);
    out[k] = { ...r, date };
    if (date) anchor = date;
  });
  return out;
};

// 그 공정 가납기의 기준 날짜 (앞 공정 중 가장 가까운 가납기, 없으면 기준일) — 날짜를 직접 고쳤을 때 일수 다시 세기용
export const provisionalAnchorOf = (base, rows, key) => {
  let anchor = str(base);
  for (const k of PROVISIONAL_DUE_KEYS) {
    if (k === key) return anchor;
    if (rows?.[k]?.date) anchor = rows[k].date;
  }
  return anchor;
};

// 간트 가납기 깃발 — 가납기가 있는 공정만 [{ key, label, short, date, info }]
export const getProvisionalDueMarks = (order, today = todayYmd()) => PROVISIONAL_DUE_STEPS
  .map(s => ({ key: s.key, label: s.label, short: s.short, info: getProvisionalDueInfo(order, s.key, today) }))
  .filter(m => m.info.due)
  .map(m => ({ ...m, date: m.info.due }));

// ============================================================
// 4. 간트용 타임라인 막대
// ------------------------------------------------------------
//  theme 은 PROCESS_THEME 키. start/end 는 'YYYY-MM-DD' (한쪽만 있으면 하루짜리 막대)
//  { orderBars: [...], colorRows: [{ color, bars: [...] }] }
// ============================================================
const span = (a, b) => {
  const s = a || b;
  const e = b || a;
  if (!s) return null;
  return s <= e ? { start: s, end: e } : { start: e, end: s };
};

// 생지 출고 → 하루짜리 막대 ('생지 부분출고 300kg' · '생지 전체출고', 체크 전이면 '예정')
//  scope: 'color'(선염 — 컬러 줄) | 'order'(후염 — 오더 줄)
const greigeBars = (list, scope) => (list || []).filter(g => g.date).map(g => ({
  id: `greige_${g.id}`, kind: 'greige', greigeId: g.id, scope, theme: 'greige',
  label: `생지 ${g.kind === 'partial' ? '부분' : '전체'}출고${g.kg ? ` ${fmtKg(g.kg)}kg` : ''}${g.done ? '' : ' 예정'}`,
  status: g.done ? 'done' : 'pending',
  start: g.date, end: g.date,
}));

// 공정 한 칸 → 막대 (예상 시작 ~ 예상 종료, 편직은 생산량 계산 종료) — 없으면 null
const stepBar = (order, meta, extra = {}) => {
  const step = order?.steps?.[meta.key];
  if (!step) return null;
  const range = span(step.startDate, getStepEnd(order, meta.key));
  if (!range) return null;
  // 최초 예상 종료일 (예상 종료일을 바꾼 적이 있을 때) — 간트에 회색 점선 테두리로 같이 그림
  const firstEnd = step.endHistory?.[0]?.date || '';
  return {
    id: `step_${meta.key}`,
    kind: 'step',
    stepKey: meta.key,
    theme: PROCESS_THEME[meta.key] ? meta.key : 'custom',
    label: `${meta.label}${step.vendor ? ` ${step.vendor}` : ''}`,
    status: normalizeStatus(step.status),
    estimated: meta.key === 'knitting' && !step.endDate,
    baseEnd: firstEnd && firstEnd !== range.end ? firstEnd : '',
    ...range,
    ...extra,
  };
};

// 외관검사 차수 상태 → 막대 상태 (끝 = done, 불량·재가공 = issue, 검사중 = in_progress, 투입 전 = pending)
const roundBarStatus = (status) => {
  const meta = findStatusMeta(INSPECTION_STATUSES, status);
  if (!meta || meta.phase === 'pending') return 'pending';
  if (meta.phase === 'done') return 'done';
  if (meta.phase === 'issue' || meta.phase === 'rework') return 'issue';
  return 'in_progress';
};

// LOT 외관검사 → 차수마다 막대 (+ 재가공 → 다음 차수 사이 '재가공' 막대)
//  차수 막대: 예상 시작일(없으면 검사 시작한 날) ~ 끝난 날(없으면 예상 종료일 · 마지막 기록일)
//  아직 투입 전이면 점선 (계획만)
const lotInspectionBars = (lot, today) => {
  const bars = [];
  const rounds = getLotRounds(lot);
  rounds.forEach((r, i) => {
    const status = getRoundStatus(r);
    const meta = findStatusMeta(INSPECTION_STATUSES, status);
    const started = isActiveStatus(status) || (r.events || []).some(e => isActiveStatus(e.status));
    const startedAt = getRoundStartedDate(r);
    const doneDate = isRoundDone(r) ? getRoundDoneDate(r) : '';
    const lastDate = (r.events || []).map(e => e.date).filter(Boolean).pop() || '';
    const range = span(r.startDate || startedAt, doneDate || r.endDate || lastDate);
    const no = i + 1;
    if (range) {
      bars.push({
        id: `insp_${lot.id}_${r.id}`, kind: 'inspection', lotId: lot.id, roundId: r.id, theme: 'inspection',
        label: `LOT${lot.no} 검사${rounds.length > 1 || no > 1 ? ` ${no}차` : ''} ${meta && meta.phase !== 'pending' ? meta.label : '예정'}`,
        status: roundBarStatus(status),
        dashed: !started,
        ...range,
      });
    }
    // 재가공: 재가공을 고른 날 ~ 다음 차수 시작 (다음 차수가 아직이면 오늘까지)
    const redye = (r.events || []).filter(e => e.status === 'redye' && e.date).pop();
    if (redye) {
      const next = rounds[i + 1];
      const nextStart = next ? (getRoundStartedDate(next) || next.startDate) : '';
      const end = nextStart || (redye.date <= today ? today : redye.date);
      const redyeRange = span(redye.date, end);
      if (redyeRange) {
        bars.push({
          id: `redye_${lot.id}_${r.id}`, kind: 'redye', lotId: lot.id, roundId: r.id, theme: 'redye',
          label: `LOT${lot.no} 재가공${nextStart ? '' : ' (진행)'}`,
          status: nextStart ? 'done' : 'in_progress',
          dashed: true,
          ...redyeRange,
        });
      }
    }
  });
  return bars;
};

// 원사 사종 줄 → 막대 (오더 줄 — 대표님 요청 2026-10-14 v11). 재고 사용 · 편직 재고 사용(생지 재고)이면 막대 없음, 중지한 사종도 없음
//  입고완료: 발주완료한 날(없으면 입고한 날) ~ 입고한 날
//  발주완료: 발주완료한 날 ~ 입고 예정일 (없으면 오늘까지 — '입고 전'). 입고 예정일이 지났으면 '입고 지연'(빨간 테두리)
//  발주대기: 입고 예정일만 있으면 그 날 하루 점선 (계획)
const yarnOrderBars = (order, today) => {
  if (isYarnFromStock(order)) return [];
  return (order?.yarnOrders || []).flatMap(y => {
    const { status, late } = getYarnRowInfo(order, y, today);
    const name = y.name || '원사';
    const base = { id: `yarn_${y.id}`, kind: 'yarn', yarnId: y.id, theme: 'yarn' };
    if (status === 'arrived') {
      const arrived = yarnEventDate(y, 'arrived') || getYarnOrderStatusDate(y);
      const range = span(yarnEventDate(y, 'ordered') || arrived, arrived);
      return range ? [{ ...base, label: `${name} 입고`, status: 'done', ...range }] : [];
    }
    if (status === 'ordered') {
      const ordered = yarnEventDate(y, 'ordered');
      const end = y.expectedDate || (ordered && ordered <= today ? today : ordered);
      const range = span(ordered || y.expectedDate, end);
      const tail = late ? ' (입고 지연)' : y.expectedDate ? '' : ' (입고 전)';
      return range ? [{ ...base, label: `${name} 발주완료${tail}`, status: late ? 'issue' : 'in_progress', ...range }] : [];
    }
    if (status === 'waiting' && y.expectedDate) {
      return [{
        ...base, label: `${name} 입고 예정 (발주대기${late ? ' · 지남' : ''})`, status: late ? 'issue' : 'pending', dashed: true,
        start: y.expectedDate, end: y.expectedDate,
      }];
    }
    return [];
  });
};

export const getOrderTimeline = (order, stepDefs = DEFAULT_STEP_DEFS) => {
  const orderBars = [];
  // 편직 [재고 사용](생지 재고)이면 원사 · 원사염색 · 사가공 · 편직 막대 없음 / 컨펌 · 외관검사 '안 함'이면 그 막대 없음 (2026-10-19)
  const skipConfirm = isConfirmSkipped(order);
  const skipInspection = isInspectionSkipped(order);
  // 원사 (사종마다) + 원사염색 (원사 칸 · 원사 창에서 관리 — 오더 공통, 2026-10-14 v11)
  orderBars.push(...yarnOrderBars(order, todayYmd()));
  const yarnDyeBar = isStepSkippedByStock(order, YARN_DYEING_KEY) ? null : stepBar(order, getStepMeta(YARN_DYEING_KEY));
  if (yarnDyeBar) orderBars.push(yarnDyeBar);
  // 공정 막대 (사가공 · 편직 · 선가공 · 후가공 · 추가 공정 — 오더 공통). 안 하는 공정(생지 재고 · [안 함])은 없음
  stepDefs.forEach(meta => {
    if (isStepSkipped(order, meta.key, stepDefs)) return;
    const bar = stepBar(order, meta);
    if (bar) orderBars.push(bar);
  });
  // 후염: 생지 출고는 오더 줄 (오더에 한 번)
  const piece = isPieceDyed(order);
  if (piece) orderBars.push(...greigeBars(order?.greigeOuts, 'order'));

  const today = todayYmd();
  const colorRows = (order?.colors || []).map(color => {
    const bars = [];
    // 생지 출고 — 선염·안 고른 오더는 컬러마다
    if (!piece) bars.push(...greigeBars(color.greigeOuts, 'color'));
    (color.lots || []).forEach(lot => {
      const range = span(lot.startDate, lot.endDate);
      if (range) {
        bars.push({
          id: `lot_${lot.id}`, kind: 'lot', lotId: lot.id, theme: 'dyeing',
          label: `LOT${lot.no}${lot.dyeKg ? ` ${fmtKg(lot.dyeKg)}kg` : ''}`,
          status: normalizeStatus(lot.status),
          ...range,
        });
      }
      // 외관검사 (LOT별 차수) — '안 함'이면 없음
      if (!skipInspection) bars.push(...lotInspectionBars(lot, today));
    });
    // 브랜드 컨펌 · 시험성적서 — 차수마다 막대 (시작 ~ 결과, 결과 전이면 오늘까지)
    //  idPrefix: 막대 id 앞 글자 (KC = 'test' 예전 그대로 · GB = 'testgb' — kind 는 둘 다 'test')
    const trackBars = (track, kind, theme, name, idPrefix = kind) => {
      const list = TRACK_STATUSES[track];
      getTrackRounds(color[track]?.events, track).forEach(r => {
        const open = !r.result;
        const end = open && r.start && r.start <= today ? today : r.end;
        const range = span(r.start, end);
        if (!range) return;
        const result = findStatusMeta(list, r.result);
        const startMeta = findStatusMeta(list, r.startStatus);
        bars.push({
          id: `${idPrefix}_${color.id}_${r.no}`, kind, theme, round: r.no, track,
          label: `${name} ${r.no > 1 ? `${r.no}차 ` : ''}${result ? result.label : (startMeta?.label || '진행')}${open ? ' (결과 전)' : ''}`,
          status: result ? (result.phase === 'done' ? 'done' : result.phase === 'issue' ? 'issue' : 'in_progress') : 'in_progress',
          open,
          ...range,
        });
      });
    };
    // 컨펌 · 성적서 '안 함'이면 브랜드 · 성적서 막대 없음 / 시험성적서는 KC · GB 줄마다 (그 줄 '안 함'이면 없음 — 2026-12-20 v15)
    if (!skipConfirm) trackBars('brandConfirm', 'confirm', 'confirm', '브랜드');
    getTestLines(order, color).filter(l => l.active).forEach(l => {
      // KC 막대 id 는 예전 그대로 (test_컬러_차수) — 간트에서 고른 막대가 그대로 이어지게
      const idPrefix = l.key === 'testReport' ? 'test' : `test${l.code.toLowerCase()}`;
      trackBars(l.key, 'test', 'test', l.code, idPrefix);
      // 발행 예상일 (아직 합격 전이면 점선 하루짜리)
      if (l.expectedDate && !l.passed) {
        bars.push({
          id: `${idPrefix}due_${color.id}`, kind: 'test', track: l.key, theme: 'test', dashed: true,
          label: `${l.code} 발행예정`, status: 'pending',
          start: l.expectedDate, end: l.expectedDate,
        });
      }
    });
    // 출고 — 줄마다 하루짜리 막대 ('출고 4,349yd' · '부분 출고 예정 765yd' — 체크 전이면 예정, 2026-12-20 v16)
    (color.shipOuts || []).filter(g => g.date).forEach(g => {
      bars.push({
        id: `ship_${g.id}`, kind: 'ship', shipId: g.id, theme: 'ship',
        label: `${g.kind === 'partial' ? '부분 ' : ''}출고${g.done ? '' : ' 예정'}${g.yd ? ` ${fmtKg(g.yd)}yd` : ''}`,
        status: g.done ? 'done' : 'pending',
        dashed: !g.done,
        start: g.date, end: g.date,
      });
    });
    return { color, bars };
  });

  return { orderBars, colorRows };
};

// ============================================================
// 5. 변경 함수 (불변: 새 오더 객체 반환)
// ============================================================

// 오더 단일 필드
export const applyOrderField = (order, field, value) => {
  const next = { ...order, [field]: value };
  if (field === 'orderNumber') {
    next.orderNumber = str(value).trim().toUpperCase();
  }
  if (field === 'articleNo') {
    next.articleNo = str(value).trim();
    // 연결된 원단 품번과 달라지면 연결 해제
    if (order.linkedFabricId && !sameName(next.articleNo, order.linkedFabricArticle)) {
      next.linkedFabricId = null;
      next.linkedFabricArticle = '';
    }
    // 다른 article 로 바꾸면 예전 원단에서 가져온 gsm · 전폭도 지움 (예상 YD 가 예전 원단 스펙으로 계산되지 않게)
    //  LOT 창에서 직접 넣은 스펙(specManual)은 그대로
    if (!sameName(next.articleNo, order.articleNo) && !order.specManual) {
      next.gsm = null;
      next.widthFull = null;
    }
  }
  if (field === 'lossRate') {
    const n = numOrNull(value);
    next.lossRate = n === null ? DEFAULT_LOSS_RATE : Math.max(0, n);
  }
  // 오더상태를 손으로 바꾸면 'Drop으로 닫힘' · '마무리 체크 / 출고 끝으로 자동 완료' 표시는 지움 (그 뒤엔 체크를 풀어도 상태 그대로)
  if (field === 'status' && value !== order.status) {
    next.dropInfo = null;
    next.closingAuto = null;
    next.shipCompleteAuto = null;
  }
  if (field === 'dyeMethod') return applyDyeMethod(order, value);
  return next;
};

// 원단 스펙 직접 넣기 (LOT 창 — 원단 보관함·설계서에 스펙이 없을 때 예상 YD 환산용) { gsm?, widthFull? }
//  specManual: 직접 넣은 스펙 표시 — article# 를 다른 원단으로 바꿔도 지우지 않음 (원단에서 온 값은 article# 가 바뀌면 지움)
export const applyOrderSpec = (order, spec) => {
  const next = { ...order };
  if (spec && 'gsm' in spec) next.gsm = positiveOrNull(spec.gsm);
  if (spec && 'widthFull' in spec) next.widthFull = positiveOrNull(spec.widthFull);
  next.specManual = positiveOrNull(next.gsm) !== null || positiveOrNull(next.widthFull) !== null;
  return next;
};

/**
 * 컬러별 생지 출고 기록 → 오더 출고 목록 (후염으로 바꿀 때 — 같은 날짜·종류끼리 하나로)
 *  · 체크는 모두 체크된 경우만, kg 은 더함, 메모는 '컬러 메모'로 이어 붙임. 날짜 순서
 *  · '전체'는 오더 전체 생지가 다 나간 것 → 입력이 있는 컬러가 모두 그날 '전체'일 때만 '전체',
 *    몇 컬러만이면 '부분' + 메모 'BLACK·WHITE 전체' (출고 기록이 없는 컬러가 있으면 '전체' 없음)
 *  · 컬러마다 전체 출고가 다 끝나 있었으면 마지막 '전체' 줄은 '전체' (오더 생지 출고 끝)
 */
const mergeColorGreigeOuts = (colors = []) => {
  // 입력이 있는 컬러 모두 기준 — 출고 기록이 없는 컬러가 있으면 오더 전체 '전체 출고'가 아님 (그 컬러 생지는 아직)
  const targets = colors.filter(colorHasWork);
  const groups = new Map();
  targets.forEach(c => (c.greigeOuts || []).forEach(g => {
    const key = `${g.date}|${g.kind}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ g, color: c });
  }));
  const rows = [...groups.values()]
    .map(list => {
      const first = list[0].g;
      const colorIds = new Set(list.map(x => x.color.id));
      const coversAll = colorIds.size === targets.length;
      const names = [...new Set(list.map(x => x.color.name).filter(Boolean))].join('·');
      const memos = list.filter(x => x.g.memo).map(x => `${x.color.name ? `${x.color.name} ` : ''}${x.g.memo}`);
      const kind = first.kind === 'full' && coversAll ? 'full' : 'partial';
      const fromFull = first.kind === 'full' && kind === 'partial';
      return {
        ...createGreigeOut(kind, first.date),
        done: list.every(x => x.g.done),
        memo: [fromFull && names ? `${names} 전체` : '', ...memos].filter(Boolean).join(' / '),
        kg: sumPositive(list.map(x => x.g), 'kg'),
        fromFull,
      };
    })
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const allColorsFull = targets.length > 0 && targets.every(c => getGreigeState(c).fullDone);
  if (allColorsFull && !rows.some(r => r.kind === 'full' && r.done)) {
    const last = [...rows].reverse().find(r => r.fromFull && r.done);
    if (last) last.kind = 'full';
  }
  return rows.map(({ fromFull: _f, ...r }) => r);
};

/**
 * 염색 방식 (선염 / 후염) 바꾸기 — 대표님 요청 2026-10-14
 *  후염으로 바꿀 때 오더 출고 목록이 비어 있으면 컬러별 기록을 같은 날짜끼리 합쳐서 가져옴
 *  (컬러 기록은 지우지 않음 → 선염으로 되돌리면 다시 보임)
 */
export const applyDyeMethod = (order, method) => {
  const m = normalizeDyeMethod(method);
  if (m === (order.dyeMethod || '')) return order;
  const next = { ...order, dyeMethod: m };
  if (m === 'piece' && !(order.greigeOuts || []).length) {
    const merged = mergeColorGreigeOuts(order.colors);
    if (merged.length) next.greigeOuts = merged;
  }
  return next;
};

// 후염 오더 생지 출고 기록 바꾸기 (오더 전체 — base 를 주면 열 때 목록과 3방향 합침)
export const applyOrderGreigeOuts = (order, entries, base = undefined) => {
  const list = Array.isArray(base) ? mergeById(base, entries || [], order.greigeOuts || []) : (entries || []);
  return { ...order, greigeOuts: cleanGreigeList(list, `${order.id}_o`) };
};

// ---------- 오더 마무리 체크 (원사재고정리 · EZTEX 재고정리 · EZTEX 종결 — 대표님 요청 2026-10-14) ----------

// 마무리 상태 { items, done(체크 수), total, complete(모두 체크), missing: [{ key, label }] }
export const getClosingState = (order) => {
  const items = normalizeClosing(order?.closing);
  const missing = CLOSING_ITEMS.filter(i => !items[i.key].done);
  return { items, done: CLOSING_ITEMS.length - missing.length, total: CLOSING_ITEMS.length, complete: missing.length === 0, missing };
};

// 컬러 출고가 모두 끝났는지 (입력이 있는 컬러만 — 하나도 없으면 false)
export const isShippingDone = (order) => {
  const colors = (order?.colors || []).filter(colorHasWork);
  return colors.length > 0 && colors.every(c => c.shipDone);
};
// 아직 출고가 안 끝난 컬러 (입력이 있는 컬러만 — 마무리 안내 공용)
export const getUnshippedColors = (order) => (order?.colors || []).filter(c => colorHasWork(c) && !c.shipDone);

// '마무리 대기' — 출고는 다 끝났는데 마무리 체크가 남은, 아직 완료 전(진행중 · 보류) 오더
//  2026-11-09 부터는 출고가 끝나면 자동 '완료'라 거의 없음 — 규칙이 생기기 전에 출고가 끝난 오더 ·
//  자동 완료 뒤 손으로 진행중으로 되돌린 오더 · 아이템을 안 고른 재샘플만 (생산 현황 [완료로 넘기기])
export const isClosingPending = (order) => !!order && order.status !== 'completed'
  && isShippingDone(order) && !getClosingState(order).complete;

// 출고 끝으로 '완료' (+ 자동 완료 표시 — 출고가 다시 남으면 그 전 상태로). 생산 현황 [완료로 넘기기]도 이것
export const completeByShipping = (order) => ({
  ...order, status: 'completed', dropInfo: null, shipCompleteAuto: makeAutoDone(order.status),
});

/**
 * 출고 끝 → 자동 '완료' (대표님 요청 2026-11-09 '마무리가 안 됐더라도 일단 완료로 — 마무리는 [마무리 안 됨]에서')
 *  prev → next 로 고칠 때 (useOrder.updateOrder — 출고 칸 · 외관검사 '출고완료' 자동 체크 · 상세창 어디서 고쳐도)
 *  · 입력한 컬러의 출고가 막 다 끝났으면 '완료' + shipCompleteAuto { prevStatus, at } (진행중 · 보류 모두)
 *    완료할 수 없는 오더(재샘플인데 아이템을 안 고름)는 그대로 → 'held' (아이템을 고르는 순간 completeHeldResample)
 *  · 출고로 자동 완료된 오더에서 출고가 다시 남으면(출고 체크 해제 · 새 컬러) 그 전 상태로 → 'reopened'
 *    (마무리 3개가 다 됐으면 완료 그대로 · Drop 으로 닫힌 샘플은 그대로 — 다시 열려면 설계서 복원)
 *  · 같은 저장에서 오더상태를 손으로 바꿨으면 건드리지 않음
 *  반환: { order, change: 'completed' | 'reopened' | 'held' | '' }
 */
export const applyShipComplete = (prev, next) => {
  if (!prev || !next || prev.status !== next.status) return { order: next, change: '' };
  const wasDone = isShippingDone(prev);
  const nowDone = isShippingDone(next);
  if (!wasDone && nowDone && next.status !== 'completed') {
    if (getCompleteCheck(next).block) return { order: next, change: 'held' };
    return { order: completeByShipping(next), change: 'completed' };
  }
  if (wasDone && !nowDone && next.status === 'completed' && next.shipCompleteAuto && !next.dropInfo
    && !getClosingState(next).complete) {
    return { order: { ...next, status: autoPrevStatus(next.shipCompleteAuto.prevStatus), shipCompleteAuto: null }, change: 'reopened' };
  }
  return { order: next, change: '' };
};

// 오더를 '완료'로 바꾼 날 ('YYYY-MM-DD', 모르면 '') — 변경 이력의 가장 최근 '오더상태 …→완료' 줄
//  손으로 완료 · 출고 끝 / 마무리 자동 완료 · [완료로 넘기기] · 설계서 아이템화 · Drop 모두 이 글자로 남음 (예전 [체크 없이 완료]도)
//  이력 시각(ts)은 세계 표준시(ISO) 글자라 한국 날짜로 바꿔서 — 오전 9시 전에 완료한 오더가 하루 앞 날짜로 잡히지 않게 (2026-10-19 검토)
const COMPLETED_LOG = /오더상태 \S+→완료/;
export const getCompletedAt = (order) => {
  if (order?.status !== 'completed') return '';
  const hit = (order.changeLog || []).find(e => COMPLETED_LOG.test(str(e?.summary)));
  const at = hit?.ts ? new Date(hit.ts) : null;
  return at && !Number.isNaN(at.getTime()) ? toYmd(at) : '';
};

/**
 * '마무리 안 됨' — 출고가 다 끝났거나 '완료'된 오더 중 마무리 3개(원사재고정리 · EZTEX 재고정리 · EZTEX 종결)가 남은 것
 *  (대표님 요청 2026-10-19 — 모아서 나중에 처리. 생산 현황 [마무리 안 됨] 버튼 · 나중에 대시보드 공용)
 *  · 진행 중 · 보류: 입력 있는 컬러가 모두 출고 끝 (= '마무리 대기')
 *  · 완료: 마무리 체크가 생긴 날(CLOSING_SINCE) 뒤에 완료한 오더만 — 예전에 완료한 오더는 뺌
 *    (출고 끝 자동 완료 · 손으로 완료 · 아이템화 · Drop 샘플 포함 — EZ-TEX 번호가 있어 종결이 필요할 수 있어서)
 */
export const isClosingOutstanding = (order) => {
  if (!order) return false;
  if (order.status !== 'completed') return isClosingPending(order);
  if (getClosingState(order).complete) return false;
  const at = getCompletedAt(order);
  return !!at && at >= CLOSING_SINCE;
};

/**
 * 마무리 체크 바꾸기 — patchByKey: { yarnStock: { done?, date?, memo? }, … } (주는 칸만)
 *  · 체크하면 날짜가 비었을 때 오늘, 체크를 풀면 날짜도 비움
 *  · 3개가 모두 체크되는 순간 오더 '완료' (대표님 결정 ③) + closingAuto { prevStatus, at }
 *  · 자동으로 완료된 오더에서 체크를 풀면 다시 그 전 상태로 (대표님: '잘못 눌렀으니 체크해제하면 다시 완료가 풀림')
 *    손으로 '완료'한 오더는 체크를 풀어도 그대로
 *    출고가 다 끝난 오더는 체크를 풀어도 완료 그대로 (2026-11-09 — 출고 끝 = 완료) — 자동 완료 표시만 출고 쪽으로 넘김
 */
export const applyClosing = (order, patchByKey) => {
  const cur = normalizeClosing(order.closing);
  const next = { ...cur };
  Object.entries(patchByKey || {}).forEach(([k, p]) => {
    if (!CLOSING_KEYS.includes(k) || !p || typeof p !== 'object') return;
    const item = { ...cur[k], ...p };
    if ('done' in p) {
      item.done = !!p.done;
      if (item.done && !item.date) item.date = todayYmd();
      if (!item.done && !('date' in p)) item.date = '';
    }
    next[k] = { done: !!item.done, date: str(item.date), memo: str(item.memo).trim() };
  });
  const out = { ...order, closing: next };
  const wasAll = CLOSING_KEYS.every(k => cur[k].done);
  const nowAll = CLOSING_KEYS.every(k => next[k].done);
  if (!wasAll && nowAll && order.status !== 'completed') {
    out.status = 'completed';
    out.dropInfo = null;
    out.closingAuto = makeAutoDone(order.status);
  } else if (wasAll && !nowAll && order.status === 'completed' && order.closingAuto && !order.dropInfo) {
    // (설계서 Drop 으로 닫힌 샘플은 체크를 풀어도 그대로 — 다시 열려면 설계서 복원)
    out.closingAuto = null;
    if (isShippingDone(order)) {
      // 출고가 다 끝났으면 완료 그대로 — 나중에 출고가 다시 남으면 그 전 상태로 돌아가게 표시를 넘김
      out.shipCompleteAuto = order.shipCompleteAuto || { ...order.closingAuto };
    } else {
      out.status = autoPrevStatus(order.closingAuto.prevStatus);
    }
  }
  return out;
};

// ---------- 원사 (사종 줄 · 재고 사용 — 대표님 요청 2026-10-14 v11) ----------

/**
 * 원사 칸 바꾸기 — patch: { yarnStock?, yarnOrders?, yarnOrdersBase? } (주는 칸만)
 *  yarnOrdersBase(원사 창을 열 때 목록)를 주면 지금 저장된 목록과 3방향 합침 (mergeById)
 *   → 창을 열어 둔 사이 현황표 칸·다른 PC에서 바꾼 사종 줄이 지워지지 않게.
 *     내가 고친 줄이라도 상태 기록은 또 한 번 합침 (그 사이 칸 드롭다운으로 고른 상태가 남게)
 */
export const applyYarn = (order, patch) => {
  const next = { ...order };
  if (patch && 'yarnStock' in patch) next.yarnStock = !!patch.yarnStock;
  if (patch && Array.isArray(patch.yarnOrders)) {
    const theirs = order.yarnOrders || [];
    let list = patch.yarnOrders;
    if (Array.isArray(patch.yarnOrdersBase)) {
      const base = patch.yarnOrdersBase;
      const baseMap = new Map(base.map(y => [y.id, y]));
      const theirMap = new Map(theirs.map(y => [y.id, y]));
      list = mergeById(base, patch.yarnOrders, theirs).map(y => {
        const b = baseMap.get(y.id);
        const t = theirMap.get(y.id);
        if (!b || !t || y === t) return y;
        return { ...y, events: mergeById(b.events || [], y.events || [], t.events || []) };
      });
    }
    next.yarnOrders = normalizeYarnOrders(list, `${order.id}_${Date.now().toString(36)}`);
  }
  return next;
};

// 사종 상태 드롭다운 (현황표 칸 · 상세창 — 그날 날짜로 기록 한 줄, 지금 상태와 같으면 그대로)
export const addYarnOrderEvent = (order, yarnId, status, date = todayYmd()) => {
  if (!findStatusMeta(YARN_ORDER_STATUSES, status)) return order;
  const list = order.yarnOrders || [];
  const y = list.find(x => x.id === yarnId);
  if (!y || getYarnOrderStatus(y) === status) return order;
  return {
    ...order,
    yarnOrders: list.map(x => (x.id === yarnId ? { ...x, events: [...(x.events || []), createStatusEvent(status, date)] } : x)),
  };
};

// 원단 보관함에서 품번 선택 → article#·detail·gsm·폭 채움
//  gsm · 전폭은 원단 값으로 (원단에 없는 값만 오더 값 그대로). 원단 값을 다 받았으면 '직접 넣은 스펙' 표시는 지움
export const applyFabric = (order, fabric) => {
  if (!fabric) return order;
  const fGsm = positiveOrNull(fabric.gsm);
  const fWidth = positiveOrNull(fabric.widthFull);
  return {
    ...order,
    articleNo: str(fabric.article),
    linkedFabricId: fabric.id || null,
    linkedFabricArticle: str(fabric.article),
    detail: order.detail || str(fabric.itemName),
    gsm: fGsm ?? positiveOrNull(order.gsm),
    widthFull: fWidth ?? positiveOrNull(order.widthFull),
    specManual: fGsm !== null && fWidth !== null ? false : !!order.specManual,
  };
};

// 컬러 필드 patch
// ---------- pp sample · 수선감 · bulk swatch (대표님 결정 2026-12-20 엑셀 정리표 2차 ⑧) ----------
// pp YD 글자 — '7+3' (추가 sample 이 있으면) · '7' · '' (없음)
export const ppYdText = (pp) => {
  const yd = positiveOrNull(pp?.yd);
  const add = positiveOrNull(pp?.addYd);
  if (yd === null && add === null) return '';
  return add === null ? fmtKg(yd) : `${yd === null ? '0' : fmtKg(yd)}+${fmtKg(add)}`;
};
// pp · 수선감 · 스와치 중 입력이 있는지
export const hasPpSwatchData = (color) => !!(color && (
  ppYdText(color.ppSample) || color.ppSample?.sentDate || positiveOrNull(color.repairYd) !== null || color.bulkSwatch?.sentDate
));
/**
 * pp · 스와치 보낸 날을 같이 넣을 수 있는 컬러 — 이 컬러 말고 이름이 있는 컬러 (이름 없는 빈 줄은 빼요 — 2026-12-20 검토)
 *  입력 창 '다른 컬러 N개' 숫자와 실제로 넣는 컬러가 같은 목록
 */
export const sampleFillTargets = (order, colorId) => (order?.colors || [])
  .filter(c => c.id !== colorId && str(c.name).trim());

/**
 * pp · 수선감 · 스와치 바꾸기 — patch: { ppSample?: { yd?, addYd?, sentDate? }, repairYd?, bulkSwatch?: { sentDate? } } (주는 칸만)
 *  opts.fillEmptyDates: 보낸 날을 날짜가 빈 다른 컬러에도 (pp · 스와치 따로 — 이미 날짜가 있는 컬러는 그대로)
 */
export const applyColorSamples = (order, colorId, patch, { fillEmptyDates = false } = {}) => {
  const ppDate = patch?.ppSample && 'sentDate' in patch.ppSample ? str(patch.ppSample.sentDate) : '';
  const swDate = patch?.bulkSwatch && 'sentDate' in patch.bulkSwatch ? str(patch.bulkSwatch.sentDate) : '';
  const fillIds = new Set(fillEmptyDates ? sampleFillTargets(order, colorId).map(c => c.id) : []);
  return {
    ...order,
    colors: (order.colors || []).map(c => {
      if (c.id === colorId) {
        const next = { ...c };
        if (patch?.ppSample) next.ppSample = normalizePpSample({ ...(c.ppSample || {}), ...patch.ppSample });
        if (patch && 'repairYd' in patch) next.repairYd = positiveOrNull(patch.repairYd);
        if (patch?.bulkSwatch) next.bulkSwatch = normalizeBulkSwatch({ ...(c.bulkSwatch || {}), ...patch.bulkSwatch });
        return next;
      }
      if (!fillIds.has(c.id)) return c;
      const next = { ...c };
      if (ppDate && !c.ppSample?.sentDate) next.ppSample = normalizePpSample({ ...(c.ppSample || {}), sentDate: ppDate });
      if (swDate && !c.bulkSwatch?.sentDate) next.bulkSwatch = normalizeBulkSwatch({ ...(c.bulkSwatch || {}), sentDate: swDate });
      return next;
    }),
  };
};

//  출고는 줄(shipOuts)로만 — applyShipOuts (2026-12-20 v16). shipDate · shipDone 은 줄에서 계산하는 값이라 여기서 안 받음
//  오더kg 를 손으로 고치면 '직접'(orderKgAuto = false) — 오더 YD · 재요척은 applyColorQty
//  메모를 고치면 그날 날짜를 같이 (notesDate — 마지막으로 고친 날만 남김, 지우면 빈칸. 대표님 요청 2026-12-29 ⑤)
export const applyColorPatch = (order, colorId, patch) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const { shipDate: _shipDate, shipDone: _shipDone, shipAuto: _shipAuto, ...rest } = patch || {};
    const next = { ...c, ...rest };
    if ('name' in rest) next.name = str(rest.name).trim().toUpperCase();
    if ('orderKg' in rest && !('orderKgAuto' in rest)) next.orderKgAuto = false;
    if ('notes' in rest) {
      next.notes = str(rest.notes).trim();
      if (!next.notes) next.notesDate = '';
      else if (next.notes !== str(c.notes).trim()) next.notesDate = todayYmd();
    }
    return next;
  }),
});

/**
 * 오더 YD · 재요척 · 오더kg 자동 (대표님 결정 2026-12-20 엑셀 정리표 3차 ② ③)
 *  patch: { orderYd?, requiredYd?, recalcKg?(true = 오더kg 를 지금 YD 로 다시 계산 — ↺) }, spec: resolveYieldSpec 결과
 *  · 오더 YD 를 바꾸면 — 오더kg 이 비었거나 자동이면 YD × 1야드 무게로 (스펙이 없으면 kg 은 그대로)
 *    YD 를 지우면 자동 kg 도 지움 (직접 넣은 kg 은 그대로)
 *  · recalcKg — 직접 넣은 kg 도 YD 계산으로 되돌림 (자동으로 표시)
 */
export const applyColorQty = (order, colorId, patch = {}, spec = null) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const next = { ...c };
    if ('requiredYd' in patch) next.requiredYd = positiveOrNull(patch.requiredYd);
    // kg 가 YD 를 따라가는 때: 비었음 · 자동 · 지금 YD 로 계산한 값과 같음(예전 오더 — YD → kg 로 바꿔 저장해 둔 값)
    const kgFollows = next.orderKgAuto || numOrNull(next.orderKg) === null
      || (positiveOrNull(c.orderYd) !== null && !getOrderKgInfo(c, spec).differs);
    if ('orderYd' in patch) {
      next.orderYd = positiveOrNull(patch.orderYd);
      if (kgFollows) {
        const kg = kgFromYd(next.orderYd, spec);
        if (kg !== null) {
          next.orderKg = kg;
          next.orderKgAuto = true;
        } else if (next.orderYd === null && next.orderKgAuto) {
          next.orderKg = null;
          next.orderKgAuto = false;
        } else if (next.orderKgAuto) {
          // 스펙이 없어 새 YD 로 계산할 수 없음 — 남은 kg 는 예전 YD 값이라 '자동'(파랑)이 아니라 '직접'으로 (2026-12-20 검토)
          next.orderKgAuto = false;
        }
      }
    }
    if (patch.recalcKg) {
      const kg = kgFromYd(next.orderYd, spec);
      if (kg !== null) {
        next.orderKg = kg;
        next.orderKgAuto = true;
      }
    }
    return next;
  }),
});

// 컬러 줄 추가 (afterColorId 뒤에, 없으면 맨 끝)
export const addColorRow = (order, afterColorId = null) => {
  const list = [...(order.colors || [])];
  const idx = afterColorId ? list.findIndex(c => c.id === afterColorId) : -1;
  const newColor = createColor('');
  if (idx >= 0) list.splice(idx + 1, 0, newColor);
  else list.push(newColor);
  return { order: { ...order, colors: list }, colorId: newColor.id };
};

// 컬러 줄 삭제 (마지막 1줄은 지우지 않고 비움)
export const removeColorRow = (order, colorId) => {
  const list = (order.colors || []).filter(c => c.id !== colorId);
  if (list.length === 0) return { ...order, colors: [createColor('')] };
  return { ...order, colors: list };
};

// 진행을 세는 컬러 줄인지 — 이름 · 수량 · 공정 기록이 하나라도 있음 (메모는 빼요)
//  메모만 적힌 빈 줄이 '아직 출고 안 된 컬러'로 세어지면 자동 완료 · 줄 색 · 외관검사 가납기가 막혀서 (2026-12-30 검토 — 메모가 컬러마다로 바뀐 뒤)
export const colorHasWork = (color) => !!(color && (
  color.name || numOrNull(color.orderKg) !== null || numOrNull(color.workKg) !== null ||
  positiveOrNull(color.orderYd) !== null || positiveOrNull(color.requiredYd) !== null || (color.shipOuts || []).length ||
  (color.greigeOuts || []).length || color.greigeOutDate || (color.lots || []).length ||
  TEST_TRACK_KEYS.some(k => color[k]?.needed || (color[k]?.events || []).length) || (color.brandConfirm?.events || []).length ||
  hasPpSwatchData(color) || isInspectionUsed(color) || color.shipDate
));
// 컬러에 입력된 것이 있는지 (줄 삭제 확인용 — 메모도)
export const colorHasData = (color) => colorHasWork(color) || !!color?.notes;

// 공정 patch — 상태 '완료'로 바뀌면 완료일 오늘 자동, 완료가 풀리면 완료일 비움
//  예상 종료일이 바뀌면 예전 날짜를 endHistory 에 남김 (대표님 요청 2026-10-11 — '1차에 예상했던 종료일')
//   · patch 에 endHistory 가 있으면 그 목록 그대로 (입력 창에서 기록을 지웠거나 [비우기] — 부른 쪽이 계산)
//  machines(편직 기계) 가 바뀌면 dailyKg = 기계 합계
export const applyStepPatch = (order, key, patch) => {
  const prev = order.steps?.[key] || createStep(key);
  const next = { ...prev, ...patch };
  if ('status' in patch) {
    next.status = normalizeStatus(patch.status);
    if (next.status === 'done' && !next.doneDate) next.doneDate = todayYmd();
    if (next.status !== 'done' && !('doneDate' in patch)) next.doneDate = '';
  }
  if ('endHistory' in patch) {
    next.endHistory = normalizeEndHistory(patch.endHistory);
  } else if ('endDate' in patch) {
    const before = str(prev.endDate);
    if (before && before !== str(patch.endDate)) {
      next.endHistory = [...normalizeEndHistory(prev.endHistory), { date: before, at: todayYmd() }];
    }
  }
  if ('machines' in patch) {
    next.machines = cleanMachines(patch.machines, `${key}_${Date.now().toString(36)}`);
    next.dailyKg = sumMachinesKg(next.machines);
  } else if ('dailyKg' in patch) {
    next.dailyKg = numOrNull(patch.dailyKg);
  }
  return { ...order, steps: { ...(order.steps || createSteps()), [key]: next } };
};

/**
 * 목록 합치기 (id 기준 3방향) — 입력 창을 열어 둔 사이 다른 PC·현황표 칸에서 바뀐 줄을 지우지 않게
 *  base: 창을 열 때 목록 / mine: 창에서 고친 목록 / theirs: 지금 저장된 목록
 *  · 내가 안 고친 줄은 지금 저장된 값으로 (다른 곳에서 고쳤으면 그 값, 지웠으면 빠짐)
 *  · 내가 고치거나 새로 넣은 줄은 내 값, 내가 지운 줄은 빠짐
 *  · 다른 곳에서 새로 넣은 줄은 뒤에 붙임
 */
export const mergeById = (base = [], mine = [], theirs = []) => {
  const key = (x) => JSON.stringify(x);
  const baseMap = new Map(base.map(x => [x.id, x]));
  const theirMap = new Map(theirs.map(x => [x.id, x]));
  const mineIds = new Set(mine.map(x => x.id));
  const out = [];
  mine.forEach(x => {
    const b = baseMap.get(x.id);
    if (b && key(b) === key(x)) {
      if (theirMap.has(x.id)) out.push(theirMap.get(x.id)); // 안 고친 줄 → 지금 값 (다른 곳에서 지웠으면 빠짐)
      return;
    }
    out.push(x);
  });
  theirs.forEach(x => {
    if (!baseMap.has(x.id) && !mineIds.has(x.id)) out.push(x);
  });
  return out;
};

// 컬러 생지 출고 기록 바꾸기 (+ 마지막 출고일 · 전체 출고 끝 칸도 맞춤)
//  base: 입력 창을 열 때 목록 — 주면 지금 저장된 목록과 합침 (mergeById), 안 주면 통째로 교체
export const applyGreigeOuts = (order, colorId, entries, base = undefined) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const list = Array.isArray(base) ? mergeById(base, entries || [], c.greigeOuts || []) : (entries || []);
    return withGreigeSummary({ ...c, greigeOuts: normalizeGreigeOuts({ greigeOuts: list }, c.id) });
  }),
});

// 출고 줄 한 줄 비교 (자동 표시는 빼고 — 손으로 고쳤는지 볼 때)
const shipLineKey = (g) => [g.date || '', g.kind, g.memo || '', !!g.done, positiveOrNull(g.yd) ?? ''].join('|');

/**
 * 컬러 출고 줄 바꾸기 (+ 출고 칸 요약 shipDate · shipDone 도 맞춤 — 2026-12-20 v16)
 *  base: 입력 창을 열 때 목록 — 주면 지금 저장된 목록과 합침 (mergeById), 안 주면 통째로 교체
 *  손으로 고친 줄은 자동 표시(auto)를 지움 — 그 뒤엔 외관검사 상태가 되돌리지 않음 (예전 shipAuto 와 같은 규칙)
 */
export const applyShipOuts = (order, colorId, entries, base = undefined) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const curById = new Map((c.shipOuts || []).map(g => [g.id, g]));
    const list = (Array.isArray(base) ? mergeById(base, entries || [], c.shipOuts || []) : (entries || [])).map(g => {
      const cur = curById.get(g.id);
      const auto = cur?.auto && shipLineKey(cur) === shipLineKey(g) ? cur.auto : null;
      return { ...g, auto };
    });
    return withShipSummary({ ...c, shipOuts: cleanShipList(list, c.id) });
  }),
});

// 상태 기록 칸 patch 를 지금 값에 얹기 — patch 에 eventsBase(열 때 기록)가 있으면 기록은 합침 (mergeById)
const mergeTrackPatch = (cur, patch) => {
  const { eventsBase, ...rest } = patch || {};
  const next = { ...(cur || {}), ...rest };
  if ('events' in rest && Array.isArray(eventsBase)) next.events = mergeById(eventsBase, rest.events || [], cur?.events || []);
  return next;
};

// 컬러 상태 기록 칸 바꾸기 — patch: { testReport?(KC), testReportGb?(GB), brandConfirm? } (주는 칸만 — 안의 값은 합쳐서)
//  외관검사는 LOT 별 (applyLotInspections)
export const applyColorTracks = (order, colorId, patch) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const next = { ...c };
    TEST_TRACK_KEYS.forEach(k => {
      if (patch?.[k]) next[k] = normalizeTestReport(mergeTrackPatch(c[k], patch[k]), testIdBase(c.id, k));
    });
    if (patch?.brandConfirm) next.brandConfirm = normalizeBrandConfirm(mergeTrackPatch(c.brandConfirm, patch.brandConfirm), c, c.id);
    return next;
  }),
});

// 상태 드롭다운을 바꿈 → 그날 날짜로 기록 한 줄 (지금 상태와 같으면 그대로) — 시험성적서(KC · GB) · 브랜드 컨펌
export const addColorTrackEvent = (order, colorId, track, status, date = todayYmd()) => {
  if (!TEST_TRACK_KEYS.includes(track) && track !== 'brandConfirm') return order;
  const color = (order.colors || []).find(c => c.id === colorId);
  if (!color || !findStatusMeta(TRACK_STATUSES[track], status)) return order;
  if (getTrackStatus(color, track) === status) return order;
  const events = [...(color[track]?.events || []), createStatusEvent(status, date)];
  return applyColorTracks(order, colorId, { [track]: { ...(color[track] || {}), events } });
};

// LOT 들의 마지막 '출고완료' 기록 날짜 (자동 출고 체크 때 출고일로)
const lastShippedDate = (color) => maxYmd((color?.lots || []).map(l => {
  const ev = (getLotCurrentRound(l)?.events || []).filter(e => e.status === 'shipped' && e.date);
  return ev.length ? ev[ev.length - 1].date : '';
}));

/**
 * 외관검사 '출고완료' ↔ 컬러 출고 (LOT 기준 — 대표님 결정 2026-10-11 → LOT별 2026-10-14 → 출고 줄 2026-12-20 v16)
 *  · 그 컬러 LOT 가 모두 '출고완료'가 되면 출고 끝 — 아직 안 나간 '전체' 줄이 있으면 그 줄을 체크(날짜가 비었으면 마지막 출고완료 날),
 *    없으면 '전체' 줄을 새로 (YD 는 비어 있음 — 채우면 됨). 자동 표시 auto { added, prevDate }
 *  · 자동으로 체크한 줄은 '모두 출고완료'가 풀리면(다른 상태 · 기록 삭제 · 새 LOT) 되돌림 — 새로 만든 줄은 지우고, 있던 줄은 체크만 풀고 날짜 되돌림.
 *    손으로 고친 줄은 그대로 (applyShipOuts 가 auto 를 지움)
 */
const syncShipFromInspection = (prevColor, nextColor) => {
  const before = getColorInspection(prevColor).allShipped;
  const after = getColorInspection(nextColor).allShipped;
  const list = nextColor.shipOuts || [];
  if (after && !before && !getShipState(nextColor).fullDone) {
    const date = lastShippedDate(nextColor) || todayYmd();
    const idx = list.findIndex(g => !g.done && g.kind === 'full');
    const shipOuts = idx >= 0
      ? list.map((g, i) => (i === idx ? { ...g, done: true, date: g.date || date, auto: { added: false, prevDate: g.date } } : g))
      : [...list, { ...createShipOut('full', date), done: true, auto: { added: true, prevDate: '' } }];
    return withShipSummary({ ...nextColor, shipOuts });
  }
  if (before && !after && list.some(g => g.auto)) {
    // 되돌린 줄에 남는 게 없으면(날짜 · YD · 메모 없음) 그 줄도 지움
    const shipOuts = list
      .map(g => {
        if (!g.auto) return g;
        if (g.auto.added) return null;
        const back = { ...g, done: false, date: g.auto.prevDate, auto: null };
        return back.date || positiveOrNull(back.yd) !== null || back.memo ? back : null;
      })
      .filter(Boolean);
    return withShipSummary({ ...nextColor, shipOuts });
  }
  return nextColor;
};

// 컬러 LOT 목록 통째로 교체 (번호 1..N 재정렬)
//  LOT 편집 창은 외관검사를 건드리지 않음 → 외관검사 차수는 지금 저장된 값 그대로 (열어 둔 사이 바뀐 기록이 지워지지 않게)
//  외관검사 '안 함'(오더 전체)이면 검사 기록으로 출고 칸을 자동으로 바꾸지 않음 (2026-10-19 검토 — LOT 를 넣고 빼도 출고 그대로)
export const applyLots = (order, colorId, lots) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const curById = new Map((c.lots || []).map(l => [l.id, l]));
    const nextLots = (lots || []).map((l, i) => {
      const cur = curById.get(l.id);
      const lotNo = i + 1;
      return normalizeLot({ ...l, no: lotNo, inspections: cur ? cur.inspections : l.inspections }, l.id, i);
    });
    const next = { ...c, lots: nextLots };
    return isInspectionSkipped(order) ? next : syncShipFromInspection(c, next);
  }),
});

// 외관검사 차수 한 줄 비교용 (예상 일정 · 메모 · 기록)
const roundKey = (r) => JSON.stringify([
  str(r?.startDate), str(r?.endDate), str(r?.notes).trim(),
  (r?.events || []).map(e => [e.id, e.status, str(e.date)]),
]);

/**
 * 외관검사 차수 합치기 (3방향 — 입력 창을 열어 둔 사이 현황표 드롭다운·다른 PC에서 바뀐 값 지키기)
 *  · 안 고친 차수 → 지금 저장된 값 / 고친 차수 → 고친 칸만 내 값, 상태 기록은 mergeById
 *  · 내가 새로 넣은 차수는 넣고, 지운 차수는 빼고, 다른 곳에서 새로 생긴 차수는 뒤에 붙임
 */
const mergeRounds = (base = [], mine = [], theirs = []) => {
  const baseMap = new Map(base.map(r => [r.id, r]));
  const theirMap = new Map(theirs.map(r => [r.id, r]));
  const mineIds = new Set(mine.map(r => r.id));
  const out = [];
  mine.forEach(r => {
    const b = baseMap.get(r.id);
    if (!b) {
      out.push(r);
      return;
    }
    const t = theirMap.get(r.id);
    if (roundKey(b) === roundKey(r)) {
      if (t) out.push(t);
      return;
    }
    const cur = t || b;
    const merged = { ...cur };
    ['startDate', 'endDate', 'notes'].forEach(f => {
      if (str(r[f]) !== str(b[f])) merged[f] = r[f];
    });
    merged.events = mergeById(b.events || [], r.events || [], cur.events || []);
    out.push(merged);
  });
  theirs.forEach(t => {
    if (!baseMap.has(t.id) && !mineIds.has(t.id)) out.push(t);
  });
  return out;
};

/**
 * LOT 외관검사 차수 바꾸기 (외관검사 입력 창) — patchByLot: { [lotId]: { rounds, base? } }
 *  base(열 때 차수 목록)를 주면 지금 저장된 값과 합침. 저장 뒤 컬러 출고 칸 연동 (syncShipFromInspection)
 */
export const applyLotInspections = (order, colorId, patchByLot) => ({
  ...order,
  colors: (order.colors || []).map(c => {
    if (c.id !== colorId) return c;
    const lots = (c.lots || []).map(l => {
      const p = patchByLot?.[l.id];
      if (!p) return l;
      const list = Array.isArray(p.base) ? mergeRounds(p.base, p.rounds || [], l.inspections || []) : (p.rounds || []);
      return { ...l, inspections: normalizeRounds(list, l.id) };
    });
    return syncShipFromInspection(c, { ...c, lots });
  }),
});

/**
 * LOT 외관검사 상태 드롭다운 (현황표·상세창 칸 — 바로 저장) → 지금 차수에 그날 날짜로 기록 한 줄
 *  · 차수가 없으면 1차를 만들어서 ('투입 전'은 그대로)
 *  · '재가공'을 고르면 다음 차수(2차…) 검사 줄을 자동으로 (대표님 요청 — 불량 → 염가공소 → 2차 검사)
 */
export const addLotInspectionEvent = (order, colorId, lotId, status, date = todayYmd()) => {
  const color = (order.colors || []).find(c => c.id === colorId);
  const lot = (color?.lots || []).find(l => l.id === lotId);
  if (!lot || !findStatusMeta(INSPECTION_STATUSES, status)) return order;
  let rounds = [...getLotRounds(lot)];
  if (!rounds.length) {
    if (status === 'waiting') return order;
    rounds = [createInspectionRound()];
  }
  const last = rounds[rounds.length - 1];
  if ((getRoundStatus(last) || 'waiting') === status) return order;
  rounds[rounds.length - 1] = { ...last, events: [...(last.events || []), createStatusEvent(status, date)] };
  if (status === 'redye') rounds.push(createInspectionRound());
  return applyLotInspections(order, colorId, { [lotId]: { rounds } });
};

// 날짜 메모 upsert — text가 비면 삭제
export const applyDailyNote = (order, { date, colorId = '', text = '', tone = '' }) => {
  const list = (order.dailyNotes || []).filter(n => !(n.date === date && str(n.colorId) === str(colorId)));
  const t = str(text).trim();
  if (t) list.push({ id: uid('note'), date, colorId: str(colorId), text: t, tone: str(tone) });
  list.sort((a, b) => a.date.localeCompare(b.date));
  return { ...order, dailyNotes: list };
};

export const findDailyNote = (order, date, colorId = '') =>
  (order?.dailyNotes || []).find(n => n.date === date && str(n.colorId) === str(colorId)) || null;

// 가납기 patch ({ knitting: '2026-10-25', dyeing: '' … }) — 정해진 4공정만 바꿈, 빈칸 = 지움
//  plan: 가납기 일수 — 바뀐 칸만 { base?, days?: { knitting: 10 … } } (안 준 칸은 그대로, 안 주면 일수 전체 그대로)
export const applyProvisionalDue = (order, patch, plan = undefined) => {
  const next = normalizeProvisionalDue(order.provisionalDue);
  Object.entries(patch || {}).forEach(([k, v]) => {
    if (PROVISIONAL_DUE_KEYS.includes(k)) next[k] = str(v);
  });
  const out = { ...order, provisionalDue: next };
  if (plan && typeof plan === 'object') {
    const cur = normalizeProvisionalPlan(order.provisionalPlan);
    out.provisionalPlan = normalizeProvisionalPlan({
      base: 'base' in plan ? plan.base : cur.base,
      days: { ...cur.days, ...(plan.days || {}) },
    });
  }
  return out;
};

// ============================================================
// 6. 변경 이력 요약 (감사 로그) — 이전/이후 오더 비교해 한국어 한 줄로
// ============================================================
// 구분(type · sampleKind)은 여기 말고 summarizeOrderChange 에서 한 줄로 ('구분 신제품→재샘플' — 2026-10-19)
const ORDER_FIELD_LABELS = {
  orderNumber: 'order#', articleNo: 'article#', detail: '디테일', customer: 'buyer',
  finalDueDate: '납기', lossRate: '로스율', status: '오더상태', notes: '메모', dyeVendor: '염색소',
  inspectVendor: '검사처', dyeMethod: '염색 방식', gsm: 'gsm', widthFull: '전폭',
};
const STEP_FIELD_LABELS = {
  vendor: '외주처', startDate: '예상 시작', endDate: '예상 종료', status: '상태', doneDate: '완료일', notes: '메모', dailyKg: '일생산kg',
};

// 편직 기계 목록 → 한 줄 ('1호기 300 · 2호기 250kg/일')
const machinesText = (list) => {
  const t = (list || [])
    .filter(m => m && (m.name || m.dailyKg))
    .map(m => `${m.name || '기계'} ${m.dailyKg ?? '-'}`)
    .join(' · ');
  return t ? `${t}kg/일` : '';
};

// 공정 한 칸 비교 (외주처·일정·상태·메모 + 편직 기계 + 예전 예상 종료일 기록 삭제)
const diffStep = (a, b, label, out) => {
  const before = out.length;
  const mA = machinesText(a?.machines);
  const mB = machinesText(b?.machines);
  const labels = mA !== mB ? { ...STEP_FIELD_LABELS, dailyKg: undefined } : STEP_FIELD_LABELS; // 기계가 바뀌면 합계는 따로 안 적음
  diffFields(a, b, Object.fromEntries(Object.entries(labels).filter(([, v]) => v)), `${label} `, out);
  if (mA !== mB) out.push(`${label} 기계 ${mB || '없음'}`);
  // 편직 [재고 사용] (생지 재고 — 2026-10-19)
  if (!!a?.stock !== !!b?.stock) out.push(`${label} ${b?.stock ? '재고 사용 체크 (생지 재고)' : '재고 사용 해제'}`);
  // 예전 예상 종료일 기록을 지웠으면 (다른 칸을 같이 바꿨어도) 따로 남김
  const histKey = (h) => `${h.date}|${h.at}`;
  const kept = new Set((b?.endHistory || []).map(histKey));
  const removed = (a?.endHistory || []).filter(h => !kept.has(histKey(h))).length;
  if (removed > 0) out.push(`${label} 예전 예상 종료일 기록 ${removed}개 삭제`);
  return out.length > before;
};
//  출고는 줄 목록(shipText)으로 한 줄 — 출고일 · 출고 완료는 줄에서 계산하는 값이라 따로 안 남김 (2026-12-20 v16)
const COLOR_FIELD_LABELS = {
  name: '컬러명', orderYd: '오더 YD', requiredYd: '재요척', orderKg: '오더kg', workKg: '생지kg', notes: '메모',
};

// 출고 줄 → 한 줄 ('부분 11/4 4,349yd✓ · 전체 11/18 765yd')
const shipText = (list) => (list || [])
  .map(g => `${g.kind === 'partial' ? '부분' : '전체'} ${g.date ? shortDate(g.date) : '날짜?'}${g.yd ? ` ${fmtKg(g.yd)}yd` : ''}${g.done ? '✓' : ''}${g.memo ? `(${g.memo.slice(0, 12)})` : ''}`)
  .join(' · ');

// 생지 출고 기록 → 한 줄 ('부분 10/5 300kg✓ · 전체 10/9')
const greigeText = (list) => (list || [])
  .map(g => `${g.kind === 'partial' ? '부분' : '전체'} ${g.date ? shortDate(g.date) : '날짜?'}${g.kg ? ` ${fmtKg(g.kg)}kg` : ''}${g.done ? '✓' : ''}${g.memo ? `(${g.memo.slice(0, 12)})` : ''}`)
  .join(' · ');
const LOT_FIELD_LABELS = {
  startDate: '투입', endDate: '완료예정', status: '상태', dyeKg: '배색량', redye: '재염', doneKg: '완료 kg', doneYd: '완료 YD', notes: '메모',
};
const ROUND_FIELD_LABELS = { startDate: '예상 시작', endDate: '예상 종료', notes: '메모' };

// 원사 사종 줄 비교 → '원사 사종 추가 (면 30s)' · '원사 면 30s 발주대기→발주완료' · '원사 면 30s 입고 예정 10/20→10/25'
const YARN_ORDER_FIELD_LABELS = { name: '사종', vendor: '원사처', expectedDate: '입고 예정', notes: '메모' };
const diffYarnOrders = (prev, next, out) => {
  const a = prev?.yarnOrders || [];
  const b = next?.yarnOrders || [];
  const label = (s) => findStatusMeta(YARN_ORDER_STATUSES, s)?.label || s;
  b.forEach(y => {
    const old = a.find(x => x.id === y.id);
    const name = y.name || old?.name || '사종';
    if (!old) {
      out.push(`원사 사종 추가 (${name})`);
      return;
    }
    diffFields(old, y, YARN_ORDER_FIELD_LABELS, `원사 ${name} `, out);
    const sa = getYarnOrderStatus(old);
    const sb = getYarnOrderStatus(y);
    if (sa !== sb) out.push(`원사 ${name} ${label(sa)}→${label(sb)}`);
    else if (JSON.stringify((old.events || []).map(e => [e.status, e.date])) !== JSON.stringify((y.events || []).map(e => [e.status, e.date]))) {
      out.push(`원사 ${name} 기록 수정`);
    }
  });
  a.forEach(old => {
    if (!b.some(y => y.id === old.id)) out.push(`원사 사종 삭제 (${old.name || '사종'})`);
  });
};

// LOT 외관검사 비교 → 'BLACK LOT1 외관검사 2차 추가' · 'BLACK LOT1 1차 검사중→재가공' · 'BLACK LOT1 1차 예상 종료 10/10→10/12'
const diffLotInspections = (oldLot, newLot, prefix, out) => {
  const a = oldLot?.inspections || [];
  const b = newLot?.inspections || [];
  if (b.length > a.length) out.push(`${prefix} 외관검사 ${b.length}차${b.length - a.length > 1 ? `까지` : ''} 추가`);
  if (b.length < a.length) out.push(`${prefix} 외관검사 차수 삭제 ${a.length}→${b.length}차`);
  b.forEach((r, i) => {
    const old = a.find(x => x.id === r.id);
    if (!old) return;
    const name = `${prefix} ${i + 1}차`;
    diffFields(old, r, ROUND_FIELD_LABELS, `${name} 외관검사 `, out);
    const sa = getRoundStatus(old);
    const sb = getRoundStatus(r);
    const label = (s) => findStatusMeta(INSPECTION_STATUSES, s)?.label || '투입 전';
    if (sa !== sb) out.push(`${name} 외관검사 ${label(sa)}→${label(sb)}`);
    else if (JSON.stringify((old.events || []).map(e => [e.status, e.date])) !== JSON.stringify((r.events || []).map(e => [e.status, e.date]))) {
      out.push(`${name} 외관검사 기록 수정`);
    }
  });
};

// 상태 기록 비교 → '시험성적서 발행중→불합격' / '시험성적서 기록 수정'
const diffTrack = (oldC, newC, track, name, cName, out) => {
  const list = TRACK_STATUSES[track];
  const a = getTrackStatus(oldC, track);
  const b = getTrackStatus(newC, track);
  if (a !== b) {
    out.push(`${cName} ${name} ${findStatusMeta(list, a)?.label || '-'}→${findStatusMeta(list, b)?.label || '-'}`);
    return;
  }
  const key = (c) => JSON.stringify((c?.[track]?.events || []).map(e => [e.status, e.date]));
  if (key(oldC) !== key(newC)) out.push(`${cName} ${name} 기록 수정`);
};

const fmtVal = (field, v) => {
  if (v === null || v === undefined || v === '') return '-';
  if (field === 'redye') return v ? '체크' : '해제';
  if (typeof v === 'boolean') return v ? '완료' : '미완료';
  if (field === 'status') return ORDER_STATUSES.find(s => s.key === v)?.label || getStatusLabel(v);
  if (field === 'dyeMethod') return DYE_METHODS.find(m => m.key === v)?.label || v;
  if (field === 'dyeKg' || field === 'doneKg') return `${fmtKg(v)}kg`;
  if (field === 'orderYd' || field === 'requiredYd' || field === 'doneYd') return `${fmtKg(v)}yd`;
  if (/Date$/.test(field)) return shortDate(v) || String(v);
  const s = String(v);
  return s.length > 20 ? `${s.slice(0, 20)}…` : s;
};

const diffFields = (prev, next, labels, prefix, out) => {
  Object.keys(labels).forEach(f => {
    const a = prev?.[f] ?? '';
    const b = next?.[f] ?? '';
    if (String(a) !== String(b)) out.push(`${prefix}${labels[f]} ${fmtVal(f, a)}→${fmtVal(f, b)}`);
  });
};

export const summarizeOrderChange = (prev, next, stepDefs = DEFAULT_STEP_DEFS) => {
  if (!prev || !next) return null;
  const out = [];
  diffFields(prev, next, ORDER_FIELD_LABELS, '', out);
  // 구분 (메인 · 신제품 · 재샘플 · 종류 미정 — type 과 sampleKind 를 한 줄로)
  const kindA = getOrderKind(prev);
  const kindB = getOrderKind(next);
  if (kindA !== kindB) out.push(`구분 ${getOrderKindMeta(kindA).label}→${getOrderKindMeta(kindB).label}`);
  // 마무리 체크로 자동 완료 / 체크를 풀어 다시 진행 (오더상태 줄 앞에 까닭)
  //  손으로 상태를 바꿔 자동 완료 표시가 지워진 경우(체크는 그대로)는 '오더상태' 줄만 남김
  if (!prev.closingAuto && next.closingAuto) out.push('마무리 체크 3개 끝 → 자동 완료');
  if (prev.closingAuto && !next.closingAuto && prev.status === 'completed' && next.status !== 'completed'
    && getClosingState(prev).complete && !getClosingState(next).complete) {
    out.push('마무리 체크를 풀어서 완료 취소');
  }
  // 출고 끝으로 자동 완료 / 출고가 다시 남아 진행 (2026-11-09) — 마무리 체크를 풀며 표시만 넘긴 경우(상태 그대로)는 안 남김
  if (!prev.shipCompleteAuto && next.shipCompleteAuto && prev.status !== 'completed' && next.status === 'completed') {
    out.push('출고 끝 → 자동 완료');
  }
  if (prev.shipCompleteAuto && !next.shipCompleteAuto && prev.status === 'completed' && next.status !== 'completed'
    && isShippingDone(prev) && !isShippingDone(next)) {
    out.push('출고가 다시 남아서 완료 취소');
  }

  // 후염 오더 생지 출고 (오더 전체)
  const ogA = greigeText(prev.greigeOuts);
  const ogB = greigeText(next.greigeOuts);
  if (ogA !== ogB) out.push(`생지 출고(오더 전체) ${ogB || '없음'}`);

  // 마무리 체크 (원사재고정리 · EZTEX 재고정리 · EZTEX 종결)
  const clA = normalizeClosing(prev.closing);
  const clB = normalizeClosing(next.closing);
  CLOSING_ITEMS.forEach(it => {
    const a = clA[it.key];
    const b = clB[it.key];
    if (a.done !== b.done) out.push(`마무리 ${it.label} ${b.done ? '체크' : '체크 해제'}`);
    else if (a.done && a.date !== b.date) out.push(`마무리 ${it.label} 날짜 ${fmtVal('d', shortDate(a.date))}→${fmtVal('d', shortDate(b.date))}`);
    if (a.memo !== b.memo) out.push(`마무리 ${it.label} 메모 ${b.memo ? '수정' : '삭제'}`);
  });

  // 원사 (재고 사용 · 사종 줄 — v11)
  if (!!prev.yarnStock !== !!next.yarnStock) out.push(next.yarnStock ? '원사 재고 사용 체크' : '원사 재고 사용 해제');
  // 컨펌 · 성적서 / 외관검사 '안 함' (오더 전체 — 2026-10-19)
  if (!!prev.skipConfirm !== !!next.skipConfirm) out.push(next.skipConfirm ? '컨펌 · 성적서 안 함' : '컨펌 · 성적서 다시 진행');
  if (!!prev.skipInspection !== !!next.skipInspection) out.push(next.skipInspection ? '외관검사 안 함' : '외관검사 다시 진행');
  TEST_TRACKS.forEach(t => {
    if (!!prev[t.skipField] !== !!next[t.skipField]) out.push(next[t.skipField] ? `${t.label} 안 함` : `${t.label} 다시 진행`);
  });
  if (!!prev.skipRepair !== !!next.skipRepair) out.push(next.skipRepair ? '수선감 안 함' : '수선감 다시 진행');
  // 사가공 · 선가공 · 후가공 (2026-12-29)
  STEP_SKIPS.forEach(s => {
    if (!!prev[s.skipField] !== !!next[s.skipField]) out.push(`${getStepMeta(s.step).label} ${next[s.skipField] ? '안 함' : '다시 진행'}`);
  });
  diffYarnOrders(prev, next, out);

  // 원단 보관함 연결 (article# 글자가 이미 같아도 연결·해제는 변경으로 기록)
  if (str(prev.linkedFabricId) !== str(next.linkedFabricId)) {
    out.push(next.linkedFabricId
      ? `원단 보관함 연결 (${next.linkedFabricArticle || next.articleNo || '-'})`
      : '원단 보관함 연결 해제');
  }

  // 설계서 연결 (설계서 EZ-TEX O/D NO. 등록으로 만든·연결한 샘플 오더)
  if (str(prev.linkedSheetId) !== str(next.linkedSheetId)) {
    out.push(next.linkedSheetId ? '설계서 연결' : '설계서 연결 해제');
  }

  // 설계서 Drop 으로 닫힘 / 풀림 (이미 '완료'였던 오더도 Drop 표시는 변경으로 기록)
  if (!!prev.dropInfo !== !!next.dropInfo) {
    out.push(next.dropInfo ? '샘플 Drop으로 닫음' : 'Drop 표시 해제');
  }

  // 공정 (기본 + 추가 공정 — 목록에 없는 추가 공정은 이름 대신 '추가 공정')
  const stepKeys = [...new Set([
    ...stepDefs.map(m => m.key),
    ...ORDER_STEP_KEYS,
    ...Object.keys(prev.steps || {}).filter(isCustomStepKey),
    ...Object.keys(next.steps || {}).filter(isCustomStepKey),
  ])];
  stepKeys.forEach(k => {
    const label = stepDefs.find(m => m.key === k)?.label || getStepMeta(k)?.label || '추가 공정';
    // 처음 입력하는 공정(문서에 아직 없음)은 빈 공정과 비교 — '상태 -→대기' 같은 줄이 남지 않게
    diffStep(prev.steps?.[k] || createStep(k), next.steps?.[k] || createStep(k), label, out);
  });

  // 가납기 (예: '가납기 편직 10/25→10/28') + 기준일 · 일수 (날짜가 그대로인데 일수만 바뀐 경우)
  const planA = normalizeProvisionalPlan(prev.provisionalPlan);
  const planB = normalizeProvisionalPlan(next.provisionalPlan);
  if (planA.base !== planB.base && (planA.base || planB.base)) {
    out.push(`가납기 기준일 ${fmtVal('baseDate', planA.base)}→${fmtVal('baseDate', planB.base)}`);
  }
  PROVISIONAL_DUE_STEPS.forEach(s => {
    const a = str(prev.provisionalDue?.[s.key]);
    const b = str(next.provisionalDue?.[s.key]);
    if (a !== b) out.push(`가납기 ${s.label} ${fmtVal('dueDate', a)}→${fmtVal('dueDate', b)}`);
    else if (planA.days[s.key] !== planB.days[s.key]) {
      out.push(`가납기 ${s.label} 일수 ${planA.days[s.key] ?? '-'}→${planB.days[s.key] ?? '-'}일`);
    }
  });

  const prevColors = prev.colors || [];
  const nextColors = next.colors || [];
  nextColors.forEach(c => {
    const old = prevColors.find(p => p.id === c.id);
    const cName = c.name || old?.name || '컬러';
    if (!old) { out.push(`컬러 추가${c.name ? ` (${c.name})` : ''}`); return; }
    diffFields(old, c, COLOR_FIELD_LABELS, `${cName} `, out);
    const gA = greigeText(old.greigeOuts);
    const gB = greigeText(c.greigeOuts);
    if (gA !== gB) out.push(`${cName} 생지 출고 ${gB || '없음'}`);
    const sA = shipText(old.shipOuts);
    const sB = shipText(c.shipOuts);
    if (sA !== sB) out.push(`${cName} 출고 ${sB || '없음'}`);
    const oldLots = old.lots || [];
    const newLots = c.lots || [];
    // LOT 구성 변경: 개수가 같아도 id 가 바뀌면(자동 나누기 재실행, 삭제 후 새로 추가) 변경으로 기록
    const oldIds = oldLots.map(l => l.id);
    const newIds = newLots.map(l => l.id);
    const lotAdded = newIds.some(x => !oldIds.includes(x));
    const lotRemoved = oldIds.some(x => !newIds.includes(x));
    const lotCount = `${oldLots.length}→${newLots.length}개`;
    if (lotAdded && lotRemoved) out.push(`${cName} LOT 계획 변경 ${lotCount}`);
    else if (lotAdded) out.push(`${cName} LOT 추가 ${lotCount}`);
    else if (lotRemoved) out.push(`${cName} LOT 삭제 ${lotCount}`);
    else if (oldIds.join('|') !== newIds.join('|')) out.push(`${cName} LOT 순서 변경`);
    newLots.forEach(l => {
      const ol = oldLots.find(x => x.id === l.id);
      if (!ol) return;
      diffFields(ol, l, LOT_FIELD_LABELS, `${cName} LOT${l.no} `, out);
      // 외관검사 (LOT별 차수 — 예상 일정 · 메모 · 상태)
      diffLotInspections(ol, l, `${cName} LOT${l.no}`, out);
    });
    // 시험성적서 KC · GB (체크 · 발행 예상일 · 상태) / 브랜드 컨펌 (상태)
    TEST_TRACKS.forEach(t => {
      const a = old[t.key];
      const b = c[t.key];
      if (!!a?.needed !== !!b?.needed) out.push(`${cName} ${t.label} ${b?.needed ? '체크' : '체크 해제'}`);
      if (str(a?.expectedDate) !== str(b?.expectedDate)) {
        out.push(`${cName} ${t.code} 발행예정 ${fmtVal('dueDate', a?.expectedDate)}→${fmtVal('dueDate', b?.expectedDate)}`);
      }
      diffTrack(old, c, t.key, t.label, cName, out);
    });
    diffTrack(old, c, 'brandConfirm', '브랜드 컨펌', cName, out);
    // pp · 수선감 · 스와치 (2026-12-20 v15)
    const ppA = ppYdText(old.ppSample);
    const ppB = ppYdText(c.ppSample);
    if (ppA !== ppB) out.push(`${cName} pp ${ppA || '-'}→${ppB || '-'}yd`);
    if (str(old.ppSample?.sentDate) !== str(c.ppSample?.sentDate)) {
      out.push(`${cName} pp 보낸 날 ${fmtVal('sentDate', old.ppSample?.sentDate)}→${fmtVal('sentDate', c.ppSample?.sentDate)}`);
    }
    if (positiveOrNull(old.repairYd) !== positiveOrNull(c.repairYd)) {
      out.push(`${cName} 수선감 ${old.repairYd ? fmtKg(old.repairYd) : '자동'}→${c.repairYd ? fmtKg(c.repairYd) : '자동'}yd`);
    }
    if (str(old.bulkSwatch?.sentDate) !== str(c.bulkSwatch?.sentDate)) {
      out.push(`${cName} 스와치 보낸 날 ${fmtVal('sentDate', old.bulkSwatch?.sentDate)}→${fmtVal('sentDate', c.bulkSwatch?.sentDate)}`);
    }
  });
  prevColors.forEach(p => {
    if (!nextColors.some(c => c.id === p.id)) out.push(`컬러 삭제${p.name ? ` (${p.name})` : ''}`);
  });

  const noteKey = (n) => `${n.date}|${n.colorId}|${n.text}|${n.tone}`;
  const prevNotes = (prev.dailyNotes || []).map(noteKey).sort().join('\n');
  const nextNotes = (next.dailyNotes || []).map(noteKey).sort().join('\n');
  if (prevNotes !== nextNotes) out.push('날짜 메모 변경');

  if (!out.length) return null;
  const summary = out.join(', ');
  return summary.length > 300 ? `${summary.slice(0, 300)}…` : summary;
};

// (참고) 그 컬러 외관검사를 한 줄로 — 'LOT1 2차 투입 전(재가공중) · LOT2 출고준비완료' (툴팁·모바일용)
export const describeColorInspection = (color) => getColorInspection(color).rows
  .filter(r => r.used)
  .map(r => `LOT${r.lot.no}${r.roundNo > 1 ? ` ${r.roundNo}차` : ''} ${findStatusMeta(INSPECTION_STATUSES, r.status)?.label || '투입 전'}${r.redyeing && r.status !== 'redye' ? '(재가공중)' : ''}`)
  .join(' · ');

// 키 순서와 무관한 비교용 문자열 (undefined 값은 없는 것으로 봄)
const stableKey = (v) => {
  if (Array.isArray(v)) return `[${v.map(stableKey).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter(k => v[k] !== undefined).sort()
      .map(k => `${JSON.stringify(k)}:${stableKey(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
};

/**
 * 두 오더의 저장 내용이 같은지 (저장 시각·변경 이력 제외).
 * summarizeOrderChange 가 요약하지 못하는 변경(원단 gsm·폭 등)도 저장에서 빠지지 않도록 쓰는 보조 비교.
 * 날짜 메모는 요약이 내용(날짜·컬러·글·색)을 전부 비교하므로 제외 (upsert 때마다 id 가 새로 생김)
 */
export const isSameOrderContent = (a, b) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const pick = (o) => {
    const { updatedAt: _updatedAt, changeLog: _changeLog, dailyNotes: _dailyNotes, ...rest } = o;
    return stableKey(rest);
  };
  return pick(a) === pick(b);
};

// ============================================================
// 6-B. 구분 — 메인 / 신제품 / 재샘플 (대표님 요청 2026-10-19 '샘플/메인을 함부로 바꿀 수 있으면 안 됨')
// ------------------------------------------------------------
//  신제품 = 설계서가 필요한 샘플 (설계서 → 아이템화 또는 Drop). 개발/설계 현황에서 넘어오는 샘플은 모두 신제품
//  재샘플 = 기존 아이템(원단 관리 원단)을 한 번 더 샘플 — 아이템을 골라야 '완료' (끝 = 완료, 아이템화 없음)
//  종류 미정 = 예전 샘플 중 설계서 · 원단 연결이 없던 것 (한 번 고르면 잠김)
//  구분은 [+ 오더 추가]에서 고르고 저장되면 잠김 — 바꾸는 건 [구분 바꾸기] 창(사유)만 (useOrder 가 막음)
// ============================================================

// 구분 키: 'main' | 'new' | 'resample' | 'unknown'(종류 미정 샘플)
export const getOrderKind = (order) => {
  if (!order || order.type !== 'sample') return 'main';
  return SAMPLE_KIND_KEYS.includes(order.sampleKind) ? order.sampleKind : 'unknown';
};

// 구분 표시 정보 { key, label, menuLabel, desc, chip } (constants/production ORDER_KINDS · UNKNOWN_ORDER_KIND)
export const getOrderKindMeta = (orderOrKind) => {
  const key = typeof orderOrKind === 'string' ? orderOrKind : getOrderKind(orderOrKind);
  return ORDER_KINDS.find(k => k.key === key) || UNKNOWN_ORDER_KIND;
};

// 구분 바꾸기 → type · sampleKind (kind: 'main' | 'new' | 'resample')
export const applyOrderKind = (order, kind) => {
  const meta = ORDER_KINDS.find(k => k.key === kind);
  if (!order || !meta) return order;
  return { ...order, type: meta.type, sampleKind: meta.sampleKind };
};

// 신제품인데 설계서가 아직 없음 (⋯ 메뉴 [새 설계서 작성] · [작성 중인 설계서 연결])
export const isSheetMissing = (order) => getOrderKind(order) === 'new' && !order?.linkedSheetId;

// 재샘플인데 아이템(원단 관리 원단)을 아직 안 고름 — 이 상태로는 '완료'가 안 됨 (대표님 결정 2026-10-19)
export const isItemMissing = (order) => getOrderKind(order) === 'resample' && !order?.linkedFabricId;

// 구분을 [구분 바꾸기]로도 못 바꾸는 오더 — 설계서와 연결된 신제품
//  (메인 · 재샘플이 되면 설계서 아이템화 · Drop 때 그 오더가 엉뚱하게 닫힘 — 샘플을 그만두려면 Drop)
export const isKindLocked = (order) => !!order?.linkedSheetId && getOrderKind(order) === 'new';

// 설계서 이름 (확인 창 · ⋯ 메뉴 · 설계서 연결 창 공용) — '개발번호(없으면 자체개발) · 원단명'
//  sheet: 설계서 / devOrderNo: 개발번호 (개발 의뢰 쪽 번호가 따로 있으면) / emptyName: 원단명이 없을 때 쓸 글자 (안 주면 뺌)
export const formatSheetLabel = (sheet, { devOrderNo = sheet?.devOrderNo, emptyName = '' } = {}) => (
  [devOrderNo || '자체개발', sheet?.fabricName || emptyName].filter(Boolean).join(' · ')
);

/**
 * '완료'로 바꾸기 전에 볼 것 — 생산 현황 완료 · useOrder 저장 · 출고 끝 / 마무리 자동 완료 · 마무리 창 공용 (2026-10-19 검토 — 한 곳으로)
 *  block  : 완료할 수 없는 까닭 ('' = 됨) — 새 줄(order# 입력 전 — 등록한 뒤에) · 아이템을 안 고른 재샘플
 *  noSheet: 설계서가 없는 신제품 → 설계서 없이 완료할지 한 번 묻기 (설계서가 없으면 아이템화를 못 함)
 *  (마무리 체크는 더 이상 완료를 막지 않음 — 2026-11-09, [마무리 안 됨]에서)
 */
export const getCompleteCheck = (order, { draft = false } = {}) => ({
  block: draft
    ? '새 줄은 order#를 넣어 오더를 등록한 뒤에 완료할 수 있어요.'
    : isItemMissing(order) ? '재샘플은 article# 칸에서 기존 아이템(원단 관리)을 골라야 완료할 수 있어요.' : '',
  noSheet: isSheetMissing(order),
});

/**
 * 출고가 다 끝났거나(2026-11-09) 마무리 체크 3개를 다 했는데 아이템이 없어 자동 완료를 미뤄 둔 재샘플
 *  → 아이템을 고르는 순간 자동 완료 (대표님 결정 2026-10-19 검토 ①)
 *  자동 완료 표시를 남김 — 출고 끝이면 shipCompleteAuto(출고가 다시 남으면 그 전 상태로), 아니면 closingAuto(체크를 풀면)
 *  prev: 고치기 전 오더 / next: 고친 오더 → 자동 완료할 때만 새 오더, 아니면 next 그대로
 */
export const completeHeldResample = (prev, next) => {
  if (!prev || !next || next.status === 'completed') return next;
  if (!isItemMissing(prev) || getOrderKind(next) !== 'resample' || isItemMissing(next)) return next;
  const shipped = isShippingDone(next);
  if (!shipped && !getClosingState(next).complete) return next;
  return {
    ...next,
    status: 'completed',
    dropInfo: null,
    ...(shipped ? { shipCompleteAuto: makeAutoDone(next.status) } : { closingAuto: makeAutoDone(next.status) }),
  };
};

// 구분 때문에 남은 할 일: 'unknown' | 'sheet' | 'item' | ''
//  진행 중 오더만 — 단 재샘플 '아이템 선택'은 완료된 오더도 (완료한 뒤 구분을 재샘플로 바꿨을 때 — 대표님 결정 2026-10-19 검토)
//  Drop 으로 닫힌 샘플은 없음
export const getOrderKindTodo = (order) => {
  if (!order || isDropClosed(order)) return '';
  if (order.status === 'completed') return isItemMissing(order) ? 'item' : '';
  const kind = getOrderKind(order);
  if (kind === 'unknown') return 'unknown';
  if (isSheetMissing(order)) return 'sheet';
  if (isItemMissing(order)) return 'item';
  return '';
};

// ============================================================
// 7. 설계서 ↔ 샘플 오더 (대표님 요청 2026-10-10)
// ------------------------------------------------------------
//  설계서에 EZ-TEX O/D NO.를 등록하면 그 번호(order#)로 생산 현황에 샘플 오더가 생기고,
//  샘플 진행(원사·편직·염가공·컨펌·출고)은 생산 현황에서 기록한다. 아이템화되면 오더는 '완료',
//  Drop 되면 '완료' + dropInfo(Drop 전 상태 기억 — 화면·리포트에는 'Drop', 복원하면 그 상태로).
//  연결은 오더 쪽 linkedSheetId 하나만 저장 (설계서 → 오더는 linkedSheetId 로 찾음)
// ============================================================

// 설계서 Drop 으로 닫힌 샘플 오더인지 (완료 통계·'완료' 표시에서 따로 봄)
export const isDropClosed = (order) => !!order && order.status === 'completed' && !!order.dropInfo;

// 아직 끝나지 않은 공정 — 아이템화·샘플 끝내기 확인 창에 알려 줌 (예: ['편직 진행중', '염가공 LOT 2개', '출고 1건'])
//  공정: 진행중·문제 + 일정만 잡힌 것(예정) / 염가공 LOT: 완료 전 LOT 중 일정·상태가 있는 것 / 출고: 출고일만 있고 완료 전
//  완료된 오더는 빈 목록
export const getOpenWork = (order, stepDefs = DEFAULT_STEP_DEFS) => {
  if (!order || order.status === 'completed') return [];
  const out = [];
  // 원사 사종 줄 (재고 사용이면 빼고 — 중지 뺀 줄 중 입고 전)
  const yarn = getYarnState(order);
  if (!yarn.stock) {
    const open = yarn.active.filter(y => getYarnOrderStatus(y) !== 'arrived').length;
    if (open) out.push(`원사 입고 전 ${open}건`);
  }
  // 공정 + 원사염색(원사 칸) — 오더 공통 공정, 흐름 순서로
  //  편직 [재고 사용](생지 재고)이면 편직 · 사가공 · 원사염색 · 편직 앞 추가 공정, [안 함]이면 그 공정은 빼요 (2026-10-19 · 2026-12-29)
  const flow = withSubSteps(stepDefs);
  flow.forEach(meta => {
    if (isStepSkipped(order, meta.key, flow)) return;
    const step = order.steps?.[meta.key];
    if (!step) return;
    const st = normalizeStatus(step.status);
    if (st === 'in_progress') out.push(`${meta.label} 진행중`);
    else if (st === 'issue') out.push(`${meta.label} 문제`);
    else if (st === 'pending' && (step.startDate || step.endDate)) out.push(`${meta.label} 예정`);
  });
  const colors = order.colors || [];
  const openLots = colors.flatMap(c => c.lots || []).filter(l => {
    const st = normalizeStatus(l.status);
    return st !== 'done' && (st !== 'pending' || l.startDate || l.endDate);
  });
  if (openLots.length) out.push(`염가공 LOT ${openLots.length}개`);
  // 컨펌 · 성적서 / 외관검사 '안 함'(오더 전체 — 2026-10-19)이면 빼요
  const skipConfirm = isConfirmSkipped(order);
  // 시험성적서는 줄마다 (KC · GB — 그 줄 '안 함'이면 빼요)
  TEST_TRACKS.forEach(t => {
    const open = colors.filter(c => getTestLines(order, c).some(l => l.key === t.key && l.active && !l.passed)).length;
    if (open) out.push(`${t.label} ${open}건`);
  });
  const brandOpen = skipConfirm ? 0 : colors.filter(c => {
    const st = getTrackStatus(c, 'brandConfirm');
    return st && st !== 'confirmed';
  }).length;
  if (brandOpen) out.push(`브랜드 컨펌 ${brandOpen}건`);
  const inspOpen = isInspectionSkipped(order) ? 0 : colors
    .filter(c => !c.shipDone)
    .flatMap(c => (c.lots || []).filter(l => isLotInspectionUsed(l) && !isLotInspectionDone(l))).length;
  if (inspOpen) out.push(`외관검사 LOT ${inspOpen}개`);
  const ships = colors.filter(c => c.shipDate && !c.shipDone).length;
  if (ships) out.push(`출고 ${ships}건`);
  const closing = getClosingState(order);
  if (!closing.complete) out.push(`마무리 체크 ${closing.missing.length}개 (${closing.missing.map(m => m.label).join('·')})`);
  return out;
};

// ── 설계서 → 샘플 오더 article# · detail · 폭 · GSM (대표님 결정 2026-12-03 '생산 현황 샘플이 설계서를 따라와야') ──
//  설계서와 연결된 샘플 오더는 설계서 값을 따라오기만 함 (설계서가 기준 — 생산 현황 article# · detail 칸은 잠김)
//   article# = 설계서 Article · detail = 설계서 원단명 · gsm · 전폭(widthFull) = 설계서 최종 스펙 (예상 YD 계산용)
//  예전엔 EZ-TEX 등록 때 한 번만 복사돼서, 그 뒤 설계서 · 생산 현황에서 따로 고치면 서로 달라졌음
//  같은 날 detail · 폭 · GSM 도 (대표님 요청 '생산 현황 Detail도 설계서에 있는 원단명, 폭, Gsm을 가지고 오게끔')
//  빈 설계서 칸 (리팩토링 · 디버깅 2026-12-03 — 대표님 OK):
//   · article# = 설계서가 비면 오더도 빈칸 (대표님 결정)
//   · detail · gsm · 전폭 = 설계서에 값이 있을 때만 따라옴 — 비었으면 생산 현황 값 그대로
//     (새 설계서는 폭 · GSM 이 빈칸으로 시작해서, 생산 현황에서 [새 설계서 작성]하면 오더 폭 · GSM 이 지워져 예상 YD 가 사라졌음)
/** 설계서 최종 스펙 { widthCut, widthFull, gsm } (0 · 빈칸 = null) */
export const sheetSpecOf = (sheet) => ({
  widthCut: positiveOrNull(sheet?.costInput?.widthCut),
  widthFull: positiveOrNull(sheet?.costInput?.widthFull),
  gsm: positiveOrNull(sheet?.costInput?.gsm),
});
/** 폭 · GSM 한 줄이 어디서 왔는지 (생산 현황 detail 둘째 줄 안내 — OrderListPage.detailSpecOf 의 source) */
export const FABRIC_SPEC_SOURCE_LABELS = {
  manual: 'LOT 창에서 직접 넣은 값',
  sheet: '설계서 최종 스펙',
  fabric: '원단 관리',
  order: '오더에 저장된 값',
};
/**
 * 폭 · GSM 한 줄 — 생산 현황 detail 둘째 줄 (예: '56/58" · 220g', 외폭만 있으면 '58"')
 *  spec: { widthCut, widthFull, gsm } — 설계서(sheetSpecOf) · 원단 관리 원단 · 오더 값
 */
export const formatFabricSpec = (spec) => {
  if (!spec) return '';
  const cut = positiveOrNull(spec.widthCut);
  const full = positiveOrNull(spec.widthFull);
  const gsm = positiveOrNull(spec.gsm);
  const width = cut && full ? `${cut}/${full}"` : (full || cut) ? `${full || cut}"` : '';
  return [width, gsm ? `${gsm}g` : ''].filter(Boolean).join(' · ');
};
/**
 * 설계서와 연결된 샘플 오더가 설계서와 다른 칸 — 생산 현황 '설계서와 다름' 칸 · [설계서대로 맞추기] 확인 창
 *  반환: [{ key, label, from, to }] (같으면 [])
 *  article# 는 늘 비교 (설계서가 비었는데 오더에 있으면 다름) / detail · gsm · 전폭은 설계서에 값이 있을 때만
 *  gsm · 전폭은 LOT 창에서 직접 넣은 스펙(specManual)이면 안 봄 (그건 오더 값이 우선)
 */
export const sheetFieldDiffs = (order, sheet) => {
  if (!order || !sheet) return [];
  const out = [];
  const textOf = (v) => str(v).trim();
  if (!sameName(order.articleNo, sheet.articleNo)) {
    out.push({ key: 'articleNo', label: 'article#', from: textOf(order.articleNo), to: textOf(sheet.articleNo) });
  }
  const name = textOf(sheet.fabricName);
  if (name && textOf(order.detail) !== name) {
    out.push({ key: 'detail', label: 'detail', from: textOf(order.detail), to: name });
  }
  if (!order.specManual) {
    const spec = sheetSpecOf(sheet);
    const gsm = positiveOrNull(order.gsm);
    const full = positiveOrNull(order.widthFull);
    if (spec.gsm !== null && gsm !== spec.gsm) out.push({ key: 'gsm', label: 'GSM', from: gsm ?? '', to: spec.gsm });
    if (spec.widthFull !== null && full !== spec.widthFull) out.push({ key: 'widthFull', label: '외폭', from: full ?? '', to: spec.widthFull });
  }
  return out;
};
/**
 * 설계서 → 샘플 오더 article# · detail · gsm · 전폭
 *  article#: 설계서 Article (비었으면 빈칸). 원단 연결은 설계서가 원단과 연결돼 있으면 그 원단 /
 *            아니면 오더에 이미 걸린 원단이 같은 Article 일 때만 그대로 / 그 밖엔 풂
 *  detail: 설계서 원단명 — 비었으면 오더 값 그대로
 *  gsm · 전폭: 설계서 최종 스펙 — 비었으면 오더 값 그대로, LOT 창에서 직접 넣은 스펙(specManual)도 그대로
 */
export const applySheetFields = (order, sheet) => {
  if (!order || !sheet) return order;
  const article = str(sheet.articleNo).trim();
  const keepLink = !!order.linkedFabricId && sameName(order.linkedFabricArticle || order.articleNo, article);
  const fabricId = article ? (sheet.linkedFabricId || (keepLink ? order.linkedFabricId : null)) : null;
  const next = {
    ...order,
    articleNo: article,
    linkedFabricId: fabricId || null,
    linkedFabricArticle: fabricId ? article : '',
  };
  const name = str(sheet.fabricName).trim();
  if (name) next.detail = name;
  if (!order.specManual) {
    const spec = sheetSpecOf(sheet);
    if (spec.gsm !== null) next.gsm = spec.gsm;
    if (spec.widthFull !== null) next.widthFull = spec.widthFull;
  }
  return next;
};

/**
 * 설계서 값으로 샘플 오더 칸 채우기 (구분 = 신제품 + 설계서 연결 — 설계서에서 오는 샘플은 모두 신제품, 2026-10-19)
 *  detail = 원단명 · buyer = 의뢰 바이어 · 납기 = 설계서 납기 · article# = 설계서 Article (원단이 연결돼 있으면 연결도)
 *  편직처 = 설계서 편직처 · 염색소 = 설계서 염색처 · 후가공처 = 설계서 후가공처
 *  onlyEmpty: 이미 있는 오더에 연결할 때 — 비어 있는 칸만 채움 (생산 현황에 적어 둔 값은 그대로)
 *   단 article# · detail · gsm · 전폭은 설계서대로 (2026-12-03 — 설계서가 기준 · applySheetFields:
 *   article# 는 비었으면 빈칸, detail · gsm · 전폭은 설계서에 값이 있을 때만)
 */
export const fillOrderFromSheet = (order, sheet, { buyerName = '', onlyEmpty = false } = {}) => {
  if (!order || !sheet) return order;
  const take = (cur, val) => {
    const v = str(val).trim();
    if (!v) return cur;
    return onlyEmpty && str(cur).trim() ? cur : v;
  };
  let next = {
    ...order,
    type: 'sample',
    sampleKind: 'new',
    linkedSheetId: sheet.id,
    customer: take(order.customer, buyerName),
    finalDueDate: take(order.finalDueDate, sheet.deadline),
    dyeVendor: take(order.dyeVendor, sheet.dyeing?.factory),
  };
  next = applySheetFields(next, sheet);
  [['knitting', sheet.knitting?.factory], ['finishing', sheet.finishing?.factory]].forEach(([key, vendor]) => {
    const cur = next.steps?.[key]?.vendor || '';
    const v = take(cur, vendor);
    if (v !== cur) next = applyStepPatch(next, key, { vendor: v });
  });
  // 설계서 염색 방식 · 프리세팅 (2026-11-29)
  //  · 염색 방식: 새로 만드는 오더만 (이미 있던 오더는 기본값 '후염'과 고른 값을 구분할 수 없어서 그대로)
  //  · 프리세팅 '함': 오더 선가공 칸이 아직 비었으면(안 함도 아니면) 메모를 넣어 공정을 켬 (온도 · 조건도 메모로)
  const dyeMethod = str(sheet.dyeing?.dyeMethod);
  if (!onlyEmpty && (dyeMethod === 'piece' || dyeMethod === 'yarn')) next = applyDyeMethod(next, dyeMethod);
  if (sheet.dyeing?.presetting === 'yes' && !isStepSkipOn(next, PRESETTING_KEY) && !isStepUsed(next.steps?.[PRESETTING_KEY])) {
    const temp = str(sheet.dyeing?.presetTemp).trim();
    next = applyStepPatch(next, PRESETTING_KEY, { notes: `설계서: 프리세팅${temp ? ` ${temp}` : ''}` });
  }
  return next;
};

// 오더 진행을 한 단계로 (개발/설계 현황의 '샘플 진행' 칸) — 가장 덜 진행된 컬러 기준, 문제가 있으면 '문제'
// 반환: COLOR_STAGES 키 (오더가 없으면 null)
const STAGE_FLOW = [
  'waiting', 'yarn', 'yarn_dyeing', 'knit_wait', 'knitting', 'greige_wait', 'greige_partial', 'preset_wait', 'presetting', 'dye_wait', 'dyeing', 'redye',
  'finish_wait', 'finishing', 'confirm_wait', 'confirm', 'inspect_wait', 'inspection', 'defect', 'ship_wait', 'shipped',
];
export const getOrderProgressStage = (order) => {
  if (!order) return null;
  if (order.status === 'completed') return 'completed';
  if (order.status === 'on_hold') return 'on_hold';
  const stages = (order.colors || []).map(c => getColorStage(order, c));
  if (!stages.length) return 'waiting';
  if (stages.includes('issue')) return 'issue';
  return stages.reduce((min, s) => (STAGE_FLOW.indexOf(s) < STAGE_FLOW.indexOf(min) ? s : min), stages[0]);
};
