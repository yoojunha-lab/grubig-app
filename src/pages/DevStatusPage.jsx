import React, { useState, useMemo } from 'react';
import { Activity, Edit2, FileText, Plus, Search, Printer, Archive, ArrowRight, XCircle, Flame, Hourglass, Sparkles, ClipboardList, Info, ChevronDown, ChevronUp, ChevronRight, CalendarClock, Link2, Unlink, Trash2, PackageCheck, Factory, MessageSquareMore, Microscope } from 'lucide-react';
import { DEV_REQUEST_STATUS_LABELS, DEV_REQUEST_STATUS_BADGE_CLS } from '../constants/common';
import { PendingProgressBar } from '../components/design-sheet/PendingProgressBar';
import { DevRequestFormModal } from '../components/dashboard/DevRequestFormModal';
import { DevArchiveModal } from '../components/dashboard/DevArchiveModal';
import { DevRequestPrintSheet } from '../components/dashboard/DevRequestPrintSheet';
import { DevDropModal } from '../components/dashboard/DevDropModal';
import { DevSampleProgress } from '../components/dashboard/DevSampleProgress';
import { DevStatsPanel } from '../components/dashboard/DevStatsPanel';
import { DevStageBar } from '../components/dashboard/DevStageBar';
import { DevExtendDueModal } from '../components/dashboard/DevExtendDueModal';
import { productionStateOf, sampleRowDeadline, isSampleOrderDone, daysBetween, devItemsMap, devItemNo, rowOdNo, rowTitle, showSheetName, rowBuyerName, DEV_STAGE_SECTIONS, devStageOf, devStageCounts, devStageMeta, isSheetWithoutOrder, dueKindOfRow, extendTargetsOf, extensionsOfRow, extensionLine } from '../utils/devFlowModel';
import { RowBuyer, LabdipChip, ReplyWaitChip, ItemChip, AddItemButton, AnalysisButton } from '../components/dashboard/DevRowParts';
import { AnalysisHub } from '../components/analysis/AnalysisHub';
import { analysisCountByDev } from '../utils/swatchAnalysisModel';
import { DEV_TABLE_CLS, DEV_COL, DEV_T, DEV_CARD } from '../components/dashboard/devTableStyle';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { labdipsOfDev, labdipDevSummary } from '../utils/labdipModel';
import { ModalBackdrop } from '../components/common/ModalBackdrop';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { formatMonthDay, compareArticle } from '../utils/helpers';
import { sheetKnitAlarm, resolveKnitConfig } from '../utils/knitFactoryModel';

// 개발 의뢰 단계 설명 (바이어 의뢰 접수~개발 가능 여부 확인까지)
const DEV_REQ_STAGE_GUIDE = [
  { key: 'pending',   label: '의뢰 접수', desc: '바이어로부터 개발 의뢰서 접수 완료, 분석 전 상태', dot: 'bg-amber-400' },
  { key: 'analyzing', label: '분석 중',   desc: '의뢰 내용 분석 (맞는 원사·편직기·단가 검토 진행) — 스와치를 받았으면 줄의 [+ 분석표]로 풀어 본 결과를 적어 두세요 (해도 되고 안 해도 돼요 · 의뢰 접수 의뢰에 저장하면 여기로)', dot: 'bg-blue-400' },
  { key: 'hold',      label: '대기 중',   desc: '분석 완료, 개발 진행 여부 최종 결정 대기', dot: 'bg-purple-400' }
];

// 설계서 단계 설명 (개발 확정 / 자체 개발 → 아이템화)
//  2026-10-10: EZ-TEX O/D NO.를 등록하면 '샘플 진행'으로 넘어가고 생산 현황(샘플)으로 → 위 표에서 빠지고 아래 '샘플 진행' 표로
//  2026-11-28: 'EZ-TEX O/D NO.' 단계는 설계서 작성에 합침 (대표님 결정 — 조건 없이 이름만 바뀌는 단계라 겹쳤음)
const DESIGN_STAGE_GUIDE = [
  { key: 'draft',    label: '설계서 작성', desc: "개발 확정 의뢰의 [설계 시작] 또는 [자체 설계서] — 스펙·원사 배합 작성. EZ-TEX(그루빅 생산 ERP)에 오더를 만들면 줄의 번호 칸에 넣고 [등록] → '샘플 진행'", dot: 'bg-slate-400' },
  { key: 'sampling', label: '샘플 진행',   desc: "생산 현황(샘플)에서 원사·편직·염가공 진행 관리 — 아래 '샘플 진행' 표에서 보여요", dot: 'bg-amber-400' },
  { key: 'articled', label: '아이템화',    desc: '샘플이 끝나면 생산 현황에서 아이템화(원단 등록) — 또는 Drop', dot: 'bg-emerald-500' }
];

// ── 날짜·긴급도·검색 (화면 상태와 무관한 순수 함수 — 목록 계산(useMemo)에서 그대로 씀) ──
const getDaysUntil = (d) => { if(!d) return null; const t=new Date(d),n=new Date(); t.setHours(0,0,0,0); n.setHours(0,0,0,0); return Math.ceil((t-n)/864e5); };
// 우선순위 (지연/임박/오늘 신규)
const getDevReqDeadline = (d) =>
  (d.status === 'pending' || d.status === 'analyzing') ? d.targetSpec?.analysisDeadline
  : (d.status === 'hold' || d.status === 'confirmed') ? d.targetSpec?.sampleDeadline
  : null;
const getUrgency = (deadlineDate) => {
  const days = getDaysUntil(deadlineDate);
  if (days === null) return 'normal';
  if (days < 0) return 'overdue';
  if (days <= 3) return 'urgent';
  return 'normal';
};
const isCreatedToday = (iso) => {
  if (!iso) return false;
  const t = new Date(iso); const n = new Date();
  return t.getFullYear() === n.getFullYear() && t.getMonth() === n.getMonth() && t.getDate() === n.getDate();
};
// 상단 요약 카드로 고른 우선순위 필터 통과 여부
const passesPriorityFilter = (priorityFilter, urgency, item) => {
  if (priorityFilter === 'all') return true;
  if (priorityFilter === 'overdue') return urgency === 'overdue';
  if (priorityFilter === 'urgent') return urgency === 'urgent';
  if (priorityFilter === 'newToday') return isCreatedToday(item?.createdAt);
  return true;
};
// ── 개발 건 한 줄 (대표님 요청 2026-10-10 — '설계서 진행 현황' 표를 없애고 개발 의뢰 현황 한 표로) ──
//  row = { key, kind, dev, sheet, linkedDev }
//   kind 'dev'  = 의뢰만 (의뢰 접수 ~ 개발 확정 — 설계서 아직 없음)
//        'both' = 의뢰 + 설계서 (설계서 작성 — EZ-TEX 등록 전)
//        'self' = 설계서만 (자체개발 — 또는 의뢰가 Drop·삭제된 설계서. linkedDev = 설계서가 가리키는 의뢰)
//  빠지는 것: EZ-TEX 를 등록해 생산 현황 샘플 오더가 생긴 설계서(→ 생산 현황) · 아이템화 · Drop
// 납기: 설계서가 있으면 설계서 납기(없으면 의뢰 샘플 납기), 의뢰만이면 그 단계의 납기 (분석 마감 / 샘플 납기)
//  설계서 줄은 의뢰 단계와 상관없이 늘 '샘플 납기' — Drop 복원으로 의뢰가 '의뢰 접수'인 설계서 줄이 분석 마감을 보여 주면
//  납기 연장(샘플 납기만 바꿈)과 어긋났음 (리팩토링 2026-11-29). 샘플 진행 표의 sampleRowDeadline 과 같은 차례
const rowDeadline = (row) => (row.sheet
  ? (row.sheet.deadline || row.dev?.targetSpec?.sampleDeadline || null)
  : getDevReqDeadline(row.dev));
const rowUrgency = (row) => getUrgency(rowDeadline(row));
// 지금 단계에 들어온 때 (📅 MM/DD · N일째)
const rowEnteredAt = (row) => (row.sheet
  ? (row.sheet.stageEnteredAt?.[row.sheet.stage] || row.sheet.updatedAt || row.sheet.createdAt)
  : (row.dev.statusEnteredAt?.[row.dev.status] || row.dev.updatedAt || row.dev.createdAt));
const rowCreatedAt = (row) => row.dev?.createdAt || row.sheet?.createdAt || '';
const rowUpdatedAt = (row) => [row.dev?.updatedAt || row.dev?.createdAt, row.sheet?.updatedAt || row.sheet?.createdAt]
  .filter(Boolean).sort().pop() || '';
// [정렬] 칸 순서대로 줄 정렬 — 개발 의뢰 현황 표 · 샘플 진행 표가 같이 씀 (새 배열을 돌려줌)
//  샘플 진행 표도 같은 정렬을 따름 (대표님 요청 2026-12-03 'F-26D045를 맨 위로' — 예전엔 급한 순(지연 → 임박 → 납기))
// 같은 의뢰의 아이템 줄은 아이템 1 · 2 차례로 (아이템이 여럿인 의뢰 — 2026-12-18)
const itemOrder = (a, b) => (a.dev && a.dev === b.dev ? (a.item?.no || 0) - (b.item?.no || 0) : 0);
const sortDevRows = (rows, sortBy) => {
  const sorted = [...rows];
  if (sortBy === 'odno') {
    // O/D No.(개발번호) 큰 번호가 위 — 최근 의뢰부터 (대표님 요청 2026-11-28 'F-26D016이 맨 밑으로', 예전엔 작은 번호가 위)
    //  숫자는 크기대로 비교 (Article 순서와 같은 compareArticle). 번호 없는 건(자체개발 등)은 맨 뒤, 그 안에서는 최근 순
    sorted.sort((a, b) => {
      const na = rowOdNo(a);
      const nb = rowOdNo(b);
      if (!!na !== !!nb) return na ? -1 : 1;
      if (na && nb) return compareArticle(nb, na) || itemOrder(a, b);
      return rowUpdatedAt(b).localeCompare(rowUpdatedAt(a));
    });
  } else if (sortBy === 'date') {
    sorted.sort((a, b) => rowUpdatedAt(b).localeCompare(rowUpdatedAt(a)));
  } else if (sortBy === 'buyer') {
    // 자체개발(바이어 없음)은 뒤로
    sorted.sort((a, b) => {
      const ba = rowBuyerName(a);
      const bb = rowBuyerName(b);
      if (!!ba !== !!bb) return ba ? -1 : 1;
      return ba.localeCompare(bb, 'ko') || itemOrder(a, b);
    });
  }
  return sorted;
};
// 설계서 줄의 [연결] / [해제]: 의뢰를 가리키지 않거나 그 의뢰가 없으면 연결, 아니면 해제
const canLinkSheet = (row) => !row.sheet?.devRequestId || (!row.dev && !row.linkedDev);
// 줄의 L/D — 의뢰 id 또는 설계서 id 로 이어진 것. 아이템 줄은 다른 아이템 설계서로 이은 L/D 를 뺌 (2026-12-18)
//  개발 의뢰 현황 표 · 샘플 진행 표가 같이 씀
const rowLabdips = (labdips, row) => labdipsOfDev(labdips, {
  devRequestId: row.dev?.id || row.sheet?.devRequestId || null,
  sheetId: row.sheet?.id || null,
  otherSheetIds: (row.others || []).map(o => o.sheet?.id),
});
// [+ 아이템]을 보일 의뢰 — 설계서(아이템)가 이미 있고 아직 안 닫힌 의뢰 (Drop · 아이템화 완료는 안 보임)
const canAddItem = (row) => !!row.dev && !!row.sheet && row.dev.status !== 'rejected' && row.dev.status !== 'articled';
// 검색어 — 비었으면 모두 통과 (의뢰 + 설계서 칸)
const rowMatchesSearch = (row, searchTerm) => {
  const q = searchTerm.trim().toLowerCase();
  if (!q) return true;
  const { dev: d, sheet: s } = row;
  return [
    rowBuyerName(row), d?.devOrderNo, d?.devItem, d?.targetSpec?.composition, d?.assignee,
    s?.fabricName, s?.devOrderNo, s?.articleNo, s?.eztexOrderNo, row.order?.orderNumber,
  ].some(v => String(v || '').toLowerCase().includes(q));
};
// 담당자 거르기 (2026-11-24) — '' = 전체, '__none' = 담당자 없음 (자체개발 줄 포함)
const NO_ASSIGNEE = '__none';
const rowAssignee = (row) => String(row.dev?.assignee || '').trim();
const passesAssignee = (filter, row) => !filter || (filter === NO_ASSIGNEE ? !rowAssignee(row) : rowAssignee(row) === filter);
// 단계별 칸 (2026-11-28) — 위 표에 그리는 칸 (샘플 진행은 아래 표)
const WORK_SECTIONS = DEV_STAGE_SECTIONS.filter(sec => sec.key !== 'sample');
// 접어 둔 칸 기억 (이 브라우저에만 — 접혀도 칸 머리에 건수 · 지연이 보여서 놓치지 않음)
const FOLD_KEY = 'grubig.devStatus.folded';
//  처음(기억한 게 없을 때)은 샘플 진행 표만 접힘 (대표님 요청 2026-11-28 '샘플 진행 현황은 접어놨다가 필요하면 펼쳐서')
const DEFAULT_FOLDED = ['sample'];
const readFolded = () => {
  try {
    const raw = window.localStorage.getItem(FOLD_KEY);
    if (raw == null) return new Set(DEFAULT_FOLDED);
    const v = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v : DEFAULT_FOLDED);
  } catch { return new Set(DEFAULT_FOLDED); }
};
const writeFolded = (set) => {
  try { window.localStorage.setItem(FOLD_KEY, JSON.stringify([...set])); } catch { /* 저장 못 해도 화면은 그대로 */ }
};
// 칸 머리 색 (의뢰 보라 · 설계서 남색)
const SECTION_HEAD_CLS = { dev: 'bg-purple-50/70', sheet: 'bg-indigo-50/70' };
const SECTION_BAR_CLS = { dev: 'bg-purple-500', sheet: 'bg-indigo-500' };


// 단계 진입 날짜 → "MM/DD · N일째" 포맷
const formatStageEntry = (iso) => {
  if (!iso) return null;
  const t = new Date(iso); if (isNaN(t)) return null;
  const days = Math.floor((new Date().setHours(0,0,0,0) - new Date(t).setHours(0,0,0,0)) / 86400000);
  return `${formatMonthDay(iso)} · ${days === 0 ? '오늘' : `${days}일째`}`;
};

// 목록 줄의 🗑 (영구 삭제 — 복구 불가, 보관만 하려면 Drop) — 개발 의뢰·설계서 공통
//  PC 표는 아이콘만 (sm), 모바일 카드는 '삭제' 글자까지 (md)
const RowDeleteButton = ({ onClick, title, size = 'sm' }) => (size === 'md' ? (
  <button onClick={onClick} title={title}
    className={`${DEV_CARD.btn} bg-white text-slate-500 border border-slate-200`}>
    <Trash2 className="w-3 h-3"/> 삭제
  </button>
) : (
  <button onClick={onClick} title={title}
    className="flex items-center px-1.5 py-0.5 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 rounded border border-slate-200 hover:border-red-200">
    <Trash2 className="w-3.5 h-3.5"/>
  </button>
));

// 설계서 줄의 EZ-TEX O/D NO. 칸 + [등록] (대표님 요청 2026-10-10)
//  등록하면 '샘플 진행'으로 넘어가고 생산 현황에 샘플 오더가 생김 → 그 줄은 이 표에서 빠짐 (useDesignSheet.registerEztexOrderNo)
//  번호가 이미 있는 설계서(예전에 등록)는 버튼이 [생산 현황에 올리기] — 같은 번호로 다시 등록 = 샘플 오더 만들기·연결
//  onSubmit(sheet, 입력칸) — PC 표·모바일 카드가 칸을 하나씩 가지므로 누른 줄의 칸을 같이 넘김
const EztexRegister = ({ sheet, onSubmit, size = 'sm' }) => {
  const has = !!String(sheet.eztexOrderNo || '').trim();
  const title = has
    ? `EZ-TEX ${sheet.eztexOrderNo} 번호로 생산 현황에 샘플 오더를 만들어요 ('샘플 진행'으로)`
    : "EZ-TEX O/D NO.를 넣고 등록하면 '샘플 진행'으로 넘어가고 생산 현황에 샘플 오더가 생겨요";
  const input = (cls) => (
    <input
      key={`${sheet.id}_${sheet.eztexOrderNo || ''}`}
      type="text"
      placeholder={size === 'md' ? 'EZ-TEX O/D NO.' : 'EZ-TEX O/D'}
      defaultValue={sheet.eztexOrderNo || ''}
      onKeyDown={e => { if (e.key === 'Enter') onSubmit(sheet, e.currentTarget); }}
      className={`border border-violet-200 bg-violet-50/40 rounded font-mono focus:bg-white focus:ring-2 ring-violet-200 outline-none placeholder:text-slate-400 ${cls}`}
    />
  );
  const button = (cls) => (
    <button
      onClick={e => onSubmit(sheet, e.currentTarget.previousElementSibling)}
      title={title}
      className={`flex items-center justify-center gap-1 bg-violet-600 hover:bg-violet-700 text-white font-bold rounded shadow-sm whitespace-nowrap ${cls}`}
    >
      {has ? <><PackageCheck className="w-3 h-3"/> 생산 현황에 올리기</> : '등록'}
    </button>
  );
  if (size === 'md') {
    return (
      <div className="flex gap-1.5">
        {input('flex-1 w-0 px-2 py-1.5 text-xs')}
        {button('px-3 py-1.5 text-[11px]')}
      </div>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      {input('w-[104px] px-2 py-0.5 text-[11px]')}
      {button('px-2 py-0.5 text-[11px]')}
    </span>
  );
};


/**
 * 개발/설계 현황 — 리스트형 대시보드
 * - 개발 의뢰 현황 한 표 (대표님 요청 2026-10-10 — 예전 '설계서 진행 현황' 표를 합침). 한 줄 = 개발 건 하나 (위 row 설명)
 *   · 의뢰: 의뢰 접수 → 분석 → 대기 → 개발 확정 → [설계 시작]
 *   · ([원가 견적] — 예상 스펙으로 원가·판매가 계산 — 은 2026-11-29 대표님 요청으로 없앰. 저장된 costQuote 는 의뢰 문서에 그대로 남음)
 *   · 설계서가 있는 줄: 설계서 단계 · [설계서 열기] · EZ-TEX O/D NO. [등록] → '샘플 진행' + 생산 현황 샘플 오더 → 이 표에서 빠짐
 *     (useDesignSheet.registerEztexOrderNo). 번호만 있고 오더가 없는 예전 설계서는 [생산 현황에 올리기]
 *   · [Drop] 의뢰 줄 = 사유와 같이 (설계서가 있으면 설계서도 같이 Drop — 대표님 결정) / 자체개발 줄 = 설계서 Drop (보관함, 복원 가능)
 *   · 🗑 의뢰만 있는 줄 = 의뢰 영구 삭제 / 설계서가 있는 줄 = 설계서만 삭제 (useDesignSheet.handleDeleteSheet — 의뢰·원단·샘플 오더는 남고 연결만 풀림)
 * - 샘플 진행·아이템화·Drop 은 생산 현황(샘플)에서. 생산 현황으로 넘어간 의뢰는 보관함 '샘플 진행 (생산 현황)'
 * - 아이템화 완료된 설계서는 [원단 관리]에서 (원단 + 설계서 보관함 합침 — 2026-12-13, DROP 보관함도 거기)
 */
export const DevStatusPage = ({
  knitFactories = [], knitConfig,   // 편직처 기계 현황 — 설계서 편직 사양이 기계 현황에 없으면 ⚠ (2026-11-24)
  devRequests, designSheets, devInput, editingDevId,
  handleDevChange, handleSpecChange, handleSaveDevRequest,
  handleEditDevRequest, handleDeleteDevRequest, resetDevForm,
  createDesignSheetFromDev, initFromDevRequest, updateDevStatus,
  handleEditSheet, handleDeleteSheet, saveDocToCloud, setStage, dropDesignSheet,
  linkSheetToDevRequest, unlinkSheetFromDevRequest,
  setActiveTab, user, buyers,
  generateDevOrderNo, setIsBuyerModalOpen,
  setIsDesignSheetModalOpen,
  partners = [], savePartner, deletePartner, makeEmptyPartner,   // 거래처 선택
  getBlankDevInput,   // 새 의뢰의 빈 양식 (저장 안 한 변경 확인 기준)
  dropDevWithSheet,                       // (devReqId, sheetId|null, reason, memo) => boolean — 의뢰 Drop (설계서가 있으면 같이, App)
  restoreFromDrop,                        // (sheetId) => 설계서 복원 — 보관함에서 같이 Drop된 의뢰를 복원할 때 설계서까지
  // ── 샘플 진행 = 생산 현황 (대표님 요청 2026-10-10) ──
  registerEztexOrderNo,                   // (sheetId, 번호) → 저장 + '샘플 진행' + 생산 현황 샘플 오더
  productionOrders = [],                  // 생산 현황 오더 — 샘플 오더가 생긴 설계서는 이 표에서 빠짐
  onOpenProductionOrder,                  // (order#) → 생산 현황으로 가서 그 오더 보기 (보관함 '샘플 진행')
  onNewSelfSheet,                         // [자체 설계서] — 의뢰 없이 새 설계서 (자체개발 줄)
  labdips = [],                           // L/D — 개발 건에 연결된 L/D 요약 배지 (2026-11-24)
  extendDevDeadline,                      // (줄, { kind, from, to, reason, targets }) => 저장됐으면 true — 납기 연장 (App, 2026-11-28)
  analysisBag = null,                     // 분석표 묶음 (App — 목록 · 저장 · 삭제 · 원사 라이브러리, 2026-12-20)
}) => {

  // 설계서 편직 사양이 편직처 기계 현황에 없으면 알람 글자 (없으면 '')
  const knitCfg = knitConfig || resolveKnitConfig(null);
  const knitAlarmOf = (sheet) => (sheet ? sheetKnitAlarm(sheet.knitting, knitFactories, knitCfg) : '');
  const [showDevModal, setShowDevModal] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);         // Drop 사유 창을 연 줄 { devId, sheetId } (아이템 줄이면 그 설계서 — 2026-12-18)
  // 의뢰 등록/수정 창 — 닫기(X·취소·배경) 때 저장 안 한 변경이 있으면 '저장할까요?' (원단 편집과 같음)
  const [devLeavePending, setDevLeavePending] = useState(false);
  const devGuard = useUnsavedGuard(devInput, showDevModal, {
    initial: !editingDevId && getBlankDevInput ? getBlankDevInput() : null,
  });
  const closeDevModal = () => { setDevLeavePending(false); resetDevForm(); setShowDevModal(false); };
  const requestCloseDevModal = () => { if (devGuard.isDirty()) setDevLeavePending(true); else closeDevModal(); };
  const [searchTerm, setSearchTerm] = useState('');
  const [printTarget, setPrintTarget] = useState(null);
  const [printMode, setPrintMode] = useState('knit');   // knit(편직처 전달용) | internal(내부 전달용)
  const [printMenuId, setPrintMenuId] = useState(null); // 인쇄 모드 드롭다운이 열린 의뢰 ID
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [showGuide, setShowGuide] = useState(false);
  // [글자 크기] 보통 · 크게 · 아주 크게 (2026-12-03 — 두 표 글자를 이미 한 단계 키워서 처음엔 '보통', 이 컴퓨터가 기억)
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.devStatus.zoom', 'normal');
  const [devSortBy, setDevSortBy] = useState('odno');   // odno | date | buyer ('단계순'은 단계별 칸이 생겨서 뺌 — 2026-11-28)
  const [assigneeFilter, setAssigneeFilter] = useState(''); // 담당자 거르기 ('' 전체 · '__none' 담당자 없음 — 2026-11-24)
  const [linkTargetSheet, setLinkTargetSheet] = useState(null); // '의뢰 연결' 모달 대상 설계서
  const [linkSearch, setLinkSearch] = useState('');
  // 분석표 (2026-12-20) — { list, dev, row } · 의뢰 줄 [분석표] = 그 의뢰 것 / 머리 [분석표] = 전체
  const [analysisOpen, setAnalysisOpen] = useState(null);
  //  의뢰마다 분석표 수는 한 번에 세어 둠 (줄마다 전체를 다시 걸러 세던 것 — 2026-12-20 리팩토링)
  const analysisList = analysisBag?.analyses;
  const analysisCounts = useMemo(() => analysisCountByDev(analysisList), [analysisList]);
  const analysisCountOf = (d) => (analysisBag && d ? analysisCounts.get(String(d.id)) || 0 : 0);
  const openDevAnalysis = (row) => (d) => {
    const n = analysisCountOf(d);
    setAnalysisOpen(n ? { list: true, dev: d, row } : { list: false, dev: d, row, analysis: null });
  };
  // 새 분석표를 '의뢰 접수' 의뢰에 저장하면 App 이 '분석 중'으로 넘김 → 줄에 '← 의뢰 접수에서' 표시
  const onAnalysisSaved = (saved, wasNew) => {
    const o = analysisOpen;
    if (wasNew && o?.row && o.dev?.status === 'pending' && String(saved?.devRequestId || '') === String(o.dev.id)) markMove(o.row, 'analyzing');
  };

  const statusLabels = DEV_REQUEST_STATUS_LABELS;
  const statusCls = DEV_REQUEST_STATUS_BADGE_CLS;

  const deadlineBadge = (d) => {
    const v=getDaysUntil(d); if(v===null) return null;
    if(v<0) return { t:`D+${-v} 지연`, c:'bg-red-500 text-white' };
    if(v===0) return { t:'Today', c:'bg-red-500 text-white' };
    if(v<=3) return { t:`D-${v} 임박`, c:'bg-orange-100 text-orange-700 border border-orange-300' };
    return { t:`D-${v}`, c:'bg-slate-100 text-slate-600 border border-slate-300' };
  };

  // 경과일 계산 (updatedAt 기준)
  const daysSince = (iso) => {
    if (!iso) return null;
    const t = new Date(iso); const n = new Date();
    return Math.floor((n - t) / 86400000);
  };

  // 설계서 → 생산 현황 샘플 오더 (오더의 linkedSheetId) — 샘플 오더가 생긴 설계서는 생산 현황에서 관리 (이 표에서 빠짐)
  const sampleOrderBySheet = useMemo(() => {
    const map = new Map();
    (productionOrders || []).forEach(o => { if (o.linkedSheetId) map.set(String(o.linkedSheetId), o); });
    return map;
  }, [productionOrders]);

  // 의뢰 수정 모달에서 삭제 (성공 시에만 모달 닫기 — 가드에 막히면 유지)
  const handleModalDelete = async () => {
    if (!editingDevId || !handleDeleteDevRequest) return;
    const ok = await handleDeleteDevRequest(editingDevId);
    if (ok) setShowDevModal(false);
  };

  // 목록 줄의 [삭제] — 수정 창의 삭제와 같은 규칙 (설계서가 연결된 의뢰는 막힘, 복구 불가 확인)
  const handleRowDelete = async (devReq) => {
    if (!handleDeleteDevRequest) return;
    await handleDeleteDevRequest(devReq.id);
  };

  // 의뢰마다 아이템(설계서) 목록 — 한 의뢰로 아이템 여럿 (2026-12-18 '1 개발넘버로 2아이템'). 만든 차례 · Drop 제외 · 아이템화 포함
  //  (devFlowModel.liveSheetsOfDev — 보관함 · 통계 · L/D 연결과 같은 규칙)
  const itemsByDev = useMemo(() => devItemsMap(devRequests, designSheets), [devRequests, designSheets]);
  const itemsOfDev = useMemo(() => (d) => (d ? itemsByDev.get(d.id) || [] : []), [itemsByDev]);
  // 아이템 줄 덧붙임 — item: '아이템 2/2' · itemsArticled: 아이템화된 수 · others: 같은 의뢰의 다른 아이템 (납기 연장 창)
  //  아이템이 하나면 {} (예전 줄 모양 그대로)
  const itemPartsOf = useMemo(() => (d, s) => {
    const items = itemsOfDev(d);
    const item = devItemNo(s, items);
    if (!item) return {};
    return {
      item,
      itemsArticled: items.filter(x => x.stage === 'articled').length,
      others: items.filter(x => x.id !== s.id).map(x => ({ sheet: x, order: sampleOrderBySheet.get(String(x.id)) || null, item: devItemNo(x, items) })),
    };
  }, [itemsOfDev, sampleOrderBySheet]);

  // '의뢰 연결' 후보: Drop · 아이템화 완료가 아닌 의뢰 — 이미 설계서(아이템)가 있는 의뢰도 (아이템으로 더 붙음 — 2026-12-18.
  //  예전엔 진행 중 설계서가 있는 의뢰는 뺐음)
  const linkCandidateDevs = useMemo(() =>
    (devRequests || []).filter(d => d.status !== 'rejected' && d.status !== 'articled'), [devRequests]);

  // 데이터 분류 — 개발 건 한 줄씩 (위 row 설명, 대표님 요청 2026-10-10)
  const rejectedDevReqs = useMemo(() => (devRequests||[]).filter(d=>d.status==='rejected'), [devRequests]);

  // 줄 만들기 — 끝났거나(아이템화) 생산 현황 샘플 오더로 넘어간 설계서는 이 표에서 빠짐
  //  아이템이 여럿인 의뢰는 아이템마다 한 줄 (key d_<의뢰>_<설계서> — 하나면 예전처럼 d_<의뢰>)
  const workRows = useMemo(() => {
    const rows = [];
    const placed = new Set();
    (devRequests || []).forEach(d => {
      if (!['pending', 'analyzing', 'hold', 'confirmed'].includes(d.status)) return;
      const items = itemsOfDev(d);
      if (!items.length) {
        rows.push({ key: `d_${d.id}`, kind: 'dev', dev: d, sheet: null, linkedDev: null });
        return;
      }
      items.forEach(s => {
        placed.add(s.id);
        if (s.stage === 'articled' || sampleOrderBySheet.has(String(s.id))) return;
        const parts = itemPartsOf(d, s);
        rows.push({ key: parts.item ? `d_${d.id}_${s.id}` : `d_${d.id}`, kind: 'both', dev: d, sheet: s, linkedDev: null, ...parts });
      });
    });
    // 의뢰 줄에 붙지 않은 진행 중 설계서 = 자체개발 (또는 의뢰가 Drop·삭제된 설계서)
    (designSheets || []).forEach(s => {
      if (s.status === 'dropped' || placed.has(s.id)) return;
      if (s.stage === 'articled' || sampleOrderBySheet.has(String(s.id))) return;
      const linkedDev = s.devRequestId ? (devRequests || []).find(d => d.id === s.devRequestId) || null : null;
      rows.push({ key: `s_${s.id}`, kind: 'self', dev: null, sheet: s, linkedDev });
    });
    return rows;
  }, [devRequests, designSheets, itemsOfDev, itemPartsOf, sampleOrderBySheet]);

  // 줄의 L/D 요약 (의뢰 id 또는 설계서 id 로 이어진 L/D) — 목록이 바뀔 때만 한 번 계산
  //  (리팩토링 2026-11-24: 예전엔 줄마다 · PC/모바일마다 그릴 때마다 L/D 전체를 몇 번씩 다시 훑었음)
  //  아이템 줄은 다른 아이템 설계서로 이은 L/D 를 뺌 (2026-12-18 — rowLabdips)
  const labdipSummaryByRow = useMemo(() => {
    const map = new Map();
    if (!(labdips || []).length) return map;
    workRows.forEach(row => {
      const list = rowLabdips(labdips, row);
      if (list.length) map.set(row.key, labdipDevSummary(list));
    });
    return map;
  }, [workRows, labdips]);
  const labdipSummaryOf = (row) => labdipSummaryByRow.get(row.key) || null;

  // 샘플 진행 (생산 현황) 줄 — EZ-TEX 를 등록해 생산 현황 샘플 오더가 생긴 설계서 (아이템화 · Drop 전)
  //  개발 고도화 2026-11-24: 예전엔 등록하는 순간 이 화면에서 사라져 납기 · 지연이 안 보였음 → 아래 '샘플 진행' 표 + 지연 · 임박 숫자
  const sampleRows = useMemo(() => {
    const rows = [];
    // 의뢰 찾기를 한 번에 (리팩토링 2026-11-24 — 예전엔 설계서마다 의뢰 전체를 두 번씩 훑었음)
    const devById = new Map((devRequests || []).map(d => [d.id, d]));
    const devBySheetId = new Map((devRequests || []).filter(d => d.linkedDesignSheetId && d.status !== 'rejected').map(d => [d.linkedDesignSheetId, d]));
    (designSheets || []).forEach(s => {
      if (s.status === 'dropped' || s.stage === 'articled') return;
      const order = sampleOrderBySheet.get(String(s.id));
      if (!order) return;
      const pointed = s.devRequestId ? devById.get(s.devRequestId) || null : null;
      const owner = (pointed && pointed.status !== 'rejected' ? pointed : null) || devBySheetId.get(s.id) || null;
      const linkedDev = owner ? null : pointed;
      const done = isSampleOrderDone(order);
      const deadline = sampleRowDeadline({ order, sheet: s, dev: owner });
      const row = {
        key: `p_${s.id}`, kind: 'prod', dev: owner, sheet: s, order, linkedDev,
        ...(owner ? itemPartsOf(owner, s) : {}),   // 아이템이 여럿인 의뢰 — '아이템 2/2' (2026-12-18)
        state: productionStateOf(order, s),
        deadline, done,
        urgency: done ? 'normal' : getUrgency(deadline),
        // 끝난 샘플(아이템화 대기)은 'N일째'를 세지 않음 (디버깅 2026-11-24)
        sampleDays: done ? null : daysBetween(s.stageEnteredAt?.sampling || order.createdAt || s.updatedAt),
      };
      const list = rowLabdips(labdips, row);
      rows.push({ ...row, labdip: list.length ? labdipDevSummary(list) : null });
    });
    // 정렬은 아래 visibleSampleRows 에서 [정렬] 칸대로 (2026-12-03 — 예전엔 여기서 급한 순)
    return rows;
  }, [devRequests, designSheets, sampleOrderBySheet, labdips, itemPartsOf]);

  // 담당자 목록 (거르기 칸) — 표 · 샘플 진행 줄의 의뢰 담당자
  const assigneeOptions = useMemo(() => {
    const set = new Set();
    let none = 0;
    [...workRows, ...sampleRows].forEach(r => { const a = rowAssignee(r); if (a) set.add(a); else none += 1; });
    return { names: [...set].sort((a, b) => a.localeCompare(b, 'ko')), none };
  }, [workRows, sampleRows]);

  // 보관함: 생산 현황으로 넘어간 의뢰 (샘플 진행) · 아이템화된 설계서 · Drop된 의뢰
  //  샘플 진행 = Drop 안 된 의뢰 중 설계서가 생산 현황 샘플 오더로 넘어간 것 — '개발 확정' 전 단계여도 (의뢰 단계를 되돌린 뒤
  //  EZ-TEX 를 등록하면 표에도 보관함에도 안 보이던 것, 2026-10-10)
  //  아이템이 여럿이면 그중 하나라도 생산 현황 샘플로 넘어갔으면 (2026-12-18)
  const inProductionDevs = useMemo(() => (devRequests || []).filter(d => {
    if (d.status === 'rejected') return false;
    return itemsOfDev(d).some(s => s.stage !== 'articled' && sampleOrderBySheet.has(String(s.id)));
  }), [devRequests, itemsOfDev, sampleOrderBySheet]);
  const articledSheets = useMemo(
    () => (designSheets || []).filter(s => s.status !== 'dropped' && s.stage === 'articled'),
    [designSheets]
  );
  const archiveCount = rejectedDevReqs.length + inProductionDevs.length + articledSheets.length;

  // 요약 메트릭 (표의 개발 건 기준)
  //  지연 · 임박은 샘플 진행(생산 현황) 줄도 같이 셈 (2026-11-24). 담당자를 고르면 그 담당자 것만
  const metrics = useMemo(() => {
    const work = workRows.filter(r => passesAssignee(assigneeFilter, r));
    const samples = sampleRows.filter(r => passesAssignee(assigneeFilter, r));
    return {
      total: work.length,
      sample: samples.length,
      sampleAwaiting: samples.filter(r => r.state?.key === 'awaiting').length,
      overdue: work.filter(r => rowUrgency(r) === 'overdue').length + samples.filter(r => r.urgency === 'overdue').length,
      urgent: work.filter(r => rowUrgency(r) === 'urgent').length + samples.filter(r => r.urgency === 'urgent').length,
      newToday: work.filter(r => isCreatedToday(rowCreatedAt(r))).length,
    };
  }, [workRows, sampleRows, assigneeFilter]);

  // 의뢰 상태 → 통합 단계 매핑
  const devStageKey = (d) => {
    if (d.status === 'confirmed') return 'hold'; // confirmed(설계 대기) = 단계 3
    return d.status;
  };

  // 검색 · 담당자 · 지연/임박/오늘 신규 거르기를 마친 줄 — 정렬 순서대로 (단계별 칸은 이걸 칸마다 나눔)
  const visibleRows = useMemo(() => sortDevRows(workRows.filter(r => rowMatchesSearch(r, searchTerm)
    && passesAssignee(assigneeFilter, r)
    && passesPriorityFilter(priorityFilter, rowUrgency(r), { createdAt: rowCreatedAt(r) })), devSortBy),
  [workRows, searchTerm, assigneeFilter, priorityFilter, devSortBy]);
  // 샘플 진행 줄 — 같은 검색 · 담당자 · 지연/임박 거르기 ('오늘 신규'는 의뢰 표만) · 같은 [정렬] 칸 순서 (2026-12-03)
  const visibleSampleRows = useMemo(() => sortDevRows(sampleRows.filter(r => rowMatchesSearch(r, searchTerm)
    && passesAssignee(assigneeFilter, r)
    && (priorityFilter === 'all' || (priorityFilter !== 'newToday' && passesPriorityFilter(priorityFilter, r.urgency, {})))), devSortBy),
  [sampleRows, searchTerm, assigneeFilter, priorityFilter, devSortBy]);

  // ── 단계별 칸 (대표님 요청 2026-11-28 '한 페이지에서 각 단계를 나눠서 다 볼 수 있게') ──
  //  위 표 = 의뢰 접수 · 분석 중 · 대기 중 · 개발 확정 · 설계서 작성 칸 (정렬은 칸 안에서), 아래 표 = 샘플 진행
  const rowsBySection = useMemo(() => {
    const map = new Map(WORK_SECTIONS.map(sec => [sec.key, []]));
    visibleRows.forEach(r => map.get(devStageOf(r))?.push(r));
    return map;
  }, [visibleRows]);
  // 칸마다 건수 · 지연 (두 표 합) — 바로 가기 줄 · 칸 머리
  const stageCounts = useMemo(() => devStageCounts(
    [...visibleRows, ...visibleSampleRows],
    (r) => (r.kind === 'prod' ? r.urgency : rowUrgency(r)) === 'overdue'
  ), [visibleRows, visibleSampleRows]);
  // 칸 접기 (이 브라우저에 기억)
  const [folded, setFolded] = useState(readFolded);
  const toggleFold = (key) => {
    const next = new Set(folded);
    if (next.has(key)) next.delete(key); else next.add(key);
    writeFolded(next);   // 기억은 state 바꾸기 밖에서 (리팩토링 2026-11-29 — 바꾸는 함수 안에서 저장하면 두 번 불릴 수 있음)
    setFolded(next);
  };
  // 바로 가기 — 그 칸으로 내려감 (접혀 있으면 펼침). PC 표 · 모바일 카드 중 보이는 쪽 머리로
  //  0건인 칸은 갈 곳이 없어서 아무것도 안 함 (바로 가기 줄에서도 눌리지 않음 — 리팩토링 2026-11-29)
  const jumpToStage = (key, { force = false } = {}) => {
    if (!force && !stageCounts[key]?.count) return;
    if (folded.has(key)) toggleFold(key);
    setTimeout(() => {
      const ids = key === 'sample' ? ['dev-sample-progress'] : [`dev-stage-${key}`, `dev-stage-m-${key}`];
      const el = ids.map(id => document.getElementById(id)).find(e => e && e.offsetParent !== null);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };
  // 위 숫자 칸 '샘플 진행' → 샘플 진행 표로 내려감 (위 숫자 칸 거르기는 풂 — 예전과 같음)
  const scrollToSamples = () => {
    if (priorityFilter !== 'all') setPriorityFilter('all');
    jumpToStage('sample', { force: true });   // 거르기를 푸는 중이라 지금 건수(0일 수 있음)로 막지 않음
  };
  // 이 화면에서 단계를 넘긴 줄 → 새 칸에서 '← 의뢰 접수에서' (화면을 다시 열면 사라짐)
  //  누른 순간의 칸(from)과 갈 칸(to)을 적어 둠 (데이터가 나눠 들어오며 줄 모양이 바뀌는 것과 헷갈리지 않게 — 버튼 · 단계 칸 · 인쇄 · 설계 시작 · 연결 해제)
  //  지금 칸이 to 일 때만 보임 — 그 뒤 Drop · 복원이나 다른 PC에서 단계가 또 바뀌면 옛 '← ○○에서'가 남지 않게 (리팩토링 2026-11-29)
  const [movedFrom, setMovedFrom] = useState({});
  const markMove = (row, to) => setMovedFrom(m => ({ ...m, [row.key]: { from: devStageOf(row), to } }));
  const movedChip = (row) => {
    const mv = movedFrom[row.key];
    const now = devStageOf(row);
    if (!mv || mv.from === now || mv.to !== now) return null;
    const from = mv.from;
    const label = devStageMeta(from)?.label || from;
    return (
      <span className={`${DEV_T.chip} bg-sky-50 text-sky-700 border-sky-200`}
        title={`방금 '${label}' 칸에서 옮겨 왔어요`}>← {label}에서</span>
    );
  };
  // 설계서 작성 칸의 예전 설계서 — 단계는 '샘플 진행'인데 생산 현황 오더가 없음 ([생산 현황에 올리기] 할 줄)
  const noOrderChip = (row) => (isSheetWithoutOrder(row) ? (
    <span className={`${DEV_T.chip} bg-amber-50 text-amber-800 border-amber-300`}
      title="단계는 '샘플 진행'인데 생산 현황 샘플 오더가 없어요 — [생산 현황에 올리기]를 누르면 오더가 생기고 아래 '샘플 진행' 표로 가요">생산 현황 오더 없음</span>
  ) : null);
  // ── 납기 연장 (대표님 요청 2026-11-28) — 지연 · 임박 줄에 [연장] → 연장 창 → App.extendDevDeadline ──
  const [extendTarget, setExtendTarget] = useState(null);   // { row, shown }
  //  창의 '지금 납기'는 실제로 바뀌는 곳(extendTargetsOf 의 main)의 날짜 — 줄에 보이는 날짜와 다르면 버튼을 안 보임 (리팩토링 2026-11-29)
  const extendButton = (row, shown, urgency) => {
    if (!extendDevDeadline || !shown || (urgency !== 'overdue' && urgency !== 'urgent')) return null;
    const main = extendTargetsOf(row).find(t => t.main);
    if (!main || main.from !== shown) return null;
    return (
    <button type="button" onClick={() => setExtendTarget({ row, shown })}
      title={`${urgency === 'overdue' ? '납기가 지났어요' : '납기가 3일 안이에요'} — 사유를 적고 납기를 미뤄요 (기록이 남아요)`}
      className={`${DEV_T.chip} ${urgency === 'overdue' ? 'bg-white text-red-600 border-red-300 hover:bg-red-50' : 'bg-white text-orange-600 border-orange-300 hover:bg-orange-50'}`}>
      <CalendarClock className="w-2.5 h-2.5" /> 연장
    </button>
    );
  };
  // '연장 N회' — 지금 보이는 납기(분석 마감 / 샘플 납기)의 연장 기록, 마우스를 올리면 이력
  const extensionChip = (row) => {
    const list = extensionsOfRow(row, dueKindOfRow(row));
    if (!list.length) return null;
    return (
      <span className={`${DEV_T.chip} bg-sky-50 text-sky-700 border-sky-200 cursor-help`}
        title={`처음 납기 ${list[0].from || '-'}\n${list.map(e => `· ${extensionLine(e)}`).join('\n')}`}>
        <CalendarClock className="w-2.5 h-2.5" /> 연장 {list.length}회
      </span>
    );
  };
  const confirmExtend = async (payload) => {
    if (!extendTarget || !extendDevDeadline) return;
    const ok = await extendDevDeadline(extendTarget.row, payload);
    if (ok) setExtendTarget(null);
  };
  // 칸 머리 — PC 표 줄 / 모바일 카드 사이 제목 (id 로 바로 가기)
  const sectionHead = (sec, mobile = false) => {
    const rows = rowsBySection.get(sec.key) || [];
    const c = stageCounts[sec.key] || { count: 0, overdue: 0 };
    const empty = rows.length === 0;
    const isFolded = folded.has(sec.key);
    return (
      <button
        type="button"
        onClick={() => !empty && toggleFold(sec.key)}
        title={empty ? `${sec.label} — 지금 이 단계에 있는 개발 건이 없어요` : (isFolded ? '눌러서 펼치기' : '눌러서 접기')}
        className={`w-full flex items-center gap-2 text-left ${mobile ? 'flex-wrap' : ''} ${empty ? 'cursor-default' : ''}`}
      >
        {empty
          ? <span className="w-3.5 h-3.5 shrink-0" />
          : (isFolded ? <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />)}
        <span className={`w-1 h-4 rounded-full shrink-0 ${empty ? 'bg-slate-200' : SECTION_BAR_CLS[sec.group]}`} aria-hidden="true" />
        {/* 칸 머리 글자 — 두 표를 맞추며 한 단계 키움 (2026-12-03) */}
        <span className={`text-sm font-extrabold ${empty ? 'text-slate-400' : 'text-slate-800'}`}>{sec.label}</span>
        <span className={`text-[11px] font-extrabold px-1.5 rounded-full border ${empty ? 'bg-white text-slate-400 border-slate-200' : 'bg-white text-slate-600 border-slate-300'}`}>{c.count}건</span>
        {c.overdue > 0 && <span className="text-[11px] font-extrabold px-1 rounded bg-red-500 text-white">지연 {c.overdue}</span>}
        {empty
          ? <span className="text-[11px] text-slate-400">없음</span>
          : <>
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap" title="이 칸 줄의 납기 칸이 보여 주는 날짜">납기 = {sec.dueLabel}</span>
              <span className={`text-[11px] text-slate-500 ${mobile ? 'basis-full pl-6' : 'truncate min-w-0'}`}>{sec.hint}</span>
            </>}
      </button>
    );
  };

  // 핸들러
  //  addItem: [+ 아이템] — 이미 설계서가 있는 의뢰에 아이템을 하나 더 (저장할 때 '아이템 N으로 만들까요?'를 다시 묻지 않음 — 2026-12-18)
  const handleGoToSheet = (devReq, { addItem = false } = {}) => {
    const data = createDesignSheetFromDev(devReq);
    initFromDevRequest({ ...data, addItem });
    if (setIsDesignSheetModalOpen) setIsDesignSheetModalOpen(true);
    else setActiveTab('list'); // 설계서 보관함은 원단 관리에 합침 (2026-12-13)
  };
  const handleAddItem = (devReq) => handleGoToSheet(devReq, { addItem: true });

  const openNewModal = () => { resetDevForm(); setShowDevModal(true); };
  const openEditModal = (d) => { handleEditDevRequest(d); setShowDevModal(true); };

  // 저장이 실제로 끝나고 성공했을 때만 창 닫기
  const handleModalSave = async () => {
    if (await handleSaveDevRequest(user)) setShowDevModal(false);
  };
  // 확인창의 '저장하고 나가기'
  const saveDevAndClose = async () => {
    setDevLeavePending(false);
    if (await handleSaveDevRequest(user)) setShowDevModal(false);
  };

  /**
   * 개발 의뢰서 인쇄
   * @param {Object} devReq - 인쇄할 의뢰
   * @param {'knit'|'internal'} mode - knit: 편직처 전달용 / internal: 내부 전달용
   *
   * DevRequestPrintSheet 는 body 직속 포털이라, 인쇄 직전 body 에
   * 'printing-devreq' 클래스를 붙여야 견적서 PDF 대신 의뢰서가 출력된다. (index.css)
   */
  const handlePrint = (devReq, mode) => {
    setPrintMenuId(null);
    if (devReq.status === 'pending' && updateDevStatus) {
      updateDevStatus(devReq.id, 'analyzing');
    }
    setPrintTarget(devReq);
    setPrintMode(mode);

    const oldTitle = document.title;
    const label = mode === 'knit' ? '편직의뢰서' : '개발의뢰서_내부';
    document.body.classList.add('printing-devreq');
    setTimeout(() => {
      try {
        document.title = `${label}_${devReq.devOrderNo || ''}`;
        window.print();
      } finally {
        document.title = oldTitle;
        document.body.classList.remove('printing-devreq');
      }
    }, 300);
  };

  // [Drop] — 사유 창을 띄움 (가격·납기·품질/스펙·바이어 사정·기타). 사유 창이 없으면 예전처럼 확인만
  //  sheet: 그 줄의 설계서 (아이템이 여럿인 의뢰는 어느 아이템 줄에서 눌렀는지 — 2026-12-18)
  const handleDropDev = (devReq, sheet = null) => {
    if (dropDevWithSheet) { setDropTarget({ devId: devReq.id, sheetId: sheet?.id || null }); return; }
    if (!updateDevStatus) return;
    if (window.confirm(`개발 의뢰 ${devReq.devOrderNo}를 Drop(미진행) 처리할까요?`)) {
      updateDevStatus(devReq.id, 'rejected');
    }
  };
  const dropTargetDev = dropTarget ? (devRequests || []).find(d => d.id === dropTarget.devId) : null;
  // Drop 하려는 줄의 설계서 (이 표에 있는 것 — 생산 현황으로 간 것·아이템화는 아님)
  const dropTargetSheet = dropTargetDev && dropTarget.sheetId ? (designSheets || []).find(s => s.id === dropTarget.sheetId) || null : null;
  // 이 의뢰의 아이템 전부 — 둘 이상이면 Drop 창에서 '이 아이템만 · 의뢰 전체'를 고름
  const dropTargetItems = dropTargetDev ? itemsOfDev(dropTargetDev) : [];

  // 의뢰 Drop 사유 창의 [Drop 처리] — 설계서까지 쓴 개발 건은 설계서도 같이 Drop (대표님 결정 2026-10-10)
  //  App.dropDevWithSheet: 설계서 먼저 → 의뢰 (사유 저장 + 알림). 생산 현황 샘플 Drop 과 같은 함수
  //  설계서 Drop 이 안 되면 의뢰도 그대로 두고 창도 그대로
  //  scope 'item' = 이 아이템(설계서)만 · 'all' = 의뢰와 아이템 전부 (아이템이 여럿일 때 — 2026-12-18)
  const confirmDrop = async (reason, memo, scope = 'all') => {
    if (!dropTarget || !dropDevWithSheet) return;
    const ok = await dropDevWithSheet(dropTarget.devId, dropTargetSheet?.id || null, reason, memo, scope);
    if (ok) setDropTarget(null);
  };

  // 자체개발 설계서 줄의 [Drop] — 설계서만, 사유와 같이 (개발 고도화 3단계 2026-11-24 — 예전엔 확인 창만이라 사유가 안 남았음)
  const [dropSheetId, setDropSheetId] = useState(null);
  const dropSheetTarget = dropSheetId ? (designSheets || []).find(s => s.id === dropSheetId) || null : null;
  const handleDropSheet = (sheetId) => {
    if (dropDesignSheet) setDropSheetId(sheetId);
  };
  const confirmDropSheet = async (reason, memo) => {
    if (!dropSheetId || !dropDesignSheet) return;
    const ok = await dropDesignSheet(dropSheetId, { confirm: false, reason, memo });
    if (ok) setDropSheetId(null);
  };

  // 상태별 다음 단계 액션
  const nextStatusAction = (status) => {
    if (status === 'pending') return { next: 'analyzing', label: '분석 시작' };
    if (status === 'analyzing') return { next: 'hold', label: '분석 완료' };
    if (status === 'hold') return { next: 'confirmed', label: '개발 확정' };
    return null;
  };

  // EZ-TEX O/D NO. [등록] → 번호 저장 + '샘플 진행' + 생산 현황 샘플 오더 (대표님 요청 2026-10-10 — useDesignSheet.registerEztexOrderNo)
  //  inputEl: 그 줄의 입력칸 — PC 표와 모바일 카드가 같은 설계서 id 로 입력칸을 하나씩 가져서,
  //  예전처럼 id 하나로 기억하면 나중에 그려진 (숨은) 모바일 칸 값을 읽었음 (PC 표에 적은 번호가 무시됨, 2026-10-10)
  const handleEztexSubmit = (sheet, inputEl) => {
    const val = inputEl?.value?.trim();
    if (!val) { alert('EZ-TEX O/D NO.를 입력해주세요.'); return; }
    if (registerEztexOrderNo) {
      registerEztexOrderNo(sheet.id, val);
      return;
    }
    if (!saveDocToCloud) return;
    saveDocToCloud('designSheets', {
      ...sheet,
      eztexOrderNo: val,
      updatedAt: new Date().toISOString()
    });
  };

  // 우선순위에 따른 행 배경/테두리
  const rowBg = (urgency) =>
    urgency === 'overdue' ? 'bg-rose-50/40 border-l-4 border-l-rose-500' :
    urgency === 'urgent' ? 'border-l-4 border-l-orange-400' : '';

  return (
    <div>
      {/* [글자 크기] (대표님 요청 2026-12-03 '개발/설계 현황도 가독성') — 화면 전체를 엑셀 확대처럼 (PC만 · 팝업 창은 이 칸 밖이라 그대로) */}
      <div className="space-y-6 print:hidden md:[zoom:var(--dev-zoom)]" style={{ '--dev-zoom': zoom }}>
        {/* 헤더 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-3">
              <div className="bg-blue-600 p-2 rounded-xl shadow-lg shadow-blue-200"><Activity className="w-6 h-6 text-white"/></div>
              개발/설계 현황
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">의뢰 접수 → 설계서 작성 → EZ-TEX 등록까지 여기서, 샘플 진행·아이템화는 생산 현황(샘플)에서 관리합니다.</p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="개발/설계 현황" />
            <div className="relative flex-1 min-w-[200px] md:max-w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="바이어/개발번호/원단명 검색..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-200 transition-shadow"
              />
            </div>
            <button onClick={() => setIsArchiveOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50 transition-colors"
              title="Drop된 의뢰 / 샘플 진행(생산 현황으로 넘어간 의뢰) / 아이템화 완료 항목 보기"
            >
              <Archive className="w-3.5 h-3.5" /> 보관함
              {archiveCount > 0 && <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px]">{archiveCount}</span>}
            </button>
            {analysisBag && (
              <button onClick={() => setAnalysisOpen({ list: true, dev: null })}
                className="flex items-center gap-1.5 px-3 py-2 border border-sky-200 bg-sky-50 text-sky-700 text-xs font-bold rounded-lg hover:bg-sky-100 transition-colors"
                title="바이어 · 참고 스와치 분석표 전체 — 찾기 · 인쇄 · 번수 바꿔보기 · 의뢰 없는 참고 스와치 분석표 쓰기">
                <Microscope className="w-3.5 h-3.5" /> 분석표
                {analysisBag.analyses.length > 0 && <span className="bg-white text-sky-700 px-1.5 py-0.5 rounded text-[10px]">{analysisBag.analyses.length}</span>}
              </button>
            )}
            {onNewSelfSheet && (
              <button onClick={onNewSelfSheet}
                className="flex items-center gap-1.5 px-3 py-2 border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg hover:bg-indigo-100 transition-colors"
                title="의뢰 없이 그루빅 자체개발 설계서를 작성해요 (표에 '자체개발' 줄로 보여요)">
                <FileText className="w-3.5 h-3.5"/> 자체 설계서
              </button>
            )}
            <button onClick={openNewModal} className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg shadow-md hover:shadow-lg active:scale-95 transition-all">
              <Plus className="w-3.5 h-3.5"/> 새 의뢰 등록
            </button>
          </div>
        </div>

        {/* 요약 카드 */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
          <SummaryCard icon={Activity} label="의뢰 · 설계 진행중" value={metrics.total} tone="slate"
            active={priorityFilter === 'all'} onClick={() => setPriorityFilter('all')} subtext="개발 의뢰 현황 표" />
          <SummaryCard icon={Factory} label="샘플 진행" value={metrics.sample} tone="amber"
            active={false} onClick={scrollToSamples}
            subtext={metrics.sampleAwaiting ? `아이템화 대기 ${metrics.sampleAwaiting} · 자체개발 포함` : '생산 현황 · 자체개발 포함'} />
          <SummaryCard icon={Flame} label="지연" value={metrics.overdue} tone="rose"
            active={priorityFilter === 'overdue'} onClick={() => setPriorityFilter(priorityFilter === 'overdue' ? 'all' : 'overdue')} subtext="납기 초과 (샘플 진행 포함)" />
          <SummaryCard icon={Hourglass} label="임박" value={metrics.urgent} tone="orange"
            active={priorityFilter === 'urgent'} onClick={() => setPriorityFilter(priorityFilter === 'urgent' ? 'all' : 'urgent')} subtext="D-3 이내 (샘플 진행 포함)" />
          <SummaryCard icon={Sparkles} label="오늘 신규" value={metrics.newToday} tone="blue"
            active={priorityFilter === 'newToday'} onClick={() => setPriorityFilter(priorityFilter === 'newToday' ? 'all' : 'newToday')} subtext="오늘 등록된 의뢰" />
        </div>

        {/* 📖 단계 안내 토글 */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <button
            onClick={() => setShowGuide(v => !v)}
            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 transition-colors"
          >
            <span className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600"/>
              단계 안내 — 개발 의뢰 → 설계서 → 생산 현황(샘플)
            </span>
            {showGuide ? <ChevronUp className="w-4 h-4 text-slate-500"/> : <ChevronDown className="w-4 h-4 text-slate-500"/>}
          </button>
          {showGuide && (
            <div className="border-t border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/40">
              {/* 개발 의뢰 단계 */}
              <div className="bg-white rounded-lg border border-purple-100 p-3">
                <div className="text-xs font-extrabold text-purple-700 mb-2 flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5"/> 개발 의뢰 단계 (3)
                </div>
                <p className="text-[10px] text-slate-500 mb-3 leading-relaxed">
                  바이어로부터 받은 개발 건의 가능 여부(원사·편직기·단가)를 확인하는 단계입니다.
                </p>
                <ol className="space-y-2">
                  {DEV_REQ_STAGE_GUIDE.map((s, i) => (
                    <li key={s.key} className="flex items-start gap-2 text-[11px]">
                      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${s.dot}`}></span>
                      <div className="flex-1">
                        <div className="font-bold text-slate-800">{i+1}. {s.label}</div>
                        <div className="text-slate-500 leading-snug">{s.desc}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              {/* 설계서 단계 */}
              <div className="bg-white rounded-lg border border-indigo-100 p-3">
                <div className="text-xs font-extrabold text-indigo-700 mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5"/> 설계서 단계 (4)
                </div>
                <p className="text-[10px] text-slate-500 mb-3 leading-relaxed">
                  개발 확정된 의뢰(또는 자체 개발 건)를 설계서로 작성하고, EZ-TEX 번호를 등록하면 생산 현황(샘플)에서 진행해요.
                </p>
                <ol className="space-y-2">
                  {DESIGN_STAGE_GUIDE.map((s, i) => (
                    <li key={s.key} className="flex items-start gap-2 text-[11px]">
                      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${s.dot}`}></span>
                      <div className="flex-1">
                        <div className="font-bold text-slate-800">{i+1}. {s.label}</div>
                        <div className="text-slate-500 leading-snug">{s.desc}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* 개발 통계 — 의뢰 → 아이템화 · Drop 사유 · 바이어별 (개발 고도화 2026-11-24, 누르면 펼침) */}
        <DevStatsPanel devRequests={devRequests} designSheets={designSheets} />

        {/* === 개발 의뢰 현황 (한 표) — 의뢰 + 설계서 + 자체개발 (대표님 요청 2026-10-10) ===
            한 줄 = 개발 건 하나: 의뢰 접수 → 분석 → 대기 → 개발 확정 → [설계 시작] → 설계서 작성 → EZ-TEX 번호 [등록]
            → 생산 현황 샘플 오더로 넘어가면 이 표에서 빠짐 (샘플 진행·아이템화·Drop 은 생산 현황에서)
            예전 '설계서 진행 현황' 표는 없앰 — 설계서는 그 의뢰 줄에, 의뢰 없는 설계서는 '자체개발' 줄로 */}
        {/* 단계 바로 가기 줄 (2026-11-28) — 의뢰 4단계 · 설계서 작성 · 샘플 진행 건수, 누르면 그 칸으로.
            담당자 거르기는 두 표에 같이 걸려서 이 줄 오른쪽에 */}
        <DevStageBar
          counts={stageCounts}
          onJump={jumpToStage}
          right={(assigneeOptions.names.length > 0 || assigneeFilter) ? (
            <>
              <label className="text-[10px] text-slate-500 font-bold">담당자</label>
              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                title="영업 담당자로 거르기 (두 표 · 단계별 건수 · 위 숫자 칸도 같이)"
                className={`text-[11px] font-bold border rounded px-2 py-1 bg-white hover:border-purple-300 focus:ring-2 ring-purple-200 outline-none cursor-pointer ${assigneeFilter ? 'border-purple-400 text-purple-700' : 'border-slate-300'}`}
              >
                <option value="">전체</option>
                {assigneeOptions.names.map(n => <option key={n} value={n}>{n}</option>)}
                {(assigneeOptions.none > 0 || assigneeFilter === NO_ASSIGNEE) && <option value={NO_ASSIGNEE}>(담당자 없음){assigneeOptions.none > 0 ? '' : ' (0건)'}</option>}
                {/* 고른 담당자의 줄이 다 빠져도(이름을 고침 · 아이템화 · Drop) 칸에 그대로 보이게 — 예전엔 '전체'로 보이는데 표는 걸린 채라 못 풀었음 (디버깅 2026-11-24) */}
                {assigneeFilter && assigneeFilter !== NO_ASSIGNEE && !assigneeOptions.names.includes(assigneeFilter) && <option value={assigneeFilter}>{assigneeFilter} (0건)</option>}
              </select>
            </>
          ) : null}
        />

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-purple-50 to-pink-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-purple-600"/>
                개발 의뢰 현황
                <span className="text-[11px] font-normal text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">{visibleRows.length}건</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">단계별 칸 — 의뢰 접수 → 분석 중 → 대기 중 → 개발 확정 → 설계서 작성 (EZ-TEX 번호 [등록] → 아래 샘플 진행). 칸 머리를 누르면 접혀요</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <label className="text-[10px] text-slate-500 font-bold">정렬</label>
              <select
                value={devSortBy}
                onChange={(e) => setDevSortBy(e.target.value)}
                className="text-[11px] font-bold border border-slate-300 rounded px-2 py-1 bg-white hover:border-purple-300 focus:ring-2 ring-purple-200 outline-none cursor-pointer"
              >
                <option value="odno">O/D No.순 (최근 번호 위)</option>
                <option value="date">날짜순 (최신)</option>
                <option value="buyer">바이어순</option>
              </select>
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <div className="text-center py-10 text-slate-400">
              <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30"/>
              {(searchTerm.trim() || assigneeFilter || priorityFilter !== 'all') ? (
                <>
                  <p className="text-xs font-bold">찾는 개발 건이 없어요.</p>
                  <p className="text-[10px] mt-1">검색 · 담당자 · 위 숫자 칸(지연 · 임박 · 오늘 신규) 거르기가 걸려 있어요.</p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold">진행 중인 개발 건이 없습니다.</p>
                  <p className="text-[10px] mt-1">EZ-TEX를 등록한 건은 아래 '샘플 진행' 표에 보이고, 진행은 생산 현황(샘플)에서 해요.</p>
                </>
              )}
            </div>
          ) : (
            <>
              {/* 데스크톱 테이블 — 아래 '샘플 진행' 표와 글자 크기 · 칸 순서 · 폭이 같음 (devTableStyle — 대표님 '싱크로나이즈' 2026-12-03) */}
              <div className="hidden md:block overflow-x-auto">
                <table className={DEV_TABLE_CLS}>
                  <thead>
                    <tr className={DEV_T.headRow}>
                      <th className={`${DEV_T.th} ${DEV_COL.odNo}`}>O/D No.</th>
                      <th className={`${DEV_T.th} ${DEV_COL.buyer}`}>바이어</th>
                      <th className={`${DEV_T.th} ${DEV_COL.article}`} title="설계서의 Article 칸 (설계서가 없는 의뢰는 '-')">ARTICLE</th>
                      <th className={DEV_T.th}>품목명 · 설계서</th>
                      <th className={`${DEV_T.th} ${DEV_COL.stage}`}>현재 단계</th>
                      <th className={`${DEV_T.th} ${DEV_COL.due}`}
                        title="의뢰 접수 · 분석 중 = 분석 마감, 그 뒤 = 샘플 납기 (설계서가 있으면 설계서 납기) — 칸 머리에 적혀 있어요">납기(경과)</th>
                      <th className={`${DEV_T.thLast} ${DEV_COL.actions}`}>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {WORK_SECTIONS.map(sec => {
                      const secRows = rowsBySection.get(sec.key) || [];
                      return (
                        <React.Fragment key={sec.key}>
                          {/* 칸 머리 (2026-11-28) — 누르면 접기 · 바로 가기 자리 */}
                          <tr id={`dev-stage-${sec.key}`} style={{ scrollMarginTop: 80 }}
                            className={`border-b border-slate-200 ${secRows.length ? SECTION_HEAD_CLS[sec.group] : 'bg-slate-50/40'}`}>
                            <td colSpan={7} className="px-2 py-1.5">{sectionHead(sec)}</td>
                          </tr>
                          {!folded.has(sec.key) && secRows.map(row => {
                      const { dev: d, sheet: s } = row;
                      const urgency = rowUrgency(row);
                      const dl = rowDeadline(row);
                      const db = deadlineBadge(dl);
                      const enteredIso = rowEnteredAt(row);
                      const stageEntry = formatStageEntry(enteredIso);
                      const enteredDays = daysSince(enteredIso);
                      const nextAction = d && !s ? nextStatusAction(d.status) : null;
                      return (
                        <tr key={row.key} className={`${DEV_T.row} ${rowBg(urgency)}`}>
                          <td className={`${DEV_T.td} ${DEV_T.odNo}`}>
                            {rowOdNo(row) || (d ? '-' : <span className="text-slate-500">자체</span>)}
                            <ItemChip row={row} />
                          </td>
                          <td className={`${DEV_T.td} ${DEV_T.buyer} truncate`}>
                            <RowBuyer row={row} />
                          </td>
                          <td className={`${DEV_T.td} ${DEV_T.article} truncate`} title="설계서의 Article 칸">
                            {String(s?.articleNo || '').trim() || <span className={DEV_T.empty}>-</span>}
                          </td>
                          <td className={`${DEV_T.td} ${DEV_T.title}`}>
                            <div className={DEV_T.titleText} title={rowTitle(row)}>{rowTitle(row)}</div>
                            {showSheetName(row) && (
                              <div className={DEV_T.sheetName} title="이 의뢰로 쓰는 설계서">
                                <FileText className="w-3 h-3 shrink-0"/>
                                <span className="truncate">{s.fabricName || '원단명 미입력'}</span>
                              </div>
                            )}
                            {knitAlarmOf(s) && <div className="mt-0.5"><span title={knitAlarmOf(s)} className={`${DEV_T.chip} bg-red-50 text-red-700 border-red-200`}>⚠ 기계 현황에 없음</span></div>}
                            {(stageEntry || labdipSummaryOf(row)) && (
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                {stageEntry && <span className={`${DEV_T.note} font-medium`}>📅 {stageEntry}</span>}
                                <LabdipChip summary={labdipSummaryOf(row)} />
                              </div>
                            )}
                          </td>
                          <td className={DEV_T.td}>
                            <div className="flex flex-col gap-1">
                              <PendingProgressBar stageKey={s ? s.stage : devStageKey(d)} />
                              {s ? (
                                <select
                                  value={s.stage}
                                  onChange={(e) => setStage?.(s.id, e.target.value)}
                                  title="설계서 단계 — EZ-TEX 번호를 [등록]하면 '샘플 진행'으로 자동으로 넘어가요 (EZ-TEX 단계는 설계서 작성에 합침)"
                                  className={`${DEV_T.select} border-indigo-200 hover:border-indigo-300 ring-indigo-200`}
                                >
                                  {DESIGN_STAGE_GUIDE.map(stage => (
                                    <option key={stage.key} value={stage.key} title={stage.desc}>{stage.label}</option>
                                  ))}
                                </select>
                              ) : (
                                <select
                                  value={d.status}
                                  onChange={(e) => { markMove(row, e.target.value); updateDevStatus?.(d.id, e.target.value); }}
                                  title="단계를 변경하려면 선택하세요"
                                  className={`${DEV_T.select} border-slate-300 hover:border-purple-300 ring-purple-200`}
                                >
                                  {DEV_REQ_STAGE_GUIDE.map(st => (
                                    <option key={st.key} value={st.key} title={st.desc}>{st.label}</option>
                                  ))}
                                  <option value="confirmed" title="개발 가능 확정 — 설계서 작성 가능">개발 확정</option>
                                </select>
                              )}
                              {d && !s && <ReplyWaitChip dev={d} />}
                              {movedChip(row)}
                              {noOrderChip(row)}
                            </div>
                          </td>
                          <td className={`${DEV_T.td} ${DEV_T.due}`}>
                            {dl ? (
                              <div className="flex flex-col gap-0.5">
                                <span className={DEV_T.dueDate}>{dl}</span>
                                {db
                                  ? <span className={`${DEV_T.badge} ${db.c}`}>{db.t}</span>
                                  : (enteredDays != null && <span className={DEV_T.note}>{enteredDays}일째</span>)}
                                {extendButton(row, dl, urgency)}
                                {extensionChip(row)}
                              </div>
                            ) : (
                              <div className="flex flex-col gap-0.5">
                                <span className={DEV_T.empty}>{enteredDays != null ? `${enteredDays}일째` : '-'}</span>
                                {extensionChip(row)}
                              </div>
                            )}
                          </td>
                          <td className={DEV_T.tdLast}>
                            <div className="flex gap-1 justify-end flex-wrap items-center">
                              {s ? (
                                <>
                                  <EztexRegister sheet={s} onSubmit={handleEztexSubmit} />
                                  <button onClick={() => handleEditSheet?.(s)}
                                    className={`${DEV_T.btn} bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200`}
                                    title="설계서 열기 (보기·수정)">
                                    <FileText className="w-3 h-3"/> 설계서 열기
                                  </button>
                                  {canAddItem(row) && <AddItemButton dev={d} onClick={handleAddItem} />}
                                </>
                              ) : d.status === 'confirmed' ? (
                                <button onClick={() => { markMove(row, 'draft'); handleGoToSheet(d); }}
                                  className={`${DEV_T.btn} bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm`}
                                  title="설계서 작성 시작">
                                  <ArrowRight className="w-3 h-3"/> 설계 시작
                                </button>
                              ) : nextAction && (
                                <button onClick={() => { markMove(row, nextAction.next); updateDevStatus(d.id, nextAction.next); }}
                                  className={`${DEV_T.btn} bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm`}
                                  title={`다음 단계: ${nextAction.label}`}>
                                  <ArrowRight className="w-3 h-3"/> {nextAction.label}
                                </button>
                              )}
                              {d && (
                                <div className="relative">
                                  <button onClick={() => setPrintMenuId(printMenuId === d.id ? null : d.id)}
                                    className={`${DEV_T.btn} bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200`}
                                    title="의뢰서 인쇄 (편직처용 / 내부용)">
                                    <Printer className="w-3 h-3"/>
                                    <ChevronDown className="w-2.5 h-2.5"/>
                                  </button>
                                  {printMenuId === d.id && (
                                    <PrintModeMenu
                                      onSelect={(mode) => { if (d.status === 'pending') markMove(row, 'analyzing'); handlePrint(d, mode); }}
                                      onClose={() => setPrintMenuId(null)}
                                    />
                                  )}
                                </div>
                              )}
                              {d && analysisBag && <AnalysisButton dev={d} count={analysisCountOf(d)} onClick={openDevAnalysis(row)} />}
                              {d && (
                                <button onClick={() => openEditModal(d)}
                                  className={`${DEV_T.btn} bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200`}
                                  title="의뢰 수정">
                                  <Edit2 className="w-3 h-3"/> {s ? '의뢰 수정' : '수정'}
                                </button>
                              )}
                              {s && (canLinkSheet(row) ? (
                                <button onClick={() => { setLinkSearch(''); setLinkTargetSheet(s); }}
                                  className={`${DEV_T.btn} bg-violet-50 text-violet-600 hover:bg-violet-100 border border-violet-200`}
                                  title="기존 개발 의뢰와 수동 연결">
                                  <Link2 className="w-3 h-3"/> 연결
                                </button>
                              ) : (
                                <button onClick={() => { markMove(row, 'confirmed'); unlinkSheetFromDevRequest?.(s.id); }}
                                  className={`${DEV_T.btn} !px-1.5 bg-slate-50 text-slate-500 hover:bg-slate-100 border border-slate-200`}
                                  title="개발 의뢰 연결 해제 (설계서는 자체개발 줄로, 의뢰는 '개발 확정' 줄로 나뉘어요)">
                                  <Unlink className="w-3 h-3"/>
                                </button>
                              ))}
                              <button onClick={() => (d ? handleDropDev(d, s) : handleDropSheet(s.id))}
                                className={`${DEV_T.btn} bg-red-50 text-red-600 hover:bg-red-100 border border-red-200`}
                                title={d
                                  ? (row.item ? '이 아이템(설계서)만 또는 의뢰 전체를 Drop (사유 선택 — 보관함에 남음)'
                                    : s ? '의뢰와 설계서를 같이 Drop (사유 선택 — 보관함에 남음)' : '의뢰 Drop (미진행 — 보관함에 남음)')
                                  : '설계서 Drop (보관함으로 — 복원 가능)'}>
                                <XCircle className="w-3 h-3"/> Drop
                              </button>
                              {s ? (
                                handleDeleteSheet && (
                                  <RowDeleteButton onClick={() => handleDeleteSheet(s.id)}
                                    title={d
                                      ? (row.item ? '이 아이템(설계서)만 삭제 (영구 삭제 — 의뢰와 다른 아이템은 남아요)' : "설계서만 삭제 (영구 삭제 — 의뢰는 남아서 '개발 확정' 줄로 돌아가요)")
                                      : '설계서 삭제 (영구 삭제 — 복구할 수 없어요. 보관만 하려면 Drop)'} />
                                )
                              ) : (
                                <RowDeleteButton onClick={() => handleRowDelete(d)} title="의뢰 삭제 (영구 삭제 — 복구할 수 없어요. 보관만 하려면 Drop)" />
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 모바일 카드 — 아래 '샘플 진행' 카드와 같은 크기 (devTableStyle) */}
              <div className={DEV_CARD.list}>
                {WORK_SECTIONS.map(sec => {
                  const secRows = rowsBySection.get(sec.key) || [];
                  return (
                    <React.Fragment key={sec.key}>
                      <div id={`dev-stage-m-${sec.key}`} style={{ scrollMarginTop: 80 }}
                        className={`rounded-lg border border-slate-200 px-2.5 py-2 ${secRows.length ? SECTION_HEAD_CLS[sec.group] : 'bg-white/60'}`}>
                        {sectionHead(sec, true)}
                      </div>
                      {!folded.has(sec.key) && secRows.map(row => {
                  const { dev: d, sheet: s } = row;
                  const days = daysSince(rowUpdatedAt(row));
                  const db = deadlineBadge(rowDeadline(row));
                  const nextAction = d && !s ? nextStatusAction(d.status) : null;
                  return (
                    <div key={row.key} className={DEV_CARD.box}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`${DEV_CARD.kindChip} ${s ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>
                          {row.kind === 'dev' ? '의뢰' : row.kind === 'both' ? '의뢰 · 설계서' : '자체개발 설계서'}
                        </span>
                        <span className={DEV_CARD.corner}>{days != null ? `${days}일 경과` : ''}</span>
                      </div>
                      <p className={DEV_CARD.odNo}>
                        {rowOdNo(row) || (d ? '-' : '자체')}
                        {String(s?.articleNo || '').trim() && (
                          <span className={DEV_CARD.article} title="설계서의 Article 칸"><span className={DEV_CARD.articleLabel}>ARTICLE</span>{String(s.articleNo).trim()}</span>
                        )}
                      </p>
                      <ItemChip row={row} />
                      <p className={DEV_CARD.title}>{rowTitle(row)}</p>
                      {showSheetName(row) && (
                        <p className={DEV_CARD.sheetName}>
                          <FileText className="w-3 h-3 shrink-0"/> {s.fabricName || '원단명 미입력'}
                        </p>
                      )}
                      {knitAlarmOf(s) && <p className="mb-0.5"><span title={knitAlarmOf(s)} className={`${DEV_T.chip} bg-red-50 text-red-700 border-red-200`}>⚠ 기계 현황에 없음</span></p>}
                      <p className={DEV_CARD.buyer}><RowBuyer row={row} /></p>
                      {labdipSummaryOf(row) && <div className="mb-2 flex flex-wrap gap-1.5"><LabdipChip summary={labdipSummaryOf(row)} /></div>}
                      <div className="mb-2 flex items-center gap-2 flex-wrap">
                        <PendingProgressBar stageKey={s ? s.stage : devStageKey(d)} />
                        {db && <span className={`${DEV_CARD.badge} ${db.c}`}>{db.t}</span>}
                        {extendButton(row, rowDeadline(row), rowUrgency(row))}
                        {extensionChip(row)}
                        {d && !s && <ReplyWaitChip dev={d} />}
                        {movedChip(row)}
                        {noOrderChip(row)}
                      </div>
                      {s ? (
                        <select
                          value={s.stage}
                          onChange={(e) => setStage?.(s.id, e.target.value)}
                          className={`${DEV_CARD.select} border-indigo-200`}
                        >
                          {DESIGN_STAGE_GUIDE.map(stage => (
                            <option key={stage.key} value={stage.key}>{stage.label}</option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={d.status}
                          onChange={(e) => { markMove(row, e.target.value); updateDevStatus?.(d.id, e.target.value); }}
                          className={`${DEV_CARD.select} border-slate-300`}
                        >
                          {DEV_REQ_STAGE_GUIDE.map(st => (
                            <option key={st.key} value={st.key}>{st.label}</option>
                          ))}
                          <option value="confirmed">개발 확정</option>
                        </select>
                      )}
                      {s && (
                        <div className="mb-2">
                          <EztexRegister sheet={s} onSubmit={handleEztexSubmit} size="md" />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {s ? (
                          <>
                            <button onClick={() => handleEditSheet?.(s)} className={`${DEV_CARD.btn} flex-1 bg-indigo-50 text-indigo-700 border border-indigo-200`}>
                              <FileText className="w-3 h-3"/> 설계서 열기
                            </button>
                            {canAddItem(row) && <AddItemButton dev={d} onClick={handleAddItem} size="md" />}
                          </>
                        ) : d.status === 'confirmed' ? (
                          <button onClick={() => { markMove(row, 'draft'); handleGoToSheet(d); }} className={`${DEV_CARD.btn} flex-1 bg-indigo-600 text-white`}>
                            <ArrowRight className="w-3 h-3"/> 설계 시작
                          </button>
                        ) : nextAction && (
                          <button onClick={() => { markMove(row, nextAction.next); updateDevStatus(d.id, nextAction.next); }} className={`${DEV_CARD.btn} flex-1 bg-emerald-600 text-white`}>
                            <ArrowRight className="w-3 h-3"/> {nextAction.label}
                          </button>
                        )}
                        {d && (
                          <div className="relative">
                            <button onClick={() => setPrintMenuId(printMenuId === d.id ? null : d.id)}
                              className={`${DEV_CARD.btn} bg-slate-50 text-slate-600 border border-slate-200`}>
                              <Printer className="w-3 h-3"/> 인쇄
                            </button>
                            {printMenuId === d.id && (
                              <PrintModeMenu
                                onSelect={(mode) => { if (d.status === 'pending') markMove(row, 'analyzing'); handlePrint(d, mode); }}
                                onClose={() => setPrintMenuId(null)}
                              />
                            )}
                          </div>
                        )}
                        {d && analysisBag && <AnalysisButton dev={d} count={analysisCountOf(d)} onClick={openDevAnalysis(row)} size="md" />}
                        {d && (
                          <button onClick={() => openEditModal(d)} className={`${DEV_CARD.btn} bg-blue-50 text-blue-600 border border-blue-200`}>
                            <Edit2 className="w-3 h-3"/> {s ? '의뢰 수정' : '수정'}
                          </button>
                        )}
                        {s && (canLinkSheet(row) ? (
                          <button onClick={() => { setLinkSearch(''); setLinkTargetSheet(s); }}
                            className={`${DEV_CARD.btn} bg-violet-50 text-violet-600 border border-violet-200`}>
                            <Link2 className="w-3 h-3"/> 연결
                          </button>
                        ) : (
                          <button onClick={() => { markMove(row, 'confirmed'); unlinkSheetFromDevRequest?.(s.id); }}
                            className={`${DEV_CARD.btn} bg-slate-50 text-slate-500 border border-slate-200`}>
                            <Unlink className="w-3 h-3"/> 해제
                          </button>
                        ))}
                        <button onClick={() => (d ? handleDropDev(d, s) : handleDropSheet(s.id))}
                          className={`${DEV_CARD.btn} bg-red-50 text-red-600 border border-red-200`}>
                          <XCircle className="w-3 h-3"/> Drop
                        </button>
                        {s ? (
                          handleDeleteSheet && (
                            <RowDeleteButton size="md" onClick={() => handleDeleteSheet(s.id)}
                              title={d ? (row.item ? '이 아이템(설계서)만 삭제 (의뢰와 다른 아이템은 남아요)' : '설계서만 삭제 (의뢰는 남아요)') : '설계서 삭제 (영구 삭제 — 복구할 수 없어요)'} />
                          )
                        ) : (
                          <RowDeleteButton size="md" onClick={() => handleRowDelete(d)} title="의뢰 삭제 (영구 삭제 — 복구할 수 없어요)" />
                        )}
                      </div>
                    </div>
                  );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* 샘플 진행 (생산 현황) — EZ-TEX 등록 뒤에도 납기 · 생산 상황이 보이게 (개발 고도화 2026-11-24)
            단계별 칸의 마지막 칸 (2026-11-28) — 줄이 없어도 머리는 보여서 바로 가기로 내려올 수 있게 */}
        {visibleSampleRows.length > 0 ? (
          <DevSampleProgress
            rows={visibleSampleRows}
            deadlineBadge={deadlineBadge}
            onOpenProductionOrder={onOpenProductionOrder}
            onOpenSheet={handleEditSheet}
            onEditDev={openEditModal}
            folded={folded.has('sample')}
            onToggleFold={() => toggleFold('sample')}
            overdueCount={stageCounts.sample?.overdue || 0}
            extendButton={(row) => extendButton(row, row.done ? '' : row.deadline, row.urgency)}
            extensionChip={extensionChip}
            onAddItem={handleAddItem}
            canAddItem={canAddItem}
          />
        ) : (
          <div id="dev-sample-progress" style={{ scrollMarginTop: 80 }} className="bg-white border border-slate-200 rounded-xl shadow-sm px-4 py-3 flex items-center gap-2 flex-wrap text-slate-400">
            <Factory className="w-4 h-4 text-amber-300" />
            <span className="text-sm font-extrabold text-slate-500">샘플 진행 (생산 현황)</span>
            <span className="text-[11px] bg-white border border-slate-200 px-2 py-0.5 rounded-full">0건</span>
            <span className="text-[10px]">
              {(searchTerm.trim() || assigneeFilter || priorityFilter !== 'all')
                ? '검색 · 담당자 · 위 숫자 칸(지연 · 임박) 거르기에 맞는 샘플이 없어요.'
                : '생산 현황에서 진행 중인 샘플이 없어요 — 설계서에 EZ-TEX 번호를 [등록]하면 여기 보여요.'}
            </span>
          </div>
        )}
      </div>

      {/* 팝업 — 화면의 세로 간격(space-y) 칸 밖에 둠. 안에 두면 팝업에도 위 여백 24px이 붙어
          창이 아래로 밀리고 맨 위 띠가 어둡게 안 덮였음 (의뢰 등록·저장할까요?·의뢰 연결 창 등, 2026-10-06) */}
      <div className="print:hidden">
        {/* 의뢰 등록/수정 모달 */}
        <DevRequestFormModal
          isOpen={showDevModal}
          onClose={requestCloseDevModal}
          editingDevId={editingDevId}
          devInput={devInput}
          handleDevChange={handleDevChange}
          handleSpecChange={handleSpecChange}
          onSave={handleModalSave}
          onDelete={handleModalDelete}
          buyers={buyers}
          setIsBuyerModalOpen={setIsBuyerModalOpen}
          generateDevOrderNo={generateDevOrderNo}
          partners={partners}
          savePartner={savePartner}
          deletePartner={deletePartner}
          makeEmptyPartner={makeEmptyPartner}
        />

        <UnsavedChangesDialog
          open={devLeavePending}
          message="작성 중인 개발 의뢰에 저장하지 않은 변경사항이 있어요. 저장할까요?"
          onSave={saveDevAndClose}
          onDiscard={closeDevModal}
          onKeepEditing={() => setDevLeavePending(false)}
        />

        {/* Drop 사유 창 — 설계서까지 쓴 의뢰면 설계서도 같이 Drop 된다는 안내 */}
        {dropTargetDev && (
          <DevDropModal
            devReq={dropTargetDev}
            sheet={dropTargetSheet}
            items={dropTargetItems}
            onClose={() => setDropTarget(null)}
            onConfirm={confirmDrop}
          />
        )}

        {/* 납기 연장 창 (2026-11-28) — 줄이 바뀌면 새로 그림 */}
        {extendTarget && (
          <DevExtendDueModal
            key={extendTarget.row.key}
            row={extendTarget.row}
            shown={extendTarget.shown}
            onClose={() => setExtendTarget(null)}
            onConfirm={confirmExtend}
          />
        )}

        {/* 자체개발 설계서 Drop 사유 창 (2026-11-24) */}
        {dropSheetTarget && (
          <DevDropModal
            selfSheet={dropSheetTarget}
            onClose={() => setDropSheetId(null)}
            onConfirm={confirmDropSheet}
          />
        )}

        {/* 통합 보관함 모달 — 열 때마다 새로 그림 (탭·검색·Drop 사유 필터가 지난번 상태로 남지 않게)
            '샘플 진행 (생산 현황)' = EZ-TEX 를 등록해 생산 현황 샘플 오더로 넘어간 의뢰 (2026-10-10) */}
        {analysisOpen && analysisBag && (
          <AnalysisHub state={analysisOpen} bag={analysisBag} onClose={() => setAnalysisOpen(null)} onSaved={onAnalysisSaved} />
        )}
        {isArchiveOpen && (
          <DevArchiveModal
            isOpen={isArchiveOpen}
            onClose={() => setIsArchiveOpen(false)}
            rejectedDevs={rejectedDevReqs}
            confirmedLinkedDevs={inProductionDevs}
            articledSheets={articledSheets}
            designSheets={designSheets}
            devRequests={devRequests}
            updateDevStatus={updateDevStatus}
            restoreSheet={restoreFromDrop}
            handleEditSheet={handleEditSheet}
            sampleOrderOf={(sheetId) => sampleOrderBySheet.get(String(sheetId)) || null}
            onOpenProductionOrder={onOpenProductionOrder}
          />
        )}

        {/* 개발 의뢰 수동 연결 모달 (설계서 → 기존 의뢰 선택) */}
        {linkTargetSheet && (() => {
          const q = linkSearch.trim().toLowerCase();
          const list = linkCandidateDevs.filter(d => !q ||
            String(d.devOrderNo || '').toLowerCase().includes(q) ||
            String(d.buyerName || '').toLowerCase().includes(q) ||
            String(d.devItem || '').toLowerCase().includes(q) ||
            String(d.targetSpec?.composition || '').toLowerCase().includes(q)
          );
          return (
            <ModalBackdrop className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={() => setLinkTargetSheet(null)}>
              <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="p-4 border-b border-slate-200 flex items-center justify-between shrink-0">
                  <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-violet-600"/> 개발 의뢰 연결
                  </h3>
                  <button onClick={() => setLinkTargetSheet(null)} className="p-1.5 hover:bg-slate-100 rounded-lg">
                    <XCircle className="w-5 h-5 text-slate-400"/>
                  </button>
                </div>
                <div className="p-4 pb-2 shrink-0">
                  <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">
                    <span className="font-bold text-slate-700">{linkTargetSheet.fabricName || '이 설계서'}</span>에 연결할 개발 의뢰를 선택하세요.
                    선택 시 해당 의뢰가 <span className="font-bold text-emerald-700">개발투입확정</span> 상태로 연결됩니다.
                    이미 설계서가 있는 의뢰를 고르면 <span className="font-bold text-teal-700">아이템</span>으로 더 붙어요.
                  </p>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                    <input value={linkSearch} onChange={e => setLinkSearch(e.target.value)} placeholder="개발번호/바이어/품목 검색..." className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-violet-200" />
                  </div>
                </div>
                <div className="px-4 pb-4 overflow-y-auto space-y-1.5">
                  {list.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      연결 가능한 개발 의뢰가 없습니다.<br/>
                      <span className="text-[10px]">(Drop · 아이템화 완료된 의뢰는 제외됩니다)</span>
                    </div>
                  ) : list.map(d => (
                    <button key={d.id} onClick={() => { linkSheetToDevRequest?.(linkTargetSheet.id, d.id); setLinkTargetSheet(null); }}
                      className="w-full text-left p-3 border border-slate-200 rounded-xl hover:border-violet-400 hover:bg-violet-50/50 transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-extrabold text-violet-700">{d.devOrderNo || '-'}</span>
                        <span className="flex items-center gap-1">
                          {itemsOfDev(d).length > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-teal-50 text-teal-700 border-teal-200"
                              title={itemsOfDev(d).map((x, i) => `아이템 ${i + 1}: ${x.fabricName || '원단명 미입력'}`).join('\n')}>
                              아이템 {itemsOfDev(d).length}개 있음
                            </span>
                          )}
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${statusCls[d.status] || ''}`}>{statusLabels[d.status] || d.status}</span>
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">{d.devItem || d.targetSpec?.composition || '품목명 미입력'}</div>
                      <div className="text-[11px] text-slate-500">{d.buyerName || '-'}</div>
                    </button>
                  ))}
                </div>
              </div>
            </ModalBackdrop>
          );
        })()}
      </div>

      {/* 인쇄 시트 — body 직속 포털 (편직처 전달용 / 내부 전달용) */}
      <DevRequestPrintSheet devReq={printTarget} mode={printMode} />
    </div>
  );
};

/**
 * 인쇄 모드 선택 드롭다운
 * - knit     : 편직처 전달용 (오더번호 + 원단명 + 스와치란)
 * - internal : 내부 전달용 (스와치란 + 의뢰 등록 내용 전체)
 */
const PrintModeMenu = ({ onSelect, onClose }) => (
  <>
    {/* 바깥 클릭 시 닫기 */}
    <div className="fixed inset-0 z-40" onClick={onClose}></div>
    <div className="absolute right-0 top-full mt-1 z-50 w-[190px] bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
      <button
        onClick={() => onSelect('knit')}
        className="w-full text-left px-3 py-2.5 hover:bg-slate-50 border-b border-slate-100"
      >
        <div className="text-[11px] font-extrabold text-slate-800">편직처 전달용</div>
        <div className="text-[10px] text-slate-400 mt-0.5">오더번호 · 원단명 · 스와치란</div>
      </button>
      <button
        onClick={() => onSelect('internal')}
        className="w-full text-left px-3 py-2.5 hover:bg-slate-50"
      >
        <div className="text-[11px] font-extrabold text-slate-800">내부 전달용</div>
        <div className="text-[10px] text-slate-400 mt-0.5">스와치란 · 의뢰 내용 전체</div>
      </button>
    </div>
  </>
);

const SummaryCard = ({ icon: Icon, label, value, tone, active, onClick, subtext }) => {
  const tones = {
    slate:  { ring: 'ring-slate-300',  bgActive: 'bg-slate-50',   icon: 'bg-slate-100 text-slate-600',   value: 'text-slate-800' },
    rose:   { ring: 'ring-rose-300',   bgActive: 'bg-rose-50',    icon: 'bg-rose-100 text-rose-600',     value: 'text-rose-700' },
    orange: { ring: 'ring-orange-300', bgActive: 'bg-orange-50',  icon: 'bg-orange-100 text-orange-600', value: 'text-orange-700' },
    amber:  { ring: 'ring-amber-300',  bgActive: 'bg-amber-50',   icon: 'bg-amber-100 text-amber-700',   value: 'text-amber-700' },
    blue:   { ring: 'ring-blue-300',   bgActive: 'bg-blue-50',    icon: 'bg-blue-100 text-blue-600',     value: 'text-blue-700' }
  };
  const t = tones[tone] || tones.slate;
  return (
    <button
      onClick={onClick}
      className={`group relative bg-white rounded-xl border border-slate-200 p-3 text-left transition-all hover:shadow-md hover:-translate-y-0.5 ${active ? `ring-2 ${t.ring} ${t.bgActive}` : ''}`}
    >
      <div className="flex items-center gap-2.5">
        <div className={`p-2 rounded-lg ${t.icon}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl font-extrabold leading-none ${t.value}`}>{value}</span>
            <span className="text-[10px] font-bold text-slate-500">건</span>
          </div>
          <div className="text-[11px] font-bold text-slate-700 mt-0.5">{label}</div>
          {subtext && <div className="text-[10px] text-slate-400 truncate">{subtext}</div>}
        </div>
      </div>
    </button>
  );
};
