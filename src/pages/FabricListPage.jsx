import React, { useMemo, useState } from 'react';
import { Search, X, Database, Upload, Filter, ChevronLeft, ChevronRight, Settings, Archive, AlertTriangle, FileText, Tag } from 'lucide-react';
import { DesktopFabricRow } from '../components/fabric/DesktopFabricRow';
import { MobileFabricCard } from '../components/fabric/MobileFabricCard';
import { NewFabricMenu } from '../components/fabric/FabricSheetParts';
import { buildFabricRows, fabricRowMatches, articledSheetsWithoutFabric } from '../components/fabric/fabricRowModel';
import { DropSheetModal } from '../components/design-sheet/DropSheetModal';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { COST_TABLE_TIERS } from '../constants/costing';
import { DEV_DROP_REASONS } from '../constants/common';
import { compareArticle } from '../utils/helpers';
import { sheetKnitAlarm, resolveKnitConfig } from '../utils/knitFactoryModel';

// ============================================================
// 원단 관리 — 원단 + 설계서 보관함 합침 (대표님 요청 2026-12-13 '설계서랑 원단관리랑 겹쳐서 합치자')
//  · 원단 하나에 한 줄. 설계서가 있으면 '설계서 (개발번호 · 바이어)' 칩, 없으면 회색 '설계서 없음' + [설계서 만들기]
//  · 고치기(✎): 늘 설계서 창 (저장하면 원단에도 같이) — 설계서 없는 원단은 그 원단 값으로 채운 새 설계서 (2026-12-18 원가 계산기를 설계서로 합침)
//  · [+ 새 원단 ▾]: 설계서로 시작(개발 흐름 — 아이템화하면 여기 들어옴) / 아이템으로 바로 등록(빈 설계서 · 아이템화 — 저장하면 바로 여기)
//  · 검색 · 편직처 · 기종 · 게이지 · 정렬은 예전 설계서 보관함 것 그대로, DROP 보관함(Drop된 설계서)도 여기
//  · 아이템화됐는데 원단이 없는 설계서(예전 자료)는 위에 알림 — 목록에서 사라지지 않게
// ============================================================

const PAGE_SIZE = 20; // 1페이지당 원단 수 (로드 성능)

// 정렬 — Article 순이 기본 (terminology §3-A 목록 정렬). 최근 수정 = 원단 · 설계서 중 늦게 고친 때
const SORTS = [
  { key: 'article', label: 'Article 순 (PW1001 → PW1002)' },
  { key: 'updated', label: '최근 수정 순' },
  { key: 'articled', label: '아이템화 · 등록 날짜 순 (최근)' },
];

// 설계서 있음 · 없음 거르기
const LINK_FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'sheet', label: '설계서 있음' },
  { key: 'nosheet', label: '설계서 없음' },
];

const ALL = 'All';
// 거르기 칸 목록 — 글자로 모아 중복 없이 (게이지 28 · '28' 이 둘로 안 나오게), 숫자는 숫자 순 (24 → 28 → 32)
const uniq = (xs) => [...new Set(xs.filter(v => v != null && String(v).trim() !== '').map(v => String(v).trim()))]
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

export const FabricListPage = ({
  fabrics = [],
  viewMode,
  fabricSearchTerm,
  setFabricSearchTerm,
  handleBackupFabrics,
  setIsBulkModalOpen,
  expandedFabricId,
  setExpandedFabricId,
  calculateCost,
  handleDeleteFabric,
  yarnLibrary,
  designSheets,
  devRequests,
  knitFactories = [],
  knitConfig,
  handleEditSheet,
  setIsDesignSheetModalOpen,
  resetSheetForm,
  startSheetFromFabric,
  startItemSheet,    // [+ 새 원단 ▾] '아이템으로 바로 등록' (useDesignSheet — 2026-12-18)
  restoreFromDrop,
  handleDeleteSheet,
  exchangeRates,
  costSettings,
  onOpenCostSettings,
  onOpenTagImport,   // [EZ-TEX TAG 가져오기] — TAG · 부가 정보 + QR (2026-12-13)
  handleToggleGreigeRunning,   // [생지 러닝] 체크 (MOQ · MCQ 칸 — useFabric, 2026-12-13 7차)
}) => {
  const [linkFilter, setLinkFilter] = useState('all');
  const [runningOnly, setRunningOnly] = useState(false);   // [생지 러닝 N] — 생지 러닝 아이템만
  const [knitFactoryFilter, setKnitFactoryFilter] = useState(ALL);
  const [machineTypeFilter, setMachineTypeFilter] = useState(ALL);
  const [gaugeFilter, setGaugeFilter] = useState(ALL);
  const [sortKey, setSortKey] = useState('article');
  const [isDropModalOpen, setIsDropModalOpen] = useState(false);
  const [showOrphans, setShowOrphans] = useState(false);
  // [글자 크기] — 칸이 많은 표라 (생산 현황 · 개발/설계 현황과 같은 버튼 · 이 컴퓨터에 기억)
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.fabricList.zoom', 'normal');

  // 페이지 (20개씩) — 예전 FabricWorkspacePage(원가 계산기 창을 감싸던 화면)에 있던 것을 여기로 (2026-12-18 원가 계산기 없앰)
  const [page, setPage] = useState(0);
  // 거르기 · 정렬 · 검색어를 바꾸면 첫 페이지로
  const withFirstPage = (setter) => (v) => { setter(v); setPage(0); };
  const setSearch = withFirstPage((v) => setFabricSearchTerm?.(v));

  // 원사 이름 · 의뢰 바이어 (검색 · 칩) — 글자를 칠 때마다 전체를 다시 훑지 않게 이름표를 한 번 만들어 둠
  const yarnNameMap = useMemo(() => new Map((yarnLibrary || []).map(y => [String(y.id), y.name || ''])), [yarnLibrary]);
  const devBuyerMap = useMemo(() => new Map((devRequests || []).map(d => [d.id, d.buyerName || ''])), [devRequests]);

  // 원단 + 설계서 한 줄씩 — 원단 · 설계서 · 의뢰가 바뀔 때만 새로 (줄 memo 비교 기준)
  const rows = useMemo(
    () => buildFabricRows(fabrics, designSheets, (s) => devBuyerMap.get(s.devRequestId) || ''),
    [fabrics, designSheets, devBuyerMap],
  );
  // knitConfig 가 아직 없을 때 기본값을 한 번만 (매번 새로 만들면 아래 알람 표를 그릴 때마다 다시 계산 — 리팩토링 2026-12-13)
  const config = useMemo(() => knitConfig || resolveKnitConfig(null), [knitConfig]);
  const knitAlarmMap = useMemo(() => new Map(rows.filter(r => r.sheet).map(r => [r.f.id, sheetKnitAlarm(r.sheet.knitting, knitFactories, config)])), [rows, knitFactories, config]);

  // 거르기 칸 목록 — 설계서가 있는 원단의 편직처 · 기종 · 게이지
  const factories = useMemo(() => uniq(rows.map(r => r.sheet?.knitting?.factory)), [rows]);
  const machineTypes = useMemo(() => uniq(rows.map(r => r.sheet?.knitting?.machineType)), [rows]);
  const gauges = useMemo(() => uniq(rows.map(r => r.sheet?.knitting?.gauge)), [rows]);
  const specFilterOn = knitFactoryFilter !== ALL || machineTypeFilter !== ALL || gaugeFilter !== ALL;

  const counts = useMemo(() => {
    const withSheet = rows.filter(r => r.sheet).length;
    const running = rows.filter(r => r.f.greigeRunning === true).length;
    return { all: rows.length, sheet: withSheet, nosheet: rows.length - withSheet, running };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const yarnNameOf = (id) => (id ? yarnNameMap.get(String(id).split('::')[0]) || '' : '');
    const list = rows.filter(r => {
      if (linkFilter === 'sheet' && !r.sheet) return false;
      if (linkFilter === 'nosheet' && r.sheet) return false;
      if (runningOnly && r.f.greigeRunning !== true) return false;
      //  글자로 비교 — 예전 설계서는 게이지가 숫자(28)로 저장된 것도 있어서 고르는 칸 값('28')과 안 맞았음 (디버깅 2026-12-13)
      const k = r.sheet?.knitting || {};
      if (knitFactoryFilter !== ALL && String(k.factory ?? '') !== knitFactoryFilter) return false;
      if (machineTypeFilter !== ALL && String(k.machineType ?? '') !== machineTypeFilter) return false;
      if (gaugeFilter !== ALL && String(k.gauge ?? '') !== gaugeFilter) return false;
      return fabricRowMatches(r, fabricSearchTerm, yarnNameOf);
    });
    if (sortKey === 'updated') return list.sort((a, b) => b.touchedAt.localeCompare(a.touchedAt));
    if (sortKey === 'articled') return list.sort((a, b) => String(b.articledAt).localeCompare(String(a.articledAt)));
    return list.sort((a, b) => compareArticle(a.f.article, b.f.article) || String(a.f.id).localeCompare(String(b.f.id)));
  }, [rows, linkFilter, runningOnly, knitFactoryFilter, machineTypeFilter, gaugeFilter, fabricSearchTerm, sortKey, yarnNameMap]);

  // Drop된 설계서 (예전 설계서 보관함 [DROP 보관함] 그대로)
  const droppedSheets = useMemo(() =>
    (designSheets || []).filter(s => s.status === 'dropped')
      .sort((a, b) => (b.droppedAt || b.updatedAt || '').localeCompare(a.droppedAt || a.updatedAt || '')),
  [designSheets]);
  // 아이템화됐는데 원단이 없는 설계서 (예전 자료)
  const orphanSheets = useMemo(() => articledSheetsWithoutFabric(designSheets, fabrics), [designSheets, fabrics]);

  // DROP 카드의 날짜 · 사유 — 설계서에 적힌 사유(자체개발) → 없으면 같이 Drop된 의뢰의 사유
  const dropInfoOf = (s) => {
    const dev = s.devRequestId ? (devRequests || []).find(d => d.id === s.devRequestId) : null;
    const devDrop = dev && dev.status === 'rejected' ? dev : null;
    const key = s.dropReason || devDrop?.dropReason || '';
    const reason = DEV_DROP_REASONS.find(r => r.key === key) || null;
    return {
      at: s.droppedAt || devDrop?.statusEnteredAt?.rejected || s.updatedAt || '',
      reason,
      memo: s.dropMemo || devDrop?.dropMemo || '',
      viaDev: !s.dropReason && !!devDrop,
    };
  };
  const getCompositionText = (yarns) => (yarns || []).filter(y => y?.yarnId && Number(y.ratio) > 0)
    .map(y => `${yarnNameMap.get(String(y.yarnId).split('::')[0]) || ''} ${y.ratio}%`).join(' / ') || '-';

  // 창 열기 — 늘 설계서 창 (대표님 요청 2026-12-18 '아이템 수정이랑 설계서를 설계서 기능으로 합쳐줘 · 단가도 거기서')
  //  f: 그 줄의 원단 — 원단 쪽만 이어진 예전 설계서면 설계서 창에서 원단을 이어 줌 (useDesignSheet.handleEditSheet — 디버깅 2026-12-13)
  const openSheet = (sheet, f = null) => {
    handleEditSheet(sheet, f ? { fabric: f } : undefined);
    setIsDesignSheetModalOpen(true);
  };
  //  설계서 없는 원단 → 그 원단 값으로 채운 새 설계서 창 ([설계서 만들기]와 같음 — 저장하면 그때 설계서가 생겨 연결, 안 고치고 닫으면 아무것도 안 생김)
  const makeSheet = (f) => { if (startSheetFromFabric?.(f)) setIsDesignSheetModalOpen(true); };
  const editRow = (row) => (row.sheet ? openSheet(row.sheet, row.f) : makeSheet(row.f));
  const startNewSheet = () => { resetSheetForm?.(); setIsDesignSheetModalOpen(true); };
  //  [+ 새 원단 ▾] '아이템으로 바로 등록' — 빈 설계서(아이템화 단계), 저장하면 원단 목록에 바로 (예전 '설계 없이 등록' 원가 계산기 대신)
  const startItem = () => { startItemSheet?.(); setIsDesignSheetModalOpen(true); };

  // 페이지네이션
  const total = visibleRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const pageRows = visibleRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const rangeStart = total === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, safePage * PAGE_SIZE + PAGE_SIZE);
  const goPage = (p) => setPage(Math.min(Math.max(0, p), totalPages - 1));
  const pageNums = () => {
    const nums = [];
    let s = Math.max(0, safePage - 3);
    const e = Math.min(totalPages - 1, s + 6);
    s = Math.max(0, e - 6);
    for (let i = s; i <= e; i++) nums.push(i);
    return nums;
  };
  const Pagination = totalPages > 1 && (
    <div className="flex items-center justify-between mt-3 px-1">
      <span className="text-xs text-slate-500">{rangeStart}–{rangeEnd} / 총 {total}종</span>
      <div className="flex items-center gap-1">
        <button onClick={() => goPage(safePage - 1)} disabled={safePage === 0} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronLeft className="w-4 h-4" /></button>
        {pageNums().map(n => (
          <button key={n} onClick={() => goPage(n)} className={`min-w-[32px] h-8 px-2 rounded-lg text-sm font-bold transition-colors ${n === safePage ? 'bg-blue-600 text-white shadow' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{n + 1}</button>
        ))}
        <button onClick={() => goPage(safePage + 1)} disabled={safePage >= totalPages - 1} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronRight className="w-4 h-4" /></button>
      </div>
    </div>
  );

  const filtersOn = linkFilter !== 'all' || runningOnly || specFilterOn || !!String(fabricSearchTerm || '').trim();
  const clearFilters = () => {
    setLinkFilter('all'); setRunningOnly(false); setKnitFactoryFilter(ALL); setMachineTypeFilter(ALL); setGaugeFilter(ALL);
    setSearch('');
  };
  const rowProps = (row) => ({
    row,
    knitAlarm: knitAlarmMap.get(row.f.id) || '',
    viewMode,
    isExpanded: expandedFabricId === row.f.id,
    onToggleExpand: () => setExpandedFabricId(expandedFabricId === row.f.id ? null : row.f.id),
    onEdit: editRow,
    onOpenSheet: (sheet) => openSheet(sheet, row.f),
    onMakeSheet: makeSheet,
    onToggleGreigeRunning: handleToggleGreigeRunning,
    handleDeleteFabric,
    calculateCost,
    yarnLibrary,
    exchangeRates,
    costSettings,
  });
  const selCls = 'bg-white border border-slate-200 text-xs font-bold text-slate-600 rounded-lg px-2 py-2 outline-none shrink-0 focus:ring-2 focus:ring-blue-500';
  const emptyText = rows.length === 0 ? '등록된 원단이 없어요.' : '조건에 맞는 원단이 없어요.';

  return (
    <div className="max-w-[1600px] mx-auto print:hidden w-full">
      {/* 머리 — 제목 · 단가 기준 / 버튼 */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-3 gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-slate-800">원단 관리 <span className="text-base font-bold text-slate-400">({counts.all})</span></h2>
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${viewMode === 'domestic' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {viewMode === 'domestic' ? '기준: 내수(관세포함)' : '기준: 수출(관세제외)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1" title="설계서 없는 원단은 ✎ 로 열어 저장하면 설계서가 생겨요. 진행 중인 의뢰 · 설계서는 개발/설계 현황에 있어요.">아이템 원단 · 설계서를 한곳에서 — ✎ 누르면 설계서 창(설계서 · 단가 · 정보)에서 고쳐요</p>
        </div>
        <div className="flex flex-wrap xl:flex-nowrap gap-2 items-center">
          <button onClick={() => setIsDropModalOpen(true)} title="Drop된 설계서 — 복원 · 삭제"
            className="h-9 px-3 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-50 hover:border-slate-300 shadow-sm shrink-0 flex items-center gap-1.5 transition-colors">
            <Archive className="w-4 h-4 text-slate-500" /> DROP 보관함
            <span className={`px-1.5 py-px rounded text-[11px] ${droppedSheets.length ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500'}`}>{droppedSheets.length}</span>
          </button>
          <div className="flex h-9 bg-white border border-slate-200 rounded-lg overflow-hidden shrink-0 shadow-sm">
            <button onClick={handleBackupFabrics} className="justify-center items-center gap-1.5 px-3 text-slate-700 hover:bg-slate-50 border-r border-slate-200 text-sm font-bold flex transition-colors"><Database className="w-4 h-4 text-blue-500" /> 백업</button>
            <button onClick={() => setIsBulkModalOpen(true)} className="justify-center items-center gap-1.5 px-3 text-slate-700 hover:bg-slate-50 text-sm font-bold flex transition-colors"><Upload className="w-4 h-4 text-emerald-600" /> 엑셀</button>
          </div>
          {onOpenTagImport && (
            <button onClick={onOpenTagImport} title="EZ-TEX 원단 정보 관리의 TAG 정보 · 부가 정보 · QR을 GRP 원단으로 — 빈 칸만 채우고 다른 칸은 골라요"
              className="h-9 px-3 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-50 hover:border-slate-300 shadow-sm shrink-0 flex items-center gap-1.5 transition-colors">
              <Tag className="w-4 h-4 text-teal-600" /> EZ-TEX TAG 가져오기
            </button>
          )}
          {onOpenCostSettings && (
            <button onClick={onOpenCostSettings} title="편직 정액·LOSS 구간·가공 유형·이화학·운임·외관검사 검사소 — 전 품목 공통" className="h-9 px-3 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-50 hover:border-slate-300 shadow-sm shrink-0 flex items-center gap-1.5 transition-colors">
              <Settings className="w-4 h-4 text-slate-500" /> 원가 설정
            </button>
          )}
          <NewFabricMenu onStartSheet={startNewSheet} onStartItem={startItem} />
        </div>
      </div>

      {/* 찾기 · 거르기 · 정렬 */}
      <div className="flex flex-wrap items-center gap-2 mb-3 bg-white border border-slate-200 rounded-xl p-2 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <input type="text" placeholder="Article · 원단명 · 개발번호 · 바이어 · 원사 · GSM(예: 300g) · 편직처 · 염색처"
            value={fabricSearchTerm} onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-lg outline-none text-sm bg-white focus:ring-2 focus:ring-blue-500 transition-shadow" />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          {fabricSearchTerm && <button onClick={() => setSearch('')} title="검색어 지우기" className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>}
        </div>
        <div className="flex bg-slate-100 rounded-lg p-0.5 shrink-0" role="group" aria-label="설계서 있음 · 없음">
          {LINK_FILTERS.map(o => (
            <button key={o.key} type="button" onClick={() => withFirstPage(setLinkFilter)(o.key)} aria-pressed={linkFilter === o.key}
              className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${linkFilter === o.key ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {o.label} <span className="font-mono">{counts[o.key]}</span>
            </button>
          ))}
        </div>
        {(counts.running > 0 || runningOnly) && (
          <button type="button" onClick={() => withFirstPage(setRunningOnly)(!runningOnly)} aria-pressed={runningOnly}
            title="생지 러닝 아이템만 — MOQ 없음 · 견적서는 수량 상관없이 2,000YD 단가부터 (MOQ · MCQ 칸에서 체크)"
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${runningOnly ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-teal-200 text-teal-800 hover:bg-teal-50'}`}>
            생지 러닝 <span className="font-mono">{counts.running}</span>
          </button>
        )}
        {factories.length > 0 && (
          <select value={knitFactoryFilter} onChange={e => withFirstPage(setKnitFactoryFilter)(e.target.value)} className={selCls} title="설계서의 편직처">
            <option value={ALL}>편직처 - 전체</option>
            {factories.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        {machineTypes.length > 0 && (
          <select value={machineTypeFilter} onChange={e => withFirstPage(setMachineTypeFilter)(e.target.value)} className={selCls} title="설계서의 기종">
            <option value={ALL}>기종 - 전체</option>
            {machineTypes.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        {gauges.length > 0 && (
          <select value={gaugeFilter} onChange={e => withFirstPage(setGaugeFilter)(e.target.value)} className={selCls} title="설계서의 게이지">
            <option value={ALL}>게이지 - 전체</option>
            {gauges.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        <select value={sortKey} onChange={e => withFirstPage(setSortKey)(e.target.value)} className={selCls} title="정렬">
          {SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
        {filtersOn && (
          <button type="button" onClick={clearFilters} className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1.5 shrink-0">거르기 풀기</button>
        )}
        <ZoomToggle value={zoomKey} onChange={setZoomKey} where="원단 관리 표" className="ml-auto" />
      </div>
      {specFilterOn && (
        <p className="text-[11px] text-slate-500 mb-2 -mt-1 px-1">편직처 · 기종 · 게이지로 거르면 설계서 있는 원단만 보여요.</p>
      )}

      {/* 아이템화됐는데 원단이 없는 설계서 (예전 자료) — 목록에서 사라지지 않게 */}
      {orphanSheets.length > 0 && (
        <div className="mb-3 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          <button type="button" onClick={() => setShowOrphans(v => !v)} className="w-full flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-xs font-extrabold text-amber-800">아이템화된 설계서 {orphanSheets.length}건에 원단이 없어요</span>
            <span className="text-[11px] text-amber-700">— 설계서 창 맨 아래 '원단 리스트 연동'에서 원단을 등록하거나 연결하세요</span>
            <span className="ml-auto text-[11px] font-bold text-amber-700">{showOrphans ? '접기' : '보기'}</span>
          </button>
          {showOrphans && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {orphanSheets.map(s => (
                <button key={s.id} type="button" onClick={() => openSheet(s)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded px-2 py-1">
                  <FileText className="w-3 h-3" />
                  <span className="font-mono">{s.articleNo || s.devOrderNo || '번호 없음'}</span>
                  {s.fabricName && <span className="text-slate-600">· {s.fabricName}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PC 표 — [글자 크기]로 표만 커짐 */}
      <div className="hidden md:block md:[zoom:var(--fab-zoom)]" style={{ '--fab-zoom': zoom }}>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-x-auto w-full">
          <table className="w-full text-sm text-left min-w-[1200px]">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200 sticky top-0 z-10 shadow-sm">
              <tr className="text-xs text-slate-500 bg-slate-100/50">
                <th className="font-bold p-2 text-center border-r border-slate-200 w-10"><Filter className="w-4 h-4 mx-auto" /></th>
                <th className="font-bold p-2 text-left border-r border-slate-200 min-w-[170px]">Article · 원단명</th>
                <th className="font-bold p-2 text-left border-r border-slate-200 min-w-[120px] text-indigo-700 bg-indigo-50/50" title="연결된 설계서 — 누르면 설계서 창. 설계서 없는 원단은 [설계서 만들기]">설계서 <span className="font-normal">(개발번호 · 바이어)</span></th>
                <th className="font-bold p-2 text-left border-r border-slate-200 min-w-[140px]">스펙</th>
                <th className="font-bold p-2 text-left border-r border-slate-200 min-w-[200px]">사용 원사</th>
                <th className="font-bold p-2 text-center border-r border-slate-200">편직 <span className="font-normal">(편직처 · 난이도 · kg단가)</span></th>
                <th className="font-bold p-2 text-center border-r border-slate-200">가공 <span className="font-normal">(염색처 · 유형 · 염가공료 · 외관검사)</span></th>
                <th className="font-bold p-2 text-center border-r border-slate-200 whitespace-nowrap" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지. 설계서 '단가' 탭에서 고침 (비우면 자동)">MOQ · MCQ (YD)</th>
                <th colSpan={COST_TABLE_TIERS.length} className="font-bold p-2 text-center border-r border-slate-200 text-emerald-700 bg-emerald-50/50" title="견적서 단가 구간과 같음 — 기본 단가 = 1,000YD 원가 (견적서 MOQ~1,999YD). 그보다 적은 수량은 MOQ·MCQ 서차지">영업 기준원가</th>
                <th className="font-bold p-2 text-center w-12"></th>
              </tr>
              <tr className="text-[10px] text-center bg-slate-50/50">
                <th className="p-1 border-b border-r border-slate-200" colSpan="8"></th>
                {COST_TABLE_TIERS.map(t => (
                  <th key={t.key} title={t.sub} className={`p-1 border-b border-r border-slate-200 ${t.main ? 'font-bold text-slate-600 bg-slate-100/50' : 'text-slate-500'}`}>{t.short}</th>
                ))}
                <th className="p-1 border-b"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.map(row => <DesktopFabricRow key={row.f.id} {...rowProps(row)} />)}
              {total === 0 && (
                <tr>
                  <td colSpan="13" className="p-14 text-center bg-slate-50/50">
                    <div className="flex flex-col items-center justify-center text-slate-400">
                      <Search className="w-10 h-10 mb-3 text-slate-300" />
                      <p className="text-base font-bold text-slate-600 mb-1">{emptyText}</p>
                      <p className="text-sm">[+ 새 원단 ▾]으로 추가하거나 찾기 · 거르기 조건을 바꿔 보세요.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 모바일 카드 */}
      <div className="md:hidden space-y-3 pb-6">
        {pageRows.map(row => <MobileFabricCard key={row.f.id} {...rowProps(row)} />)}
        {total === 0 && (
          <div className="bg-white rounded-xl p-8 text-center border border-slate-200 shadow-sm">
            <Search className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-extrabold text-slate-700 mb-1">{emptyText}</p>
            <p className="text-[11px] text-slate-500">[+ 새 원단 ▾]으로 추가해 주세요.</p>
          </div>
        )}
      </div>

      {Pagination}

      {/* Drop된 설계서 — 예전 설계서 보관함 [DROP 보관함] 그대로 */}
      <DropSheetModal
        isOpen={isDropModalOpen}
        onClose={() => setIsDropModalOpen(false)}
        droppedSheets={droppedSheets}
        restoreFromDrop={restoreFromDrop}
        handleDeleteSheet={handleDeleteSheet}
        getCompositionText={getCompositionText}
        dropInfoOf={dropInfoOf}
      />
    </div>
  );
};
