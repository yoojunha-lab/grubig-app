import React, { useMemo, useState } from 'react';
import { Activity, Archive, BarChart3, ClipboardList, FileText, FilterX, Info, Link2, Microscope, Plus, Search, SlidersHorizontal, XCircle } from 'lucide-react';
import { DEV_REQUEST_STATUS_LABELS, DEV_REQUEST_STATUS_BADGE_CLS } from '../constants/common';
import { DevRequestFormModal } from '../components/dashboard/DevRequestFormModal';
import { DevArchiveModal } from '../components/dashboard/DevArchiveModal';
import { DevRequestPrintSheet } from '../components/dashboard/DevRequestPrintSheet';
import { DevDropModal } from '../components/dashboard/DevDropModal';
import { DevExtendDueModal } from '../components/dashboard/DevExtendDueModal';
import { DevList } from '../components/dashboard/DevList';
import { DevStageBar } from '../components/dashboard/DevStageBar';
import { DevStatsPanel } from '../components/dashboard/DevStatsPanel';
import { DevGuidePanel } from '../components/dashboard/DevGuidePanel';
import { AnalysisHub } from '../components/analysis/AnalysisHub';
import { DropMenu } from '../components/common/DropMenu';
import { ModalBackdrop } from '../components/common/ModalBackdrop';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { filterCls } from '../components/counsel/counselTableStyle';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { useZoomPref } from '../hooks/useZoomPref';
import {
  DEV_STAGE_SECTIONS, devItemNo, devItemsMap, devStageCounts, devStageMeta, devStageOf, isSampleOrderDone, productionStateOf, sampleRowDeadline,
} from '../utils/devFlowModel';
import {
  DEV_SORTS, NO_ASSIGNEE, passesAssignee, passesPriority, rowAssignee, rowDeadline, rowLabdips, rowMatchesSearch, rowUrgency, sortDevRows,
} from '../utils/devRowModel';
import { labdipDevSummary } from '../utils/labdipModel';
import { sheetKnitAlarm, resolveKnitConfig } from '../utils/knitFactoryModel';
import { analysisCountByDev } from '../utils/swatchAnalysisModel';

// 접은 칸 기억 (이 컴퓨터) — 처음에는 '샘플 진행'만 접힘 (진행은 생산 현황에서 하므로)
const FOLD_KEY = 'grubig.devStatus.folded';
const DEFAULT_FOLDED = ['sample'];
const readFolded = () => {
  try {
    const v = JSON.parse(localStorage.getItem(FOLD_KEY) || 'null');
    return new Set(Array.isArray(v) ? v : DEFAULT_FOLDED);
  } catch { return new Set(DEFAULT_FOLDED); }
};
const writeFolded = (set) => { try { localStorage.setItem(FOLD_KEY, JSON.stringify([...set])); } catch { /* 저장 못 해도 화면은 그대로 */ } };

// 급한 것만 보기 (단계 줄 오른쪽) — 누르면 그것만, 다시 누르면 전체
const ALERTS = [
  { key: 'overdue', label: '지연', tone: 'red', title: '납기가 지난 개발 건만 보기 (샘플 진행도)' },
  { key: 'urgent', label: '임박', tone: 'orange', title: '납기가 3일 안인 개발 건만 보기 (샘플 진행도)' },
  { key: 'newToday', label: '오늘 신규', tone: 'blue', title: '오늘 등록한 의뢰 · 자체 설계서만 보기' },
];

/**
 * 개발/설계 현황 (대표님 요청 2026-10-10 한 표 · 2026-11-28 단계별 칸 · 2026-12-30 고객 상담처럼 한 줄 목록)
 * - 개발 건 하나 = 한 줄 (줄 모양 · 계산은 utils/devRowModel, 목록은 components/dashboard/DevList)
 *   의뢰 접수 → 분석 중 → 대기 중 → 개발 확정 → [설계 시작] → 설계서 작성 → EZ-TEX 번호 [등록] → 샘플 진행 (생산 현황)
 *   · 줄을 누르면 설계서(없으면 의뢰)가 열리고, 줄에는 지금 할 일과 [연장]만 — 나머지(의뢰 수정 · 인쇄 · 연결 · Drop · 삭제)는 줄 끝 ⋯
 *   · EZ-TEX O/D NO. [등록] → '샘플 진행' + 생산 현황 샘플 오더 (useDesignSheet.registerEztexOrderNo). 번호만 있고 오더가 없는 예전 설계서는 [생산 현황에 올리기]
 *   · [Drop] 의뢰 줄 = 사유와 같이 (설계서가 있으면 설계서도 같이 Drop — 대표님 결정) / 자체개발 줄 = 설계서 Drop (보관함, 복원 가능)
 *   · 삭제: 의뢰만 있는 줄 = 의뢰 영구 삭제 / 설계서가 있는 줄 = 설계서만 삭제 (useDesignSheet.handleDeleteSheet — 의뢰·원단·샘플 오더는 남고 연결만 풀림)
 *   · ([원가 견적] — 예상 스펙으로 원가·판매가 계산 — 은 2026-11-29 대표님 요청으로 없앰. 저장된 costQuote 는 의뢰 문서에 그대로 남음)
 * - 샘플 진행 · 아이템화 · Drop 은 생산 현황(샘플)에서. 여기서는 맨 아래 '샘플 진행' 칸에서 보기 · 바로 가기만
 * - 아이템화 완료된 설계서는 [원단 관리]에서 (원단 + 설계서 보관함 합침 — 2026-12-13, DROP 보관함도 거기)
 */
export const DevStatusPage = ({
  knitFactories = [], knitConfig,   // 편직처 기계 현황 — 설계서 편직 사양이 기계 현황에 없으면 ⚠ (2026-11-24)
  devRequests, designSheets, devInput, editingDevId,
  handleDevChange, handleSpecChange, handleSaveDevRequest,
  handleEditDevRequest, handleDeleteDevRequest, resetDevForm,
  createDesignSheetFromDev, initFromDevRequest, updateDevStatus,
  handleEditSheet, handleDeleteSheet, setStage, dropDesignSheet,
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
  productionOrders = [],                  // 생산 현황 오더 — 샘플 오더가 생긴 설계서는 '샘플 진행' 칸으로
  onOpenProductionOrder,                  // (order#) → 생산 현황으로 가서 그 오더 보기 (샘플 진행 줄 · 보관함)
  onNewSelfSheet,                         // [자체 설계서] — 의뢰 없이 새 설계서 (자체개발 줄)
  labdips = [],                           // L/D — 개발 건에 연결된 L/D 요약 배지 (2026-11-24)
  extendDevDeadline,                      // (줄, { kind, from, to, reason, targets }) => 저장됐으면 true — 납기 연장 (App, 2026-11-28)
  analysisBag = null,                     // 분석표 묶음 (App — 목록 · 저장 · 삭제 · 원사 라이브러리, 2026-12-20)
}) => {
  const [showDevModal, setShowDevModal] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);         // Drop 사유 창을 연 줄 { devId, sheetId } (아이템 줄이면 그 설계서 — 2026-12-18)
  // 의뢰 등록/수정 창 — 닫기(X·취소·배경) 때 저장 안 한 변경이 있으면 '저장할까요?' (원단 편집과 같음)
  const [devLeavePending, setDevLeavePending] = useState(false);
  const devGuard = useUnsavedGuard(devInput, showDevModal, {
    initial: !editingDevId && getBlankDevInput ? getBlankDevInput() : null,
  });
  const closeDevModal = () => { setDevLeavePending(false); resetDevForm(); setShowDevModal(false); };
  const requestCloseDevModal = () => { if (devGuard.isDirty()) setDevLeavePending(true); else closeDevModal(); };
  const [printTarget, setPrintTarget] = useState(null);
  const [printMode, setPrintMode] = useState('knit');   // knit(편직처 전달용) | internal(내부 전달용)
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [panel, setPanel] = useState(null);             // [더보기 ▾]로 연 칸 — 'stats'(개발 통계) | 'guide'(단계 안내) | null
  // [글자 크기] 보통 · 크게 · 아주 크게 (2026-12-03 — 이 컴퓨터가 기억)
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.devStatus.zoom', 'normal');
  // 찾기 · 거르기 · 정렬 — 단계 칸 모두에 같이 걸림
  const [searchTerm, setSearchTerm] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState(''); // '' 전체 · '__none' 담당자 없음 (2026-11-24)
  const [priorityFilter, setPriorityFilter] = useState('all'); // all | overdue | urgent | newToday
  const [devSortBy, setDevSortBy] = useState('odno');   // odno | date | buyer ('단계순'은 단계별 칸이 생겨서 뺌 — 2026-11-28)
  const filtered = !!searchTerm.trim() || !!assigneeFilter || priorityFilter !== 'all';
  const clearFilters = () => { setSearchTerm(''); setAssigneeFilter(''); setPriorityFilter('all'); };
  const [linkTargetSheet, setLinkTargetSheet] = useState(null); // '의뢰 연결' 모달 대상 설계서
  const [linkSearch, setLinkSearch] = useState('');
  // 분석표 (2026-12-20) — { list, dev, row } · 의뢰 줄 [분석표] = 그 의뢰 것 / 머리 [분석표] = 전체
  const [analysisOpen, setAnalysisOpen] = useState(null);
  //  의뢰마다 분석표 수는 한 번에 세어 둠 (줄마다 전체를 다시 걸러 세던 것 — 2026-12-20 리팩토링)
  const analysisList = analysisBag?.analyses;
  const analysisCounts = useMemo(() => analysisCountByDev(analysisList), [analysisList]);
  const analysisCountOf = (d) => (analysisBag && d ? analysisCounts.get(String(d.id)) || 0 : 0);
  const openDevAnalysis = (row) => {
    const list = analysisCountOf(row.dev) > 0;
    setAnalysisOpen(list ? { list, dev: row.dev, row } : { list, dev: row.dev, row, analysis: null });
  };
  // 새 분석표를 '의뢰 접수' 의뢰에 저장하면 App 이 '분석 중'으로 넘김 → 줄에 '← 의뢰 접수에서' 표시
  const onAnalysisSaved = (saved, wasNew) => {
    const o = analysisOpen;
    if (wasNew && o?.row && o.dev?.status === 'pending' && String(saved?.devRequestId || '') === String(o.dev.id)) markMove(o.row, 'analyzing');
  };

  const statusLabels = DEV_REQUEST_STATUS_LABELS;
  const statusCls = DEV_REQUEST_STATUS_BADGE_CLS;

  // 설계서 → 생산 현황 샘플 오더 (오더의 linkedSheetId) — 샘플 오더가 생긴 설계서는 생산 현황에서 관리 ('샘플 진행' 칸으로)
  const sampleOrderBySheet = useMemo(() => {
    const map = new Map();
    (productionOrders || []).forEach(o => { if (o.linkedSheetId) map.set(String(o.linkedSheetId), o); });
    return map;
  }, [productionOrders]);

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

  const rejectedDevReqs = useMemo(() => (devRequests||[]).filter(d=>d.status==='rejected'), [devRequests]);

  // 의뢰 접수 ~ 설계서 작성 줄 — 끝났거나(아이템화) 생산 현황 샘플 오더로 넘어간(→ 아래 sampleRows) 설계서는 빠짐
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

  // 샘플 진행 (생산 현황) 줄 — EZ-TEX 를 등록해 생산 현황 샘플 오더가 생긴 설계서 (아이템화 · Drop 전)
  //  개발 고도화 2026-11-24: 예전엔 등록하는 순간 이 화면에서 사라져 납기 · 지연이 안 보였음 → 맨 아래 '샘플 진행' 칸 + 지연 · 임박 숫자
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
      rows.push({
        key: `p_${s.id}`, kind: 'prod', dev: owner, sheet: s, order, linkedDev: owner ? null : pointed,
        ...(owner ? itemPartsOf(owner, s) : {}),   // 아이템이 여럿인 의뢰 — '아이템 2/2' (2026-12-18)
        state: productionStateOf(order, s),
        deadline: sampleRowDeadline({ order, sheet: s, dev: owner }),
        done: isSampleOrderDone(order),
      });
    });
    return rows;
  }, [devRequests, designSheets, sampleOrderBySheet, itemPartsOf]);

  const allRows = useMemo(() => [...workRows, ...sampleRows], [workRows, sampleRows]);

  // 줄에 붙는 표시 — L/D 요약 · 기계 현황에 없는 편직 사양 (목록이 바뀔 때만 한 번 계산 — 리팩토링 2026-11-24)
  //  편직 확인은 설계서를 쓰는 동안만 (샘플 진행 줄은 이미 편직처에 나간 것)
  const rowMarks = useMemo(() => {
    const knitCfg = knitConfig || resolveKnitConfig(null);
    return new Map(allRows.map(row => {
      const list = (labdips || []).length ? rowLabdips(labdips, row) : [];
      return [row.key, {
        labdip: list.length ? labdipDevSummary(list) : null,
        knitAlarm: row.sheet && row.kind !== 'prod' ? sheetKnitAlarm(row.sheet.knitting, knitFactories, knitCfg) : '',
      }];
    }));
  }, [allRows, labdips, knitFactories, knitConfig]);

  // 담당자 목록 (거르기 칸) — 줄의 의뢰 담당자
  const assigneeOptions = useMemo(() => {
    const set = new Set();
    let none = 0;
    allRows.forEach(r => { const a = rowAssignee(r); if (a) set.add(a); else none += 1; });
    return { names: [...set].sort((a, b) => a.localeCompare(b, 'ko')), none };
  }, [allRows]);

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

  // ── 찾기 · 담당자를 마친 줄 → 지연/임박/오늘 신규 → 정렬 → 단계 칸으로 나눔 (대표님 요청 2026-11-28) ──
  const foundRows = useMemo(() => allRows.filter(r => rowMatchesSearch(r, searchTerm) && passesAssignee(assigneeFilter, r)), [allRows, searchTerm, assigneeFilter]);
  const visibleRows = useMemo(() => sortDevRows(foundRows.filter(r => passesPriority(priorityFilter, r)), devSortBy), [foundRows, priorityFilter, devSortBy]);
  const rowsByStage = useMemo(() => {
    const map = new Map(DEV_STAGE_SECTIONS.map(sec => [sec.key, []]));
    visibleRows.forEach(r => map.get(devStageOf(r))?.push(r));
    return map;
  }, [visibleRows]);
  // 칸마다 건수 · 지연 — 단계 줄 · 칸 이름 줄
  const stageCounts = useMemo(() => devStageCounts(visibleRows, r => rowUrgency(r) === 'overdue'), [visibleRows]);
  const awaiting = visibleRows.filter(r => r.state?.key === 'awaiting').length;
  // 급한 것만 보기 — 숫자는 찾기 · 담당자까지 센 것 (하나를 눌러도 나머지 숫자가 0이 되지 않게)
  const alerts = ALERTS.map(a => ({
    ...a, n: foundRows.filter(r => passesPriority(a.key, r)).length, on: priorityFilter === a.key,
    onClick: () => setPriorityFilter(priorityFilter === a.key ? 'all' : a.key),
  }));

  // 칸 접기 (이 브라우저에 기억)
  const [folded, setFolded] = useState(readFolded);
  const toggleFold = (key) => {
    const next = new Set(folded);
    if (next.has(key)) next.delete(key); else next.add(key);
    writeFolded(next);   // 기억은 state 바꾸기 밖에서 (리팩토링 2026-11-29 — 바꾸는 함수 안에서 저장하면 두 번 불릴 수 있음)
    setFolded(next);
  };
  // 바로 가기 — 그 칸으로 내려감 (접혀 있으면 펼침). PC 표 · 휴대폰 카드 중 보이는 쪽으로. 0건인 칸은 갈 곳이 없어서 안 눌림 (2026-11-29)
  const jumpToStage = (key) => {
    if (!stageCounts[key]?.count) return;
    if (folded.has(key)) toggleFold(key);
    setTimeout(() => {
      const el = [`dev-stage-${key}`, `dev-stage-m-${key}`].map(id => document.getElementById(id)).find(e => e && e.offsetParent !== null);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };
  // 이 화면에서 단계를 넘긴 줄 → 새 칸에서 '← 의뢰 접수에서' (화면을 다시 열면 사라짐)
  //  누른 순간의 칸(from)과 갈 칸(to)을 적어 둠 (데이터가 나눠 들어오며 줄 모양이 바뀌는 것과 헷갈리지 않게 — 버튼 · 단계 칸 · 인쇄 · 설계 시작 · 연결 해제)
  //  지금 칸이 to 일 때만 보임 — 그 뒤 Drop · 복원이나 다른 PC에서 단계가 또 바뀌면 옛 '← ○○에서'가 남지 않게 (리팩토링 2026-11-29)
  const [movedFrom, setMovedFrom] = useState({});
  const markMove = (row, to) => setMovedFrom(m => ({ ...m, [row.key]: { from: devStageOf(row), to } }));
  const movedLabelOf = (row) => {
    const mv = movedFrom[row.key];
    const now = devStageOf(row);
    return mv && mv.from !== now && mv.to === now ? devStageMeta(mv.from)?.label || mv.from : '';
  };
  const infoOf = (row) => ({ ...rowMarks.get(row.key), moved: movedLabelOf(row), analysis: analysisCountOf(row.dev) });

  // ── 납기 연장 (대표님 요청 2026-11-28) — 지연 · 임박 줄에 [연장] → 연장 창 → App.extendDevDeadline ──
  const [extendTarget, setExtendTarget] = useState(null);   // { row, shown }
  const confirmExtend = async (payload) => {
    if (!extendTarget || !extendDevDeadline) return;
    const ok = await extendDevDeadline(extendTarget.row, payload);
    if (ok) setExtendTarget(null);
  };

  // 설계서 창 열기 — addItem: 이미 설계서가 있는 의뢰에 아이템을 하나 더 (저장할 때 '아이템 N으로 만들까요?'를 다시 묻지 않음 — 2026-12-18)
  const handleGoToSheet = (devReq, { addItem = false } = {}) => {
    const data = createDesignSheetFromDev(devReq);
    initFromDevRequest({ ...data, addItem });
    if (setIsDesignSheetModalOpen) setIsDesignSheetModalOpen(true);
    else setActiveTab('list'); // 설계서 보관함은 원단 관리에 합침 (2026-12-13)
  };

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
  // 의뢰 수정 창에서 삭제 (성공했을 때만 창 닫기 — 설계서가 연결된 의뢰는 막힘)
  const handleModalDelete = async () => {
    if (!editingDevId || !handleDeleteDevRequest) return;
    const ok = await handleDeleteDevRequest(editingDevId);
    if (ok) setShowDevModal(false);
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
  // Drop 하려는 줄의 설계서 (줄에 있는 것 — 생산 현황으로 간 것·아이템화는 아님)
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

  // ── 줄에서 할 수 있는 일 (DevRowParts 가 줄 · ⋯ 에 나눠 보여 줌) ──
  const act = {
    open: (row) => (row.sheet ? handleEditSheet?.(row.sheet) : openEditModal(row.dev)),   // 줄을 누르면 — 설계서, 없으면 의뢰
    openSheet: (row) => handleEditSheet?.(row.sheet),
    editDev: (row) => openEditModal(row.dev),
    setDevStage: (row, status) => { markMove(row, status); updateDevStatus?.(row.dev.id, status); },
    setSheetStage: (row, stage) => setStage?.(row.sheet.id, stage),
    startSheet: (row) => { markMove(row, 'draft'); handleGoToSheet(row.dev); },
    addItem: (row) => handleGoToSheet(row.dev, { addItem: true }),
    registerEztex: (row, no) => registerEztexOrderNo?.(row.sheet.id, no),
    openOrder: onOpenProductionOrder ? (row) => onOpenProductionOrder(row.order.orderNumber) : null,
    analysis: analysisBag ? openDevAnalysis : null,
    print: (row, mode) => { if (row.dev.status === 'pending') markMove(row, 'analyzing'); handlePrint(row.dev, mode); },
    link: (row) => { setLinkSearch(''); setLinkTargetSheet(row.sheet); },
    unlink: (row) => { markMove(row, 'confirmed'); unlinkSheetFromDevRequest?.(row.sheet.id); },
    drop: (row) => (row.dev ? handleDropDev(row.dev, row.sheet) : handleDropSheet(row.sheet.id)),
    remove: (row) => (row.sheet ? handleDeleteSheet?.(row.sheet.id) : handleDeleteDevRequest?.(row.dev.id)),   // 의뢰 삭제는 수정 창의 삭제와 같은 규칙
    extend: extendDevDeadline ? (row) => setExtendTarget({ row, shown: rowDeadline(row) }) : null,
  };

  const togglePanel = (key) => setPanel(panel === key ? null : key);
  const headBtn = 'h-8 px-2 rounded-md border text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors';

  return (
    <div>
      <div className="max-w-[1600px] mx-auto w-full print:hidden">
        {/* 제목 · 거르기 한 줄 — 고객 상담 · 견적서와 같은 모양 (2026-12-30) */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-1.5 mr-1 whitespace-nowrap">
            <Activity className="w-5 h-5 text-indigo-600" /> 개발/설계 현황
            <span className="text-xs font-mono font-bold text-slate-500">{filtered ? `${visibleRows.length}/${allRows.length}` : allRows.length}</span>
          </h2>
          <button type="button" onClick={openNewModal} title="바이어에게 받은 개발 의뢰 등록"
            className="h-8 bg-indigo-600 text-white px-3 rounded-md hover:bg-indigo-700 flex items-center gap-1 text-xs font-bold whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" /> 새 의뢰
          </button>
          {onNewSelfSheet && (
            <button type="button" onClick={onNewSelfSheet} title="의뢰 없이 그루빅 자체개발 설계서를 써요 ('자체개발' 줄로 보여요)"
              className={`${headBtn} mr-1 bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50`}>
              <FileText className="w-3.5 h-3.5" /> 자체 설계서
            </button>
          )}
          {(assigneeOptions.names.length > 0 || assigneeFilter) && (
            <select value={assigneeFilter} onChange={e => setAssigneeFilter(e.target.value)} className={filterCls(!!assigneeFilter)} aria-label="담당자로 거르기" title="영업 담당자로 거르기">
              <option value="">모든 담당자</option>
              {assigneeOptions.names.map(n => <option key={n} value={n}>{n}</option>)}
              {(assigneeOptions.none > 0 || assigneeFilter === NO_ASSIGNEE) && <option value={NO_ASSIGNEE}>(담당자 없음){assigneeOptions.none > 0 ? '' : ' (0건)'}</option>}
              {/* 고른 담당자의 줄이 다 빠져도(이름을 고침 · 아이템화 · Drop) 칸에 그대로 보이게 — 예전엔 '전체'로 보이는데 표는 걸린 채라 못 풀었음 (디버깅 2026-11-24) */}
              {assigneeFilter && assigneeFilter !== NO_ASSIGNEE && !assigneeOptions.names.includes(assigneeFilter) && <option value={assigneeFilter}>{assigneeFilter} (0건)</option>}
            </select>
          )}
          <select value={devSortBy} onChange={e => setDevSortBy(e.target.value)} className={`${filterCls(false)} max-w-[132px] xl:max-w-none`} aria-label="정렬" title="정렬 — 단계 칸마다 이 순서">
            {DEV_SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {filtered && (
            <button type="button" onClick={clearFilters} title="찾기 · 거르기 지우기" className="h-8 px-2 rounded-md text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1 whitespace-nowrap">
              <FilterX className="w-3.5 h-3.5" /> 지우기
            </button>
          )}
          {/* 찾기 ~ 더보기는 한 덩어리 — 좁은 PC에서 자리가 모자라면 같이 둘째 줄로 (버튼 하나만 떨어지지 않게) */}
          <span className="w-full md:w-auto md:flex-1 md:min-w-[464px] flex flex-wrap md:flex-nowrap items-center md:justify-end gap-1.5">
            <span className="relative w-full md:w-auto md:flex-1 md:max-w-[260px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
              <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="바이어 · 개발번호 · 원단명 · Article 찾기" aria-label="개발 건 찾기"
                className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
            </span>
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="개발/설계 현황" />
            {analysisBag && (
              <button type="button" onClick={() => setAnalysisOpen({ list: true, dev: null })} className={`${headBtn} bg-white border-slate-200 text-slate-700 hover:bg-slate-50`}
                title="바이어 · 참고 스와치 분석표 전체 — 찾기 · 인쇄 · 번수 바꿔보기 · 의뢰 없는 참고 스와치 분석표 쓰기">
                <Microscope className="w-3.5 h-3.5 text-sky-600" /> 분석표 {analysisBag.analyses.length > 0 && <span className="font-mono text-slate-500">{analysisBag.analyses.length}</span>}
              </button>
            )}
            <button type="button" onClick={() => setIsArchiveOpen(true)} className={`${headBtn} bg-white border-slate-200 text-slate-700 hover:bg-slate-50`}
              title="Drop된 의뢰 · 샘플 진행(생산 현황으로 넘어간 의뢰) · 아이템화 완료 보기">
              <Archive className="w-3.5 h-3.5 text-slate-500" /> 보관함 {archiveCount > 0 && <span className="font-mono text-slate-500">{archiveCount}</span>}
            </button>
            <DropMenu width={250} className={`${headBtn} ${panel ? 'bg-indigo-50 border-indigo-400 text-indigo-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`} items={[
              { key: 'stats', icon: BarChart3, label: panel === 'stats' ? '개발 통계 닫기' : '개발 통계', desc: '의뢰 → 아이템화 몇 %, 며칠 걸리는지 · Drop 사유 · 바이어별', onPick: () => togglePanel('stats') },
              { key: 'guide', icon: Info, label: panel === 'guide' ? '단계 안내 닫기' : '단계 안내', desc: '단계마다 무엇을 하는지', onPick: () => togglePanel('guide') },
            ]}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> 더보기
            </DropMenu>
          </span>
        </div>

        {/* [글자 크기] (대표님 요청 2026-12-03 '개발/설계 현황도 가독성') — 제목 줄 아래를 엑셀 확대처럼 (PC만 · 팝업 창은 이 칸 밖이라 그대로) */}
        <div className="md:[zoom:var(--dev-zoom)]" style={{ '--dev-zoom': zoom }}>
          {panel === 'stats' && <DevStatsPanel devRequests={devRequests} designSheets={designSheets} onClose={() => setPanel(null)} />}
          {panel === 'guide' && <DevGuidePanel onClose={() => setPanel(null)} />}
          {allRows.length > 0 && <DevStageBar counts={stageCounts} awaiting={awaiting} onJump={jumpToStage} alerts={alerts} />}
          {visibleRows.length > 0 ? (
            <DevList rowsByStage={rowsByStage} counts={stageCounts} awaiting={awaiting} folded={folded} onToggleFold={toggleFold} infoOf={infoOf} act={act} />
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 py-12 text-center text-slate-500">
              <ClipboardList className="w-9 h-9 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-bold">{filtered ? '찾는 개발 건이 없어요' : '진행 중인 개발 건이 없어요'}</p>
              {filtered
                ? <button type="button" onClick={clearFilters} className="mt-2 h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50">찾기 · 거르기 지우기</button>
                : <p className="text-xs mt-1">위 [새 의뢰]로 바이어에게 받은 개발 의뢰를 등록해요</p>}
            </div>
          )}
        </div>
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
                    선택 시 해당 의뢰가 <span className="font-bold text-emerald-700">개발 확정</span> 상태로 연결됩니다.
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
