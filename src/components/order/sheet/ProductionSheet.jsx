import { useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, Search, Link2, MoreHorizontal, Eye, EyeOff, ChevronDown, FileSpreadsheet, ListPlus, ClipboardCheck,
} from 'lucide-react';
import {
  PROCESS_THEME, PROGRESS_STATUS_COLORS, PROGRESS_STATUS_OPTIONS, getStatusLabel, COLOR_STAGES,
  DEFAULT_LOSS_RATE, PROVISIONAL_DUE_STEPS, PROVISIONAL_STATES, GREIGE_OUT_KINDS,
  TEST_REPORT_STATUSES, BRAND_CONFIRM_STATUSES, INSPECTION_STATUSES, DYE_METHODS, CLOSING_ITEMS,
  YARN_ORDER_STATUSES, YARN_DYEING_KEY, PRESETTING_KEY, DONE_TONE, SKIP_TONE, ROW_TONES, SHIP_BAL_STATES, buildFlowOrder, findStepMeta, getStepDefs, isCustomStepKey,
  TEST_TRACK_KEYS, SHIP_OUT_KINDS, findStepSkip, productionScreenOf,
} from '../../../constants/production';
import {
  getWorkKg, isWorkKgManual, getLossRate, isStepUsed, getKnittingEstimatedEnd, getEndShift, colorHasData,
  getLotOverview, getLotsStatus, getColorStage, getDday, getTrackEvent, getTestLines,
  ppYdText, hasPpSwatchData, isRepairSkipped,
  isInspectionUsed, getColorInspection, getRoundStatusDate, getDyeYield, getColorDyeRemain, explainDyeRemain,
  getProvisionalDueInfo, describeProvisionalDue, describeStepCurrent, isDropClosed, getGreigeState, collectVendorOptions,
  getGreigeBalance, getShipState, getShipBalance, getShipOverDone, getOrderKgInfo, getRepairInfo, getDyeDoneBalance,
  describeOrderKg, describeDyeDone,
  isPieceDyed, getClosingState, isClosingPending, isClosingOutstanding,
  getYarnState, getYarnRowInfo, canUseYarnDyeing,
  isStepSkipped, isConfirmSkipped, isInspectionSkipped, FABRIC_SPEC_SOURCE_LABELS,
  getColorRowTone, getOrderRowTone, getColorDoneFlags, isGreigeDone, describeShipBalance, explainShipBalance,
} from '../../../utils/orderModel';
import { shortDate, shortDateYear, fmtKg, todayYmd } from '../../../utils/orderCalculations';
import { CellText, CellNumber, CellDate, CellAction } from './SheetCells';
import { OrderMenuPopover } from './OrderMenuPopover';
import { ProcessPopover } from './ProcessPopover';
import { ConfirmPopover } from './ColorPopovers';
import { PpSwatchPopover } from './PpSwatchPopover';
import { ProvisionalDuePopover } from './ProvisionalDuePopover';
import { GreigeOutPopover } from './GreigeOutPopover';
import { InspectionPopover } from './InspectionPopover';
import { ClosingPopover } from './ClosingPopover';
import { YarnPopover } from './YarnPopover';
import { YarnDyeChip } from '../common/YarnDyeChip';
import { SheetLinkChips } from '../common/SheetLinkChips';
import { StatusSelect } from '../common/StatusSelect';
import { OrderKindChip, OrderKindTodoChip } from '../common/OrderKindChip';
import { SkipChip, StockSkipChip, StepSkipChip } from '../common/SkipChip';
import { CellLine, CellSub, BalText, GreigeBalText } from '../common/CellLine';
import { AutoQty, AutoGapLine, OrderKgNote, RecalcButton, DoneQty } from '../common/QtyLines';
import { OutCellLines } from '../common/OutLines';
import { ShipPopover } from './ShipPopover';
import { AddOrderMenu } from '../common/AddOrderMenu';
import { StepManagerPopover } from './StepManagerPopover';
import { PartnerPickerModal } from '../../common/PartnerPickerModal';
import { ColResizeHandle } from '../../common/ColResizeHandle';
import { useFitToViewport } from '../../../hooks/useFitToViewport';
import { useColWidths, colWidthCss, leftOffsetCss, tableWidthCss } from '../../../hooks/useColWidths';
import { readPref } from '../../../utils/screenPref';

// ============================================================
// 생산 현황표 (엑셀형) — 한 줄 = 컬러 1개, 오더 단위 칸은 rowSpan
// ------------------------------------------------------------
// - 칸을 클릭하거나 Tab 으로 이동하면 바로 입력 (Enter 확정 후 아래 칸, Esc 취소)
// - 공정·컨펌 칸은 클릭하면 팝오버, 염가공 LOT 칸은 onOpenLots 로 LOT 편집 열기
// - 왼쪽 6칸(order# · article# · detail · 상태 · buyer · color) 고정, 나머지 가로 스크롤. 공정/컬러 칸은 보이기/숨기기 가능
// - 색 (대표님 요청 2026-12-29): 컬러 줄마다 편직 진행 = 노랑 · 염색 진행 = 초록 · 염색 완료 = 파랑 (orderModel.getColorRowTone · 오더 공통 칸은 getOrderRowTone)
//   완료 · 안 함 칸은 진한 회색(SKIP_TONE), 문제 · 불량 · 마이너스 balance 는 빨강 — 줄 색보다 먼저. 완료된 오더는 줄 전체 옅은 회색
// - 칸 폭은 머리글 오른쪽 끝을 끌어서 조절 → 이 컴퓨터에 저장 (hooks/useColWidths)
// - 초안(order# 입력 전 새 줄)은 저장된 오더와 같은 목록(key=order.id)으로 렌더
//   → order# 를 입력해 저장돼도 줄이 다시 마운트되지 않아 입력 흐름이 끊기지 않음
// - 새 줄 자리 (2026-11-08): 이 화면에서 만든 줄(newRowIds — 저장 전 새 줄 + 방금 저장한 오더)은 정렬과 상관없이 한곳에 모음
//   order# 내림차순이면 맨 위(최근 만든 줄이 제일 위), 다른 정렬이면 맨 아래 — 저장되는 순간 정렬 자리로 튀어 가지 않게
// - 구분(메인 · 신제품 · 재샘플 — 2026-10-19): 새 줄만 드롭다운, 저장된 오더는 표시만 (바꾸려면 ⋯ 메뉴 [구분 바꾸기])
//   '종류 미정'을 누르면 고르는 창 · '설계서 없음'을 누르면 ⋯ 메뉴 · 재샘플 '아이템 선택'은 article# 칸
//   [+ 오더 추가]는 구분을 고르는 메뉴 (AddOrderMenu)
// - 모든 저장은 actions(useOrder 의 orderActions)로만
// ============================================================

// ============================================================
// 1. 칸 정의
// ============================================================
// 왼쪽 고정 칸 (엑셀 머리글 그대로)
const LEFT_COLS = [
  { key: 'orderNumber', label: 'order#',   width: 96 },
  { key: 'articleNo',   label: 'article#', width: 84 },
  { key: 'detail',      label: 'detail',   width: 130 },
  // 상태 (컬러마다 — 대표님 요청 2026-12-29 'buyer 왼쪽으로', 예전엔 맨 끝 메모 앞)
  { key: 'stage',       label: '상태',     width: 84, title: '컬러마다 지금 단계 — 입력한 일정 · 상태로 자동 계산돼요' },
  { key: 'customer',    label: 'buyer',    width: 84 },
  { key: 'color',       label: 'color',    width: 84 },
];

// 납기 · 가납기 한 칸 (항상 표시 — 대표님 요청 2026-12-20 엑셀 정리표 ⑩ '가납기 → 납기란 아래')
//  위 = 납기 날짜(바로 입력) + D-day / 아래 = 가납기 줄 (누르면 가납기 창) — 예전엔 가납기가 따로 150px 칸
const DUE_COL = {
  key: 'due', label: '납기 · 가납기', width: 164,
  title: '납기 + 가납기(원사·편직·염가공·외관검사 대략적인 목표 날짜 — 지금 일정과 비교)',
};
// 수량 묶음 (대표님 결정 2026-12-20 엑셀 정리표 3차):
//  오더 YD(+ 아래 재요척 — 항상 표시) → 출고 · balance · 염색 완료(숨길 수 있음 — QTY_FLOW_KEYS) → 오더kg · 생지kg(항상 표시)
const ORDER_YD_COL = {
  key: 'orderYd', label: '오더 YD', width: 96, align: 'right',
  title: '검사소 오더 YD — 넣으면 오더kg 이 원단 스펙으로 자동(회색) · 아래 줄 = 재요척(비우면 오더 YD — 염색 완료 bal. · 수선감 기준)',
};
const QTY_COLS = [
  { key: 'orderKg',     label: '오더kg', width: 78, align: 'right' },
  { key: 'workKg',      label: '생지kg', width: 78, align: 'right' },
];
const QTY_FLOW_KEYS = ['ship', 'balance', 'dyeDone'];
// balance (컬러 — 오더 YD − 체크한 출고 YD, 마이너스 = 빨강. 대표님 요청 2026-12-29 ⑧) — 현황표 칸 목록에만
const BALANCE_COL = {
  key: 'balance', label: 'balance', width: 92, align: 'right', theme: 'ship',
  title: '오더 YD − 출고 YD (체크한 출고만) — 남은 수량. 마이너스(더 나감)는 빨강',
};
// 염색 완료 (컬러 — LOT 완료 kg · 완료 YD(C급 포함) 합계, 공정 흐름(FLOW_ORDER)에는 없음 — 현황표 칸 목록에만)
const DYE_DONE_COL = {
  key: 'dyeDone', label: '염색 완료', width: 140, theme: 'dyeing',
  title: '염색처 완료 YD(C급 포함) · kg — 재요척 · 오더kg 대비 bal. (LOT 창에서 LOT마다 넣어요)',
};
// 칸 순서 (대표님 결정 2026-12-20 엑셀 정리표 ① — 놓치기 쉬운 것을 왼쪽 · 3차에 수량 묶음):
//  [고정 6칸 — 상태는 buyer 왼쪽] → 납기 · 가납기 → pp · 스와치 → 컨펌 · 성적서 → 오더 YD → 출고 → balance → 염색 완료 → 오더kg · 생지kg
//  → 공정 칸(원사 … 생지출고 · 선가공 · 염가공 LOT · 후가공 … 외관검사 · 마무리) → 메모(맨 끝, 컬러마다)
//  컨펌 · 성적서는 공정 흐름(FLOW_ORDER)에서 빼서 납기 바로 뒤에 (추가 공정은 '#confirm' 뒤에 붙지 않아서 흐름은 그대로)
//  pp · 스와치는 공정이 아니라 흐름(FLOW_ORDER · 간트 · 상세창 공정 순서)에 없음 — 현황표 칸 목록 맨 앞에만 (2026-12-20 2차)
const FRONT_FLOW_KEYS = ['pp', 'confirm'];
const PP_COL = {
  key: 'pp', label: 'pp · 스와치', width: 132,
  title: 'pp sample(+ 추가 sample) YD · 보낸 날 / 수선감 YD / bulk cfm swatch 보낸 날 (엑셀 정리표 — 2026-12-20)',
};

// 공정/컬러 칸 (보이기/숨기기 가능). step = 오더 단위 공정 칸(rowSpan)
//  순서는 constants FLOW_ORDER + 대표님이 추가한 공정 (buildFlowOrder). '#' 칸 = 컬러별 칸
const STEP_COL_WIDTH = 140;
const STEP_SHORT_LABELS = { physical_test: '이화학' }; // 좁은 머리글용
//  '#closing' 마무리는 오더 단위 칸(rowSpan) — 원사재고정리 · EZTEX 재고정리 · EZTEX 종결 (2026-10-14)
//  '#yarn' 원사도 오더 단위 칸(rowSpan) — 사종마다 상태 · 재고 사용 · 원사염색 (2026-10-14 v11)
const COLOR_COLS = {
  '#yarn':    { key: 'yarn',    label: '원사',       width: 190 },
  '#greige':  { key: 'greige',  label: '생지출고',   width: 132 },
  '#dyeing':  { key: 'dyeing',  label: '염가공 LOT', width: 170 },
  '#confirm': { key: 'confirm', label: '컨펌 · 성적서', width: 172, title: '브랜드 컨펌(color submit) · 시험성적서 KC(국내) · GB(중국)' },
  '#inspection': { key: 'inspection', label: '외관검사 (LOT)', width: 196 },
  '#ship':    { key: 'ship',    label: '출고',       width: 156, title: '검사소 → 바이어 출고 (줄마다 날짜 · 전체/부분 · YD — 남은 수량은 옆 balance 칸)' },
  '#closing': { key: 'closing', label: '마무리',     width: 150 },
};
// 메모 (컬러마다 — 대표님 요청 2026-12-29 ④, 예전엔 오더에 하나) — 맨 끝. 긴 메모도 다 보이고(③) 위에 마지막으로 고친 날(⑤)
const MEMO_COL = { key: 'memo', label: '메모', width: 220, title: '컬러마다 메모 — 위 날짜는 마지막으로 고친 날' };
// '마무리 안 됨' 보기 (대표님 요청 2026-10-19)에서는 공정 칸을 접고 이 칸만, color 바로 옆으로 — 가로로 안 넘겨도 바로 체크
const CLOSING_VIEW_COLS = ['ship', 'balance', 'closing'];

const buildFlowCols = (customSteps, stepDefs) => [
  PP_COL,
  BALANCE_COL,
  DYE_DONE_COL,
  ...buildFlowOrder(customSteps).map(tok => {
    if (tok.startsWith('#')) return COLOR_COLS[tok] || null;
    const meta = findStepMeta(stepDefs, tok);
    if (!meta) return null;
    return { key: tok, label: STEP_SHORT_LABELS[tok] || meta.label, width: STEP_COL_WIDTH, step: true, custom: isCustomStepKey(tok) };
  }).filter(Boolean),
];

// 고정 칸 left 위치 = 앞 칸들 폭을 더한 값 (CSS 변수라 칸 폭을 끄는 동안에도 바로 따라옴)
const LEFT_STYLE = Object.fromEntries(
  LEFT_COLS.map((c, i) => [c.key, { '--sl': leftOffsetCss(LEFT_COLS.slice(0, i).map(x => x.key)) }]),
);
// 칸 폭 · 칸 숨김은 메인 / 샘플 화면마다 따로 기억 (대표님 요청 2026-12-30 '칸 보이기/숨기기를 메인/샘플 각각 다르게')
//  저장 키 = 아래 이름 + '.main' | '.sample'. 그 화면에서 아직 바꾼 적이 없으면 나누기 전에 같이 쓰던 값에서 시작 (utils/screenPref)
// 칸 폭 저장 (이 컴퓨터) — hooks/useColWidths
const LS_COL_WIDTHS = 'grubig.production.sheet.colWidths.v1';

// 컬럼 숨김 저장 (브라우저별). 처음엔 자주 안 쓰는 공정 숨김
//  원사 칸은 v11 부터 기본으로 보임 (대표님 요청 2026-10-14) — 예전에 숨겨 둔 PC도 한 번은 보이게 (LS_YARN_SHOWN)
const LS_HIDDEN_COLS = 'grubig.production.sheet.hiddenCols.v8';
const LS_YARN_SHOWN = 'grubig.production.sheet.yarnShown.v11';
//  선가공 · 후가공 칸도 v17 부터 기본으로 보임 (대표님 요청 2026-12-29 ⑫) — 예전에 숨겨 둔 PC도 한 번은 보이게
//   (선가공 = 예전 '프리세팅' 칸 key 그대로라, 2026-10 에 그 칸을 숨긴 PC 는 새 칸도 안 보일 수 있어서 같이)
const LS_FINISHING_SHOWN = 'grubig.production.sheet.finishingShown.v17';
const LS_PRESETTING_SHOWN = 'grubig.production.sheet.presettingShown.v17';
const SHOWN_ONCE = [
  { ls: LS_YARN_SHOWN, key: 'yarn' },
  { ls: LS_FINISHING_SHOWN, key: 'finishing' },
  { ls: LS_PRESETTING_SHOWN, key: PRESETTING_KEY },
];
const DEFAULT_HIDDEN = ['yarn_processing', 'physical_test'];

// 추가 공정 칸 key 도 들어 있을 수 있어서 지금 칸 목록으로 거르지 않음 (설정이 늦게 와도 숨김이 풀리지 않게)
const loadHiddenCols = (screenKey) => {
  try {
    const own = JSON.parse(readPref(`${LS_HIDDEN_COLS}.${screenKey}`) || 'null');
    if (Array.isArray(own)) return own.filter(k => typeof k === 'string');
  } catch { /* 못 읽으면 아래 — 나누기 전 값 */ }
  return loadSharedHiddenCols();
};
// 메인 / 샘플로 나누기 전에 같이 쓰던 숨김 ('한 번 보이게'도 여기서 — 화면마다 따로 저장한 뒤에는 고른 그대로)
const loadSharedHiddenCols = () => {
  try {
    const raw = localStorage.getItem(LS_HIDDEN_COLS);
    if (raw === null) {
      // 처음 쓰는 PC — 기본값에 이미 보이므로 '한 번 보이게'는 끝난 것으로 (나중에 숨긴 칸을 다시 펴지 않게)
      SHOWN_ONCE.forEach(x => localStorage.setItem(x.ls, '1'));
      return DEFAULT_HIDDEN;
    }
    const arr = JSON.parse(raw);
    let list = Array.isArray(arr) ? arr.filter(k => typeof k === 'string') : DEFAULT_HIDDEN;
    const once = SHOWN_ONCE.filter(x => !localStorage.getItem(x.ls));
    if (once.length) {
      list = list.filter(k => !once.some(x => x.key === k));
      once.forEach(x => localStorage.setItem(x.ls, '1'));
      localStorage.setItem(LS_HIDDEN_COLS, JSON.stringify(list));
    }
    return list;
  } catch {
    return DEFAULT_HIDDEN;
  }
};

// 컬러가 하나도 없는 비정상 오더용 빈 줄 (normalizeOrder 가 보통 1줄을 보장함)
const FALLBACK_COLORS = [{ id: '__no_color', name: '', orderKg: null, workKg: null, lots: [], confirmRounds: [] }];

// ============================================================
// 2. 스타일 / 표시 헬퍼
// ============================================================
// 칸 공통: 위쪽 정렬 + 오른쪽 선 + 아래 선(오더 경계는 굵게, 같은 오더 컬러 줄 사이는 얇게)
const cellCls = ({ thick = false, lastSticky = false, extra = '' } = {}) => [
  'align-top px-1.5 py-1 text-[11px] leading-snug',
  lastSticky
    ? 'border-r-2 border-r-slate-300 md:shadow-[3px_0_5px_-3px_rgba(15,23,42,0.3)]'
    : 'border-r border-r-slate-200',
  thick ? 'border-b-2 border-b-slate-300' : 'border-b border-b-slate-100',
  extra,
].join(' ');

// 칸 색 한 곳에서 (대표님 요청 2026-12-29) — 먼저 맞는 것 하나
//  ① 완료된 오더(마무리 끝 · Drop) = 줄 전체 옅은 회색 (2026-10-14 '종결된 건 회색으로 통일')
//  ② alert: 문제 · 불량 · 재가공 = 빨강 · 주황 (놓치지 않게 줄 색보다 먼저)
//  ③ done: 끝난 칸 = 진한 회색 ('안 함'과 같은 색 — '완료'인지 '안 함'인지는 칸 안 글자로)
//  ④ 줄 색 노랑 · 초록 · 파랑 (row.tinted) → ⑤ 공정 색(theme) → ⑥ 바탕
//  row: { bg: 바탕 클래스(줄 색 포함), tinted: 줄 색이 있는지 } — OrderGroup 이 오더용 · 컬러용으로 만들어 줌
const isClosedOrder = (order) => order?.status === 'completed';
const cellTone = (order, row, { done = false, alert = '', theme = '' } = {}) => {
  if (isClosedOrder(order)) return DONE_TONE.cell;
  if (alert) return alert;
  if (done) return SKIP_TONE.cell;
  return row.tinted ? row.bg : theme || row.bg;
};
const ISSUE_CELL = 'bg-rose-100 text-rose-900';

// 왼쪽 고정 칸: 좁은 화면(md 미만)에서는 고정하지 않음 → 고정 칸이 화면을 다 가리지 않게
const STICKY = 'relative md:sticky md:left-[var(--sl)] md:z-10';
const stickyStyle = (key) => LEFT_STYLE[key];

// 클릭하면 팝오버가 열리는 칸
const CLICKABLE = 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-teal-300 focus-within:ring-2 focus-within:ring-inset focus-within:ring-teal-400';

const TH = 'sticky top-0 z-20 bg-slate-100 border-b border-b-slate-300 px-1.5 py-1.5 text-left text-[11px] font-extrabold text-slate-600 whitespace-nowrap';

const BADGE = 'inline-flex items-center px-1.5 py-px rounded-full border text-[10px] font-bold whitespace-nowrap';

// 'M/D~M/D' (한쪽만 있으면 'M/D~' / '~M/D')
const fmtRange = (start, end) => {
  if (!start && !end) return '';
  if (start && end) return `${shortDate(start)}~${shortDate(end)}`;
  return start ? `${shortDate(start)}~` : `~${shortDate(end)}`;
};

// 칸의 빈 곳(여백)을 클릭해도 그 칸 입력 시작
// (이미 포커스가 있는 표시칸이면 focus 이벤트가 다시 안 오므로 click 으로 편집 시작)
const focusInside = (e) => {
  if (e.target !== e.currentTarget) return;
  const el = e.currentTarget.querySelector('[tabindex="0"], input');
  if (!el) return;
  if (el !== document.activeElement) el.focus();
  else if (el.tagName !== 'INPUT') el.click();
};

// 팝오버를 닫은 뒤 포커스를 되돌릴 칸 (키보드로 계속 이동할 수 있게)
//  navKey: 한 칸에 입력이 여럿일 때 돌아갈 그 입력 (납기 칸 = 납기 날짜 + 가납기 줄 — 첫 칸(납기)으로 가면 날짜 편집이 열려 버림)
const cellFocusTarget = (cell, navKey) => (
  (navKey && cell?.querySelector?.(`[data-nav="${navKey}"]`)) || cell?.querySelector?.('[data-nav]') || null
);

// ============================================================
// 3. 작은 표시 컴포넌트
// ============================================================
// 납기 D-day: 지남=빨강 깜빡임, 오늘=D-Day, 7일 이내 빨강, 14일 이내 주황, 그 외 회색
const DdayBadge = ({ due }) => {
  const d = getDday(due);
  if (d === null) return null;
  let cls = 'bg-slate-100 text-slate-500 border-slate-200';
  let label = `D-${d}`;
  if (d < 0) {
    cls = 'bg-rose-600 text-white border-rose-600 animate-pulse';
    label = `D+${-d}`;
  } else if (d === 0) {
    cls = 'bg-rose-500 text-white border-rose-500';
    label = 'D-Day';
  } else if (d <= 7) {
    cls = 'bg-red-100 text-red-700 border-red-300';
  } else if (d <= 14) {
    cls = 'bg-orange-100 text-orange-700 border-orange-300';
  }
  return <span className={`${BADGE} font-extrabold ${cls}`}>{label}</span>;
};

// 최초 예상 종료일 대비 지금 예상 종료일 (예상 종료일을 바꾼 적이 있을 때만) — '최초 10/28 +8일'
const EndShiftBadge = ({ step }) => {
  const shift = getEndShift(step);
  if (!shift) return null;
  const d = shift.diff;
  const cls = d > 0 ? 'text-red-600' : d < 0 ? 'text-emerald-700' : 'text-slate-500';
  const tail = d > 0 ? ` +${d}일` : d < 0 ? ` ${d}일` : '';
  return (
    <CellSub
      mono
      className={`font-bold ${cls}`}
      title={`예상 종료일을 ${shift.count}번 바꿨어요 — 최초 예상 ${shift.first}${shift.current ? ` → 지금 ${shift.current}` : ''}`}
    >
      최초 {shortDate(shift.first)}{tail}
    </CellSub>
  );
};

// 진행 안 함 칸 한 줄 — 왼쪽 무엇(공정 이름) · 오른쪽 끝 '안 함' · '재고 사용' · '생지 재고' 칩 (칸은 진한 회색 SKIP_TONE — 2026-12-20 ⑤ ⑨)
const SkipLine = ({ label, chip }) => (
  <CellLine left={<span className="truncate text-[10px] font-bold">{label}</span>} right={chip} />
);

// 공정 칸 내용 (상태는 오른쪽 끝 — 대표님 요청 2026-12-20 ⑨): '외주처 ……… [상태 ▾]'
//  아래 줄: 예상 일정(+ 완료일) / 최초 예상 대비 / (편직) 하루 생산량 / 메모
const StepSummary = ({ order, stepKey, step, onStatus }) => {
  const status = step.status || 'pending';
  const estimated = stepKey === 'knitting' && !step.endDate ? getKnittingEstimatedEnd(order) : '';
  const end = step.endDate || estimated;
  const range = fmtRange(step.startDate, end);
  // 완료(또는 Drop)로 닫힌 오더는 '지연' 빨간색 안 씀 — 끝난 오더에 남은 공정 일정은 늦은 게 아님
  const overdue = !!end && status !== 'done' && order.status !== 'completed' && end < todayYmd();
  const machines = stepKey === 'knitting' ? (step.machines || []).filter(m => m.dailyKg) : [];
  const doneDate = status === 'done' && step.doneDate ? shortDate(step.doneDate) : '';
  return (
    <div className="space-y-0.5">
      <CellLine
        left={step.vendor ? <span className="min-w-0 font-bold leading-tight break-words [overflow-wrap:anywhere]">{step.vendor}</span> : null}
        right={(
          <StatusSelect
            value={status}
            options={PROGRESS_STATUS_OPTIONS}
            onChange={onStatus}
            tabIndex={-1}
            title="상태 바꾸기 (바로 저장)"
          />
        )}
      />
      {(range || doneDate) && (
        <CellSub
          mono
          className={overdue ? 'text-red-600 font-bold' : ''}
          title={overdue ? '예상 종료일이 지났는데 완료되지 않았어요' : `예상 ${range || '-'}${estimated ? ' (종료일은 생산량 계산)' : ''}${doneDate ? ` · 완료 ${step.doneDate}` : ''}`}
        >
          {range}{estimated ? ' 계산' : ''}{doneDate ? `${range ? ' · ' : ''}완료 ${doneDate}` : ''}
        </CellSub>
      )}
      <EndShiftBadge step={step} />
      {stepKey === 'knitting' && step.dailyKg ? (
        <CellSub
          className="opacity-80"
          title={machines.map(m => `${m.name || '기계'} ${fmtKg(m.dailyKg)}kg/일`).join('\n') || undefined}
        >
          {fmtKg(step.dailyKg)}kg/일{machines.length > 1 ? ` · ${machines.length}대` : ''}
        </CellSub>
      ) : null}
      {step.notes && (
        <CellSub className="opacity-75 whitespace-pre-wrap line-clamp-2" title={step.notes}>{step.notes}</CellSub>
      )}
    </div>
  );
};

// 공정 칸 (오더 단위, rowSpan) — 클릭하면 ProcessPopover, 상태는 칸 안 드롭다운으로 바로
//  안 하는 공정 = 진한 회색 + 칩: 편직 [재고 사용](생지 재고 — 2026-10-19)이면 편직 '재고 사용' · 사가공 '생지 재고' /
//  사가공 · 선가공 · 후가공은 '안 함' (대표님 요청 2026-12-29 ⑫ — 빈 칸 오른쪽 작은 [안 함] = 바로 저장, 다시 하려면 칸을 눌러 [다시 진행])
const StepCell = ({ order, stepKey, span, row, ctx }) => {
  const step = order.steps?.[stepKey];
  const used = isStepUsed(step);
  const meta = ctx.stepMetaOf(stepKey);
  const label = meta?.label || '';
  const theme = PROCESS_THEME[stepKey] || PROCESS_THEME.custom;
  const open = (el) => ctx.openProcess(order.id, stepKey, el);
  const skipped = isStepSkipped(order, stepKey, ctx.stepDefs);
  const skipMeta = findStepSkip(stepKey);
  const tone = skipped ? SKIP_TONE.cell : cellTone(order, row, {
    alert: used && step.status === 'issue' ? ISSUE_CELL : '',
    done: used && step.status === 'done',
    theme: used ? theme.cell : '',
  });
  return (
    <td
      rowSpan={span}
      onClick={e => open(e.currentTarget)}
      className={cellCls({ thick: true, extra: `${CLICKABLE} ${tone}` })}
    >
      <CellAction navKey={`step_${stepKey}`} onActivate={open} title={`${label} 일정 입력 (클릭 또는 Enter)`}>
        {skipped ? (
          <SkipLine label={label} chip={<StepSkipChip order={order} stepKey={stepKey} stepDefs={ctx.stepDefs} />} />
        ) : used
          ? <StepSummary order={order} stepKey={stepKey} step={step} onStatus={s => ctx.actions.setStep(order.id, stepKey, { status: s })} />
          : (
            <CellLine
              left={<span className="text-slate-400">+ 입력</span>}
              right={skipMeta ? (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={e => { e.stopPropagation(); ctx.actions.setSkipItem(order.id, skipMeta.key, true); }}
                  title={`${skipMeta.title} — 누르면 바로 '안 함'(진한 회색)`}
                  className="px-1.5 py-px rounded-full border border-slate-300 bg-white text-[10px] font-bold text-slate-500 hover:bg-slate-500 hover:text-white hover:border-slate-600"
                >
                  안 함
                </button>
              ) : null}
            />
          )}
      </CellAction>
    </td>
  );
};

// 가납기 줄 (납기 칸 아래 — 대표님 요청 2026-12-20 ⑩ '가납기 → 납기란 아래', 예전엔 따로 칸)
//  넣은 공정만 한 줄씩 '편직 10/25 7일 ……… [3일 늦음]' — 누르면 ProvisionalDuePopover (위치는 납기 칸 전체)
const ProvisionalLines = ({ order, ctx }) => {
  const lines = PROVISIONAL_DUE_STEPS
    .map(s => ({ meta: s, info: getProvisionalDueInfo(order, s.key) }))
    .filter(x => x.info.due);
  const open = (el) => ctx.openProvisional(order.id, el);
  return (
    <div
      onClick={e => { e.stopPropagation(); open(e.currentTarget.closest('td') || e.currentTarget); }}
      className="mt-1 pt-1 border-t border-dashed border-slate-200 rounded-sm cursor-pointer hover:bg-teal-50/80"
    >
      <CellAction navKey="provisional" onActivate={open} title="가납기 입력 (클릭 또는 Enter)">
        {lines.length ? (
          <div className="space-y-0.5">
            {lines.map(({ meta, info }) => {
              const desc = describeProvisionalDue(info);
              const st = PROVISIONAL_STATES[info.state] || PROVISIONAL_STATES.none;
              const days = order.provisionalPlan?.days?.[meta.key];
              return (
                <CellLine
                  key={meta.key}
                  title={`${meta.label} 가납기 ${info.due} · 현재 ${describeStepCurrent(info)}${desc.text ? ` → ${desc.text}` : ''}`}
                  left={(
                    <>
                      <span className="w-8 shrink-0 text-[10px] font-bold text-slate-500">{meta.short}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-700">{shortDate(info.due)}</span>
                      {days !== null && days !== undefined && (
                        <span className="shrink-0 text-[10px] text-slate-400" title="앞 공정 가납기(첫 공정은 기준일)부터 일수">{days}일</span>
                      )}
                    </>
                  )}
                  right={desc.text ? (
                    <span className={`max-w-[76px] truncate px-1 py-px rounded-full border text-[10px] font-bold ${st.chip}`}>{desc.text}</span>
                  ) : null}
                />
              );
            })}
          </div>
        ) : (
          <span className="text-[10px] text-slate-400">+ 가납기</span>
        )}
      </CellAction>
    </div>
  );
};

// 생지 출고 칸 — 선염(·안 고름)은 컬러마다, 후염은 오더에 한 번 (rowSpan — 대표님 요청 2026-10-14)
//  체크 = 바로 저장 / 칸을 누르면 생지 출고 창 (선염·후염 고르기 포함)
//  아래 줄: '출고 637.7kg bal. −12.3kg (예상 포함 −2kg)' — 생지 출고 bal. (대표님 요청 2026-12-20 ⑧, 후염은 오더 전체 생지kg)
const GreigeCell = ({ order, color, last, row, ctx, span = 1 }) => {
  const piece = isPieceDyed(order);
  const st = getGreigeState(piece ? order : color);
  const entries = st.entries;
  const open = (el) => ctx.openGreige(order.id, piece ? null : color.id, el);
  // 끝 = 전체 출고 끝 · 또는 그 컬러(후염은 오더 전체) 출고 완료 → 진한 회색 (상세창과 같은 규칙)
  const tone = cellTone(order, row, { done: isGreigeDone(order, color), theme: st.partialDone ? 'bg-lime-50 text-lime-900' : '' });
  const onDone = (entryId, done) => (piece
    ? ctx.actions.setOrderGreigeOutDone(order.id, entryId, done)
    : ctx.actions.setGreigeOutDone(order.id, color.id, entryId, done));
  const bal = getGreigeBalance(order, piece ? null : color, st);
  return (
    <td
      rowSpan={piece ? span : undefined}
      onClick={e => open(e.currentTarget)}
      className={cellCls({ thick: piece || last, extra: `${CLICKABLE} ${tone}` })}
    >
      <CellAction navKey="greige" onActivate={open} title={`생지 출고 — ${piece ? '후염: 오더 전체 한 번에' : '컬러마다'} · 전체/부분 (클릭 또는 Enter)`}>
        {piece && <CellSub className="mb-0.5 font-extrabold text-sky-700">후염 · 오더 전체</CellSub>}
        {entries.length === 0
          ? <span className="text-slate-400">+ 생지 출고</span>
          : <OutCellLines entries={entries} kinds={GREIGE_OUT_KINDS} qtyKey="kg" accent="greige" onDone={onDone} max={piece ? 5 : 3} />}
        {(st.doneKg || bal) ? (
          <CellSub className="mt-0.5 flex flex-wrap items-center gap-x-1">
            {st.doneKg ? <span className="font-mono opacity-80">출고 {fmtKg(st.doneKg)}kg</span> : null}
            <GreigeBalText bal={bal} />
          </CellSub>
        ) : null}
      </CellAction>
    </td>
  );
};

// 출고 칸 (컬러 단위 — 대표님 결정 2026-12-20 엑셀 정리표 3차 ④ '검사소 PASS = 출고')
//  출고마다 한 줄 '11/4 4,349yd 메모 ……… [부분] ☐' (생지 출고 칸과 같은 부품 OutCellLines) · 체크 = 바로 저장(날짜가 비었으면 오늘)
//  아래 줄: '출고 6,131yd' · 출고 > 염색 완료면 노란 '!' (남은 수량은 옆 balance 칸 — 대표님 결정 2026-12-29)
//  칸을 누르면 출고 창 (ShipPopover — 간트 · 홈과 같은 창)
const ShipCell = ({ order, color, last, row, ctx }) => {
  const st = getShipState(color);
  const open = (el) => ctx.openShip(order.id, color.id, el);
  const overDone = getShipOverDone(color, st);
  const tone = cellTone(order, row, { done: st.fullDone, theme: st.partialDone ? 'bg-blue-50 text-blue-900' : '' });
  return (
    <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${tone}` })}>
      <CellAction navKey="ship" onActivate={open} title="출고 — 줄마다 날짜 · 전체/부분 · YD (클릭 또는 Enter · 체크는 바로 저장)">
        {st.entries.length === 0
          ? <span className="text-slate-400">+ 출고</span>
          : (
            <OutCellLines
              entries={st.entries}
              kinds={SHIP_OUT_KINDS}
              qtyKey="yd"
              accent="ship"
              onDone={(id, done) => ctx.actions.setShipOutDone(order.id, color.id, id, done)}
            />
          )}
        {(st.doneYd || overDone) ? (
          <CellSub className="mt-0.5 flex flex-wrap items-center gap-x-1">
            {st.doneYd ? <span className="font-mono opacity-80">출고 {fmtKg(st.doneYd)}yd</span> : null}
            {overDone ? (
              <span
                className="px-1 rounded border border-amber-300 bg-amber-100 text-amber-800 font-extrabold"
                title={`염색 완료 YD 보다 출고가 ${fmtKg(overDone)}yd 많아요 — LOT 창 '완료 YD'를 확인해 주세요`}
              >
                !
              </span>
            ) : null}
          </CellSub>
        ) : null}
      </CellAction>
    </td>
  );
};

// balance 칸 (컬러 단위 — 대표님 요청 2026-12-29 ⑧ '오더(YD) − 출고(YD)') — 남은 수량 '1,234yd' · 다 나가면 '0yd' · 더 나가면 빨강 '−120yd'
//  체크한 출고만 뺌 · 아직 체크 안 한 예상 출고가 있으면 아래 작게 '예상 0yd' · 체크했는데 YD 가 없으면 '출고 YD?'
//  마이너스는 끝난 칸(진한 회색) · 완료된 오더(줄 전체 회색)에서도 빨강 / 칸을 누르면 출고 창
const BalanceCell = ({ order, color, last, row, ctx }) => {
  const st = getShipState(color);
  const bal = getShipBalance(color, st);
  const open = (el) => ctx.openShip(order.id, color.id, el);
  const tone = bal?.state === 'minus'
    ? 'bg-red-100 text-red-700 [&>*]:!grayscale-0'
    : cellTone(order, row, { done: st.fullDone });
  return (
    <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} text-right ${tone}` })}>
      <CellAction navKey="balance" onActivate={open} title={`${explainShipBalance(bal)} (누르면 출고 창)`}>
        {!bal ? <span className="text-slate-400">-</span>
          : bal.bal === null ? <span className="text-[10px] font-bold text-amber-700">출고 YD?</span>
            : (
              <span className={`font-mono font-bold ${SHIP_BAL_STATES[bal.state]?.text || ''}`}>
                {describeShipBalance(bal, '')}<span className="text-[10px] font-normal">yd</span>
              </span>
            )}
        {bal?.bal !== null && bal?.noYd > 0 && <CellSub className="font-bold text-amber-700">출고 YD {bal.noYd}건 빠짐</CellSub>}
        {bal?.planned && (
          <CellSub mono className={bal.planned.state === 'minus' ? 'font-bold text-red-600' : 'text-slate-500'}>
            <span className="font-sans">예상 </span>{describeShipBalance(bal.planned)}
          </CellSub>
        )}
      </CellAction>
    </td>
  );
};

// 염색 완료 칸 (컬러 단위 — 대표님 결정 2026-12-20 엑셀 정리표 3차 ⑤ '염색 완료 YD · kg')
//  '226.9yd bal. +11.9yd OVER' (완료 YD − 재요척) / '59.8kg bal. +20.9kg OVER' (완료 kg − 오더kg) / '(재염 98.8kg)'
//  LOT마다 넣는 값의 합계 — 칸을 누르면 LOT 창 (한 줄 모양 · 설명은 상세창과 같은 common/QtyLines.DoneQty · describeDyeDone)
const DyeDoneCell = ({ order, color, last, row, ctx }) => {
  const lots = color.lots || [];
  const canOpen = !!ctx.openLots;
  const open = (el) => ctx.openLots(order.id, color.id, el.getBoundingClientRect());
  const ov = getLotOverview(lots);
  const done = getDyeDoneBalance(color, ov);
  const doneTitle = describeDyeDone(color, done);
  return (
    <td
      onClick={canOpen ? e => open(e.currentTarget) : undefined}
      className={cellCls({ thick: last, extra: `${cellTone(order, row, { done: color.shipDone })} ${canOpen ? CLICKABLE : ''}` })}
    >
      <CellAction navKey="dyeDone" onActivate={canOpen ? open : undefined} disabled={!canOpen} title="염색 완료 — LOT마다 완료 kg · 완료 YD(C급 포함)는 LOT 창에서">
        {done ? (
          <div className="space-y-0.5">
            {done.doneYd !== null && (
              <DoneQty
                value={done.doneYd}
                unit="yd"
                bal={done.yd}
                title={doneTitle.yd}
              />
            )}
            {done.doneKg !== null && (
              <DoneQty
                value={done.doneKg}
                unit="kg"
                bal={done.kg}
                title={doneTitle.kg}
              />
            )}
          </div>
        ) : (
          <div className="text-[10px] text-slate-400">{lots.length === 0 ? 'LOT 먼저' : canOpen ? '+ 완료 YD' : '-'}</div>
        )}
        {ov.redyeKg ? <CellSub className="font-bold text-rose-700" title="재염 LOT 배색량 — 배색 bal. 에서 뺐어요">(재염 {fmtKg(ov.redyeKg)}kg)</CellSub> : null}
      </CellAction>
    </td>
  );
};

// LOT 메모 첫 줄 (칸 안 '참고 사항' — 2026-12-20 ⑥)
const firstLine = (text) => String(text || '').trim().split('\n')[0];

// 염가공 LOT 칸 (컬러 단위) — onOpenLots 가 있을 때만 클릭 가능
//  첫 줄 '킹텍스 ……… [진행중]' = 염색처(오더 공통 — 대표님 요청 2026-12-29 ⑥, 비었으면 '염색처 미정') + 상태(오른쪽 끝)
//  · 'LOT 2개 · 완료 1 · 진행 1' · 투입~완료예정 · 배색량 합계 → 예상 YD (LOSS 뺀)
//  · 배색 bal.(배색 − 생지kg — '−120kg' · '+7.8kg OVER' — 2026-12-20 ⑥) · LOT 메모 첫 줄 (선가공은 앞의 '선가공' 칸에서)
const LOT_NOTE_LINES = 2;
const LotCell = ({ order, color, last, row, ctx }) => {
  const lots = color.lots || [];
  const has = lots.length > 0;
  const canOpen = !!ctx.openLots;
  const open = (el) => ctx.openLots(order.id, color.id, el.getBoundingClientRect());

  const ov = getLotOverview(lots);
  const status = getLotsStatus(lots);
  const statusTone = PROGRESS_STATUS_COLORS[status] || PROGRESS_STATUS_COLORS.pending;
  const range = fmtRange(ov.start, ov.end);
  const y = ov.dyeKg ? getDyeYield(ov.dyeKg, getLossRate(order), ctx.yieldSpecOf?.(order) || null) : null;
  const remain = getColorDyeRemain(order, color);
  const noteLots = lots.filter(l => firstLine(l.notes));
  const tooltip = has
    ? lots.map(l => `LOT${l.no} · ${getStatusLabel(l.status)}${l.startDate || l.endDate ? ` · ${fmtRange(l.startDate, l.endDate)}` : ''}${l.dyeKg ? ` · 배색 ${fmtKg(l.dyeKg)}kg` : ''}${l.notes ? ` · ${l.notes}` : ''}`).join('\n')
    : (canOpen ? '염가공 LOT 계획 입력' : undefined);
  const dyeVendor = String(order.dyeVendor || '').trim();
  const tone = cellTone(order, row, {
    alert: status === 'issue' ? ISSUE_CELL : '',
    done: getColorDoneFlags(order, color).dyeing, // LOT 모두 완료(재가공 중이면 아님) · 또는 그 컬러 출고 완료 → 진한 회색
    theme: has ? PROCESS_THEME.dyeing.cell : '',
  });

  return (
    <td
      onClick={canOpen ? e => open(e.currentTarget) : undefined}
      className={cellCls({ thick: last, extra: `${tone} ${canOpen ? CLICKABLE : ''}` })}
    >
      <CellAction navKey="lots" onActivate={canOpen ? open : undefined} disabled={!canOpen} title={tooltip}>
        <CellLine
          left={(
            <span
              className={`min-w-0 leading-tight break-words [overflow-wrap:anywhere] ${dyeVendor ? 'font-bold' : 'text-[10px] text-slate-400'}`}
              title={dyeVendor ? `염색처 ${dyeVendor} (오더 전체 — LOT 창 '염색소')` : '염색처가 아직 없어요 — LOT 창에서 골라요 (오더 전체)'}
            >
              {dyeVendor || '염색처 미정'}
            </span>
          )}
          right={has && status ? (
            <span
              className={`${BADGE} ${statusTone.bg} ${statusTone.text} ${statusTone.border}`}
              title={`LOT ${ov.count}개 중 ${ov.done}개 완료 — LOT 상태는 칸을 눌러 LOT 창에서`}
            >
              {getStatusLabel(status)}
            </span>
          ) : null}
        />
        {has ? (
          <div className="mt-0.5 space-y-0.5">
            <CellSub>
              <b className="font-bold">LOT {ov.count}개</b>
              <span className="opacity-80">
                {' · '}완료 {ov.done}{ov.inProgress > 0 ? ` · 진행 ${ov.inProgress}` : ''}
              </span>
              {ov.issue > 0 ? <b className="text-red-600"> · 문제 {ov.issue}</b> : null}
            </CellSub>
            {range && <CellSub mono className="opacity-70">{range}</CellSub>}
            {y && (
              <CellSub mono title={`배색량 합계 ${fmtKg(ov.dyeKg)}kg → LOSS ${fmtKg(getLossRate(order))}% 뺀 예상 가공지 ${fmtKg(y.finishedKg)}kg${y.yd !== null ? ` · ${y.yd.toLocaleString()}YD` : ' (원단 스펙이 없어 YD 계산 전)'}`}>
                배색 {fmtKg(ov.dyeKg)}kg → {y.yd !== null ? `${y.yd.toLocaleString()}YD` : `${fmtKg(y.finishedKg)}kg`}
              </CellSub>
            )}
            {(remain || ov.redyeKg) ? (
              <CellSub className="flex flex-wrap items-center gap-x-1">
                {remain && <BalText bal={remain} evenText="배색 끝" title={explainDyeRemain(remain)} />}
                {ov.redyeKg ? <span className="font-bold text-rose-700" title="재염 LOT — 배색 bal.(생지와 비교)에서 뺐어요">(재염 {fmtKg(ov.redyeKg)}kg)</span> : null}
              </CellSub>
            ) : null}
            {noteLots.slice(0, LOT_NOTE_LINES).map(l => (
              <CellSub key={l.id} className="truncate text-slate-500" title={`LOT${l.no} 메모: ${l.notes}`}>
                <b className="font-bold text-orange-700">LOT{l.no}</b> {firstLine(l.notes)}
              </CellSub>
            ))}
            {noteLots.length > LOT_NOTE_LINES && (
              <CellSub className="text-slate-500">메모 +{noteLots.length - LOT_NOTE_LINES}개 더</CellSub>
            )}
          </div>
        ) : (
          <div className="text-slate-400">{canOpen ? '+ LOT 계획' : '-'}</div>
        )}
      </CellAction>
    </td>
  );
};

// 컨펌 칸 (컬러 단위) — 브랜드 컨펌(상태) · 시험성적서 KC · GB(줄마다 체크 + 상태). 드롭다운 = 바로 저장(그날 날짜로 기록)
//  '브랜드 11/2 ……… [컨펌 ▾]' / '☑KC 10/22 ……… [합격 ▾]' / 'GB ……… 안 함'(진한 회색 줄 — 그 시험만 '안 함', 오더 전체)
//  순서 = 엑셀 color submit → test KC · GB (대표님 결정 2026-12-20 엑셀 정리표 2차 ⑦ · ⑧) · 상태 = 오른쪽 끝 (⑨)
//  칸을 누르면 ConfirmPopover (발행 예상일 · 날짜 · 기록 고치기)
const TEST_OPTIONS = TEST_REPORT_STATUSES;
const BRAND_OPTIONS = BRAND_CONFIRM_STATUSES;
// 칸 안 '안 함' 한 줄 (진한 회색 띠 — 칸 전체가 아니라 그 줄만)
const SkipStrip = ({ label, title }) => (
  <div className={`-mx-1 px-1 py-px rounded ${SKIP_TONE.cell}`} title={title}>
    <SkipLine label={label} chip={<SkipChip label="안 함" title={title} />} />
  </div>
);
// 시험성적서 한 줄 (KC · GB — orderModel.getTestLines 한 줄)
const TestLine = ({ order, color, line, ctx }) => {
  if (line.skipped) {
    return <SkipStrip label={line.code} title={`이 오더는 ${line.label}를 안 해요 (오더 전체 — ⋯ 메뉴 '진행 안 함'에서 풀어요)`} />;
  }
  const expectedLate = line.needed && line.expectedDate && !line.passed && line.expectedDate < todayYmd();
  return (
    <div className="space-y-0.5">
      <CellLine
        left={(
          <>
            <label
              onClick={e => e.stopPropagation()}
              className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-600 cursor-pointer select-none"
              title={`이 컬러는 ${line.label}가 필요해요 — ${line.title} (체크 = 바로 저장)`}
            >
              <input
                type="checkbox"
                tabIndex={-1}
                checked={line.needed}
                onChange={e => ctx.actions.setColorTracks(order.id, color.id, { [line.key]: { needed: e.target.checked } })}
                className="w-3 h-3 accent-fuchsia-600 cursor-pointer"
              />
              {line.code}
            </label>
            {line.needed && line.event?.date && <span className="shrink-0 font-mono text-[10px] text-slate-500">{shortDate(line.event.date)}</span>}
          </>
        )}
        right={line.needed ? (
          <StatusSelect
            value={line.status}
            options={TEST_OPTIONS}
            onChange={st => ctx.actions.addTrackEvent(order.id, color.id, line.key, st)}
            placeholder="상태"
            tabIndex={-1}
            title={`${line.label} 상태 (바꾸면 오늘 날짜로 기록)`}
          />
        ) : null}
      />
      {line.needed && line.expectedDate && !line.passed && (
        <CellSub
          mono
          className={expectedLate ? 'text-red-600 font-bold' : 'text-slate-500'}
          title={expectedLate ? '발행 예상일이 지났어요' : '발행 예상일'}
        >
          예정 {shortDate(line.expectedDate)}
        </CellSub>
      )}
    </div>
  );
};
const ConfirmCell = ({ order, color, last, row, ctx }) => {
  const open = (el) => ctx.openConfirm(order.id, color.id, el);
  // 컨펌 · 성적서 '안 함' (오더 전체 — 2026-10-19) — 진한 회색 '안 함', 누르면 입력 창에서 [다시 진행]
  if (isConfirmSkipped(order)) {
    return (
      <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${SKIP_TONE.cell}` })}>
        <CellAction navKey="confirm" onActivate={open} title="컨펌 · 성적서 안 함 (이 오더 전체) — 누르면 [다시 진행]">
          <SkipLine label="컨펌 · 성적서" chip={<SkipChip label="안 함" title="이 오더는 브랜드 컨펌 · 시험성적서(KC · GB)를 안 해요" />} />
        </CellAction>
      </td>
    );
  }
  const lines = getTestLines(order, color);
  const brandEv = getTrackEvent(color, 'brandConfirm');
  // 끝 = 브랜드 컨펌 + 해야 하는 성적서(KC · GB) 모두 합격 · 바이어 승인 · 또는 그 컬러 출고 완료 → 진한 회색
  const done = getColorDoneFlags(order, color).confirm;
  return (
    <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${cellTone(order, row, { done })}` })}>
      <CellAction navKey="confirm" onActivate={open} title="브랜드 컨펌 · 시험성적서(KC · GB) — 누르면 날짜·기록 수정 (드롭다운은 바로 저장)">
        <div className="space-y-1">
          {/* 브랜드 컨펌 (엑셀 'color submit') */}
          <CellLine
            left={(
              <>
                <span className="shrink-0 text-[10px] font-bold text-slate-600" title="브랜드 컨펌 (color submit)">브랜드</span>
                {brandEv?.date && <span className="shrink-0 font-mono text-[10px] text-slate-500">{shortDate(brandEv.date)}</span>}
              </>
            )}
            right={(
              <StatusSelect
                value={brandEv?.status || ''}
                options={BRAND_OPTIONS}
                onChange={st => ctx.actions.addTrackEvent(order.id, color.id, 'brandConfirm', st)}
                placeholder="상태"
                tabIndex={-1}
                title="브랜드 컨펌 상태 (바꾸면 오늘 날짜로 기록)"
              />
            )}
          />
          {/* 시험성적서 KC · GB (엑셀 'test 접수') */}
          {lines.map(l => <TestLine key={l.key} order={order} color={color} line={l} ctx={ctx} />)}
        </div>
      </CellAction>
    </td>
  );
};

// pp · 스와치 칸 (컬러 단위 — 대표님 결정 2026-12-20 엑셀 정리표 2차 ⑧ · 엑셀 'pp sample /yds · 수선감 /yds · bulk cfm swatch')
//  'pp 7+3yd ……… [보냄 11/4]' / '수선감 10yd' ('안 함'이면 진한 회색 줄 — 오더 전체) / '스와치 ……… [보냄 11/4]'
//  아무것도 없으면 '+ pp · 스와치' 한 줄. 칸을 누르면 PpSwatchPopover (pp YD · 추가 YD · 보낸 날 · 수선감 YD · 스와치 보낸 날)
const SentChip = ({ date, title }) => (date ? (
  <span className={`shrink-0 px-1 py-px rounded border text-[10px] font-bold whitespace-nowrap ${DONE_TONE.chip}`} title={title}>
    보냄 {shortDate(date)}
  </span>
) : null);
const PpLabel = ({ children }) => <span className="shrink-0 text-[10px] font-bold text-slate-600">{children}</span>;
const PpCell = ({ order, color, last, row, ctx }) => {
  const open = (el) => ctx.openPp(order.id, color.id, el);
  const pp = ppYdText(color.ppSample);
  const ppSent = color.ppSample?.sentDate || '';
  const swSent = color.bulkSwatch?.sentDate || '';
  const repairSkipped = isRepairSkipped(order);
  // 수선감 — 직접 넣은 값(진하게) · 비우면 자동 = 재요척 × 0.7% · 최소 10yd (파랑 — ERP 전체 '자동 계산 칸은 파랑', 2026-12-20 검토)
  const repair = getRepairInfo(order, color);
  const empty = !hasPpSwatchData(color) && !repair;
  return (
    <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${cellTone(order, row, { done: color.shipDone })}` })}>
      <CellAction navKey="pp" onActivate={open} title="pp sample · 수선감 · bulk swatch — 누르면 수량 · 보낸 날 수정">
        <div className="space-y-0.5">
          {empty ? (
            <div className="text-[10px] text-slate-400">+ pp · 스와치</div>
          ) : (
            <>
              <CellLine
                left={(
                  <>
                    <PpLabel>pp</PpLabel>
                    {pp
                      ? <span className="shrink-0 font-mono text-[11px] font-bold text-slate-800" title="pp sample + 추가 sample YD">{pp}<span className="text-[10px] font-normal text-slate-500">yd</span></span>
                      : <span className="text-[10px] text-slate-400">-</span>}
                  </>
                )}
                right={<SentChip date={ppSent} title="pp sample 보낸 날" />}
              />
              {!repairSkipped && (
                <CellLine
                  left={(
                    <>
                      <PpLabel>수선감</PpLabel>
                      {!repair ? <span className="text-[10px] text-slate-400">-</span>
                        : repair.auto ? (
                          <AutoQty
                            unit="yd"
                            className="shrink-0 text-[11px]"
                            title={`자동 — ${color.requiredYd ? '재요척' : '오더'} ${fmtKg(repair.base)}yd × 0.7% (최소 10yd) · 직접 넣으려면 칸을 눌러요`}
                          >
                            {fmtKg(repair.yd)}
                          </AutoQty>
                        ) : (
                          <span className="shrink-0 font-mono text-[11px] font-bold text-slate-800" title="직접 넣은 수선감">
                            {fmtKg(repair.yd)}<span className="text-[10px] font-normal text-slate-500">yd</span>
                          </span>
                        )}
                    </>
                  )}
                />
              )}
              <CellLine left={<PpLabel>스와치</PpLabel>} right={<SentChip date={swSent} title="bulk cfm swatch 보낸 날" />} />
            </>
          )}
          {repairSkipped && <SkipStrip label="수선감" title="이 오더는 수선감을 안 줘요 (오더 전체 — ⋯ 메뉴 '진행 안 함'에서 풀어요)" />}
        </div>
      </CellAction>
    </td>
  );
};

// 외관검사 칸 (컬러 단위 · LOT 마다 한 줄 — 대표님 요청 2026-10-14)
//  'LOT1 2차 10/12 ……… [검사중 ▾]' (상태 = 오른쪽 끝 — 2026-12-20 ⑨) — 드롭다운 = 바로 저장
//  (지금 차수에 오늘 날짜로 기록, '투입 전'으로 되돌리기, '재가공'이면 다음 차수 줄 자동, LOT 가 모두 출고완료면 출고 칸도 완료)
//  칸을 누르면 InspectionPopover (검사처 · 차수마다 예상 시작/종료일 · 상태 · 메모 · 기록)
const INSPECTION_MAX_LINES = 4;
const InspectionCell = ({ order, color, last, row, ctx }) => {
  const insp = getColorInspection(color);
  const lots = color.lots || [];
  const open = (el) => ctx.openInspection(order.id, color.id, el);
  // 외관검사 '안 함' (오더 전체 — 2026-10-19) — 진한 회색 '안 함', 누르면 입력 창에서 [다시 진행]
  if (isInspectionSkipped(order)) {
    return (
      <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${SKIP_TONE.cell}` })}>
        <CellAction navKey="inspection" onActivate={open} title="외관검사 안 함 (이 오더 전체) — 누르면 [다시 진행]">
          <SkipLine label="외관검사" chip={<SkipChip label="안 함" title="이 오더는 외관검사를 안 해요" />} />
        </CellAction>
      </td>
    );
  }
  // 끝 = LOT 모두 출고완료 · 또는 그 컬러 출고 완료 → 진한 회색 (불량컨펌중 · 재가공은 먼저 — 줄 색보다도 먼저)
  const tone = cellTone(order, row, {
    alert: insp.anyDefect ? ISSUE_CELL : insp.anyRedye ? 'bg-orange-100 text-orange-950' : '',
    done: getColorDoneFlags(order, color).inspection,
    theme: insp.used ? PROCESS_THEME.inspection.cell : '',
  });
  const shown = insp.rows.slice(0, INSPECTION_MAX_LINES);
  const today = todayYmd();
  return (
    <td onClick={e => open(e.currentTarget)} className={cellCls({ thick: last, extra: `${CLICKABLE} ${tone}` })}>
      <CellAction navKey="inspection" onActivate={open} title="외관검사 — LOT마다 1차·2차 (클릭 또는 Enter · 드롭다운은 바로 저장)">
        {lots.length === 0 ? (
          <span className="text-[10px] text-slate-400" title="외관검사는 염가공 LOT마다 해요 — LOT를 먼저 만들어 주세요">LOT 먼저</span>
        ) : (
          <div className="space-y-0.5">
            {shown.map(r => {
              const round = r.round;
              const statusDate = getRoundStatusDate(round);
              const planned = round ? fmtRange(round.startDate, round.endDate) : '';
              const overdue = !!round?.endDate && !r.done && order.status !== 'completed' && round.endDate < today;
              return (
                <CellLine
                  key={r.lot.id}
                  left={(
                    <>
                      <span className="shrink-0 text-[10px] font-extrabold text-orange-700">LOT{r.lot.no}</span>
                      {r.roundNo > 1 && <span className="shrink-0 text-[10px] font-bold text-violet-700">{r.roundNo}차</span>}
                      {statusDate && r.status !== 'waiting' ? (
                        <span className="shrink-0 font-mono text-[10px] opacity-70">{shortDate(statusDate)}</span>
                      ) : planned ? (
                        <span
                          className={`min-w-0 truncate font-mono text-[10px] ${overdue ? 'text-red-600 font-bold' : 'opacity-70'}`}
                          title={overdue ? '예상 종료일이 지났는데 아직 출고준비 전이에요' : '예상 시작~종료'}
                        >
                          {planned}
                        </span>
                      ) : null}
                      {r.redyeing && r.status !== 'redye' && (
                        <span className="shrink-0 text-[10px] font-bold text-orange-700" title="앞 차수에서 재가공 — 염가공소에 다시 들어감">재가공</span>
                      )}
                    </>
                  )}
                  right={(
                    <StatusSelect
                      value={r.status || 'waiting'}
                      options={INSPECTION_STATUSES}
                      onChange={st => ctx.actions.addLotInspection(order.id, color.id, r.lot.id, st)}
                      tabIndex={-1}
                      title={`LOT${r.lot.no} ${r.roundNo || 1}차 외관검사 상태 (바꾸면 오늘 날짜로 기록 · 재가공이면 다음 차수 · 모두 출고완료면 출고 칸도 완료)`}
                    />
                  )}
                />
              );
            })}
            {insp.rows.length > shown.length && <CellSub className="opacity-70">+LOT {insp.rows.length - shown.length}개 더</CellSub>}
          </div>
        )}
      </CellAction>
    </td>
  );
};

// 원사 칸 (오더 단위, rowSpan — 대표님 요청 2026-10-14 v11)
//  사종마다 '면 30s 입고 10/20 ……… [발주완료 ▾]' (상태 = 오른쪽 끝 — 2026-12-20 ⑨) — 드롭다운 = 바로 저장 (오늘 날짜로 기록)
//  [재고 사용]이면 '재고 사용' 한 줄 (사종 줄은 창에서만) / 원사염색(선염)은 아래 한 줄
//  진행 안 함(편직 재고 사용 = 생지 재고 · 원사 재고 사용(원사염색도 안 함))은 진한 회색 (2026-12-20 ⑤)
//  칸을 누르면 원사 창 (재고 사용 · 사종 줄 · 원사염색)
const YARN_MAX_LINES = 4;
const YarnCell = ({ order, span, row: rowTone, ctx }) => {
  const y = getYarnState(order);
  const open = (el) => ctx.openYarn(order.id, el);
  const today = todayYmd();
  const skipped = y.greige || (y.stock && !y.dyeUsed);
  // 원사 끝(모두 입고완료) = 진한 회색 (대표님 요청 2026-12-29 ①) · 원사염색 '문제'는 다른 공정 칸처럼 빨강
  const tone = skipped ? SKIP_TONE.cell : cellTone(order, rowTone, { alert: y.issue ? ISSUE_CELL : '', done: y.done, theme: y.used ? PROCESS_THEME.yarn.cell : '' });
  const shown = y.items.slice(0, YARN_MAX_LINES);
  return (
    <td rowSpan={span} onClick={e => open(e.currentTarget)} className={cellCls({ thick: true, extra: `${CLICKABLE} ${tone}` })}>
      <CellAction navKey="yarn" onActivate={open} title="원사 — 사종마다 발주대기·발주완료·입고완료·중지 · 재고 사용 · 원사염색 (클릭 또는 Enter · 드롭다운은 바로 저장)">
        <div className="space-y-0.5">
          {y.greige ? (
            // 편직 [재고 사용] — 생지 재고라 원사가 필요 없음 (2026-10-19)
            <SkipLine label="원사" chip={<StockSkipChip stepKey="yarn" />} />
          ) : y.stock ? (
            <SkipLine label="원사" chip={<SkipChip label="재고 사용" title="재고 원사 사용 — 원사 발주는 끝난 것으로 봐요" />} />
          ) : shown.map(row => {
            const { status, statusDate, late, stopped, arrived } = getYarnRowInfo(order, row, today);
            return (
              <CellLine
                key={row.id}
                className={stopped ? 'opacity-60' : ''}
                left={(
                  <>
                    <span
                      className={`min-w-0 truncate text-[10px] font-bold ${row.name ? '' : 'text-slate-400'} ${stopped ? 'line-through' : ''}`}
                      title={[row.name || '사종 미입력', row.vendor, row.notes].filter(Boolean).join(' · ')}
                    >
                      {row.name || '사종?'}
                    </span>
                    {arrived || stopped ? (
                      statusDate ? <span className="shrink-0 font-mono text-[10px] opacity-70">{shortDate(statusDate)}</span> : null
                    ) : row.expectedDate ? (
                      <span
                        className={`shrink-0 font-mono text-[10px] ${late ? 'text-red-600 font-bold' : 'opacity-70'}`}
                        title={late ? '입고 예정일이 지났는데 아직 입고 전이에요' : '입고 예정일'}
                      >
                        입고 {shortDate(row.expectedDate)}
                      </span>
                    ) : null}
                  </>
                )}
                right={(
                  <StatusSelect
                    value={status}
                    options={YARN_ORDER_STATUSES}
                    onChange={st => ctx.actions.addYarnEvent(order.id, row.id, st)}
                    tabIndex={-1}
                    title={`${row.name || '사종'} 상태 (바꾸면 오늘 날짜로 기록)`}
                  />
                )}
              />
            );
          })}
          {!y.stock && y.items.length > shown.length && <CellSub className="opacity-70">+사종 {y.items.length - shown.length}개 더</CellSub>}
          {!y.greige && <YarnDyeChip order={order} />}
          {!y.used && (
            <span className="text-slate-400">{canUseYarnDyeing(order) ? '+ 원사 · 원사염색' : '+ 원사'}</span>
          )}
        </div>
      </CellAction>
    </td>
  );
};

// 마무리 칸 (오더 단위, rowSpan — 대표님 요청 2026-10-14) — 원사재고정리 · EZTEX 재고정리 · EZTEX 종결
//  '원사재고정리 11/4 ……… ☐' (체크 = 오른쪽 끝 — 2026-12-20 ⑨)
//  체크 = 바로 저장 (3개 모두 → 오더 자동 '완료', 자동 완료를 체크 해제 → 다시 진행중) / 칸을 누르면 메모·날짜 창
//  출고는 다 끝났는데 체크가 남으면 '마무리 대기'
//  완료된 오더라도 마무리가 남았으면('마무리 안 됨') 이 칸만 노랑 — 할 일 표시 (대표님 결정 2026-10-19 검토 ④ —
//  끝난 건 회색 규칙의 예외. 줄 전체 회색(tbody grayscale)도 이 칸은 빼요)
const ClosingCell = ({ order, span, row, ctx }) => {
  const cs = getClosingState(order);
  const pending = isClosingPending(order);
  const leftover = isClosedOrder(order) && isClosingOutstanding(order);
  const open = (el) => ctx.openClosing(order.id, el);
  const tone = leftover
    ? 'bg-amber-50 [&>*]:!grayscale-0'
    : cellTone(order, row, { done: cs.complete, theme: pending ? 'bg-amber-50' : '' }); // 마무리 3개 끝 = 진한 회색
  return (
    <td rowSpan={span} onClick={e => open(e.currentTarget)} className={cellCls({ thick: true, extra: `${CLICKABLE} ${tone}` })}>
      <CellAction navKey="closing" onActivate={open} title="오더 마무리 — 원사재고정리 · EZTEX 재고정리 · EZTEX 종결 (체크는 바로 저장 · 칸을 누르면 메모)">
        <div className="space-y-0.5">
          {pending && (
            <CellSub>
              <span className="px-1 rounded border bg-amber-50 text-amber-800 border-amber-300 font-extrabold" title="출고는 다 끝났는데 마무리 체크가 남았어요">마무리 대기</span>
            </CellSub>
          )}
          {leftover && (
            <CellSub className="font-extrabold text-amber-700" title="완료된 오더인데 마무리 체크가 남았어요 — 위 [마무리 안 됨]에서 모아 볼 수 있어요">
              마무리 안 됨
            </CellSub>
          )}
          {CLOSING_ITEMS.map(it => {
            const item = cs.items[it.key];
            return (
              <label
                key={it.key}
                onClick={e => e.stopPropagation()}
                className="block cursor-pointer select-none"
                title={`${it.label}${item.done ? ` ✓ ${item.date || ''}` : ''}${item.memo ? `\n메모: ${item.memo}` : ''}`}
              >
                <CellLine
                  left={(
                    <>
                      <span className={`min-w-0 truncate text-[10px] ${item.done ? 'font-bold text-slate-500 line-through decoration-slate-400' : 'text-slate-700'}`}>{it.short}</span>
                      {item.done && item.date && <span className="shrink-0 font-mono text-[10px] opacity-70">{shortDate(item.date)}</span>}
                      {item.memo && <span className="shrink-0 text-[10px] text-slate-400">메모</span>}
                    </>
                  )}
                  right={(
                    <input
                      type="checkbox"
                      checked={item.done}
                      tabIndex={-1}
                      onChange={e => ctx.actions.setClosing(order.id, { [it.key]: { done: e.target.checked } })}
                      className="w-3 h-3 shrink-0 accent-emerald-600 cursor-pointer"
                      aria-label={`${it.label} 체크`}
                    />
                  )}
                />
              </label>
            );
          })}
        </div>
      </CellAction>
    </td>
  );
};

// 설계서 샘플 오더의 잠긴 칸 (article# · detail — 설계서를 따라옴, 누르면 설계서 창 — 2026-12-03)
//  clamp: 긴 글자는 네 줄까지 (detail)
const SheetLockedCell = ({ navKey, value, placeholder, onOpen, title, className = '', clamp = false }) => (
  <CellAction navKey={navKey} onActivate={onOpen} title={title}>
    <div className={`px-1 py-0.5 border border-transparent rounded min-h-[20px] break-words [overflow-wrap:anywhere] ${className}`}>
      {value
        ? (clamp ? <span className="line-clamp-4">{value}</span> : value)
        : <span className="text-slate-400 font-normal">{placeholder}</span>}
    </div>
  </CellAction>
);

// ============================================================
// 4. 오더 1개 = <tbody> 1개 (컬러 N줄). hover 시 오더 전체 옅은 teal
// ============================================================
//  frontFlow = 납기 바로 뒤 칸(pp · 컨펌 · 성적서) / qtyFlow = 오더 YD 와 오더kg 사이(출고 · balance · 염색 완료 — 3차)
//  restFlow = 나머지 공정 칸 ('마무리 안 됨' 보기는 color 바로 옆)
const OrderGroup = ({ order, isDraft, frontFlow, qtyFlow = [], restFlow, ctx }) => {
  const { actions } = ctx;
  const colors = order.colors?.length ? order.colors : FALLBACK_COLORS;
  const span = colors.length;
  const lossRate = getLossRate(order);
  const completed = order.status === 'completed';
  const onHold = order.status === 'on_hold';
  // 설계서 샘플 오더 (연결 설계서 요약 — 없으면 null) · Drop 으로 닫힌 오더는 '완료' 대신 'Drop'
  const sheetInfo = ctx.sheetInfoOf(order);
  const dropClosed = isDropClosed(order);
  // article# · detail 잠금 — 설계서와 연결된 샘플은 설계서 Article · 원단명을 따라옴 (대표님 결정 2026-12-03). 칸을 누르면 설계서 창
  const sheetLocked = !isDraft && !!sheetInfo;
  const openLinkedSheet = () => { if (sheetInfo) ctx.openSheet?.(sheetInfo.sheet.id); };
  // detail 둘째 줄 '내폭/외폭 · GSM' (2026-12-03) — { text, source } | null (OrderListPage.detailSpecOf)
  const spec = isDraft ? null : (ctx.detailSpecOf?.(order) || null);

  // 고정 칸은 불투명 배경 필수 (가로 스크롤 내용이 비치지 않게)
  //  완료된 오더(마무리 끝 · Drop)는 줄 전체 회색 (대표님 요청 2026-10-14 — 칸 안 배지·드롭다운도 회색으로: tbody grayscale)
  //  줄 색 (2026-12-29 ⑨ ⑩ ⑪): 노랑 편직 진행 · 초록 염색 진행 · 파랑 염색 완료 — 컬러마다, 오더 공통 칸은 오더 색
  const toneRow = (tone, sticky) => {
    if (completed) {
      return { tinted: false, bg: sticky ? 'bg-slate-100 group-hover/ord:bg-slate-200' : 'bg-slate-100 text-slate-500 group-hover/ord:bg-slate-200/70' };
    }
    if (!isDraft && ROW_TONES[tone]) return { tinted: true, bg: ROW_TONES[tone].cell };
    return {
      tinted: false,
      bg: sticky
        ? `${isDraft ? 'bg-amber-50' : 'bg-white'} group-hover/ord:bg-teal-50`
        : `${isDraft ? 'bg-amber-50/40' : ''} group-hover/ord:bg-teal-50/60`,
    };
  };
  const orderTone = getOrderRowTone(order);
  const stickyBg = toneRow(orderTone, true).bg;
  const orderRow = toneRow(orderTone, false);

  const setField = (field, value) => actions.setOrderField(order.id, field, value);
  const setColor = (colorId, patch) => actions.setColorField(order.id, colorId, patch);
  // 오더 YD · 재요척 (+ 오더kg 자동 — 원단 스펙: LOT 예상 YD 와 같은 값 yieldSpecOf)
  const qtySpec = ctx.yieldSpecOf?.(order) || null;
  const setQty = (colorId, patch) => actions.setColorQty(order.id, colorId, patch, qtySpec);

  // 공정/컬러 칸 (가로 스크롤 영역) — colorRow: 그 컬러 줄 색, 오더에 한 번 넣는 칸은 orderRow
  const renderFlowCell = (col, color, first, last, colorRow) => {
    if (col.step) {
      return first
        ? <StepCell key={col.key} order={order} stepKey={col.key} span={span} row={orderRow} ctx={ctx} />
        : null;
    }
    switch (col.key) {
      case 'yarn':
        // 원사 (오더 단위 — 첫 줄에 rowSpan)
        return first ? <YarnCell key="yarn" order={order} span={span} row={orderRow} ctx={ctx} /> : null;
      case 'greige':
        // 후염: 오더에 한 번 (첫 줄에 rowSpan) / 선염·안 고름: 컬러마다
        if (isPieceDyed(order)) {
          return first ? <GreigeCell key="greige" order={order} color={color} last={last} span={span} row={orderRow} ctx={ctx} /> : null;
        }
        return <GreigeCell key="greige" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'closing':
        // order# 입력 전 새 줄은 마무리 체크 없음 (저장도 안 된 줄이 자동 완료되지 않게)
        if (!first) return null;
        return isDraft
          ? <td key="closing" rowSpan={span} className={cellCls({ thick: true, extra: orderRow.bg })}><span className="text-[10px] text-slate-400">-</span></td>
          : <ClosingCell key="closing" order={order} span={span} row={orderRow} ctx={ctx} />;
      case 'dyeing':
        return <LotCell key="dyeing" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'pp':
        return <PpCell key="pp" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'confirm':
        return <ConfirmCell key="confirm" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'inspection':
        return <InspectionCell key="inspection" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'ship':
        return <ShipCell key="ship" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'balance':
        return <BalanceCell key="balance" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'dyeDone':
        return <DyeDoneCell key="dyeDone" order={order} color={color} last={last} row={colorRow} ctx={ctx} />;
      case 'memo':
        // 컬러마다 메모 — 길어도 다 보임 · 위에 마지막으로 고친 날 (예전 메모는 고치기 전까지 날짜 없음 — 2026-12-29 ③ ④ ⑤)
        return (
          <td key="memo" onClick={focusInside} className={cellCls({ thick: last, extra: colorRow.bg })}>
            {color.notes && color.notesDate ? (
              <CellSub mono className="px-1 font-bold text-slate-500" title={`마지막으로 고친 날 ${color.notesDate}`}>{shortDateYear(color.notesDate)}</CellSub>
            ) : null}
            <CellText
              value={color.notes}
              navKey="memo"
              multiline
              placeholder="메모"
              className="text-slate-700 [field-sizing:content]"
              onCommit={v => setColor(color.id, { notes: v })}
            />
          </td>
        );
      default:
        return null;
    }
  };

  return (
    <tbody className={`group/ord [&_td]:overflow-x-clip ${onHold ? '[&_td>*]:opacity-70' : ''} ${completed ? '[&_td>*]:grayscale' : ''}`}>
      {colors.map((color, ci) => {
        const first = ci === 0;
        const last = ci === span - 1;
        const workKg = getWorkKg(color, lossRate);
        const manual = isWorkKgManual(color);
        const canRemoveColor = span > 1 || colorHasData(color);
        const colorTone = getColorRowTone(order, color);
        const colorRow = toneRow(colorTone, false);
        const colorStickyBg = toneRow(colorTone, true).bg;
        const stage = COLOR_STAGES[getColorStage(order, color)] || COLOR_STAGES.waiting;

        return (
          <tr key={color.id}>
            {first && (
              <>
                {/* ---------- order# (+ 구분 칩, ⋯ 메뉴) ---------- */}
                <td
                  rowSpan={span}
                  data-sticky="1"
                  style={stickyStyle('orderNumber')}
                  onClick={focusInside}
                  className={cellCls({ thick: true, extra: `${STICKY} ${stickyBg}` })}
                >
                  <CellText
                    value={order.orderNumber}
                    navKey="orderNumber"
                    uppercase
                    placeholder="order# 입력"
                    className="font-mono font-extrabold text-teal-700"
                    title={isDraft ? 'order#를 입력하면 오더가 저장돼요' : undefined}
                    startEditing={ctx.focusOrderId === order.id}
                    onStartEditingDone={ctx.onOrderFocusDone}
                    onCommit={v => setField('orderNumber', v)}
                  />
                  {isDraft && <div className="px-1 text-[10px] font-bold text-amber-600">입력하면 저장</div>}
                  <div className="flex items-center flex-wrap gap-1 mt-1 px-1">
                    {/* 구분 — 새 줄만 드롭다운, 저장된 오더는 표시만 (대표님 요청 2026-10-19) */}
                    <OrderKindChip
                      order={order}
                      isDraft={isDraft}
                      onDraftKind={k => actions.setDraftKind(order.id, k)}
                      kinds={ctx.kinds}
                      onPickKind={actions.requestKindChange ? () => actions.requestKindChange(order.id) : undefined}
                      showTodo={false}
                    />
                    {!isDraft && (
                      <OrderKindTodoChip order={order} only="sheet" onTodo={rect => ctx.openMenu(order.id, rect)} />
                    )}
                    {/* 선염 / 후염 (후염 = 생지 출고 오더에 한 번 — 고르면 바로 저장) */}
                    <StatusSelect
                      value={order.dyeMethod || ''}
                      options={DYE_METHODS}
                      onChange={m => actions.setDyeMethod(order.id, m)}
                      placeholder="선염/후염"
                      tabIndex={-1}
                      title={order.dyeMethod
                        ? `${DYE_METHODS.find(m => m.key === order.dyeMethod)?.label} — ${DYE_METHODS.find(m => m.key === order.dyeMethod)?.desc} (바꾸면 바로 저장)`
                        : '염색 방식을 골라 주세요 — 후염이면 생지 출고를 오더에 한 번 (지금은 컬러마다)'}
                    />
                    <SheetLinkChips info={sheetInfo} onOpen={ctx.openSheet} />
                    {isClosingPending(order) && (
                      <span
                        className="px-1 py-px rounded border bg-amber-50 text-amber-800 border-amber-300 text-[10px] font-extrabold"
                        title="출고는 다 끝났는데 아직 완료 전이에요 — 위 '마무리 대기' [완료로 넘기기] 또는 ⋯ 메뉴에서 '완료' (마무리 체크는 완료한 뒤 [마무리 안 됨]에서 해도 돼요)"
                      >
                        마무리 대기
                      </span>
                    )}
                    {completed && !dropClosed && (
                      <span className={`px-1 py-px rounded border text-[10px] font-extrabold ${DONE_TONE.chip}`}>
                        완료
                      </span>
                    )}
                    {/* Drop 으로 닫힌 오더 — 설계서 꼬리표가 이미 'Drop'이면 한 번만 (설계서가 지워졌어도 오더에 남음) */}
                    {dropClosed && !sheetInfo?.dropped && (
                      <span className={`px-1 py-px rounded border text-[10px] font-extrabold ${DONE_TONE.chip}`} title="설계서 Drop으로 닫힌 샘플 오더">
                        Drop
                      </span>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={e => ctx.openMenu(order.id, e.currentTarget.getBoundingClientRect())}
                      title="오더 메뉴 (상세 보기·상태·삭제)"
                      className="ml-auto p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>

                {/* ---------- article# (원단 보관함 자동완성) ----------
                    설계서 샘플 오더는 잠김 — 설계서 Article 을 따라옴, 누르면 설계서 창 (대표님 결정 2026-12-03) */}
                <td
                  rowSpan={span}
                  data-sticky="1"
                  style={stickyStyle('articleNo')}
                  onClick={sheetLocked ? openLinkedSheet : focusInside}
                  className={cellCls({ thick: true, extra: `${STICKY} ${stickyBg} ${sheetLocked ? 'cursor-pointer' : ''}` })}
                >
                  {/* 잠긴 칸 표시 글자('설계서 따라옴')는 뺐어요 (대표님 요청 2026-12-03) — 마우스를 올리면 설명 */}
                  {sheetLocked ? (
                    <SheetLockedCell
                      navKey="articleNo"
                      value={order.articleNo}
                      placeholder="article#"
                      onOpen={openLinkedSheet}
                      title="설계서 Article을 따라와요 — 바꾸려면 설계서에서 (눌러서 설계서 열기)"
                      className="font-bold text-slate-800"
                    />
                  ) : (
                    <CellText
                      value={order.articleNo}
                      navKey="articleNo"
                      placeholder="article#"
                      className="font-bold text-slate-800"
                      suggest={ctx.suggestFabrics}
                      suggestTitle="원단 보관함 품번 — ↑↓ 선택 · Enter 적용"
                      onPick={item => ctx.pickFabric(order, item)}
                      onCommit={v => setField('articleNo', v)}
                    />
                  )}
                  {order.linkedFabricId && (
                    <div
                      className="px-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-teal-600"
                      title={`원단 보관함과 연결됨 (${order.linkedFabricArticle || order.articleNo})`}
                    >
                      <Link2 className="w-3 h-3" /> 보관함 연결
                    </div>
                  )}
                  {/* 재샘플인데 아이템을 안 골랐으면 — 위 칸에 품번을 넣고 목록에서 고르기 (고르기 전에는 완료 못 함)
                      완료된 재샘플도 빨간 '아이템 선택' — 줄 전체 회색(tbody grayscale)에서 이것만 빼요 (2026-10-19 검토 ②) */}
                  <div className="px-1 !grayscale-0">
                    <OrderKindTodoChip order={order} only="item" />
                  </div>
                </td>

                {/* ---------- detail ----------
                    설계서 샘플 오더는 잠김 — 설계서 원단명을 따라옴, 누르면 설계서 창 (대표님 요청 2026-12-03)
                    둘째 줄 '내폭/외폭 · GSM' — 출처는 OrderListPage.detailSpecOf (LOT 직접 · 설계서 · 원단 관리 · 오더 값) */}
                <td
                  rowSpan={span}
                  data-sticky="1"
                  style={stickyStyle('detail')}
                  onClick={sheetLocked ? openLinkedSheet : focusInside}
                  className={cellCls({ thick: true, extra: `${STICKY} ${stickyBg} ${sheetLocked ? 'cursor-pointer' : ''}` })}
                >
                  {sheetLocked ? (
                    <SheetLockedCell
                      navKey="detail"
                      value={order.detail}
                      placeholder="detail"
                      onOpen={openLinkedSheet}
                      title={`${order.detail || ''}\n설계서 원단명을 따라와요 — 바꾸려면 설계서에서 (눌러서 설계서 열기)`.trim()}
                      className="text-slate-700"
                      clamp
                    />
                  ) : (
                    <CellText
                      value={order.detail}
                      navKey="detail"
                      multiline
                      clamp={4}
                      placeholder="detail"
                      className="text-slate-700"
                      onCommit={v => setField('detail', v)}
                    />
                  )}
                  {spec && (
                    <div
                      className="px-1 font-mono text-[10px] font-bold text-slate-500 whitespace-nowrap"
                      title={`내폭/외폭 · GSM — ${FABRIC_SPEC_SOURCE_LABELS[spec.source] || ''}`}
                    >
                      {spec.text}
                    </div>
                  )}
                </td>
              </>
            )}

            {/* ---------- 상태 (컬러마다 — buyer 왼쪽, 대표님 요청 2026-12-29 ②) ---------- */}
            <td
              data-sticky="1"
              style={stickyStyle('stage')}
              className={cellCls({ thick: last, extra: `${STICKY} ${colorStickyBg}` })}
            >
              <span className={`${BADGE} ${stage.cls}`} title="입력한 일정·상태로 자동 계산돼요">{stage.label}</span>
            </td>

            {first && (
              <>
                {/* ---------- buyer (직접 입력 + 거래처 검색) ---------- */}
                <td
                  rowSpan={span}
                  data-sticky="1"
                  style={stickyStyle('customer')}
                  onClick={focusInside}
                  className={cellCls({ thick: true, extra: `${STICKY} ${stickyBg}` })}
                >
                  <div className="flex items-start gap-0.5">
                    <CellText
                      value={order.customer}
                      navKey="customer"
                      placeholder="buyer"
                      rootClassName="flex-1 min-w-0"
                      className="text-slate-800"
                      onCommit={v => setField('customer', v)}
                    />
                    {ctx.canPickBuyer && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => ctx.openBuyer(order.id)}
                        title="거래처 목록에서 선택"
                        className="mt-0.5 p-0.5 shrink-0 rounded text-slate-400 hover:text-teal-700 hover:bg-teal-100"
                      >
                        <Search className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </td>
              </>
            )}

            {/* ---------- color (마우스 올리면 + / 휴지통) ---------- */}
            <td
              data-sticky="1"
              style={stickyStyle('color')}
              onClick={focusInside}
              className={cellCls({ thick: last, lastSticky: true, extra: `${STICKY} ${colorStickyBg} group/color` })}
            >
              <CellText
                value={color.name}
                navKey="color"
                uppercase
                placeholder="컬러"
                className="font-bold text-slate-800"
                startEditing={ctx.focusColorId === color.id}
                onStartEditingDone={ctx.onColorFocusDone}
                onCommit={v => setColor(color.id, { name: v })}
              />
              <div className="absolute right-0.5 bottom-0.5 flex gap-0.5 invisible group-hover/color:visible group-focus-within/color:visible">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => ctx.addColorAfter(order.id, color.id)}
                  title="아래에 컬러 줄 추가"
                  className="p-0.5 rounded bg-white/90 border border-slate-200 text-teal-600 hover:bg-teal-50"
                >
                  <Plus className="w-3 h-3" />
                </button>
                {canRemoveColor && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => actions.removeColor(order.id, color.id)}
                    title={span > 1 ? '이 컬러 줄 삭제' : '이 컬러 줄 비우기'}
                    className="p-0.5 rounded bg-white/90 border border-slate-200 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </td>

            {/* '마무리 안 됨' 보기 — 출고 · balance · 마무리 칸을 color 바로 옆에 (2026-10-19) */}
            {ctx.flowFirst && restFlow.map(col => renderFlowCell(col, color, first, last, colorRow))}

            {/* ---------- 납기 + D-day / 아래 가납기 (한 칸 — 대표님 요청 2026-12-20 ⑩) ---------- */}
            {first && (
              <td rowSpan={span} onClick={focusInside} className={cellCls({ thick: true, extra: orderRow.bg })}>
                <CellLine
                  left={(
                    <CellDate
                      value={order.finalDueDate}
                      navKey="due"
                      placeholder="납기"
                      title={order.finalDueDate ? `납기 ${order.finalDueDate}` : '납기 입력'}
                      rootClassName="flex-1 min-w-0"
                      className="font-bold text-slate-800"
                      onCommit={v => setField('finalDueDate', v)}
                    />
                  )}
                  right={completed ? null : <DdayBadge due={order.finalDueDate} />}
                />
                <ProvisionalLines order={order} ctx={ctx} />
              </td>
            )}

            {/* ---------- 컨펌 · 성적서 (납기 바로 뒤 — 대표님 결정 2026-12-20 ① 놓치기 쉬운 것을 왼쪽) ---------- */}
            {!ctx.flowFirst && frontFlow.map(col => renderFlowCell(col, color, first, last, colorRow))}

            {/* ---------- 오더 YD (+ 아래 재요척 — 비우면 오더 YD · 파랑 '재요척 = 700') — 대표님 결정 2026-12-20 엑셀 정리표 3차 ② ③ ---------- */}
            <td onClick={focusInside} className={cellCls({ thick: last, extra: colorRow.bg })}>
              <CellNumber
                value={color.orderYd}
                navKey="orderYd"
                placeholder="-"
                className="text-slate-800 font-bold"
                title={qtySpec ? '검사소 오더 YD — 넣으면 오더kg 이 원단 스펙으로 자동(회색)' : '검사소 오더 YD (원단 스펙이 없어 오더kg 은 직접 넣어요)'}
                onCommit={n => setQty(color.id, { orderYd: n })}
              />
              <CellNumber
                value={color.requiredYd}
                navKey="requiredYd"
                placeholder={color.orderYd
                  ? <AutoQty prefix="재요척 = " title="비우면 오더 YD — 다르면 눌러서 재요척을 넣어요">{fmtKg(color.orderYd)}</AutoQty>
                  : '재요척'}
                rootClassName="mt-0.5"
                className="text-[10px] text-slate-500"
                title="재요척 YD — 비우면 오더 YD (염색 완료 bal. · 수선감 자동의 기준)"
                display={v => <span className="text-[10px] text-slate-500 font-sans">재요척 <b className="font-mono text-slate-700">{fmtKg(v)}</b></span>}
                onCommit={n => setQty(color.id, { requiredYd: n })}
              />
            </td>

            {/* ---------- 출고 · balance · 염색 완료 (숨길 수 있음 — 3차 ④ ⑤ · 2026-12-29) ---------- */}
            {!ctx.flowFirst && qtyFlow.map(col => renderFlowCell(col, color, first, last, colorRow))}

            {/* ---------- 오더kg (오더 YD → 자동 = 파랑 · 직접 = 흰 칸 + ↺ · '자동 240' · 스펙이 바뀌면 '다름' — 3차 · 2026-12-20 검토)
                 모양 · 글자는 상세창과 같은 common/QtyLines · orderModel.describeOrderKg ---------- */}
            <td onClick={focusInside} className={cellCls({ thick: last, extra: colorRow.bg })}>
              {(() => {
                const kgInfo = getOrderKgInfo(color, qtySpec);
                return (
                  <>
                    <div className="flex items-start">
                      <CellNumber
                        value={color.orderKg}
                        navKey="orderKg"
                        placeholder="-"
                        rootClassName="flex-1 min-w-0"
                        className="text-slate-800"
                        displayClassName={!kgInfo.auto && kgInfo.differs ? 'font-bold' : ''}
                        display={kgInfo.auto ? v => <AutoQty>{fmtKg(v)}</AutoQty> : undefined}
                        title={describeOrderKg(color, kgInfo).title}
                        onCommit={n => setColor(color.id, { orderKg: n })}
                      />
                      {/* 오더 YD 로 계산한 값과 다를 때만 ↺ */}
                      {kgInfo.differs && (
                        <RecalcButton onClick={() => setQty(color.id, { recalcKg: true })} title={`오더 YD 로 다시 계산 — ${fmtKg(kgInfo.calcKg)}kg (자동)`} />
                      )}
                    </div>
                    <OrderKgNote color={color} info={kgInfo} className="px-1" />
                  </>
                );
              })()}
            </td>

            {/* ---------- 생지kg (자동 = 파랑 · 직접 = 굵게 + ↺ · '자동 240') + 첫 줄 로스율 — 예전 이름 '작지kg' (2026-10-14 · 파랑 2026-12-20) ---------- */}
            <td onClick={focusInside} className={cellCls({ thick: last, extra: colorRow.bg })}>
              <div className="flex items-start">
                <CellNumber
                  value={workKg}
                  navKey="workKg"
                  placeholder="-"
                  rootClassName="flex-1 min-w-0"
                  className="text-slate-900"
                  displayClassName={manual ? 'font-bold' : ''}
                  display={manual ? undefined : v => <AutoQty>{fmtKg(v)}</AutoQty>}
                  title={manual ? '직접 입력한 생지kg' : `자동 계산: 오더kg × (1 + 로스 ${fmtKg(lossRate)}%)`}
                  onCommit={n => {
                    if (n === null && !manual) return;
                    setColor(color.id, { workKg: n });
                  }}
                />
                {manual && <RecalcButton onClick={() => setColor(color.id, { workKg: null })} title="자동 계산으로 되돌리기" />}
              </div>
              {manual && <AutoGapLine typed={workKg} auto={getWorkKg({ ...color, workKg: null }, lossRate)} className="px-1" />}
              {first && (
                <CellNumber
                  value={lossRate}
                  navKey="lossRate"
                  align="left"
                  rootClassName="mt-0.5"
                  title="로스율 — 생지kg = 오더kg × (1 + 로스율)"
                  display={v => (
                    <span className="inline-block px-1 rounded bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-bold font-sans">
                      로스 {fmtKg(v)}%
                    </span>
                  )}
                  onCommit={n => {
                    const next = n === null ? DEFAULT_LOSS_RATE : n;
                    if (next !== lossRate) setField('lossRate', next);
                  }}
                />
              )}
            </td>

            {/* ---------- 공정 칸 (원사 … 선가공 · 염가공 LOT · 후가공 … 마무리) ---------- */}
            {!ctx.flowFirst && restFlow.map(col => renderFlowCell(col, color, first, last, colorRow))}

            {/* ---------- 메모 (컬러마다 — 맨 끝) ---------- */}
            {ctx.memoShown && renderFlowCell(MEMO_COL, color, first, last, colorRow)}
          </tr>
        );
      })}
    </tbody>
  );
};

// ============================================================
// 5. 메인 — 생산 현황표
// ============================================================
export const ProductionSheet = ({
  orders = [],
  drafts = [],
  actions,
  masters = {},
  partners, savePartner, deletePartner, makeEmptyPartner,
  savedFabrics = [],
  onOpenDetail,
  onOpenLots,
  pendingFocusOrderId = null,
  onPendingFocusDone,
  allOrders,          // 필터 전 전체 오더 (외주처 제안용). 없으면 orders 사용
  sheetLink = null,   // 설계서 샘플 오더 { infoOf(order), open, itemize, drop, restore } (OrderListPage)
  stepDefs: stepDefsProp,   // 공정 목록 (기본 + 추가 공정) — 없으면 기본 공정만
  customSteps = [],         // 추가 공정 설정 [{ key, label, after, vendorLabel }]
  onSaveCustomSteps,        // 추가 공정 저장 (list) => Promise<boolean> — 없으면 [공정 추가] 버튼 숨김
  yieldSpecOf,              // (order) => 예상 YD 환산 원단 스펙 { gsm, widthFull, source } | null (OrderListPage)
  yarnHelpers = null,       // 원사 창 { popoverProps(order) — 제안 목록 · 원단 원사 } (OrderListPage)
  closingView = false,      // '마무리 안 됨' 보기 — 공정 칸을 접고 출고 · balance · 마무리 칸을 color 바로 옆에 (OrderListPage, 2026-10-19)
  newRowIds = [],           // 이 화면에서 만든 새 줄 id (만든 순서 — OrderListPage, 정렬을 바꾸면 비워짐)
  newRowsOnTop = false,     // 새 줄을 맨 위에 (order# 내림차순) — 아니면 맨 아래
  detailSpecOf = null,      // (order) => detail 둘째 줄 '56/58" · 220g' | '' (OrderListPage — 2026-12-03)
  zoom = 1,                 // [글자 크기] 확대 배율 — 표 전체(글자 · 칸 폭)를 엑셀 확대처럼 (OrderListPage — 2026-12-03)
  screenKey = 'main',       // 'main' | 'sample' — 칸 숨김 · 칸 폭을 화면마다 따로 기억 (2026-12-30)
  kinds = null,             // 이 화면에서 새로 넣을 수 있는 구분 (메인 화면 = 메인 / 샘플 화면 = 신제품 · 재샘플)
}) => {
  const scrollRef = useRef(null);
  const stepDefs = useMemo(() => stepDefsProp || getStepDefs(customSteps), [stepDefsProp, customSteps]);
  const flowCols = useMemo(() => buildFlowCols(customSteps, stepDefs), [customSteps, stepDefs]);
  // 칸 보이기/숨기기 목록 = 메모(앞쪽 — 2026-10-19) + 공정/컬러 칸
  const panelCols = useMemo(() => [MEMO_COL, ...flowCols], [flowCols]);
  const [stepManagerRect, setStepManagerRect] = useState(null); // [공정 추가] 창 (버튼 위치)
  const [hiddenCols, setHiddenCols] = useState(() => loadHiddenCols(screenKey));
  const [showColPanel, setShowColPanel] = useState(false);
  const [popover, setPopover] = useState(null);           // { kind: 'menu'|'process'|'confirm', orderId, stepKey?, colorId?, anchorRect }
  const [buyerOrderId, setBuyerOrderId] = useState(null); // 거래처 선택 창을 연 오더
  const [localFocusId, setLocalFocusId] = useState(null); // 표 안 [+ 오더 추가] 로 만든 새 줄
  const [focusColorId, setFocusColorId] = useState(null); // 방금 추가한 컬러 줄
  // 칸 폭 — 머리글 오른쪽 끝을 끌어서 조절, 이 컴퓨터에 저장 (대표님 요청 2026-12-29 ⑦)
  const { tableRef, widthVars, handleProps, resetAll: resetWidths, customCount } = useColWidths(`${LS_COL_WIDTHS}.${screenKey}`, zoom, LS_COL_WIDTHS);

  // 초안이 저장되는 순간 같은 id 가 orders 로 넘어감 → 혹시 겹쳐도 한 번만 렌더
  const orderIds = useMemo(() => new Set(orders.map(o => o.id)), [orders]);
  const draftRows = useMemo(() => drafts.filter(d => !orderIds.has(d.id)), [drafts, orderIds]);
  const draftIds = useMemo(() => new Set(draftRows.map(d => d.id)), [draftRows]);
  // 새 줄 = 이 화면에서 만든 줄 (+ 그 밖의 저장 전 새 줄) — 만든 순서대로 한곳에 모음 (맨 위면 최근 것이 제일 위)
  const rows = useMemo(() => {
    const byId = new Map([...orders, ...draftRows].map(o => [o.id, o]));
    const newIdSet = new Set(newRowIds);
    const newRows = [
      ...newRowIds.filter(id => byId.has(id)).map(id => byId.get(id)),
      ...draftRows.filter(d => !newIdSet.has(d.id)),
    ];
    const rest = orders.filter(o => !newIdSet.has(o.id));
    return newRowsOnTop ? [...newRows.reverse(), ...rest] : [...rest, ...newRows];
  }, [orders, draftRows, newRowIds, newRowsOnTop]);
  const fitHeight = useFitToViewport(scrollRef, { active: rows.length > 0 });

  const fabricOptions = useMemo(() => (savedFabrics || []).filter(f => f && f.article), [savedFabrics]);

  // 칸별로 내용이 입력된 오더 수 (숨긴 칸에 데이터가 있으면 패널에 표시)
  const usage = useMemo(() => {
    const count = {};
    const bump = (k) => { count[k] = (count[k] || 0) + 1; };
    orders.forEach(o => {
      stepDefs.forEach(s => { if (isStepUsed(o.steps?.[s.key])) bump(s.key); });
      if (getYarnState(o).used) bump('yarn');
      const cs = o.colors || [];
      if ((o.greigeOuts || []).length || cs.some(c => (c.greigeOuts || []).length)) bump('greige');
      if (cs.some(c => (c.lots || []).length)) bump('dyeing');
      if (cs.some(c => TEST_TRACK_KEYS.some(k => c[k]?.needed) || (c.brandConfirm?.events || []).length)) bump('confirm');
      if (cs.some(hasPpSwatchData)) bump('pp');
      if (cs.some(isInspectionUsed)) bump('inspection');
      if (cs.some(c => (c.shipOuts || []).length)) { bump('ship'); bump('balance'); }
      if (cs.some(c => (c.lots || []).some(l => l.doneKg || l.doneYd || l.redye))) bump('dyeDone');
      if (getClosingState(o).done > 0) bump('closing');
      if (cs.some(c => c.notes)) bump('memo');
    });
    return count;
  }, [orders, stepDefs]);

  // '마무리 안 됨' 보기에서는 숨김 설정과 상관없이 출고 · balance · 마무리 칸만 (보기를 끄면 원래대로)
  const visibleFlow = closingView
    ? flowCols.filter(c => CLOSING_VIEW_COLS.includes(c.key))
    : flowCols.filter(c => !hiddenCols.includes(c.key));
  const memoShown = !hiddenCols.includes(MEMO_COL.key);
  const hiddenCount = panelCols.filter(c => hiddenCols.includes(c.key)).length;
  // 칸 순서 (대표님 결정 2026-12-20 ① · 3차): color → 납기 · 가납기 → pp · 컨펌 · 성적서 → 오더 YD → 출고 · balance · 염색 완료 → 오더kg · 생지kg
  //  → 공정 칸 → 메모 (상태는 고정 칸 buyer 왼쪽). '마무리 안 됨' 보기는 출고 · balance · 마무리를 color 바로 옆으로 → 납기 · 가납기 → 오더 YD · 오더kg · 생지kg → 메모
  const frontFlow = closingView ? [] : visibleFlow.filter(c => FRONT_FLOW_KEYS.includes(c.key));
  const qtyFlow = closingView ? [] : QTY_FLOW_KEYS.map(k => visibleFlow.find(c => c.key === k)).filter(Boolean);
  const restFlow = closingView
    ? visibleFlow
    : visibleFlow.filter(c => !FRONT_FLOW_KEYS.includes(c.key) && !QTY_FLOW_KEYS.includes(c.key));
  const memoCols = memoShown ? [MEMO_COL] : [];
  const columns = closingView
    ? [...LEFT_COLS, ...restFlow, DUE_COL, ORDER_YD_COL, ...QTY_COLS, ...memoCols]
    : [...LEFT_COLS, DUE_COL, ...frontFlow, ORDER_YD_COL, ...qtyFlow, ...QTY_COLS, ...restFlow, ...memoCols];
  const customWidths = customCount(columns);

  // ---------- 컬럼 보이기/숨기기 ----------
  const saveHiddenCols = (next) => {
    setHiddenCols(next);
    try {
      localStorage.setItem(`${LS_HIDDEN_COLS}.${screenKey}`, JSON.stringify(next));
    } catch { /* 저장 못 해도 화면은 그대로 동작 */ }
  };
  const toggleCol = (key) => saveHiddenCols(
    hiddenCols.includes(key) ? hiddenCols.filter(k => k !== key) : [...hiddenCols, key]
  );

  // ---------- 새 줄 / 컬러 줄 추가 + 자동 포커스 ----------
  //  kind: [+ 오더 추가 ▾] 에서 고른 구분 ('main' | 'new' | 'resample')
  const addDraft = (kind = kinds?.[0] || 'main') => {
    const id = actions.addDraftOrder(kind);
    if (id) setLocalFocusId(id);
  };
  const focusOrderId = pendingFocusOrderId || localFocusId;
  const handleOrderFocusDone = () => {
    setLocalFocusId(null);
    if (pendingFocusOrderId) onPendingFocusDone?.();
  };
  const addColorAfter = (orderId, colorId) => {
    const newId = actions.addColor(orderId, colorId);
    if (newId) setFocusColorId(newId);
  };

  // ---------- article# 자동완성 (원단 보관함) ----------
  const suggestFabrics = (text) => {
    const t = String(text || '').trim().toLowerCase();
    if (!t) return [];
    return fabricOptions
      .filter(f => String(f.article).toLowerCase().includes(t) || String(f.itemName || '').toLowerCase().includes(t))
      .slice(0, 8)
      .map((f, i) => ({
        key: f.id || `${f.article}_${i}`,
        label: f.article,
        sub: [f.itemName, f.gsm ? `${f.gsm}g` : '', f.widthFull ? `폭 ${f.widthFull}"` : ''].filter(Boolean).join(' · '),
        fabric: f,
      }));
  };
  const pickFabric = (order, item) => {
    const f = item?.fabric;
    if (!f) return;
    if (order.linkedFabricId && order.linkedFabricId === f.id && order.articleNo === f.article) return;
    actions.setFabric(order.id, f);
  };

  // ---------- buyer 선택 ----------
  const canPickBuyer = Array.isArray(partners) && typeof savePartner === 'function' && typeof makeEmptyPartner === 'function';
  const selectBuyer = (orderId, partner) => {
    const name = String(partner?.name || '').trim();
    const o = rows.find(x => x.id === orderId);
    if (o && name && name !== o.customer) actions.setOrderField(orderId, 'customer', name);
  };

  // ---------- 공정 외주처 제안: 마스터 + 다른 오더들이 쓴 값 ----------
  // (검색·탭 필터와 상관없이 전체 오더 기준 — allOrders 가 있을 때)
  const optionSource = Array.isArray(allOrders) ? allOrders : orders;
  const vendorOptionsFor = (stepKey, orderId) => {
    const meta = findStepMeta(stepDefs, stepKey);
    return collectVendorOptions(meta?.vendorMaster ? masters?.[meta.vendorMaster] : [], optionSource, o => o.steps?.[stepKey]?.vendor, orderId);
  };

  // ---------- 팝오버 ----------
  const openPopover = (kind, orderId, anchorRect, extra = {}) => setPopover({ kind, orderId, anchorRect, ...extra });
  // 이 팝오버만 닫음 (저장이 끝나기 전에 다른 칸 팝오버를 열었으면, 늦게 끝난 저장이 새 팝오버를 닫지 않게)
  const closePopover = () => {
    const current = popover;
    setPopover(p => (p === current ? null : p));
    const el = current?.returnFocus;
    if (!el) return;
    // 팝오버가 사라진 뒤 포커스가 갈 곳이 없으면(body) 연 칸으로 되돌림 → Tab/방향키로 계속 이동
    setTimeout(() => {
      const active = document.activeElement;
      if (el.isConnected && (!active || active === document.body)) el.focus({ preventScroll: true });
    }, 0);
  };
  const popOrder = popover ? rows.find(o => o.id === popover.orderId) || null : null;
  const popColor = popover?.colorId ? popOrder?.colors?.find(c => c.id === popover.colorId) || null : null;

  // ---------- Tab/Enter 로 이동한 칸이 고정 칸·머리글 뒤에 가려지지 않게 스크롤 보정 ----------
  const keepFocusVisible = (e) => {
    const box = scrollRef.current;
    const cell = e.target?.closest?.('td');
    if (!box || !cell) return;
    requestAnimationFrame(() => {
      const b = box.getBoundingClientRect();
      const r = cell.getBoundingClientRect();
      if (!cell.dataset.sticky && window.matchMedia('(min-width: 768px)').matches) {
        // 고정 칸(color)의 오른쪽 끝을 화면에서 바로 잼 — [글자 크기] 배율 · 끌어서 바꾼 칸 폭까지 맞게
        const fixedRight = box.querySelector('thead th[data-last-sticky]')?.getBoundingClientRect().right ?? b.left;
        const hiddenLeft = fixedRight - r.left;
        if (hiddenLeft > 0) box.scrollLeft -= hiddenLeft + 4;
      }
      const headH = box.querySelector('thead')?.getBoundingClientRect().height || 0;
      const hiddenTop = b.top + headH - r.top;
      if (hiddenTop > 0 && r.height < b.height - headH) box.scrollTop -= hiddenTop + 2;
    });
  };

  const ctx = {
    actions,
    kinds,
    stepDefs, // 공정 흐름 순서 — 편직 재고 사용 때 편직 앞 추가 공정도 건너뛰는지 보려고 (isStepSkipped)
    stepMetaOf: (key) => findStepMeta(stepDefs, key),
    focusOrderId,
    onOrderFocusDone: handleOrderFocusDone,
    focusColorId,
    onColorFocusDone: () => setFocusColorId(null),
    suggestFabrics,
    pickFabric,
    canPickBuyer,
    openBuyer: (orderId) => setBuyerOrderId(orderId),
    openMenu: (orderId, rect) => openPopover('menu', orderId, rect),
    openProcess: (orderId, stepKey, cell) => openPopover(
      'process', orderId, cell.getBoundingClientRect(), { stepKey, returnFocus: cellFocusTarget(cell) }
    ),
    openConfirm: (orderId, colorId, cell) => openPopover(
      'confirm', orderId, cell.getBoundingClientRect(), { colorId, returnFocus: cellFocusTarget(cell) }
    ),
    openPp: (orderId, colorId, cell) => openPopover(
      'pp', orderId, cell.getBoundingClientRect(), { colorId, returnFocus: cellFocusTarget(cell) }
    ),
    openProvisional: (orderId, cell) => openPopover(
      'provisional', orderId, cell.getBoundingClientRect(), { returnFocus: cellFocusTarget(cell, 'provisional') }
    ),
    // colorId 가 null 이면 후염 오더 전체 생지 출고
    openGreige: (orderId, colorId, cell) => openPopover(
      'greige', orderId, cell.getBoundingClientRect(), { colorId, returnFocus: cellFocusTarget(cell) }
    ),
    openShip: (orderId, colorId, cell) => openPopover(
      'ship', orderId, cell.getBoundingClientRect(), { colorId, returnFocus: cellFocusTarget(cell) }
    ),
    openInspection: (orderId, colorId, cell) => openPopover(
      'inspection', orderId, cell.getBoundingClientRect(), { colorId, returnFocus: cellFocusTarget(cell) }
    ),
    openClosing: (orderId, cell) => openPopover(
      'closing', orderId, cell.getBoundingClientRect(), { returnFocus: cellFocusTarget(cell) }
    ),
    openYarn: (orderId, cell) => openPopover(
      'yarn', orderId, cell.getBoundingClientRect(), { returnFocus: cellFocusTarget(cell) }
    ),
    yieldSpecOf: yieldSpecOf || null,
    openLots: onOpenLots || null,
    addColorAfter,
    sheetInfoOf: (order) => sheetLink?.infoOf?.(order) || null,
    openSheet: sheetLink?.open || null,
    detailSpecOf, // detail 둘째 줄 '내폭/외폭 · GSM' (2026-12-03)
    memoShown, // 메모 칸 (맨 끝 — 2026-12-20, 예전엔 color 다음 · 오더kg 앞)
    flowFirst: closingView, // '마무리 안 됨' 보기 — 출고 · balance · 마무리 칸을 color 바로 옆에
  };

  // 칸 폭 손잡이 — 경계선 양쪽에서 잡힘 (오른쪽 끝 = 이 칸 · 왼쪽 끝 = 앞 칸)
  //  고정 칸(color) 바로 옆 칸은 왼쪽 손잡이 없음 — 가로로 밀면 그 경계에 다른 칸이 옴 (color 폭은 color 쪽에서)
  const resizeHandlesOf = (c) => {
    const i = columns.findIndex(x => x.key === c.key);
    const prev = i > 0 && i !== LEFT_COLS.length ? columns[i - 1] : null;
    return (
      <>
        {prev && <ColResizeHandle edge="left" label={prev.label} handlers={handleProps(prev)} />}
        <ColResizeHandle label={c.label} handlers={handleProps(c)} />
      </>
    );
  };

  // 공정/컬러 칸 머리글 (컨펌 · 성적서는 납기 바로 뒤, 나머지는 생지kg 뒤 — '마무리 안 됨' 보기는 color 바로 옆)
  const flowHeadsOf = (cols) => cols.map(c => {
    const theme = PROCESS_THEME[c.theme || c.key] || (c.custom ? PROCESS_THEME.custom : null);
    return (
      <th key={c.key} className={`${TH} border-r border-r-slate-200 ${c.align === 'right' ? 'text-right' : ''}`} title={c.title || undefined}>
        <span className="inline-flex items-center gap-1">
          {theme && <span className={`w-2 h-2 rounded-full ${theme.dot}`} />}
          {c.label}
        </span>
        {resizeHandlesOf(c)}
      </th>
    );
  });
  // 색 없는 머리글 (납기 · 수량 · 메모)
  const plainHeadOf = (c) => (
    <th key={c.key} title={c.title} className={`${TH} border-r border-r-slate-200 ${c.align === 'right' ? 'text-right' : ''}`}>
      {c.label}
      {resizeHandlesOf(c)}
    </th>
  );

  // ---------- 오더가 하나도 없을 때 ----------
  //  '마무리 안 됨' 보기는 안내 한 줄만 — 새 오더를 넣는 곳이 아니라서 [첫 오더 추가]는 빼요 (2026-10-19 검토)
  if (rows.length === 0 && closingView) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-600">마무리가 남은 오더가 없어요</p>
        <p className="text-xs text-slate-400 mt-1">
          출고가 다 끝났거나 완료된 오더 중 원사재고정리 · EZTEX 재고정리 · EZTEX 종결이 남은 오더가 여기에 모여요.
        </p>
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-600">표시할 오더가 없어요</p>
        <p className="text-xs text-slate-400 mt-1">
          엑셀처럼 한 줄씩 입력하면 바로 저장돼요. {kinds?.length === 1 ? '' : '구분(신제품 · 재샘플)을 고른 뒤 '}새 줄에서 order#부터 입력해 주세요.
        </p>
        <AddOrderMenu
          onPick={addDraft}
          kinds={kinds}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-xs font-bold shadow-sm hover:opacity-90"
        >
          <Plus className="w-4 h-4" /> 첫 오더 추가 {kinds?.length !== 1 && <ChevronDown className="w-3.5 h-3.5 opacity-80" />}
        </AddOrderMenu>
      </div>
    );
  }

  // ---------- + 오더 추가 줄 (구분 고르기 메뉴) — 새 줄이 생기는 쪽 (내림차순이면 표 맨 위, 아니면 맨 아래) ----------
  const addOrderRow = (
    <tbody>
      <tr>
        <td colSpan={columns.length} className="p-0 border-b border-b-slate-200">
          <AddOrderMenu
            onPick={addDraft}
            kinds={kinds}
            className="w-full text-left py-2 text-xs font-bold text-teal-700 hover:bg-teal-50 transition-colors"
          >
            <span className="sticky left-0 inline-flex items-center gap-1 px-3">
              <Plus className="w-3.5 h-3.5" /> 오더 추가 {kinds?.length !== 1 && <ChevronDown className="w-3 h-3 opacity-70" />}
            </span>
          </AddOrderMenu>
        </td>
      </tr>
    </tbody>
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* ---------- 상단 바: 칸 보이기/숨기기 ---------- */}
      <div className="flex items-center gap-2 flex-wrap px-3 py-2 bg-slate-50 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setShowColPanel(v => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-100"
        >
          {hiddenCount > 0 ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          칸 보이기/숨기기{hiddenCount > 0 ? ` (${hiddenCount}개 숨김)` : ''}
          <ChevronDown className={`w-3 h-3 transition-transform ${showColPanel ? 'rotate-180' : ''}`} />
        </button>
        {onSaveCustomSteps && (
          <button
            type="button"
            onClick={e => setStepManagerRect(e.currentTarget.getBoundingClientRect())}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-indigo-200 bg-white text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
            title="편직·후가공처럼 공정 칸을 더 만들어요 — 모든 오더에 칸이 생겨요"
          >
            <ListPlus className="w-3.5 h-3.5" />
            공정 추가{customSteps.length > 0 ? ` (${customSteps.length})` : ''}
          </button>
        )}
        <span className="text-[11px] text-slate-500">
          오더 {orders.length}건{draftRows.length > 0 ? ` · 저장 전 새 줄 ${draftRows.length}개` : ''}
        </span>
        {closingView && (
          <span
            className="px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-[10px] font-extrabold text-amber-800"
            title="마무리 안 됨 보기 — 공정 칸은 접고 출고 · balance · 마무리 칸을 color 바로 옆에 보여요 ([마무리 안 됨]을 다시 누르거나 상태 탭을 누르면 원래대로)"
          >
            마무리 안 됨 보기 — 공정 칸 접음 · 출고 · balance · 마무리를 앞으로
          </span>
        )}
        {/* 줄 색 안내 한 줄 (2026-12-29) — 색은 constants ROW_TONES · SKIP_TONE */}
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-slate-600" title="컬러 줄마다 색이 바뀌어요 — order# · buyer 같은 오더 공통 칸은 한 컬러라도 염색을 시작하면 초록, 모두 끝나면 파랑">
          {Object.entries(ROW_TONES).map(([key, t]) => (
            <span key={key} className="inline-flex items-center gap-1">
              <span className={`w-3 h-3 rounded-sm border ${t.dot}`} />{t.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded-sm border border-slate-600 bg-slate-500" />완료 · 안 함
          </span>
        </span>
        <span className="ml-auto hidden xl:inline text-[10px] text-slate-500">
          Tab 다음 칸 · Enter 확정 후 아래 칸 · Esc 취소 · Alt+Enter 줄바꿈(detail·메모) · 머리글 끝을 끌면 칸 폭
        </span>

        {showColPanel && (
          <div className="w-full flex items-center gap-1.5 flex-wrap pt-1">
            <span className="text-[11px] font-extrabold text-slate-600 mr-0.5" title="칸 보이기/숨기기 · 칸 폭은 메인 화면과 샘플 화면이 따로 기억해요 (이 컴퓨터)">
              {productionScreenOf(screenKey).label} 화면 칸
            </span>
            {panelCols.map(col => {
              const off = hiddenCols.includes(col.key);
              const n = usage[col.key] || 0;
              // 칸 색 — 염색 완료처럼 다른 공정 색을 빌려 쓰는 칸은 col.theme (2026-12-20 검토 — 점이 안 보이던 것)
              const theme = PROCESS_THEME[col.theme || col.key] || (col.custom ? PROCESS_THEME.custom : null);
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => toggleCol(col.key)}
                  title={off && n ? `숨긴 칸에 입력된 오더 ${n}건` : undefined}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-bold transition-colors ${
                    off
                      ? 'bg-white text-slate-400 border-slate-200 line-through'
                      : 'bg-teal-50 text-teal-700 border-teal-300'
                  }`}
                >
                  {theme && <span className={`w-2 h-2 rounded-full ${theme.dot} ${off ? 'opacity-40' : ''}`} />}
                  {col.label}
                  {off && n > 0 && (
                    <span className="no-underline px-1 rounded-full bg-amber-100 text-amber-700 text-[10px]">{n}</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => saveHiddenCols(DEFAULT_HIDDEN)}
              className="text-[10px] text-slate-500 hover:text-slate-800 underline ml-1"
            >
              기본값
            </button>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => saveHiddenCols([])}
                className="text-[10px] text-slate-500 hover:text-slate-800 underline"
              >
                모두 보이기
              </button>
            )}
            {customWidths > 0 && (
              <button
                type="button"
                onClick={resetWidths}
                className="text-[10px] text-slate-500 hover:text-slate-800 underline"
                title="끌어서 바꾼 칸 폭을 모두 처음 폭으로 (이 컴퓨터)"
              >
                칸 폭 기본값 ({customWidths}칸 바꿈)
              </button>
            )}
          </div>
        )}
      </div>

      {/* ---------- 표 (세로·가로 스크롤, 머리글·왼쪽 6칸 고정 · 칸 폭 = CSS 변수 — hooks/useColWidths) ---------- */}
      {/* 높이 = 화면에 남은 높이 → 가로 스크롤바가 늘 화면 맨 아래에 보임 (2026-11-08 · 재기 전엔 예전처럼 화면 높이 − 220px)
          표 끝까지 내려도 페이지는 안 밀림 (overscroll-y-contain) */}
      <div
        ref={scrollRef}
        onFocus={keepFocusVisible}
        className="overflow-auto overscroll-y-contain"
        style={{ maxHeight: fitHeight ?? 'calc(100vh - 220px)' }}
      >
        {/* zoom = [글자 크기] (보통 · 크게 · 아주 크게 — 대표님 요청 2026-12-03 '글씨가 작아서 잘 안 보여') — 글자 · 칸 폭이 같이 커짐 */}
        <table
          ref={tableRef}
          className="table-fixed border-separate border-spacing-0 text-slate-700"
          style={{ ...widthVars(columns), width: tableWidthCss(columns), minWidth: tableWidthCss(columns), zoom }}
        >
          <colgroup>
            {columns.map(c => <col key={c.key} style={{ width: colWidthCss(c.key) }} />)}
          </colgroup>
          <thead>
            <tr>
              {LEFT_COLS.map((c, i) => (
                <th
                  key={c.key}
                  style={stickyStyle(c.key)}
                  title={c.title}
                  data-last-sticky={i === LEFT_COLS.length - 1 ? '1' : undefined}
                  className={`${TH} md:left-[var(--sl)] md:z-30 ${
                    i === LEFT_COLS.length - 1
                      ? 'border-r-2 border-r-slate-300 md:shadow-[3px_0_5px_-3px_rgba(15,23,42,0.3)]'
                      : 'border-r border-r-slate-200'
                  }`}
                >
                  {c.label}
                  {resizeHandlesOf(c)}
                </th>
              ))}
              {/* 줄 칸 순서와 같게 — '마무리 안 됨' 보기는 출고 · balance · 마무리 머리글을 color 바로 옆에 */}
              {closingView && flowHeadsOf(restFlow)}
              {plainHeadOf(DUE_COL)}
              {flowHeadsOf(frontFlow)}
              {plainHeadOf(ORDER_YD_COL)}
              {flowHeadsOf(qtyFlow)}
              {QTY_COLS.map(plainHeadOf)}
              {!closingView && flowHeadsOf(restFlow)}
              {memoShown && plainHeadOf(MEMO_COL)}
            </tr>
          </thead>

          {newRowsOnTop && addOrderRow}

          {rows.map(order => (
            <OrderGroup
              key={order.id}
              order={order}
              isDraft={draftIds.has(order.id)}
              frontFlow={frontFlow}
              qtyFlow={qtyFlow}
              restFlow={restFlow}
              ctx={ctx}
            />
          ))}

          {!newRowsOnTop && addOrderRow}
        </table>
      </div>

      {/* ---------- 팝오버 / 모달 ---------- */}
      {popover?.kind === 'menu' && popOrder && (
        <OrderMenuPopover
          key={`menu_${popOrder.id}`}
          order={popOrder}
          isDraft={draftIds.has(popOrder.id)}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onOpenDetail={onOpenDetail}
          actions={actions}
          sheetInfo={sheetLink?.infoOf?.(popOrder) || null}
          sheetActions={sheetLink}
        />
      )}
      {popover?.kind === 'process' && popOrder && (
        <ProcessPopover
          key={`process_${popOrder.id}_${popover.stepKey}`}
          order={popOrder}
          stepKey={popover.stepKey}
          meta={findStepMeta(stepDefs, popover.stepKey)}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={patch => actions.setStep(popOrder.id, popover.stepKey, patch)}
          vendorOptions={vendorOptionsFor(popover.stepKey, popOrder.id)}
          stepDefs={stepDefs}
          onSetSkip={(key, on) => actions.setSkipItem(popOrder.id, key, on)}
        />
      )}
      {popover?.kind === 'confirm' && popOrder && popColor && (
        <ConfirmPopover
          key={`confirm_${popOrder.id}_${popColor.id}`}
          order={popOrder}
          color={popColor}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={patch => actions.setColorTracks(popOrder.id, popColor.id, patch)}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(popOrder.id, { confirm: skip })) : undefined}
          onSetTestSkip={actions.setSkip ? ((k, on) => actions.setSkip(popOrder.id, { [k]: on })) : undefined}
          onMakeTestRequest={actions.makeTestRequest ? (track) => { closePopover(); actions.makeTestRequest(popOrder, popColor, track); } : undefined}
        />
      )}
      {popover?.kind === 'pp' && popOrder && popColor && (
        <PpSwatchPopover
          key={`pp_${popOrder.id}_${popColor.id}`}
          order={popOrder}
          color={popColor}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={(patch, opts) => actions.setColorSamples(popOrder.id, popColor.id, patch, opts)}
          onSetRepairSkip={actions.setSkip ? (skip => actions.setSkip(popOrder.id, { repair: skip })) : undefined}
        />
      )}
      {popover?.kind === 'greige' && popOrder && (popColor || !popover.colorId) && (
        <GreigeOutPopover
          key={`greige_${popOrder.id}_${popover.colorId || 'order'}`}
          order={popOrder}
          color={popColor}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={(entries, base, scope) => (scope === 'order'
            ? actions.setOrderGreigeOuts(popOrder.id, entries, base)
            : actions.setGreigeOuts(popOrder.id, popColor.id, entries, base))}
          onSetDyeMethod={m => actions.setDyeMethod(popOrder.id, m)}
        />
      )}
      {popover?.kind === 'ship' && popOrder && popColor && (
        <ShipPopover
          key={`ship_${popOrder.id}_${popColor.id}`}
          order={popOrder}
          color={popColor}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={(entries, base) => actions.setShipOuts(popOrder.id, popColor.id, entries, base)}
        />
      )}
      {popover?.kind === 'inspection' && popOrder && popColor && (
        <InspectionPopover
          key={`inspection_${popOrder.id}_${popColor.id}`}
          order={popOrder}
          color={popColor}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={patchByLot => actions.setLotInspections(popOrder.id, popColor.id, patchByLot)}
          onSaveVendor={v => actions.setOrderField(popOrder.id, 'inspectVendor', v)}
          vendorOptions={collectVendorOptions([], optionSource, o => o.inspectVendor)}
          onOpenLots={onOpenLots ? () => onOpenLots(popOrder.id, popColor.id, popover.anchorRect) : undefined}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(popOrder.id, { inspection: skip })) : undefined}
        />
      )}
      {popover?.kind === 'closing' && popOrder && (
        <ClosingPopover
          key={`closing_${popOrder.id}`}
          order={popOrder}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={patch => actions.setClosing(popOrder.id, patch)}
        />
      )}
      {popover?.kind === 'provisional' && popOrder && (
        <ProvisionalDuePopover
          key={`provisional_${popOrder.id}`}
          order={popOrder}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSave={(patch, plan) => actions.setProvisionalDue(popOrder.id, patch, plan)}
        />
      )}
      {popover?.kind === 'yarn' && popOrder && (
        <YarnPopover
          key={`yarn_${popOrder.id}`}
          order={popOrder}
          anchorRect={popover.anchorRect}
          onClose={closePopover}
          onSaveYarn={patch => actions.setYarn(popOrder.id, patch)}
          onSaveYarnDyeing={patch => actions.setStep(popOrder.id, YARN_DYEING_KEY, patch)}
          {...(yarnHelpers?.popoverProps?.(popOrder) || {})}
        />
      )}
      {stepManagerRect && onSaveCustomSteps && (
        <StepManagerPopover
          anchorRect={stepManagerRect}
          customSteps={customSteps}
          stepDefs={stepDefs}
          orders={Array.isArray(allOrders) ? allOrders : orders}
          onSave={onSaveCustomSteps}
          onClose={() => setStepManagerRect(null)}
        />
      )}
      {buyerOrderId && canPickBuyer && (
        <PartnerPickerModal
          onClose={() => setBuyerOrderId(null)}
          partners={partners}
          onSelect={p => selectBuyer(buyerOrderId, p)}
          savePartner={savePartner}
          deletePartner={deletePartner || (async () => false)}
          makeEmptyPartner={makeEmptyPartner}
        />
      )}
    </div>
  );
};

export default ProductionSheet;
