import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Archive, Calculator, Database, FileText, FilterX, Layers, Plus, Search, Settings, SlidersHorizontal, Tag, Upload } from 'lucide-react';
import { FabricList } from '../components/fabric/FabricList';
import { FABRIC_PAGE_SIZE } from '../components/fabric/fabricTableStyle';
import { articledSheetsWithoutFabric, buildFabricRows, fabricCostOf, fabricRowMatches } from '../components/fabric/fabricRowModel';
import { filterCls } from '../components/counsel/counselTableStyle';
import { DropSheetModal } from '../components/design-sheet/DropSheetModal';
import { DropMenu } from '../components/common/DropMenu';
import { FilterSelect } from '../components/common/FilterSelect';
import { Pager } from '../components/common/Pager';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { TitleCount } from '../components/common/TitleCount';
import { useZoomPref } from '../hooks/useZoomPref';
import { DEV_DROP_REASONS } from '../constants/common';
import { compareArticle } from '../utils/helpers';
import { sheetKnitAlarm, resolveKnitConfig } from '../utils/knitFactoryModel';
import { pageSlice } from '../utils/paging';

// ============================================================
// 원단 관리 — 원단 + 설계서 보관함 합침 (대표님 요청 2026-12-13 '설계서랑 원단관리랑 겹쳐서 합치자')
//  · 원단 하나에 한 줄 (목록은 components/fabric/FabricList — 2026-12-30 고객 상담 · 견적서와 같은 모양으로)
//    설계서가 있으면 개발번호, 없으면 '설계서 없음' + [설계서 만들기]
//  · 줄을 누르면 (✎ 도 같음) 늘 설계서 창 (저장하면 원단에도 같이) — 설계서 없는 원단은 그 원단 값으로 채운 새 설계서 (2026-12-18 원가 계산기를 설계서로 합침)
//  · [+ 새 원단 ▾]: 설계서로 시작(개발 흐름 — 아이템화하면 여기 들어옴) / 아이템으로 바로 등록(빈 설계서 · 아이템화 — 저장하면 바로 여기)
//  · 검색 · 편직처 · 기종 · 게이지 · 정렬은 예전 설계서 보관함 것 그대로, DROP 보관함(Drop된 설계서)도 여기 ([더보기 ▾])
//  · 아이템화됐는데 원단이 없는 설계서(예전 자료)는 위에 알림 — 목록에서 사라지지 않게
// ============================================================

// 정렬 — Article 순이 기본 (terminology §3-A 목록 정렬). 최근 수정 = 원단 · 설계서 중 늦게 고친 때
const SORTS = [
  { key: 'article', label: 'Article 순' },
  { key: 'updated', label: '최근 수정 순' },
  { key: 'articled', label: '아이템화 · 등록 순' },
];
const SORT_HELP = '정렬 — Article 순: PW1001 → PW1002 · 최근 수정 순: 원단이나 설계서를 늦게 고친 것부터 · 아이템화 · 등록 순: 늦게 등록한 것부터';

// 거르기 칸 목록 — 글자로 모아 중복 없이 (게이지 28 · '28' 이 둘로 안 나오게), 숫자는 숫자 순 (24 → 28 → 32)
const uniq = (xs) => [...new Set(xs.filter(v => v != null && String(v).trim() !== '').map(v => String(v).trim()))]
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

// 설계서의 편직처 · 기종 · 게이지로 거르기 — 이 셋으로 거르면 설계서 있는 원단만 보임
const SPEC_FILTERS = [
  { key: 'factory', label: '편직처' },
  { key: 'machineType', label: '기종' },
  { key: 'gauge', label: '게이지' },
];
// 거르기 처음 값 ('' = 전체) — link: 'sheet' 설계서 있음 · 'nosheet' 없음
const BLANK_FILTERS = { link: '', running: false, factory: '', machineType: '', gauge: '' };

const HEAD_BTN = 'h-8 px-2 rounded-md border text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors';

export const FabricListPage = ({
  fabrics = [],
  viewMode,
  fabricSearchTerm,
  setFabricSearchTerm,
  handleBackupFabrics,
  setIsBulkModalOpen,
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
  onOpenCostSettings,
  onOpenTagImport,   // [EZ-TEX TAG 가져오기] — TAG · 부가 정보 + QR (2026-12-13)
}) => {
  const [filters, setFilters] = useState(BLANK_FILTERS);
  const [sortKey, setSortKey] = useState('article');
  const [page, setPage] = useState(1);
  const [isDropModalOpen, setIsDropModalOpen] = useState(false);
  const [showOrphans, setShowOrphans] = useState(false);
  // [글자 크기] — 칸이 많은 표라 (생산 현황 · 개발/설계 현황과 같은 버튼 · 이 컴퓨터에 기억)
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.fabricList.zoom', 'normal');

  // 거르기 · 정렬 · 검색어를 바꾸면 첫 페이지로
  const setF = (patch) => { setFilters(prev => ({ ...prev, ...patch })); setPage(1); };
  const setSearch = (v) => { setFabricSearchTerm?.(v); setPage(1); };
  const goPage = (p) => { setPage(p); window.scrollTo({ top: 0 }); };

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
  const specOptions = useMemo(() => Object.fromEntries(SPEC_FILTERS.map(s => [s.key, uniq(rows.map(r => r.sheet?.knitting?.[s.key]))])), [rows]);
  const specFilterOn = SPEC_FILTERS.some(s => filters[s.key]);

  const counts = useMemo(() => {
    const withSheet = rows.filter(r => r.sheet).length;
    const running = rows.filter(r => r.f.greigeRunning === true).length;
    return { all: rows.length, sheet: withSheet, nosheet: rows.length - withSheet, running };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const yarnNameOf = (id) => (id ? yarnNameMap.get(String(id).split('::')[0]) || '' : '');
    const list = rows.filter(r => {
      if (filters.link === 'sheet' && !r.sheet) return false;
      if (filters.link === 'nosheet' && r.sheet) return false;
      if (filters.running && r.f.greigeRunning !== true) return false;
      //  글자로 비교 — 예전 설계서는 게이지가 숫자(28)로 저장된 것도 있어서 고르는 칸 값('28')과 안 맞았음 (디버깅 2026-12-13)
      if (SPEC_FILTERS.some(s => filters[s.key] && String(r.sheet?.knitting?.[s.key] ?? '').trim() !== filters[s.key])) return false;
      return fabricRowMatches(r, fabricSearchTerm, yarnNameOf);
    });
    if (sortKey === 'updated') return list.sort((a, b) => b.touchedAt.localeCompare(a.touchedAt));
    if (sortKey === 'articled') return list.sort((a, b) => String(b.articledAt).localeCompare(String(a.articledAt)));
    return list.sort((a, b) => compareArticle(a.f.article, b.f.article) || String(a.f.id).localeCompare(String(b.f.id)));
  }, [rows, filters, fabricSearchTerm, sortKey, yarnNameMap]);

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
  const startNewSheet = () => { resetSheetForm?.(); setIsDesignSheetModalOpen(true); };
  //  [+ 새 원단 ▾] '아이템으로 바로 등록' — 빈 설계서(아이템화 단계), 저장하면 원단 목록에 바로 (예전 '설계 없이 등록' 원가 계산기 대신)
  const startItem = () => { startItemSheet?.(); setIsDesignSheetModalOpen(true); };

  // 줄에서 할 수 있는 일 — 줄이 memo 라 늘 같은 객체로 넘기고, 누르는 순간의 최신 함수를 부름
  const latest = useRef(null);
  useEffect(() => { latest.current = { openSheet, makeSheet, handleDeleteFabric }; });
  const [act] = useState(() => ({
    edit: (row) => (row.sheet ? latest.current.openSheet(row.sheet, row.f) : latest.current.makeSheet(row.f)),
    openSheet: (row) => latest.current.openSheet(row.sheet, row.f),
    makeSheet: (row) => latest.current.makeSheet(row.f),
    remove: (row) => latest.current.handleDeleteFabric(row.f.id),
  }));

  const total = visibleRows.length;
  const filtered = !!filters.link || filters.running || specFilterOn || !!String(fabricSearchTerm || '').trim();
  const clearFilters = () => { setF(BLANK_FILTERS); setSearch(''); };

  return (
    <>
      <div className="max-w-[1600px] mx-auto print:hidden w-full">
        {/* 제목 · 거르기 한 줄 — 고객 상담 · 견적서 · 개발/설계 현황과 같은 모양 (2026-12-30) */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-1.5 mr-1 whitespace-nowrap" title="아이템 원단 · 설계서를 한곳에서 — 진행 중인 의뢰 · 설계서는 개발/설계 현황에 있어요">
            <Layers className="w-5 h-5 text-indigo-600" /> 원단 관리
            <TitleCount total={counts.all} shown={filtered ? total : null} unit="개" />
          </h2>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${viewMode === 'domestic' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}
            title="원가를 어느 쪽으로 보여 주는지 — 화면 맨 위 [내수 · 수출]로 바꿔요">
            {viewMode === 'domestic' ? '내수 (관세 포함)' : '수출 (관세 제외)'}
          </span>
          <DropMenu width={320} title="어떻게 등록할까요?" className="h-8 bg-indigo-600 text-white px-3 rounded-md hover:bg-indigo-700 flex items-center gap-1 text-xs font-bold whitespace-nowrap mr-1" items={[
            { key: 'sheet', icon: FileText, tone: 'text-indigo-700', label: '설계서로 시작', desc: '개발 흐름 (설계서 → 샘플 → 아이템화). 아이템화하면 이 목록에 들어와요 — 그 전엔 개발/설계 현황에 보여요', onPick: startNewSheet },
            { key: 'item', icon: Calculator, tone: 'text-blue-700', label: '아이템으로 바로 등록', desc: '샘플 없이 바로 — 설계서 창에서 Article · 원단명 · 폭 · GSM · 원사 · 단가를 넣고 저장하면 이 목록에 바로 들어와요', onPick: startItem },
          ]}>
            <Plus className="w-3.5 h-3.5" /> 새 원단
          </DropMenu>
          <FilterSelect value={filters.link} onChange={v => setF({ link: v })} all="설계서 전체" label="설계서 있음 · 없음"
            options={[{ value: 'sheet', label: `설계서 있음 ${counts.sheet}` }, { value: 'nosheet', label: `설계서 없음 ${counts.nosheet}` }]} />
          {SPEC_FILTERS.filter(s => specOptions[s.key].length > 0 || filters[s.key]).map(s => (
            <FilterSelect key={s.key} value={filters[s.key]} onChange={v => setF({ [s.key]: v })} all={`${s.label} 전체`} options={specOptions[s.key]} label={s.label}
              title={`설계서의 ${s.label}로 거르기 — 설계서 있는 원단만 보여요`} className="max-w-[120px]" />
          ))}
          {(counts.running > 0 || filters.running) && (
            <button type="button" onClick={() => setF({ running: !filters.running })} aria-pressed={filters.running} className={`${filterCls(filters.running)} px-2 whitespace-nowrap`}
              title="생지 러닝 아이템만 — MOQ 없음 · 견적서는 수량 상관없이 2,000YD 단가부터 (설계서 '단가' 탭에서 체크)">
              생지 러닝 <span className="font-mono">{counts.running}</span>
            </button>
          )}
          <select value={sortKey} onChange={e => { setSortKey(e.target.value); setPage(1); }} className={filterCls(false)} aria-label="정렬" title={SORT_HELP}>
            {SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          {filtered && (
            <button type="button" onClick={clearFilters} title="찾기 · 거르기 지우기" className="h-8 px-2 rounded-md text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1 whitespace-nowrap">
              <FilterX className="w-3.5 h-3.5" /> 지우기
            </button>
          )}
          {/* 찾기 ~ 더보기는 한 덩어리 — 좁은 PC에서 자리가 모자라면 같이 둘째 줄로 */}
          <span className="w-full md:w-auto md:flex-1 md:min-w-[330px] flex items-center md:justify-end gap-1.5">
            <span className="relative flex-1 md:max-w-[280px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
              <input type="text" value={fabricSearchTerm} onChange={e => setSearch(e.target.value)} placeholder="Article · 원단명 · 바이어 · 원사" aria-label="원단 찾기"
                title="Article · 원단명 · 개발번호 · EZ-TEX 번호 · 바이어 · 원사 · GSM(예: 300g) · 편직처 · 염색처 · 비고로 찾아요"
                className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
            </span>
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="원단 관리 표" />
            <DropMenu width={270} className={`${HEAD_BTN} bg-white border-slate-200 text-slate-700 hover:bg-slate-50`} items={[
              { key: 'drop', icon: Archive, label: `DROP 보관함 ${droppedSheets.length}`, desc: 'Drop된 설계서 — 복원 · 삭제', onPick: () => setIsDropModalOpen(true) },
              onOpenCostSettings && { key: 'cost', icon: Settings, label: '원가 설정', desc: '편직 정액 · LOSS 구간 · 가공 유형 · 이화학 · 운임 · 외관검사 검사소 — 모든 원단에 같이', onPick: onOpenCostSettings },
              onOpenTagImport && { key: 'tag', icon: Tag, label: 'EZ-TEX TAG 가져오기', desc: 'EZ-TEX의 TAG 정보 · 부가 정보 · QR을 가져와요 — 빈 칸만 채우고 다른 칸은 골라요', onPick: onOpenTagImport },
              { key: 'excel', icon: Upload, label: '엑셀로 한꺼번에 등록', desc: '양식을 내려받아 채운 뒤 올려요', onPick: () => setIsBulkModalOpen(true) },
              { key: 'backup', icon: Database, label: '백업', desc: '원단 전부를 엑셀 파일로 내려받아요', onPick: handleBackupFabrics },
            ]}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> 더보기
            </DropMenu>
          </span>
        </div>

        {/* 아이템화됐는데 원단이 없는 설계서 (예전 자료) — 목록에서 사라지지 않게 */}
        {orphanSheets.length > 0 && (
          <div className="mb-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            <button type="button" onClick={() => setShowOrphans(v => !v)} aria-expanded={showOrphans} className="w-full flex items-center gap-2 text-left">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-xs font-extrabold text-amber-800 shrink-0">아이템화된 설계서 {orphanSheets.length}건에 원단이 없어요</span>
              <span className="hidden md:inline text-[11px] text-amber-700 truncate">— 설계서 창 '정보' 탭 '원단 관리 연결'에서 원단을 등록하거나 연결하세요</span>
              <span className="ml-auto text-[11px] font-bold text-amber-700 shrink-0">{showOrphans ? '접기' : '보기'}</span>
            </button>
            {showOrphans && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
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

        {/* [글자 크기] — 목록만 커짐 (PC만 · 팝업 창은 이 칸 밖이라 그대로) */}
        <div className="md:[zoom:var(--fab-zoom)]" style={{ '--fab-zoom': zoom }}>
          {total > 0 ? (
            <FabricList rows={pageSlice(visibleRows, page, FABRIC_PAGE_SIZE)} costOf={(f) => fabricCostOf(calculateCost, f)} alarmOf={(row) => knitAlarmMap.get(row.f.id) || ''} yarnLibrary={yarnLibrary} viewMode={viewMode} act={act}
              footer={<Pager page={page} total={total} size={FABRIC_PAGE_SIZE} onPage={goPage} label="원단 목록" className="border-t border-slate-200 py-1.5" />} />
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 py-12 text-center text-slate-500">
              <Layers className="w-9 h-9 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-bold">{filtered ? '찾는 원단이 없어요' : '등록된 원단이 없어요'}</p>
              {filtered
                ? <button type="button" onClick={clearFilters} className="mt-2 h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50">찾기 · 거르기 지우기</button>
                : <p className="text-xs mt-1">위 [+ 새 원단 ▾]으로 등록해요</p>}
            </div>
          )}
        </div>
      </div>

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
    </>
  );
};
