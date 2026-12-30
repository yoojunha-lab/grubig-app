import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PackageCheck, Search, Plus, X, FileSpreadsheet, ChartGantt, ChevronDown, ClipboardCheck, ArrowRight } from 'lucide-react';
import { ProductionSheet } from '../components/order/sheet/ProductionSheet';
import { LotEditor } from '../components/order/sheet/LotEditor';
import { OrderGantt } from '../components/order/gantt/OrderGantt';
import { OrderDetailModal } from '../components/order/OrderDetailModal';
import { MobileOrderList } from '../components/order/MobileOrderList';
import { SampleCloseDialog } from '../components/order/common/SampleCloseDialog';
import { AddOrderMenu } from '../components/order/common/AddOrderMenu';
import { OrderKindDialog } from '../components/order/common/OrderKindDialog';
import { LinkSheetDialog } from '../components/order/common/LinkSheetDialog';
import { DevDropModal } from '../components/dashboard/DevDropModal';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { useOrderEditHelpers } from '../hooks/useOrderEditHelpers';
import {
  getDday, isDropClosed, getOpenWork, isClosingPending,
  getOrderKindMeta, getOrderKindTodo, getCompleteCheck, isClosingOutstanding, formatSheetLabel,
  sheetFieldDiffs, sheetSpecOf, formatFabricSpec,
} from '../utils/orderModel';
import { ORDER_KIND_TODOS, PRODUCTION_SCREENS, productionScreenOf, screenKeyOfOrder } from '../constants/production';
import { todayYmd } from '../utils/orderCalculations';
import { readPref } from '../utils/screenPref';
import { isYarnRatioComplete, sumYarnRatio } from '../utils/costModel';
import { DESIGN_STAGES } from '../constants/common';
import { liveSheetsOfDev } from '../utils/devFlowModel';

// ============================================================
// 생산 현황 (v8) — 엑셀형 현황표 / 오더별 간트
// ------------------------------------------------------------
// - 오더 등록 화면 없이 표에서 바로 [+ 오더 추가] → order# 입력하면 저장
// - 칸을 누르면 바로 수정, 다른 칸으로 넘어가면 자동 저장 (저장 로직은 useOrder 훅)
// - 간트: 줄 = 오더·컬러, 칸 = 날짜 (공정 막대 + 날짜 메모). 데스크탑 전용
// - 상세창 / 염가공 LOT 편집창은 이 페이지가 띄운다 (표·간트·모바일·상세창 공용)
// - 메인 / 샘플은 화면 둘 (대표님 요청 2026-12-30 '페이지를 구분해서 관리'): 생산 ▾ '생산 현황 · 메인' / '생산 현황 · 샘플'
//   이 부품 하나를 screenKey('main' | 'sample')로 나눠 씀 — 예전 툴바 [전체 · 메인 · 샘플]은 없앰 (제목 옆 [메인 | 샘플]은 화면을 옮기는 버튼)
//   · 칸 보이기/숨기기 · 칸 폭 · 정렬 · 현황표/간트 · 글자 크기 · 주말 숨기기를 화면마다 따로 기억 (이 컴퓨터 — 처음엔 나누기 전 값 그대로, utils/screenPref)
//   · 새 줄은 이 화면의 구분만 (메인 = 메인 / 샘플 = 신제품 · 재샘플 — constants PRODUCTION_SCREENS.kinds)
//   · 찾는 오더가 다른 화면에 있으면 '샘플 화면에 2건 있어요' [샘플에서 보기], [구분 바꾸기]로 옮겨 가면 어디로 갔는지 안내 (ScreenHint)
// - 설계서 샘플 오더 (대표님 요청 2026-10-10): 설계서 EZ-TEX O/D NO. 등록으로 만든 샘플 오더는 '설계서' 표시
//   → 설계서 열기 · 아이템화 · Drop · 복원 (개발/설계 현황과 같은 함수 — sheetActions)
// - 샘플 끝 상태 (대표님 결정 2026-10-10): 샘플은 아이템화 아니면 Drop 으로 끝남
//   · 연결 샘플 오더를 '완료'로 바꾸면 '샘플 끝내기' 창 ([아이템화] [Drop] [오더만 완료])
//   · 오더만 완료하고 설계서가 아직 아이템화·Drop 전이면 '아이템화 대기' — '진행 중' 목록에 남음
//   · Drop 으로 닫힌 오더를 '진행중'·'보류'로 바꾸려 하면 설계서 복원으로 (설계서·의뢰도 같이 돌아오게)
// - focusRequest: 홈 · 개발/설계 현황 · 비축사에서 넘어오면 그 오더 번호로 찾아서 보여 줌 (전체 탭) — 화면이 이미 열려 있어도 그대로 받음
// - 오더 마무리 (대표님 요청 2026-10-14): 원사재고정리 · EZTEX 재고정리 · EZTEX 종결 (3개를 다 체크하면 자동 완료)
//   · 출고 끝 = 완료 (대표님 요청 2026-11-09 '마무리가 안 됐더라도 일단 완료로 — 마무리 안 된 건 [마무리 안 됨]에서')
//     출고가 다 끝나면 자동 '완료'(useOrder — orderModel.applyShipComplete), 손으로 '완료'할 때도 마무리 창 없이 바로
//   · 출고는 다 끝났는데 아직 완료 전인 오더 = '마무리 대기' (위 요약 [완료로 넘기기] · order# 칸) — 규칙이 생기기 전 오더 · 손으로 되돌린 오더
//   · 지금 보는 목록에 있던 오더는 상태가 바뀌어도 그 자리에 (탭 · 구분 · 검색을 바꾸면 정리 — 2026-11-09 검토)
// - LOT 창: 원단 스펙(예상 YD 환산) = 원단 보관함 → 오더 값 → 같은 Article 원단 → 설계서 최종 스펙 (yieldSpecOf)
// - 원사 창 (v11 — 대표님 요청 2026-10-14): 사종 · 원사처 · 원사염색 염색처 제안 + 오더 article# 원단의 원사 (yarnHelpers)
// - 구분 — 메인 / 신제품 / 재샘플 (대표님 요청 2026-10-19 '샘플/메인을 함부로 바꿀 수 있으면 안 됨')
//   · [+ 오더 추가 ▾]에서 고르고, order# 를 넣어 저장되면 잠김 → 바꾸려면 ⋯ 메뉴 [구분 바꾸기] (사유 — OrderKindDialog)
//   · 신제품 = 설계서 → 아이템화 또는 Drop. 설계서가 없으면 ⋯ 메뉴 [새 설계서 작성] · [작성 중인 설계서 연결] (LinkSheetDialog)
//   · 재샘플 = 기존 아이템을 한 번 더 — article# 에서 아이템을 골라야 '완료'
//   · 예전 샘플 중 종류를 모르는 것 = '종류 미정' (눌러서 한 번 고름)
// - [마무리 안 됨 N] (대표님 요청 2026-10-19 '마무리 안 된 것만 모아서 나중에 처리'): 출고가 다 끝났거나 완료된 오더 중
//   마무리 3개가 남은 것만 (orderModel.isClosingOutstanding — 나중에 대시보드도 같은 규칙). 켜면 상태 탭 대신 이 목록,
//   현황표는 공정 칸을 접고 출고 · 마무리 · 상태 칸을 color 바로 옆에 (검색은 그대로 걸림 · 버튼을 다시 누르거나
//   상태 탭을 누르면 꺼짐)
// - 정렬 (대표님 요청 2026-11-08): 기본 order# 내림차순 · 오름차순 · 등록순 · 납기순, 마지막 선택을 기억
//   현황표 새 줄은 정렬과 상관없이 한곳에 (내림차순이면 맨 위) — 저장되는 순간 줄이 튀어 가지 않게 (newRowIds)
// ============================================================

// 마지막 선택 기억 (이 컴퓨터 — 현황표/간트 · 정렬, 메인 / 샘플 화면마다 따로 '이름.main' · '이름.sample')
//  list 에 없는 값이거나 저장 못 하는 환경이면 기본값. 그 화면에서 아직 안 골랐으면 나누기 전 값
const loadPref = (key, screenKey, list, fallback) => {
  const v = readPref(`${key}.${screenKey}`, key);
  return list.some(x => x.key === v) ? v : fallback;
};
const savePref = (key, screenKey, value) => {
  try { localStorage.setItem(`${key}.${screenKey}`, value); } catch { /* 저장 불가 환경은 무시 */ }
};

// 화면 색 — 메인 · 샘플을 한눈에 (구분 표시 색과 같은 계열: 메인 청록 · 샘플 보라)
const SCREEN_TONE = {
  main:   { icon: 'from-teal-500 to-cyan-600',     on: 'bg-teal-600 text-white shadow-sm' },
  sample: { icon: 'from-purple-500 to-fuchsia-600', on: 'bg-purple-600 text-white shadow-sm' },
};

// 데스크탑 보기 (현황표 / 간트) — 마지막 선택을 기억
const VIEWS = [
  { key: 'sheet', label: '현황표', Icon: FileSpreadsheet },
  { key: 'gantt', label: '간트',   Icon: ChartGantt },
];
const LS_VIEW = 'grubig.production.view';

// awaiting = '아이템화 대기' (오더는 완료했지만 설계서가 아직 아이템화·Drop 전) → '진행 중'에 남겨 둠
const STATUS_TABS = [
  { key: 'open',      label: '진행 중', match: (o, awaiting) => o.status !== 'completed' || awaiting },
  { key: 'completed', label: '완료',    match: (o, awaiting) => o.status === 'completed' && !awaiting },
  { key: 'all',       label: '전체',    match: () => true },
];

// 정렬 — 기본 order# 내림차순 (대표님 요청 2026-11-08), 마지막 선택을 기억
//  newRowsOnTop: 현황표 새 줄 · [+ 오더 추가] 줄을 맨 위에 (최근 번호가 위에 오는 정렬이라서)
const SORTS = [
  { key: 'number_desc', label: 'order# 내림차순', newRowsOnTop: true },
  { key: 'number_asc',  label: 'order# 오름차순' },
  { key: 'created',     label: '등록순' },
  { key: 'due',         label: '납기순' },
];
const DEFAULT_SORT = 'number_desc';
const LS_SORT = 'grubig.production.sort';

// [글자 크기] — 현황표 · 간트 전체(글자 · 칸 폭)를 엑셀 확대처럼 (대표님 요청 2026-12-03 '글씨가 작아서 잘 안 보여')
//  처음엔 '크게', 마지막 선택을 이 컴퓨터가 기억 (hooks/useZoomPref · components/common/ZoomToggle — 개발/설계 현황과 공용). 모바일 카드는 그대로
const LS_ZOOM = 'grubig.production.zoom';

// 지금 보는 목록에 남겨 둔 오더가 없을 때 (useMemo 의존값이 매번 바뀌지 않게 하나만)
const NO_IDS = new Set();

// 검색 대상: order#·article#·detail·buyer·메모·컬러명·외주처(공정·염색소·검사처) (+ 연결된 설계서의 개발번호·원단명)
//  (메모는 컬러마다 — 2026-12-29)
//  + 구분 글자(메인·신제품·재샘플·종류 미정)와 할 일('설계서 없음'·'아이템 선택') — 위 요약 칸의 건수를 검색으로 모아 보기
const searchText = (o, sheetInfo) => [
  o.orderNumber, o.articleNo, o.detail, o.customer, o.dyeVendor, o.inspectVendor,
  ...(o.colors || []).flatMap(c => [c.name, c.notes]),
  ...Object.values(o.steps || {}).map(s => s?.vendor),
  ...(o.yarnOrders || []).flatMap(y => [y.name, y.vendor]),
  sheetInfo?.devOrderNo, sheetInfo?.sheet?.fabricName,
  getOrderKindMeta(o).label, ORDER_KIND_TODOS[getOrderKindTodo(o)]?.label,
].filter(Boolean).join(' ').toLowerCase();

// order# 는 숫자 부분을 숫자 크기로 (F-26M9 → F-26M20). 같은 해 안에서는 글자 순서라 S(샘플)가 M(메인) 뒤
const sortOrders = (list, sortKey) => {
  const byNumber = (a, b) => String(a.orderNumber).localeCompare(String(b.orderNumber), undefined, { numeric: true });
  const byCreatedAt = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  const sorted = [...list];
  if (sortKey === 'due') {
    sorted.sort((a, b) => (a.finalDueDate || '9999-99-99').localeCompare(b.finalDueDate || '9999-99-99')
      || byCreatedAt(a, b) || byNumber(a, b));
  } else if (sortKey === 'number_asc') {
    sorted.sort((a, b) => byNumber(a, b) || byCreatedAt(a, b));
  } else if (sortKey === 'number_desc') {
    sorted.sort((a, b) => byNumber(b, a) || byCreatedAt(b, a));
  } else {
    sorted.sort((a, b) => byCreatedAt(a, b) || byNumber(a, b));
  }
  return sorted;
};

export const OrderListPage = ({
  screenKey = 'main',   // 'main' | 'sample' — 어느 화면인지 (constants PRODUCTION_SCREENS)
  onOpenScreen,         // (screenKey, { search }?) => 다른 쪽 화면 열기 — search 를 주면 그 글자로 찾아서
  orders = [],          // v8 정규화된 저장 오더 (메인 · 샘플 모두 — 이 화면 것만 고르는 건 여기서)
  drafts = [],          // order# 입력 전 새 줄 (메인 · 샘플 모두)
  actions,              // useOrder().orderActions
  masters = {},         // { knittingFactories, dyeingFactories, yarnSuppliers }
  stepDefs,             // 공정 목록 (기본 + 추가 공정, 흐름 순서) — App 의 getStepDefs(productionSteps)
  customSteps = [],     // 추가 공정 설정 [{ key, label, after, vendorLabel }]
  onSaveCustomSteps,    // 추가 공정 저장 (list) => Promise<boolean>
  savedFabrics = [],
  yarnLibrary = [],     // 원사 라이브러리 — 원사 창 사종 제안 · 원단 원사 이름
  partners = [], savePartner, deletePartner, makeEmptyPartner,
  designSheets,         // 설계서 (샘플 오더의 '설계서' 표시·아이템화)
  mainDetails = [],     // 메인/QC 디테일 시트 — 상세창 '메인/QC 결과' (2026-11-24)
  devRequests,          // 설계서의 바이어 이름 · 샘플 Drop 때 같이 Drop 할 개발 의뢰
  // { open(sheetId), itemize(sheetId), drop(sheetId), dropWithDev(devId, sheetId, reason, memo), restore(sheetId, opts),
  //   syncEztex(sheetId, order#) } — App 의 설계서 훅 함수
  sheetActions = null,
  stockYarns = [],      // 생산 ▾ 비축사 — 원사 창 [비축사에서 가져오기] (2026-12-20)
  focusRequest = null,  // { search, nonce } — '생산 현황에서 이 오더 보기' / { closing: true, nonce } — 홈 '마무리 안 됨' (이 화면 것만 받음)
  onFocusHandled,
  onMakeTestRequest = null, // (order, color) => 생산 ▾ 시험성적서로 — 컬러 '시험성적서' 창 [시험 의뢰서 만들기] (2026-11-29)
}) => {
  const screen = productionScreenOf(screenKey);
  const otherScreen = PRODUCTION_SCREENS.find(s => s.key !== screen.key);
  // 이 화면의 오더 · 새 줄만 (설계서 연결 · 외주처 제안처럼 전체가 필요한 곳은 orders 그대로)
  const screenOrders = useMemo(() => orders.filter(o => screenKeyOfOrder(o) === screen.key), [orders, screen.key]);
  const screenDrafts = useMemo(() => drafts.filter(d => screenKeyOfOrder(d) === screen.key), [drafts, screen.key]);

  const [view, setView] = useState(() => loadPref(LS_VIEW, screen.key, VIEWS, 'sheet'));
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('open');
  const [sortKey, setSortKey] = useState(() => loadPref(LS_SORT, screen.key, SORTS, DEFAULT_SORT));
  const { zoomKey, zoom, setZoomKey } = useZoomPref(`${LS_ZOOM}.${screen.key}`, 'large', LS_ZOOM); // [글자 크기] (2026-12-03)
  // 이 화면에서 만든 새 줄 id (만든 순서) — 현황표가 정렬과 상관없이 한곳(내림차순이면 맨 위, 아니면 맨 아래)에 모아 둠
  //  → order# 를 넣어 저장되는 순간 정렬 자리로 튀어 가 입력하던 줄이 사라져 보이지 않게 (2026-11-08)
  //  정렬을 바꾸거나 상태 탭을 누르면 비워져서 제자리로
  const [newRowIds, setNewRowIds] = useState([]);
  const [closingView, setClosingView] = useState(false); // [마무리 안 됨] 보기 (2026-10-19 · 홈에서 바로 — 2026-12-20)
  const [detailOrderId, setDetailOrderId] = useState(null);
  const [lotTarget, setLotTarget] = useState(null);          // { orderId, colorId, rect }
  const [pendingFocusOrderId, setPendingFocusOrderId] = useState(null);

  const [moved, setMoved] = useState(null);                  // [구분 바꾸기]로 다른 화면으로 옮겨 간 오더 { orderNumber }

  // 다른 화면에서 넘어온 '이 오더 보기' · '마무리 안 됨' — 이 화면이 이미 열려 있어도 받음 (nonce 가 새것일 때 한 번 — 2026-12-30)
  const [focusSeen, setFocusSeen] = useState(null);
  if (focusRequest && focusRequest.nonce !== focusSeen) {
    setFocusSeen(focusRequest.nonce);
    setSearch(focusRequest.search || '');
    setClosingView(!!focusRequest.closing);
    if (!focusRequest.closing) setStatusTab('all');
    setNewRowIds([]);
    setDetailOrderId(null);
    setLotTarget(null);
    setMoved(null);
  }
  // 받았으면 App 에서 지움 (다시 들어올 때 또 검색되지 않게)
  useEffect(() => {
    if (focusRequest) onFocusHandled?.();
  }, [focusRequest, onFocusHandled]);

  // ---------- 설계서 (샘플 오더) ----------
  // 입력 창 보조 값 (설계서 · 원단 찾기 · 예상 YD 스펙 · 원사 창 제안 · 외주처 자동완성) — 홈 대시보드와 같은 훅 (2026-12-20)
  const {
    sheetById, fabricById, fabricByArticle, yieldSpecOf, yarnHelpers, dyeVendorOptions, inspectVendorOptions,
  } = useOrderEditHelpers({ orders, drafts, designSheets, savedFabrics, yarnLibrary, stockYarns, masters });
  const devById = useMemo(() => new Map((devRequests || []).map(d => [d.id, d])), [devRequests]);
  // 오더에 연결된 설계서 요약 (없거나 지워졌으면 null)
  //  dropClosed: 이 오더가 설계서 Drop 으로 닫힘 / awaiting: '아이템화 대기' (오더는 완료, 설계서는 아직 아이템화·Drop 전)
  const sheetInfoOf = useCallback((order) => {
    if (!order?.linkedSheetId) return null;
    const sheet = sheetById.get(order.linkedSheetId);
    if (!sheet) return null;
    const dev = sheet.devRequestId ? devById.get(sheet.devRequestId) : null;
    const dropped = sheet.status === 'dropped';
    const articled = sheet.stage === 'articled';
    const dropClosed = isDropClosed(order);
    return {
      sheet,
      dropped,
      articled,
      dropClosed,
      awaiting: order.status === 'completed' && !dropClosed && !dropped && !articled,
      devOrderNo: sheet.devOrderNo || '',
      buyerName: dev?.buyerName || '',
      stageLabel: DESIGN_STAGES.find(s => s.key === sheet.stage)?.label || '',
    };
  }, [sheetById, devById]);
  const isAwaiting = useCallback((o) => !!sheetInfoOf(o)?.awaiting, [sheetInfoOf]);
  const sheetLabelOf = (sheet) => formatSheetLabel(sheet);
  // 설계서와 다른 샘플 오더 (article# · detail · 폭 · GSM) → 위 '설계서와 다름' [설계서대로 맞추기] (대표님 결정 2026-12-03 — 설계서가 기준)
  //  예전에 따로 고친 것 — 맞춘 뒤엔 설계서를 고칠 때 저절로 같이 감. diffs: 다른 칸 (확인 창에 보여 줌)
  const sheetMismatches = useMemo(
    () => screenOrders
      .map(o => {
        const info = sheetInfoOf(o);
        return { order: o, info, diffs: info ? sheetFieldDiffs(o, info.sheet) : [] };
      })
      .filter(m => m.diffs.length > 0),
    [screenOrders, sheetInfoOf]
  );

  // ---------- detail 둘째 줄 '내폭/외폭 · GSM' (대표님 요청 2026-12-03) ----------
  //  ① LOT 창에서 직접 넣은 스펙(specManual) — 예상 YD 가 실제로 쓰는 값
  //  ② 설계서 샘플 = 설계서 최종 스펙 (값이 있을 때) ③ 연결된 원단 → 같은 Article 원단 ④ 오더에 저장된 값
  //  반환: { text: '56/58" · 220g', source: 'manual' | 'sheet' | 'fabric' | 'order' } | null (현황표 · 상세창 — 글자 옆 출처 안내)
  //  (리팩토링 · 디버깅 2026-12-03 — 예전엔 오더 값인데도 '원단 관리'라고 보였음)
  const detailSpecOf = useCallback((order) => {
    if (!order) return null;
    const pick = (spec, source) => {
      const text = formatFabricSpec(spec);
      return text ? { text, source } : null;
    };
    const own = { widthFull: order.widthFull, gsm: order.gsm };
    if (order.specManual) {
      const manual = pick(own, 'manual');
      if (manual) return manual;
    }
    const sheet = order.linkedSheetId ? sheetById.get(order.linkedSheetId) || null : null;
    const fromSheet = sheet ? pick(sheetSpecOf(sheet), 'sheet') : null;
    if (fromSheet) return fromSheet;
    const artKey = String(order.articleNo || '').replace(/\s+/g, '').toLowerCase();
    const fabric = (order.linkedFabricId ? fabricById.get(order.linkedFabricId) : null)
      || (artKey ? fabricByArticle.get(artKey) : null);
    const fromFabric = fabric ? pick({ widthCut: fabric.widthCut, widthFull: fabric.widthFull, gsm: fabric.gsm }, 'fabric') : null;
    return fromFabric || pick(own, 'order');
  }, [sheetById, fabricById, fabricByArticle]);

  // 아이템화 — 설계서에 Article·최종 스펙·혼용률 100% 가 없으면 막히므로 먼저 확인하고 설계서를 열어 줌
  //  확인 창 한 번 (원단이 새로 등록되고 오더가 닫힘 — 아직 끝나지 않은 공정이 있으면 같이 알려 줌)
  //  확인 뒤는 개발/설계 현황과 같은 함수 (setStage → 원단 등록 → 이 오더 article# 연결·완료)
  //  opts.skipConfirm: '샘플 끝내기' 창에서 이미 아이템화를 고른 경우
  const itemizeSheet = async (sheetId, { skipConfirm = false } = {}) => {
    const sheet = sheetById.get(sheetId);
    if (!sheet || !sheetActions?.itemize) return false;
    const ci = sheet.costInput || {};
    const missing = [
      !String(sheet.articleNo || '').trim() && 'Article 번호',
      (!ci.gsm || !ci.widthCut || !ci.widthFull) && '최종 스펙 (GSM·내폭·외폭)',
      !isYarnRatioComplete(sheet.yarns) && `원사 혼용률 합계 100% (지금 ${sumYarnRatio(sheet.yarns)}%)`,
    ].filter(Boolean);
    if (missing.length > 0) {
      const open = window.confirm(
        `아이템화하려면 설계서에 이 값이 있어야 해요:\n· ${missing.join('\n· ')}\n\n설계서를 열어서 채울까요?`
      );
      if (open) sheetActions?.open?.(sheetId);
      return false;
    }
    if (!skipConfirm) {
      const order = orders.find(o => String(o.linkedSheetId || '') === String(sheetId));
      const openWork = getOpenWork(order, stepDefs);
      const ok = window.confirm(
        `설계서 '${sheetLabelOf(sheet)}'를 아이템화할까요?\n\n`
        + `· 원단 관리에 Article ${sheet.articleNo}(으)로 등록되고 설계서와 연결돼요.\n`
        + `· 샘플 오더${order ? `(${order.orderNumber})` : ''}는 article#가 그 원단으로 연결되고 '완료'로 닫혀요.`
        + (openWork.length ? `\n\n⚠ 아직 끝나지 않은 공정이 있어요: ${openWork.join(', ')}` : '')
      );
      if (!ok) return false;
    }
    return sheetActions.itemize(sheetId);
  };

  // ---------- 샘플 끝내기 창 (연결 샘플 오더를 '완료'로 바꿀 때) ----------
  const [closeTarget, setCloseTarget] = useState(null); // { orderId, sheetId }
  const closeOrder = closeTarget ? orders.find(o => o.id === closeTarget.orderId) || null : null;
  const closeSheet = closeTarget ? sheetById.get(closeTarget.sheetId) || null : null;

  // ---------- 샘플 Drop (대표님 결정 2026-10-10 — 개발 의뢰가 있는 설계서면 의뢰도 같이 Drop) ----------
  //  의뢰가 살아 있으면 개발/설계 현황과 같은 Drop 사유 창 → 의뢰·설계서·샘플 오더 같이 (App.dropDevWithSheet)
  //  자체개발(의뢰 없음)·의뢰가 이미 Drop 이면 설계서만 (확인 창은 설계서 훅)
  //  반환: 창을 열었거나 Drop 했으면 true (메뉴 닫기)
  const [dropTarget, setDropTarget] = useState(null); // { sheetId, devId }
  const requestSampleDrop = async (sheetId) => {
    const sheet = sheetById.get(sheetId);
    if (!sheet) return false;
    const dev = sheet.devRequestId ? devById.get(sheet.devRequestId) : null;
    const live = sheet.status !== 'dropped' && sheet.stage !== 'articled';
    if (dev && dev.status !== 'rejected' && live && sheetActions?.dropWithDev) {
      setDropTarget({ sheetId, devId: dev.id });
      return true;
    }
    return sheetActions?.drop ? sheetActions.drop(sheetId) : false;
  };
  const dropSheet = dropTarget ? sheetById.get(dropTarget.sheetId) || null : null;
  const dropDev = dropTarget ? devById.get(dropTarget.devId) || null : null;
  const dropOrderNo = dropTarget
    ? (orders.find(o => String(o.linkedSheetId || '') === String(dropTarget.sheetId))?.orderNumber || '')
    : '';
  // 같은 의뢰의 아이템(설계서) 전부 — 둘 이상이면 Drop 창에서 '이 아이템만 · 의뢰 전체'를 고름 (2026-12-18 '1 개발넘버로 2아이템')
  const dropItems = useMemo(() => (dropDev ? liveSheetsOfDev(dropDev, designSheets) : []), [dropDev, designSheets]);
  const confirmSampleDrop = async (reason, memo, scope = 'all') => {
    if (!dropTarget || !sheetActions?.dropWithDev) return;
    const ok = await sheetActions.dropWithDev(dropTarget.devId, dropTarget.sheetId, reason, memo, scope);
    if (ok) setDropTarget(null);
  };

  // ---------- 설계서 없는 신제품 샘플 (대표님 요청 2026-10-19 '개발/설계 현황을 거치지 않더라도 설계서 작성해서 아이템화') ----------
  //  [새 설계서 작성] = 오더 값(EZ-TEX O/D NO. = order# · 원단명 = detail · 납기)을 채운 설계서 창 → 저장하면 이 오더와 연결
  //  [작성 중인 설계서 연결] = 아직 생산 현황 샘플 오더가 없는 진행 중 설계서를 골라 이 오더 번호로 EZ-TEX [등록]
  const [linkTarget, setLinkTarget] = useState(null); // { orderId } — 설계서 연결 창
  const linkOrder = linkTarget ? orders.find(o => o.id === linkTarget.orderId) || null : null;
  const openNewSheetFor = (orderId) => {
    const order = orders.find(o => o.id === orderId);
    if (!order || !sheetActions?.create) return false;
    sheetActions.create(order);
    return true;
  };
  // 고를 수 있는 설계서: Drop · 아이템화 빼고, 이미 생산 현황 샘플 오더와 연결된 것 빼고 (EZ-TEX 번호가 같은 설계서는 맨 위)
  const linkCandidates = useMemo(() => {
    if (!linkOrder) return [];
    const linkedSheetIds = new Set(orders.map(o => String(o.linkedSheetId || '')).filter(Boolean));
    const no = String(linkOrder.orderNumber || '').trim().toUpperCase();
    return (designSheets || [])
      .filter(s => s && s.id && s.status !== 'dropped' && s.stage !== 'articled' && !linkedSheetIds.has(String(s.id)))
      .map(s => {
        const dev = s.devRequestId ? devById.get(s.devRequestId) : null;
        return {
          sheet: s,
          devOrderNo: s.devOrderNo || '',
          buyerName: dev?.buyerName || '',
          stageLabel: DESIGN_STAGES.find(st => st.key === s.stage)?.label || '',
          sameNumber: !!no && String(s.eztexOrderNo || '').trim().toUpperCase() === no,
        };
      })
      .sort((a, b) => (Number(b.sameNumber) - Number(a.sameNumber))
        || String(b.sheet.updatedAt || b.sheet.createdAt || '').localeCompare(String(a.sheet.updatedAt || a.sheet.createdAt || '')));
  }, [linkOrder, orders, designSheets, devById]);
  const linkSheetToOrder = async (sheetId) => {
    if (!linkOrder || !sheetActions?.link) return false;
    return sheetActions.link(sheetId, linkOrder.orderNumber);
  };

  // 표·간트·상세창·모바일에 같이 넘기는 묶음
  //  newSheet(orderId) · pickSheet(orderId): 설계서 없는 신제품 — 나머지는 설계서 id 로 (설계서가 연결된 샘플)
  const sheetLink = {
    infoOf: sheetInfoOf,
    open: sheetActions?.open,
    itemize: sheetActions?.itemize ? itemizeSheet : undefined,
    drop: sheetActions?.drop ? requestSampleDrop : undefined,
    restore: sheetActions?.restore,
    newSheet: sheetActions?.create ? openNewSheetFor : undefined,
    pickSheet: sheetActions?.link ? (orderId) => setLinkTarget({ orderId }) : undefined,
  };

  // ---------- 구분 바꾸기 / 샘플 종류 정하기 (⋯ 메뉴 · 상세창 · '종류 미정' 표시 — 사유는 변경 이력에) ----------
  const [kindTarget, setKindTarget] = useState(null); // { orderId }
  const kindOrder = kindTarget ? orders.find(o => o.id === kindTarget.orderId) || null : null;

  // ---------- 오더 '완료' (재샘플 아이템 → 설계서 없음 확인 → 샘플 끝내기 → 완료) ----------
  //  판단은 orderModel.getCompleteCheck 한 곳에서 (useOrder 저장 · 출고 끝 / 마무리 자동 완료와 같은 규칙 — 2026-10-19 검토)
  //  0) 완료할 수 없으면(재샘플인데 아이템을 안 고름) 막음 (알림은 useOrder — 대표님 결정 2026-10-19)
  //  1) 설계서가 없는 신제품이면 먼저 한 번 묻기 (설계서가 없으면 아이템화를 못 함 — 나중에 붙이면 '아이템화 대기')
  //  2) 설계서가 아직 아이템화·Drop 전인 샘플이면 샘플 끝내기 창
  //  3) 그 밖은 바로 완료 — 마무리 체크가 남아도 (대표님 요청 2026-11-09 — 마무리는 [마무리 안 됨]에서, 남은 개수는 useOrder 알림)
  const completeOrder = async (id) => {
    const order = orders.find(o => o.id === id);
    if (!order) return actions.setOrderField(id, 'status', 'completed');
    const check = getCompleteCheck(order);
    if (check.block) return actions.setOrderField(id, 'status', 'completed'); // useOrder 가 막고 알림
    if (check.noSheet && !window.confirm(
      `'${order.orderNumber}'는 신제품 샘플인데 설계서가 없어요. 설계서가 없으면 아이템화(원단 등록)를 할 수 없어요.\n\n`
      + "설계서 없이 완료할까요? (나중에 ⋯ 메뉴(또는 상세창)에서 설계서를 붙이면 '아이템화 대기'로 보여요)"
    )) return false;
    const info = sheetInfoOf(order);
    if (info && !info.dropped && !info.articled) {
      setCloseTarget({ orderId: id, sheetId: info.sheet.id });
      return true;
    }
    return actions.setOrderField(id, 'status', 'completed');
  };

  // [완료로 넘기기] — 출고가 다 끝났는데 아직 완료 전인 오더('마무리 대기' — 진행중 · 보류)를 한 번에 '완료' (대표님 요청 2026-11-09)
  //  이 화면(메인 / 샘플)의 오더만 · 재샘플 아이템이 없는 건 useOrder 가 건너뛰고 알림
  const handleCompleteShipped = async () => {
    const targets = screenOrders.filter(isClosingPending);
    if (!targets.length || !actions.completeShippedOrders) return;
    const names = targets.slice(0, 12).map(o => o.orderNumber).join(', ') + (targets.length > 12 ? ` 외 ${targets.length - 12}건` : '');
    if (!window.confirm(
      `출고가 다 끝났는데 아직 완료 전인 오더(진행중 · 보류) ${targets.length}건을 '완료'로 넘길까요?\n${names}\n\n`
      + '· 마무리(원사재고정리 · EZTEX 재고정리 · EZTEX 종결)는 나중에 위 [마무리 안 됨]에서 체크하면 돼요.\n'
      + "· 설계서 샘플은 아이템화 · Drop 전까지 '아이템화 대기'로 진행 중에 보여요.\n"
      + '· 출고 체크를 풀면 다시 진행중으로 돌아가요.'
    )) return;
    await actions.completeShippedOrders(targets.map(o => o.id));
  };

  // [설계서대로 맞추기] — 설계서와 다른 샘플 오더(article# · detail · 폭 · GSM)를 한 번에 설계서 값으로 (대표님 결정 2026-12-03)
  //  article# 는 설계서가 비었으면 빈칸 (대표님 결정), detail · 폭 · GSM 은 설계서에 값이 있을 때만
  const handleAlignSheet = async () => {
    const targets = sheetMismatches;
    if (!targets.length || !actions.alignSheetOrders) return;
    const shown = (v) => (v === '' || v === null || v === undefined ? '(빈칸)' : v);
    const lines = targets.slice(0, 10).map(({ order, diffs }) => (
      `· ${order.orderNumber}: ${diffs.map(d => `${d.label} ${shown(d.from)} → ${shown(d.to)}`).join(' / ')}`
    ));
    if (targets.length > 10) lines.push(`… 외 ${targets.length - 10}건`);
    if (!window.confirm(
      `설계서와 다른 샘플 오더 ${targets.length}건을 설계서대로 맞출까요?\n${lines.join('\n')}\n\n`
      + '· article# = 설계서 Article (설계서가 비어 있으면 빈칸)\n'
      + '· detail = 설계서 원단명 · GSM · 외폭 = 설계서 최종 스펙 (설계서에 값이 있을 때만)\n'
      + '· 바뀐 내용은 오더마다 변경 이력에 남아요.\n'
      + '· 앞으로는 설계서를 고치면 샘플 오더도 저절로 따라와요.'
    )) return;
    await actions.alignSheetOrders(targets.map(m => m.info.sheet));
  };

  // ---------- 설계서 → 샘플 오더 article# · detail (대표님 결정 2026-12-03 — 설계서가 기준) ----------
  //  설계서와 연결된 샘플 오더의 article# · detail 은 설계서를 따라오기만 함 → 여기서는 못 고치고 설계서를 열어 줌
  //  (현황표 · 상세창 칸은 잠겨 있어서 보통은 안 옴 — 다른 길로 고치려 할 때 막는 곳)
  //  what: 'article#' | 'detail'
  const askOpenSheetFor = (info, order, what) => {
    const src = what === 'detail' ? '원단명' : 'Article';
    const cur = String((what === 'detail' ? info.sheet.fabricName : info.sheet.articleNo) || '').trim();
    if (window.confirm(
      `'${order?.orderNumber || ''}'는 설계서와 연결된 샘플이에요. ${what} 칸은 설계서 ${src}을 따라와요 (지금 설계서 ${src}: ${cur || '비어 있음'}).\n\n`
      + `바꾸려면 설계서에서 ${src}을 고쳐 주세요 — 저장하면 여기도 같이 바뀌어요.\n설계서를 열까요?`
    )) sheetActions?.open?.(info.sheet.id);
    return false;
  };

  // ---------- 오더 수정 (설계서 샘플 오더 규칙을 얹은 actions — 표·간트·상세창·모바일 공용) ----------
  //  오더상태: Drop 으로 닫힌 샘플을 다시 열려면 설계서 복원 / '완료'로 → completeOrder (재샘플 아이템 · 샘플 끝내기)
  //  order#: 설계서 샘플 오더면 설계서 EZ-TEX O/D NO.도 같이 바꿈 (번호가 어긋나지 않게 — 설계서 변경 이력에 남음)
  //  article# · detail: 설계서 샘플 오더면 못 고침 — 설계서 Article · 원단명에서 (2026-12-03)
  const setOrderField = async (id, field, value) => {
    const order = orders.find(o => o.id === id);
    const info = sheetInfoOf(order);
    if (field === 'articleNo' && info) return askOpenSheetFor(info, order, 'article#');
    if (field === 'detail' && info) return askOpenSheetFor(info, order, 'detail');
    if (field === 'status' && order && value !== order.status) {
      if (info?.dropped && value !== 'completed') {
        if (!sheetActions?.restore) return false;
        return sheetActions.restore(info.sheet.id, {
          lead: `Drop된 샘플은 설계서를 복원해야 다시 진행할 수 있어요 (오더 ${order.orderNumber}).\n\n`,
        });
      }
      if (value === 'completed') return completeOrder(id);
    }
    const ok = await actions.setOrderField(id, field, value);
    if (field === 'orderNumber' && ok && info && sheetActions?.syncEztex) {
      const no = String(value || '').trim().toUpperCase();
      if (no && no !== String(info.sheet.eztexOrderNo || '').trim().toUpperCase()) {
        await sheetActions.syncEztex(info.sheet.id, no);
      }
    }
    return ok;
  };
  // article# 칸에서 원단 보관함 원단 고르기 — 설계서 샘플 오더면 못 고름 (article# 는 설계서 Article 을 따라옴, 2026-12-03)
  const setFabric = (id, fabric) => {
    const order = orders.find(o => o.id === id);
    const info = sheetInfoOf(order);
    if (info) return askOpenSheetFor(info, order, 'article#');
    return actions.setFabric(id, fabric);
  };
  // 오더 삭제 — 설계서 샘플 오더면 지운 뒤 설계서가 어떻게 되는지 확인 창에 같이
  const deleteOrder = (id) => {
    const info = sheetInfoOf(orders.find(o => o.id === id));
    if (!info) return actions.deleteOrder(id);
    const label = sheetLabelOf(info.sheet);
    const note = (info.dropped || info.articled)
      ? `설계서(${label})와 연결된 샘플 오더예요. 설계서는 그대로 남고 연결만 없어져요.`
      : `설계서(${label})와 연결된 샘플 오더예요. 지우면 설계서는 개발/설계 현황으로 돌아가요 (EZ-TEX 번호로 다시 올릴 수 있어요).\n`
        + '샘플을 그만두는 거라면 지우지 말고 ⋯ 메뉴(또는 상세창)의 Drop을 써 주세요.';
    return actions.deleteOrder(id, { note });
  };
  // 툴바 정렬 (마지막 선택을 기억) — 방금 넣은 새 오더도 정렬 자리로
  const changeSort = (k) => {
    setSortKey(k);
    setNewRowIds([]);
    savePref(LS_SORT, screen.key, k);
  };

  // requestKindChange(id): [구분 바꾸기] · '종류 미정' 고르기 창 열기 (표·간트·상세창·모바일 공용)
  //  새 줄 구분(actions.setDraftKind)은 이 화면에서 넣을 수 있는 것 안에서만 고름 (screen.kinds)
  const pageActions = {
    ...actions,
    setOrderField,
    setFabric,
    deleteOrder,
    makeTestRequest: onMakeTestRequest,
    requestKindChange: (id) => setKindTarget({ orderId: id }),
  };
  // [구분 바꾸기] 저장 — 메인 ↔ 샘플이 바뀌면 이 화면에서 빠지고 다른 화면으로 가므로 어디로 갔는지 안내 (2026-12-30)
  const saveOrderKind = async (order, kind, reason) => {
    const ok = await actions.changeOrderKind(order.id, kind, reason);
    if (ok !== false && screenKeyOfOrder(getOrderKindMeta(kind)) !== screen.key) {
      setMoved({ orderNumber: order.orderNumber });
      setDetailOrderId(null);
    }
    return ok;
  };

  // ---------- 필터 / 정렬 ----------
  // 숫자는 모두 이 화면(메인 / 샘플) 안에서. 제목 옆 [메인 | 샘플] 숫자만 두 화면의 '진행 중' 오더 수
  const sortMeta = SORTS.find(s => s.key === sortKey) || SORTS[0];
  const statusTabMeta = STATUS_TABS.find(t => t.key === statusTab) || STATUS_TABS[0];
  // 지금 보는 목록에 드는 오더인지 — [마무리 안 됨] 보기면 상태 탭 대신 '마무리 안 됨' 오더만
  const inListScope = useCallback(
    (o) => (closingView ? isClosingOutstanding(o) : statusTabMeta.match(o, isAwaiting(o))),
    [closingView, statusTabMeta, isAwaiting]
  );
  const counts = useMemo(() => Object.fromEntries(
    STATUS_TABS.map(t => [t.key, screenOrders.filter(o => t.match(o, isAwaiting(o))).length])
  ), [screenOrders, isAwaiting]);
  const openCounts = useMemo(() => {
    const n = { main: 0, sample: 0 };
    orders.forEach(o => { if (STATUS_TABS[0].match(o, isAwaiting(o))) n[screenKeyOfOrder(o)] += 1; });
    return n;
  }, [orders, isAwaiting]);

  // 지금 보는 목록에 있던 오더는 상태가 바뀌어도 그 자리에 남김 (2026-11-09 검토 — 출고 끝 자동 완료로 줄이 바로 사라졌음)
  //  · 마지막 출고 체크 → 완료(회색 + '완료')인 채로 남아 출고일을 고치거나 바로 되돌릴 수 있게
  //  · 완료 탭에서 출고 풀기 · 새 컬러 입력 → 진행중이 돼도 입력하던 줄이 안 사라지게 · [마무리 안 됨]에서 마지막 체크도
  //  · 탭 · 검색 · [마무리 안 됨]을 바꾸거나 같은 상태 탭을 다시 누르면 정리 (위 탭 숫자는 바로 바뀜)
  //    화면 탭을 옮겼다 와도 그대로 (2026-12-30 — 하던 자리에서 이어서)
  const [listRound, setListRound] = useState(0);
  const listKey = [closingView ? 'closing' : statusTab, search.trim().toLowerCase(), listRound].join('|');
  const [kept, setKept] = useState({ key: listKey, ids: NO_IDS });
  const keptIds = kept.key === listKey ? kept.ids : NO_IDS;

  // 검색은 [마무리 안 됨] 보기에서도 그대로
  const visibleOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = screenOrders.filter(o => keptIds.has(o.id) || (inListScope(o)
      && (!term || searchText(o, sheetInfoOf(o)).includes(term))));
    return sortOrders(list, sortKey);
  }, [screenOrders, inListScope, search, sortKey, sheetInfoOf, keptIds]);
  // 찾는 글자가 지금 목록 밖에도 있는지 — here: 이 화면의 다른 상태(완료 등) · other: 다른 쪽 화면 (2026-12-30, 화면을 나눠서 못 찾는 일이 없게)
  const elsewhere = useMemo(() => {
    const term = search.trim().toLowerCase();
    const n = { here: 0, other: 0 };
    if (!term) return n;
    const shown = new Set(visibleOrders.map(o => o.id));
    orders.forEach(o => {
      if (shown.has(o.id) || !searchText(o, sheetInfoOf(o)).includes(term)) return;
      n[screenKeyOfOrder(o) === screen.key ? 'here' : 'other'] += 1;
    });
    return n;
  }, [orders, visibleOrders, search, sheetInfoOf, screen.key]);
  // 보인 오더를 기억 (목록이 바뀌면 새로) — 그리는 중에 바로 맞춤 (React '이전 렌더 값 저장' 방식, 이미 다 기억하면 그대로)
  if (kept.key !== listKey || visibleOrders.some(o => !keptIds.has(o.id))) {
    setKept({ key: listKey, ids: new Set([...keptIds, ...visibleOrders.map(o => o.id)]) });
  }
  // [마무리 안 됨 N] 버튼 숫자
  const closingOutstandingCount = useMemo(() => screenOrders.filter(isClosingOutstanding).length, [screenOrders]);
  // 상태 탭 — 같은 탭을 다시 눌러도 남겨 둔 줄 · 새 줄 자리를 정리 (listRound · newRowIds)
  const pickStatusTab = (key) => {
    setClosingView(false);
    setStatusTab(key);
    setNewRowIds([]);
    setListRound(n => n + 1);
  };

  // 상단 요약: 진행/보류/납기 임박/지남 (완료 제외, 이 화면 안에서) + 아이템화 대기 (완료한 샘플 중 설계서가 아직 안 끝난 것)
  //  + 마무리 대기 (출고는 다 끝났는데 원사재고정리 · EZTEX 체크가 남은 진행 중 오더 — 2026-10-14)
  //  + 구분 할 일 (2026-10-19): 종류 미정 · 설계서 없음(신제품) — 진행 중 오더 / 아이템 선택(재샘플) — 완료된 오더도
  //    (getOrderKindTodo — 대표님 결정 2026-10-19 검토 ②)
  const stats = useMemo(() => {
    let active = 0, onHold = 0, dueSoon = 0, overdue = 0, awaiting = 0, closing = 0;
    const kindTodo = { unknown: 0, sheet: 0, item: 0 };
    screenOrders.forEach(o => {
      const todo = getOrderKindTodo(o);
      if (todo) kindTodo[todo] += 1;
      if (o.status === 'completed') {
        if (isAwaiting(o)) awaiting += 1;
        return;
      }
      if (isClosingPending(o)) closing += 1;
      if (o.status === 'on_hold') onHold += 1; else active += 1;
      const d = getDday(o.finalDueDate);
      if (d === null) return;
      if (d < 0) overdue += 1;
      else if (d <= 7) dueSoon += 1;
    });
    // 설계서와 다름 (2026-12-03) — 완료된 샘플 오더도 셈 (article# · detail · 폭 · GSM 은 끝난 뒤에도 설계서와 같아야)
    return { active, onHold, dueSoon, overdue, awaiting, closing, kindTodo, sheetDiff: sheetMismatches.length };
  }, [screenOrders, isAwaiting, sheetMismatches]);


  // ---------- 오더 추가 (메인 화면은 바로 메인, 샘플 화면은 [+ 오더 추가 ▾] 에서 고른 구분 — screen.kinds) ----------
  // 새 줄이 필터에 가려지지 않도록 검색어를 비우고 '진행 중' 탭으로
  const revealNewRow = () => {
    setSearch('');
    setClosingView(false);
    if (statusTab === 'completed') setStatusTab('open');
  };
  const changeView = (v) => {
    setView(v);
    savePref(LS_VIEW, screen.key, v);
  };
  // 새 줄 만들기 — 만든 순서를 기억 (현황표 새 줄 자리 — newRowIds)
  const addDraftRow = (kind) => {
    const id = actions.addDraftOrder(kind);
    if (id) setNewRowIds(prev => [...prev, id]);
    return id;
  };
  // 간트에는 새 줄(초안)이 안 보이므로 현황표로 돌아가서 추가
  const handleAddDesktop = (kind = screen.kinds[0]) => {
    revealNewRow();
    if (view !== 'sheet') changeView('sheet');
    setPendingFocusOrderId(addDraftRow(kind));
  };
  const handleAddMobile = (kind = screen.kinds[0]) => {
    revealNewRow();
    setDetailOrderId(addDraftRow(kind));
  };
  // 표 안의 [+ 오더 추가] · [첫 오더 추가] 버튼도 같은 규칙 적용
  // (order# 입력으로 저장되는 순간 검색어/완료 탭에 걸려 줄이 사라지지 않도록)
  const tableActions = {
    ...pageActions,
    addDraftOrder: (kind = screen.kinds[0]) => {
      revealNewRow();
      return addDraftRow(kind);
    },
  };

  // ---------- 상세창 / LOT 편집 대상 ----------
  const findAny = (id) => orders.find(o => o.id === id) || drafts.find(d => d.id === id) || null;
  const detailOrder = detailOrderId ? findAny(detailOrderId) : null;
  const detailIsDraft = !!detailOrder && drafts.some(d => d.id === detailOrder.id);

  const lotOrder = lotTarget ? findAny(lotTarget.orderId) : null;
  const lotColor = lotOrder ? (lotOrder.colors || []).find(c => c.id === lotTarget.colorId) : null;

  // opts.newLotDate: 간트에서 날짜를 눌러 '새 염가공 LOT' — 그 날 투입하는 LOT 를 미리 넣은 채로 열기
  const openLots = (orderId, colorId, rect = null, opts = {}) => setLotTarget({
    orderId, colorId, rect, newLotDate: opts.newLotDate || '', nonce: Date.now(),
  });

  const partnerProps = { partners, savePartner, deletePartner, makeEmptyPartner };

  // 폭 제한 없음 — 와이드 모니터에서는 현황표·간트가 화면 폭만큼 늘어나 가로로 더 보임 (대표님 요청 2026-10-14)
  //  현황표는 칸이 다 보이고도 남으면 오른쪽은 빈자리, 간트는 날짜 칸을 더 그려서 채움
  return (
    <div className="w-full pb-12">
      {/* 헤더 */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className={`bg-gradient-to-br ${SCREEN_TONE[screen.key].icon} p-2.5 rounded-xl shadow-lg text-white`}>
            <PackageCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">생산 현황</h2>
              {/* 메인 | 샘플 — 지금 화면 표시 + 누르면 다른 쪽 화면으로 (숫자 = 진행 중 오더) */}
              <div className="flex bg-slate-200 rounded-lg p-0.5" role="group" aria-label="메인 화면 / 샘플 화면">
                {PRODUCTION_SCREENS.map(s => (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={s.key === screen.key}
                    onClick={() => { if (s.key !== screen.key) onOpenScreen?.(s.key); }}
                    title={s.key === screen.key
                      ? `지금 ${s.label} 화면이에요 (진행 중 ${openCounts[s.key]}건)`
                      : `${s.label} 화면으로 가기 (진행 중 ${openCounts[s.key]}건)${s.key === 'sample' ? ' — 신제품(설계서 샘플 진행 포함) · 재샘플' : ''}`}
                    className={`px-3 py-1 rounded-md text-sm font-extrabold transition-all ${
                      s.key === screen.key ? SCREEN_TONE[s.key].on : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.label} <span className="font-mono text-xs opacity-80">{openCounts[s.key]}</span>
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {todayYmd()} · 칸을 누르면 바로 수정되고, 다른 칸으로 넘어가면 자동 저장돼요
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <StatChip label="진행" value={stats.active} cls="bg-blue-50 text-blue-700 border-blue-200" />
          <StatChip label="보류" value={stats.onHold} cls="bg-slate-50 text-slate-600 border-slate-200" />
          <StatChip label="7일 내 납기" value={stats.dueSoon} cls="bg-orange-50 text-orange-700 border-orange-200" />
          <StatChip label="납기 지남" value={stats.overdue} cls={stats.overdue > 0 ? 'bg-red-50 text-red-700 border-red-300' : 'bg-slate-50 text-slate-500 border-slate-200'} />
          {stats.awaiting > 0 && (
            <StatChip
              label="아이템화 대기"
              value={stats.awaiting}
              cls="bg-amber-50 text-amber-800 border-amber-300"
              title="오더는 완료했지만 설계서가 아직 아이템화·Drop 전인 샘플 — ⋯ 메뉴(또는 상세창)에서 아이템화 또는 Drop"
            />
          )}
          {/* 마무리 대기 = 출고는 다 끝났는데 아직 완료 전 (출고 끝 = 자동 완료 규칙 전 오더 · 손으로 되돌린 오더) → [완료로 넘기기] (2026-11-09) */}
          {stats.closing > 0 && (
            <StatChip
              label="마무리 대기"
              value={stats.closing}
              cls="bg-emerald-50 text-emerald-800 border-emerald-300"
              title="출고는 다 끝났는데 아직 완료 전인 오더(진행중 · 보류) — 지금은 출고가 끝나면 자동으로 '완료'돼요 (마무리는 [마무리 안 됨]에서). 예전에 출고가 끝난 오더는 [완료로 넘기기]로 한 번에"
              action={{ label: '완료로 넘기기', onClick: handleCompleteShipped, cls: 'bg-emerald-600 hover:bg-emerald-700' }}
            />
          )}
          {/* 구분 할 일 (2026-10-19 — 아이템 선택은 완료된 재샘플도). 검색창에 같은 글자를 넣으면 그 오더만 모임 */}
          {stats.kindTodo.unknown > 0 && (
            <StatChip
              label="종류 미정"
              value={stats.kindTodo.unknown}
              cls="bg-amber-50 text-amber-800 border-amber-300"
              title="예전에 만든 샘플이라 신제품인지 재샘플인지 몰라요 — '종류 미정' 표시(또는 ⋯ 메뉴 · 상세창 [샘플 종류 정하기])를 눌러 한 번 골라 주세요 (검색창에 '종류 미정')"
            />
          )}
          {stats.kindTodo.sheet > 0 && (
            <StatChip
              label="설계서 없음"
              value={stats.kindTodo.sheet}
              cls="bg-amber-50 text-amber-800 border-amber-300"
              title="설계서가 아직 없는 신제품 샘플 — ⋯ 메뉴(또는 상세창) [새 설계서 작성] · [작성 중인 설계서 연결] (검색창에 '설계서 없음')"
            />
          )}
          {stats.kindTodo.item > 0 && (
            <StatChip
              label="아이템 선택"
              value={stats.kindTodo.item}
              cls="bg-red-50 text-red-700 border-red-300"
              title="아이템을 아직 안 고른 재샘플 — article# 칸에서 원단 관리 아이템을 골라 주세요. 진행 중이면 골라야 완료돼요 (검색창에 '아이템 선택' — 완료된 오더는 [전체] 탭에서)"
            />
          )}
          {/* 설계서와 다름 = 설계서 샘플인데 article# · detail · 폭 · GSM 이 설계서와 다름 (예전에 따로 고친 것) → [설계서대로 맞추기] (2026-12-03) */}
          {stats.sheetDiff > 0 && (
            <StatChip
              label="설계서와 다름"
              value={stats.sheetDiff}
              cls="bg-violet-50 text-violet-800 border-violet-300"
              title="설계서와 연결된 샘플인데 생산 현황 article# · detail · 폭 · GSM이 설계서와 달라요 — 샘플은 설계서를 따라와요. [설계서대로 맞추기]로 한 번에 맞춰요 (article#는 설계서가 비면 빈칸 · detail · 폭 · GSM은 설계서에 값이 있을 때만)"
              action={{ label: '설계서대로 맞추기', onClick: handleAlignSheet, cls: 'bg-violet-600 hover:bg-violet-700' }}
            />
          )}
        </div>
      </div>

      {/* 툴바: 검색 / 상태 탭 / 정렬 / 오더 추가 */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-3 shadow-sm flex flex-col md:flex-row md:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="order# · article# · detail · buyer · 컬러 · 외주처 검색"
            className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-600" title="검색어 지우기">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="hidden md:flex bg-slate-100 rounded-lg p-0.5">
            {VIEWS.map(({ key, label, Icon }) => (
              <button
                key={key}
                onClick={() => changeView(key)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                  view === key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
          {/* 글자 크기 — 보통 · 크게 · 아주 크게 (현황표 · 간트, 이 컴퓨터가 기억 — 2026-12-03) */}
          <ZoomToggle value={zoomKey} onChange={setZoomKey} where="현황표 · 간트" />
          <div className="flex bg-slate-100 rounded-lg p-0.5">
            {STATUS_TABS.map(t => (
              <button
                key={t.key}
                onClick={() => pickStatusTab(t.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                  !closingView && statusTab === t.key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t.label} <span className="font-mono text-[10px] opacity-70">{counts[t.key] ?? 0}</span>
              </button>
            ))}
          </div>
          {/* 마무리 안 됨 — 출고 끝 · 완료 오더 중 마무리 3개가 남은 것만 모아 보기 (2026-10-19) */}
          <button
            type="button"
            onClick={() => setClosingView(v => !v)}
            aria-pressed={closingView}
            title={'출고가 다 끝났거나 완료된 오더 중 마무리(원사재고정리 · EZTEX 재고정리 · EZTEX 종결)가 남은 것만 모아 봐요'
              + ' — 현황표는 공정 칸을 접고 출고 · 마무리 · 상태 칸을 앞으로 (10/14 전에 완료한 예전 오더는 빼요 · 다시 누르면 원래대로)'}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
              closingView
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : closingOutstandingCount > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-700'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            마무리 안 됨 <span className="font-mono text-[10px] opacity-80">{closingOutstandingCount}</span>
          </button>
          <select
            value={sortKey}
            onChange={e => changeSort(e.target.value)}
            className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 bg-white focus:ring-2 focus:ring-teal-500 outline-none"
            title={'정렬 — order# 내림차순이면 최근 번호가 맨 위 (고른 정렬은 이 컴퓨터가 기억해요)\n'
              + '새로 넣은 오더는 입력한 자리에 그대로 있다가, 정렬을 바꾸거나 [진행 중]을 다시 누르면 제자리로 가요'}
          >
            {SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {/* 오더 추가 — 메인 화면은 바로 메인, 샘플 화면은 신제품 / 재샘플 중에서 (구분은 저장되면 잠김) */}
          <AddOrderMenu
            onPick={handleAddDesktop}
            kinds={screen.kinds}
            className="hidden md:flex items-center gap-1.5 bg-gradient-to-r from-teal-600 to-cyan-600 text-white px-3.5 py-2 rounded-lg text-xs font-bold shadow-md hover:shadow-lg transition-all"
          >
            <Plus className="w-4 h-4" /> 오더 추가 {screen.kinds.length > 1 && <ChevronDown className="w-3.5 h-3.5 opacity-80" />}
          </AddOrderMenu>
        </div>
      </div>

      {/* 다른 화면 안내 (2026-12-30) — [구분 바꾸기]로 옮겨 간 오더 · 찾는 오더가 다른 쪽 화면 / 이 화면의 다른 상태에 있을 때 */}
      {moved && (
        <ScreenHint
          text={<><b className="font-mono">{moved.orderNumber}</b> 오더가 {otherScreen.label} 화면으로 옮겨 갔어요.</>}
          action={`${otherScreen.label}에서 보기`}
          onAction={() => { setMoved(null); onOpenScreen?.(otherScreen.key, { search: moved.orderNumber }); }}
          onClose={() => setMoved(null)}
        />
      )}
      {elsewhere.other > 0 && (
        <ScreenHint
          text={<>{otherScreen.label} 화면에 <b>'{search.trim()}'</b> {elsewhere.other}건이 있어요.</>}
          action={`${otherScreen.label}에서 보기`}
          onAction={() => onOpenScreen?.(otherScreen.key, { search: search.trim() })}
        />
      )}
      {visibleOrders.length === 0 && elsewhere.here > 0 && (
        <ScreenHint
          text={<>이 화면의 다른 목록(완료 등)에 <b>'{search.trim()}'</b> {elsewhere.here}건이 있어요.</>}
          action="전체에서 보기"
          onAction={() => pickStatusTab('all')}
        />
      )}

      {/* 본문: 데스크탑 = 엑셀형 현황표 또는 오더별 간트 */}
      <div className="hidden md:block">
        {view === 'gantt' ? (
          <OrderGantt
            orders={visibleOrders}
            actions={pageActions}
            masters={masters}
            stepDefs={stepDefs}
            onOpenDetail={setDetailOrderId}
            onOpenLots={openLots}
            sheetLink={sheetLink}
            inspectVendorOptions={inspectVendorOptions}
            yarnHelpers={yarnHelpers}
            zoom={zoom}
            screenKey={screen.key}
          />
        ) : (
          <ProductionSheet
            orders={visibleOrders}
            allOrders={orders}
            drafts={screenDrafts}
            screenKey={screen.key}
            kinds={screen.kinds}
            actions={tableActions}
            masters={masters}
            stepDefs={stepDefs}
            customSteps={customSteps}
            onSaveCustomSteps={onSaveCustomSteps}
            savedFabrics={savedFabrics}
            {...partnerProps}
            onOpenDetail={setDetailOrderId}
            onOpenLots={openLots}
            pendingFocusOrderId={pendingFocusOrderId}
            onPendingFocusDone={() => setPendingFocusOrderId(null)}
            sheetLink={sheetLink}
            yieldSpecOf={yieldSpecOf}
            yarnHelpers={yarnHelpers}
            closingView={closingView}
            newRowIds={newRowIds}
            newRowsOnTop={!!sortMeta.newRowsOnTop}
            detailSpecOf={detailSpecOf}
            zoom={zoom}
          />
        )}
        {/* 빈 목록 안내는 현황표가 (마무리 안 됨 보기도 — 2026-10-19 검토: 한 곳으로) */}
        {search && visibleOrders.length === 0 && orders.length > 0 && (
          <p className="text-center text-xs text-slate-400 mt-3">'{search}' 검색 결과가 없어요.</p>
        )}
      </div>

      {/* 본문: 모바일 = 카드 목록 → 상세창에서 수정 */}
      <div className="md:hidden">
        <MobileOrderList
          orders={visibleOrders}
          drafts={screenDrafts}
          onOpen={setDetailOrderId}
          onAdd={handleAddMobile}
          kinds={screen.kinds}
          sheetLink={sheetLink}
          closingView={closingView}
        />
      </div>

      {/* 오더 상세창 (모바일 편집 겸용) */}
      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          isDraft={detailIsDraft}
          onClose={() => setDetailOrderId(null)}
          actions={pageActions}
          masters={masters}
          stepDefs={stepDefs}
          inspectVendorOptions={inspectVendorOptions}
          savedFabrics={savedFabrics}
          {...partnerProps}
          onOpenLots={openLots}
          sheetLink={sheetLink}
          yieldSpecOf={yieldSpecOf}
          yarnHelpers={yarnHelpers}
          mainDetails={mainDetails}
          detailSpecOf={detailSpecOf}
          kinds={screen.kinds}
        />
      )}

      {/* 염가공 LOT 편집 (염색소 · 배색량 → 예상 YD · 원단 스펙) */}
      {lotOrder && lotColor && (
        <LotEditor
          key={`${lotOrder.id}_${lotColor.id}_${lotTarget.nonce || 0}`}
          order={lotOrder}
          color={lotColor}
          anchorRect={lotTarget.rect}
          onClose={() => setLotTarget(null)}
          onSaveLots={(lots) => actions.setLots(lotOrder.id, lotColor.id, lots)}
          onSaveDyeVendor={(vendor) => actions.setOrderField(lotOrder.id, 'dyeVendor', vendor)}
          dyeVendorOptions={dyeVendorOptions}
          spec={yieldSpecOf(lotOrder)}
          onSaveSpec={(spec) => actions.setOrderSpec(lotOrder.id, spec)}
          prefillNewLotDate={lotTarget.newLotDate || ''}
        />
      )}

      {/* 샘플 끝내기 — 연결 샘플 오더를 '완료'로 바꿀 때 (고르면 창은 닫고 그 기능을 실행) */}
      {closeOrder && closeSheet && (
        <SampleCloseDialog
          order={closeOrder}
          stepDefs={stepDefs}
          sheetLabel={sheetLabelOf(closeSheet)}
          onClose={() => setCloseTarget(null)}
          onItemize={() => { setCloseTarget(null); itemizeSheet(closeSheet.id, { skipConfirm: true }); }}
          onDrop={() => { setCloseTarget(null); sheetLink.drop?.(closeSheet.id); }}
          onCompleteOnly={() => { setCloseTarget(null); actions.setOrderField(closeOrder.id, 'status', 'completed'); }}
        />
      )}

      {/* 샘플 Drop 사유 창 — 개발 의뢰가 있는 설계서 (의뢰·설계서·샘플 오더 같이 Drop) */}
      {dropSheet && dropDev && (
        <DevDropModal
          devReq={dropDev}
          sheet={dropSheet}
          items={dropItems}
          orderNo={dropOrderNo}
          onClose={() => setDropTarget(null)}
          onConfirm={confirmSampleDrop}
        />
      )}

      {/* 구분 바꾸기 / 샘플 종류 정하기 — 사유는 변경 이력에 (설계서와 연결된 신제품은 안내만) */}
      {kindOrder && (
        <OrderKindDialog
          key={`kind_${kindOrder.id}`}
          order={kindOrder}
          onSave={(kind, reason) => saveOrderKind(kindOrder, kind, reason)}
          onClose={() => setKindTarget(null)}
        />
      )}

      {/* 작성 중인 설계서 연결 — 설계서 없는 신제품 샘플 */}
      {linkOrder && (
        <LinkSheetDialog
          key={`link_${linkOrder.id}`}
          order={linkOrder}
          candidates={linkCandidates}
          onLink={linkSheetToOrder}
          onCreate={sheetActions?.create ? () => openNewSheetFor(linkOrder.id) : undefined}
          onClose={() => setLinkTarget(null)}
        />
      )}
    </div>
  );
};

// 다른 화면 안내 한 줄 — 글 + [○○에서 보기] (· × 는 onClose 를 줄 때만)
const ScreenHint = ({ text, action, onAction, onClose = null }) => (
  <div className="mb-2 flex items-center gap-2 flex-wrap px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-900" role="status">
    <span>{text}</span>
    <button
      type="button"
      onClick={onAction}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-100"
    >
      {action} <ArrowRight className="w-3 h-3" />
    </button>
    {onClose && (
      <button type="button" onClick={onClose} className="ml-auto p-1 text-indigo-400 hover:text-indigo-700" title="안내 닫기">
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

// 위 요약 칸 — action { label, onClick, cls }: 칸 안 버튼 ('마무리 대기' [완료로 넘기기])
const StatChip = ({ label, value, cls, title, action = null }) => (
  <div
    className={`flex items-center gap-1.5 ${action ? 'pl-2.5 pr-1 py-1' : 'px-2.5 py-1.5'} rounded-lg border text-[11px] font-bold ${cls}`}
    title={title}
  >
    <span>{label}</span>
    <span className="font-mono text-sm">{value}</span>
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        className={`ml-0.5 px-1.5 py-0.5 rounded-md text-white text-[10px] font-extrabold ${action.cls}`}
      >
        {action.label}
      </button>
    )}
  </div>
);
