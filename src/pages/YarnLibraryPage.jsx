import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Box, Database, Factory, FilterX, Plus, Search, Settings, SlidersHorizontal, Tags, Truck, Upload } from 'lucide-react';
import { YarnBulkModal } from '../components/yarn/YarnBulkModal';
import { YarnEditModal } from '../components/yarn/YarnEditModal';
import { YarnList } from '../components/yarn/YarnList';
import { YARN_PAGE_SIZE } from '../components/yarn/yarnTableStyle';
import { YARN_SORTS, YARN_VIEW_BLANK, filterYarnList, supplierKey, yarnFilterOptions, yarnListInfo } from '../components/yarn/yarnRowModel';
import { filterCls } from '../components/counsel/counselTableStyle';
import { DropMenu } from '../components/common/DropMenu';
import { FilterSelect } from '../components/common/FilterSelect';
import { Pager } from '../components/common/Pager';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { groupSameNameYarns, yarnNameKey } from '../utils/helpers';
import { pageSlice } from '../utils/paging';

// ============================================================
// 원사 라이브러리 — 원사 이름 · 섬유 조성 · 공급처 단가 (원단 원가 · 견적의 원사값이 여기서 나옴)
//  · 원사 하나에 한 줄 (목록은 components/yarn/YarnList — 2026-12-30 고객 상담 · 견적서 · 원단 관리와 같은 모양으로)
//  · 줄을 누르면 (✎ 도 같음) 원사 창, 앞의 ▸ 를 누르면 그 자리에서 공급처 모두 · 단가 기록
//  · 찾기는 설계서 원사 고르는 창과 같은 규칙 (이름 · 공급처 · 섬유 · 번수) + 메모
//  · 저장 · 삭제 규칙은 hooks/domains/useYarn, 고른 거르기 · 쪽은 App이 가지고 있음 (다른 화면에 다녀와도 그대로)
// ============================================================

const HEAD_BTN = 'h-8 px-2 rounded-md border text-xs font-bold flex items-center gap-1 whitespace-nowrap transition-colors';

export const YarnLibraryPage = ({
  yarnLibrary = [],
  view = YARN_VIEW_BLANK,   // 거르기 · 찾기 · 정렬 · 쪽 (yarnRowModel.YARN_VIEW_BLANK)
  setView,
  // 원사 창 (useYarn)
  yarnInput,
  setYarnInput,
  editingYarnId,
  resetYarnForm,
  handleEditYarn,
  handleSaveYarn,
  handleDeleteYarn,
  handleAddSupplier,
  handleSupplierChange,
  handleRemoveSupplier,
  handleDeleteHistoryItem,
  categories = [],          // 원사 분류 목록 (settings)
  yarnSuppliers = [],       // 원사 업체(공급처) 마스터 — 견적 거래처와 별도
  exchangeRates,
  costSettings = null,      // 원가 설정 — 수입 국가·kg 구간 운반비
  setActiveMasterModal,     // 업체 목록 관리 모달 오픈용
  setIsCategoryModalOpen,
  setIsYarnBulkModalOpen,   // 엑셀로 한꺼번에 등록
  handleBackupYarns,
  onOpenCostSettings,       // (focus) => 원가 설정 열기. 'importFreight' 면 수입 원사 운반비로 스크롤
  saveBatchToCloud,         // 일괄 저장 (App) — 성공 true / 실패 false
}) => {
  const [adding, setAdding] = useState(false);        // [+ 새 원사] 창
  const [bulkOpen, setBulkOpen] = useState(false);    // 업체별 일괄변경 창
  // [글자 크기] — 원단 관리 · 개발/설계 현황과 같은 버튼 · 이 컴퓨터에 기억
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.yarnList.zoom', 'normal');

  // 거르기 · 정렬 · 찾기를 바꾸면 첫 쪽으로
  const setF = (patch) => setView(prev => ({ ...prev, ...patch, page: 1 }));
  const goPage = (page) => { setView(prev => ({ ...prev, page })); window.scrollTo({ top: 0 }); };

  // 원사마다 찾기 · 거르기 값 — 원사가 바뀔 때만 (글자를 칠 때마다 번수를 다시 읽지 않게)
  const infos = useMemo(() => yarnLibrary.map(yarnListInfo), [yarnLibrary]);
  const categoryOptions = useMemo(() => yarnFilterOptions(infos, r => [r.categoryKey], categories.map(supplierKey)), [infos, categories]);
  const supplierOptions = useMemo(() => yarnFilterOptions(infos, r => r.supplierKeys), [infos]);

  // 같은 이름으로 저장된 원사 (대소문자 · 띄어쓰기 무시 — 대표님 결정 2026-11-16) — 다 정리하면 저절로 전체 보기로
  const sameNames = useMemo(() => groupSameNameYarns(yarnLibrary), [yarnLibrary]);
  const sameNameTotal = [...sameNames.values()].reduce((sum, group) => sum + group.length, 0);
  const sameNameOn = view.sameName && sameNames.size > 0;

  const shown = useMemo(() => filterYarnList(infos, { ...view, sameName: sameNameOn ? sameNames : null }), [infos, view, sameNameOn, sameNames]);
  const total = shown.length;
  const filtered = !!view.category || !!view.supplier || sameNameOn || !!view.text.trim();
  const clearFilters = () => setF({ ...YARN_VIEW_BLANK, sort: view.sort });

  const openNew = () => { resetYarnForm(); setAdding(true); };
  const closeForm = () => { setAdding(false); resetYarnForm(); };
  const supplierActs = { add: handleAddSupplier, change: handleSupplierChange, remove: handleRemoveSupplier, deleteHistory: handleDeleteHistoryItem };
  const openImportFreight = onOpenCostSettings ? () => onOpenCostSettings('importFreight') : null;
  const openSupplierManager = setActiveMasterModal ? () => setActiveMasterModal({
    key: 'yarnSuppliers',
    title: '원사 업체(공급처) 관리',
    description: '여기에 원사 업체를 등록해 두면, 원사 등록 시 목록에서 정확하게 검색·선택할 수 있습니다. (견적 거래처와는 별도로 관리됩니다)',
    icon: Factory,
  }) : null;

  // 줄에서 할 수 있는 일 — 줄이 memo 라 늘 같은 객체로 넘기고, 누르는 순간의 최신 함수를 부름
  const latest = useRef(null);
  useEffect(() => { latest.current = { handleEditYarn, handleDeleteYarn }; });
  const [act] = useState(() => ({
    edit: (y) => latest.current.handleEditYarn(y),
    remove: (y) => latest.current.handleDeleteYarn(y.id),
  }));

  return (
    <>
      <div className="max-w-[1600px] mx-auto print:hidden w-full">
        {/* 제목 · 거르기 한 줄 — 고객 상담 · 견적서 · 원단 관리와 같은 모양 (2026-12-30) */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-1.5 mr-1 whitespace-nowrap" title="원사 단가 · 공급처 · 섬유 조성 — 여기 단가로 원단 원가를 계산해요">
            <Box className="w-5 h-5 text-indigo-600" /> 원사 라이브러리
            <span className="text-xs font-mono font-bold text-slate-500">{filtered ? `${total}/${yarnLibrary.length}` : yarnLibrary.length}</span>
          </h2>
          <button type="button" onClick={openNew} className="h-8 bg-indigo-600 text-white px-3 rounded-md hover:bg-indigo-700 flex items-center gap-1 text-xs font-bold whitespace-nowrap mr-1"><Plus className="w-3.5 h-3.5" /> 새 원사</button>
          <FilterSelect value={view.category} onChange={category => setF({ category })} all="분류 전체" options={categoryOptions} label="분류" className="max-w-[140px] uppercase" />
          <FilterSelect value={view.supplier} onChange={supplier => setF({ supplier })} all="공급처 전체" options={supplierOptions} label="공급처" title="이 업체가 공급처로 적힌 원사만 (대표가 아니어도 나와요)" className="max-w-[150px] uppercase" />
          {sameNames.size > 0 && (
            <button type="button" onClick={() => setF({ sameName: !sameNameOn })} aria-pressed={sameNameOn}
              title={`같은 이름(띄어쓰기 · 대소문자 무시)으로 두 번 이상 저장된 원사예요. 쓰지 않는 쪽을 지우거나 이름을 바꿔 주세요. 누르면 ${sameNameOn ? '모두 보기' : '이 원사만 모아 보기'}`}
              className={sameNameOn ? `${filterCls(true)} px-2 flex items-center gap-1 whitespace-nowrap` : `${HEAD_BTN} bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100`}>
              <AlertTriangle className="w-3.5 h-3.5" /> 같은 이름 {sameNameTotal}개
            </button>
          )}
          <select value={view.sort} onChange={e => setF({ sort: e.target.value })} className={filterCls(false)} aria-label="정렬" title="번수로 찾으면(예: 75D · 30수) 이름순에서는 굵기가 가까운 원사가 먼저예요">
            {YARN_SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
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
              <input type="text" value={view.text} onChange={e => setF({ text: e.target.value })} placeholder="원사명 · 공급처 · 섬유 · 번수 · 메모" aria-label="원사 찾기"
                title="원사명 · 분류 · 공급처 · 섬유(예: NYLON) · 번수(예: 75D · 30수 · 2/48Nm) · 메모로 찾아요. 띄어 쓰면 모두 맞는 원사만"
                className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
            </span>
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="원사 라이브러리 표" />
            <DropMenu width={270} className={`${HEAD_BTN} bg-white border-slate-200 text-slate-700 hover:bg-slate-50`} items={[
              { key: 'bulk', icon: Truck, label: '업체별 일괄변경', desc: '고른 업체의 모든 원사 운반비 · 수입 지정을 한 번에', onPick: () => setBulkOpen(true) },
              openImportFreight && { key: 'freight', icon: Settings, label: '수입 운반비', desc: '수입 원사 운반비 — 국가별 kg 구간 금액 (원가 설정)', onPick: openImportFreight },
              openSupplierManager && { key: 'supplier', icon: Factory, label: '업체 관리', desc: '원사 창에서 고르는 공급처 목록 — 추가 · 삭제', onPick: openSupplierManager },
              { key: 'category', icon: Tags, label: '분류 관리', desc: '분류 추가 · 이름 바꾸기 · 합치기 · 삭제', onPick: () => setIsCategoryModalOpen(true) },
              { key: 'excel', icon: Upload, label: '엑셀로 한꺼번에 등록', desc: '양식을 내려받아 채운 뒤 올려요', onPick: () => setIsYarnBulkModalOpen(true) },
              { key: 'backup', icon: Database, label: '백업', desc: '원사 전부를 엑셀 파일로 내려받아요', onPick: handleBackupYarns },
            ]}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> 더보기
            </DropMenu>
          </span>
        </div>

        {/* [글자 크기] — 목록만 커짐 (PC만 · 팝업 창은 이 칸 밖이라 그대로) */}
        <div className="md:[zoom:var(--yarn-zoom)]" style={{ '--yarn-zoom': zoom }}>
          {total > 0 ? (
            <YarnList yarns={pageSlice(shown, view.page, YARN_PAGE_SIZE).map(r => r.yarn)} sameNameOf={y => sameNames.get(yarnNameKey(y.name))?.length || 0} pickedSupplier={view.supplier}
              exchangeRates={exchangeRates} costSettings={costSettings} act={act}
              footer={<Pager page={view.page} total={total} size={YARN_PAGE_SIZE} onPage={goPage} label="원사 목록" className="border-t border-slate-200 py-1.5" />} />
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 py-12 text-center text-slate-500">
              <Box className="w-9 h-9 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-bold">{filtered ? '찾는 원사가 없어요' : '등록된 원사가 없어요'}</p>
              {filtered
                ? <button type="button" onClick={clearFilters} className="mt-2 h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50">찾기 · 거르기 지우기</button>
                : <p className="text-xs mt-1">위 [+ 새 원사]로 등록해요</p>}
            </div>
          )}
        </div>
      </div>

      {(adding || editingYarnId) && (
        <YarnEditModal yarnInput={yarnInput} setYarnInput={setYarnInput} editingYarnId={editingYarnId} yarnLibrary={yarnLibrary} categories={categories} yarnSuppliers={yarnSuppliers} supplierActs={supplierActs}
          exchangeRates={exchangeRates} costSettings={costSettings} onSave={handleSaveYarn} onClose={closeForm} onManageSuppliers={openSupplierManager} onOpenImportFreight={openImportFreight} />
      )}
      {bulkOpen && <YarnBulkModal yarnLibrary={yarnLibrary} costSettings={costSettings} saveBatchToCloud={saveBatchToCloud} onClose={() => setBulkOpen(false)} />}
    </>
  );
};
