import React, { useState, useEffect, useMemo } from 'react';
import { X, Database, Upload, Factory, History, Plus, Save, Settings, Search, Edit2, Trash2, Truck, Check, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { YarnLibraryRow } from '../components/yarn/YarnLibraryRow';
import { MobileYarnCard } from '../components/yarn/MobileYarnCard';
import { YarnFiberEditor } from '../components/yarn/YarnFiberEditor';
import { SearchableSelect } from '../components/common/SearchableSelect';
import { num, usd, yarnNameKey, cleanYarnName, describeYarn, checkYarnNameDuplicate, groupSameNameYarns } from '../utils/helpers';
import { isImportSupplier, findImportCountry, describeImportBrackets } from '../utils/costModel';

const PAGE_SIZE = 30; // 1페이지당 원사 수 (로드 성능)

// 업체별 일괄변경 모드 — 운반비 금액(국내) / 수입사 지정(국가) / 수입 해제
const BULK_MODES = [
  { key: 'freight', label: '운반비 금액 변경', desc: '국내 업체 운반비(원/kg)를 한 번에 바꿔요' },
  { key: 'import', label: '수입사로 지정', desc: '운반비가 원가 설정의 국가별 kg 구간으로 계산돼요' },
  { key: 'domestic', label: '수입 해제', desc: '원사마다 입력해 둔 운반비 금액으로 돌아가요' },
];

export const YarnLibraryPage = ({
  filteredYarns,
  editingYarnId,
  resetYarnForm,
  handleBackupYarns,
  setIsYarnBulkModalOpen,
  yarnInput,
  setYarnInput,
  dynamicCategories,
  handleAddSupplier,
  handleSupplierChange,
  handleDeleteHistoryItem,
  handleRemoveSupplier,
  handleSaveYarn,
  yarnFilterCategory,
  setYarnFilterCategory,
  setIsCategoryModalOpen,
  yarnSearchTerm,
  setYarnSearchTerm,
  yarnFilterSupplier,
  setYarnFilterSupplier,
  uniqueSuppliers,
  handleEditYarn,
  handleDeleteYarn,
  yarnLibrary,
  setYarnLibrary,
  exchangeRates,
  yarnSuppliers = [],       // 원사 업체(공급처) 마스터 — 견적 거래처와 별도
  setActiveMasterModal,     // 업체 목록 관리 모달 오픈용
  yarnPage = 0,
  setYarnPage,
  costSettings = null,      // 원가 설정 — 수입 국가·kg 구간 운반비
  onOpenCostSettings,       // (focus) => 원가 설정 열기. 'importFreight' 면 수입 원사 운반비로 스크롤
  saveBatchToCloud,         // 일괄 저장 (App) — 성공 true / 실패 false
}) => {
  const [isYarnFormModalOpen, setIsYarnFormModalOpen] = useState(false);
  const [isBulkFreightModalOpen, setIsBulkFreightModalOpen] = useState(false);
  const [selectedBulkSuppliers, setSelectedBulkSuppliers] = useState([]);
  const [bulkFreightAmount, setBulkFreightAmount] = useState('');
  const [bulkMode, setBulkMode] = useState('freight');
  const [bulkCountryId, setBulkCountryId] = useState('');

  const importCountries = costSettings?.importCountries || [];
  const openImportFreightSettings = () => onOpenCostSettings && onOpenCostSettings('importFreight');

  // 업체명 → 수입 국가 이름들 (일괄변경 모달에 현재 수입 지정 상태 표시용)
  const importStatusBySupplier = useMemo(() => {
    const map = {};
    (yarnLibrary || []).forEach(y => (y.suppliers || []).forEach(s => {
      if (!isImportSupplier(s)) return;
      const key = String(s.name || '').toUpperCase();
      if (!map[key]) map[key] = new Set();
      map[key].add(findImportCountry(costSettings, s.importCountry).name);
    }));
    return map;
  }, [yarnLibrary, costSettings]);

  // 외부(다른 뷰)에서 수정 요건 발생 시 모달 오픈 — 수정할 원사가 정해지면(다른 화면에서 넘어와도) 창을 엶
  //  (원사를 고르는 곳이 여러 화면이라 이 화면에서 한 번에 처리 — 의도한 effect)
  useEffect(() => {
    if (editingYarnId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsYarnFormModalOpen(true);
    }
  }, [editingYarnId]);

  const handleOpenAddYarn = () => {
    resetYarnForm();
    setIsYarnFormModalOpen(true);
  };

  const handleCloseYarnModal = () => {
    resetYarnForm();
    setIsYarnFormModalOpen(false);
  };

  // [저장 규약] await 후 성공(true)일 때만 모달을 닫음. 실패 시 입력값 보존.
  const handleSaveModalYarn = async () => {
    const ok = await handleSaveYarn();
    if (ok) setIsYarnFormModalOpen(false);
  };

  // 원사 업체(공급처) 목록 관리 모달 열기
  const openYarnSupplierManager = () => {
    if (!setActiveMasterModal) return;
    setActiveMasterModal({
      key: 'yarnSuppliers',
      title: '원사 업체(공급처) 관리',
      description: '여기에 원사 업체를 등록해 두면, 원사 등록 시 목록에서 정확하게 검색·선택할 수 있습니다. (견적 거래처와는 별도로 관리됩니다)',
      icon: Factory,
    });
  };

  // 공급처 선택 옵션: 등록 업체(yarnSuppliers) + 현재 원사에 이미 들어있는 이름(레거시)까지 합쳐 항상 표시되게 함
  const supplierOptions = useMemo(() => {
    const set = new Set();
    (yarnSuppliers || []).forEach(s => { const u = String(s || '').trim().toUpperCase(); if (u) set.add(u); });
    (yarnInput.suppliers || []).forEach(s => { const u = String(s.name || '').trim().toUpperCase(); if (u) set.add(u); });
    return [...set].sort().map(n => ({ id: n, name: n }));
  }, [yarnSuppliers, yarnInput.suppliers]);

  // --- 같은 이름 원사 (대소문자·띄어쓰기 무시 — 대표님 결정 2026-11-16) ---
  //  원사명 칸 아래 안내: 같은 이름 원사가 있으면 빨간 글자(저장 막힘), 예전부터 겹쳐 있던 원사를 이름 그대로 고치는 중이면 노란 글자(저장됨)
  const nameDup = useMemo(
    () => checkYarnNameDuplicate(yarnLibrary, yarnInput.name, editingYarnId),
    [yarnLibrary, yarnInput.name, editingYarnId]
  );
  const nameDupSpelledDiff = nameDup.others.some(o => cleanYarnName(o.name) !== cleanYarnName(yarnInput.name));
  //  목록: 이미 같은 이름으로 저장된 원사에 '같은 이름 N개' 표시 + 제목 옆 [모아 보기]
  const sameNameGroups = useMemo(() => groupSameNameYarns(yarnLibrary), [yarnLibrary]);
  const sameNameTotal = useMemo(() => [...sameNameGroups.values()].reduce((sum, g) => sum + g.length, 0), [sameNameGroups]);
  const sameNameCountOf = (y) => sameNameGroups.get(yarnNameKey(y.name))?.length || 0;
  const [showSameNameOnly, setShowSameNameOnly] = useState(false);
  const sameNameOnly = showSameNameOnly && sameNameGroups.size > 0; // 다 정리하면 저절로 전체 보기로
  const listYarns = useMemo(() => (sameNameOnly
    ? filteredYarns.filter(y => sameNameGroups.has(yarnNameKey(y.name)))
      .sort((a, b) => yarnNameKey(a.name).localeCompare(yarnNameKey(b.name))) // 같은 이름끼리 붙여서
    : filteredYarns), [sameNameOnly, filteredYarns, sameNameGroups]);
  const toggleSameNameOnly = () => {
    setShowSameNameOnly(v => !v);
    if (setYarnPage) setYarnPage(0);
  };

  // --- 페이지네이션 계산 ---
  const total = listYarns.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(Math.max(0, yarnPage), totalPages - 1);
  const pageYarns = listYarns.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const rangeStart = total === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, safePage * PAGE_SIZE + PAGE_SIZE);
  const goPage = (p) => setYarnPage && setYarnPage(Math.min(Math.max(0, p), totalPages - 1));

  // 현재 페이지 주변 최대 7개 번호
  const pageNums = () => {
    const nums = [];
    let s = Math.max(0, safePage - 3);
    let e = Math.min(totalPages - 1, s + 6);
    s = Math.max(0, e - 6);
    for (let i = s; i <= e; i++) nums.push(i);
    return nums;
  };

  const Pagination = totalPages > 1 && (
    <div className="flex items-center justify-between mt-4 px-1">
      <span className="text-xs text-slate-500">{rangeStart}–{rangeEnd} / 총 {total}개</span>
      <div className="flex items-center gap-1">
        <button onClick={() => goPage(safePage - 1)} disabled={safePage === 0} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronLeft className="w-4 h-4" /></button>
        {pageNums().map(n => (
          <button key={n} onClick={() => goPage(n)} className={`min-w-[32px] h-8 px-2 rounded-lg text-sm font-bold transition-colors ${n === safePage ? 'bg-blue-600 text-white shadow' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{n + 1}</button>
        ))}
        <button onClick={() => goPage(safePage + 1)} disabled={safePage >= totalPages - 1} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"><ChevronRight className="w-4 h-4" /></button>
      </div>
    </div>
  );

  // --- 업체별 일괄 업데이트 모달 로직 ---
  const handleOpenBulkModal = () => {
    const suppliersList = uniqueSuppliers.filter(s => s !== 'All');
    setSelectedBulkSuppliers(suppliersList); // 오픈 시 전체 선택 (사용자 편의)
    setBulkFreightAmount('');
    setBulkMode('freight');
    setBulkCountryId(findImportCountry(costSettings).id); // 기본 국가 (중국)
    setIsBulkFreightModalOpen(true);
  };

  const toggleBulkSupplier = (sup) => {
    setSelectedBulkSuppliers(prev =>
      prev.includes(sup) ? prev.filter(s => s !== sup) : [...prev, sup]
    );
  };

  const selectAllBulkSuppliers = () => setSelectedBulkSuppliers(uniqueSuppliers.filter(s => s !== 'All'));
  const deselectAllBulkSuppliers = () => setSelectedBulkSuppliers([]);

  // 모드별로 선택한 업체의 공급처 줄을 한 번에 바꿈: 운반비 금액 / 수입사 지정(국가) / 수입 해제
  //  [저장 규약] 저장 성공(true)일 때만 목록 갱신·모달 닫기. 실패 시 App이 토스트, 모달 유지
  const executeBulkFreightUpdate = async () => {
    if (selectedBulkSuppliers.length === 0) {
      window.alert('일괄 적용할 업체(공급처)를 최소 1개 이상 선택해 주세요.');
      return;
    }
    const names = selectedBulkSuppliers.join(', ');
    let patch;
    let confirmMsg;
    let doneMsg;
    if (bulkMode === 'freight') {
      const freightValue = Number(bulkFreightAmount);
      if (bulkFreightAmount === '' || isNaN(freightValue) || freightValue < 0) {
        window.alert('올바른 금액을 숫자로만 입력해 주세요.');
        return;
      }
      patch = { freight: freightValue };
      confirmMsg = `선택한 업체(${names})에 대하여 운반비를 ￦${num(freightValue)}(으)로 일괄 변경하시겠습니까?\n(수입사로 지정된 줄은 수입을 해제했을 때 이 금액이 쓰여요)`;
      doneMsg = '선택된 업체의 운반비 일괄 변경이 완료되었습니다.';
    } else if (bulkMode === 'import') {
      const country = findImportCountry(costSettings, bulkCountryId);
      patch = { isImport: true, importCountry: country.id };
      confirmMsg = `선택한 업체(${names})를 수입사(${country.name})로 지정하시겠습니까?\n운반비가 원가 설정의 '${country.name}' kg 구간으로 계산돼요.`;
      doneMsg = `선택된 업체를 수입사(${country.name})로 지정했습니다.\n관세는 바뀌지 않았어요 — 원사마다 관세(%)가 맞는지 확인해 주세요.`;
    } else {
      patch = { isImport: false };
      confirmMsg = `선택한 업체(${names})의 수입사 지정을 해제하시겠습니까?\n운반비는 원사마다 입력해 둔 금액으로 돌아가요.`;
      doneMsg = '선택된 업체의 수입사 지정을 해제했습니다.\n관세는 바뀌지 않았어요 — 관세가 남은 원사는 목록에 \'원가 확인\'으로 보여요. 국내 원사면 0으로 고쳐 주세요.';
    }
    if (!window.confirm(confirmMsg)) return;

    const updatedYarns = [];
    const updatedLibrary = yarnLibrary.map(yarn => {
      let hasChanges = false;
      const newSuppliers = (yarn.suppliers || []).map(sup => {
        if (selectedBulkSuppliers.includes(String(sup.name || '').toUpperCase())) {
          hasChanges = true;
          return { ...sup, ...patch };
        }
        return sup;
      });

      if (hasChanges) {
        const newYarn = { ...yarn, suppliers: newSuppliers };
        updatedYarns.push(newYarn);
        return newYarn;
      }
      return yarn;
    });

    if (updatedYarns.length === 0) {
      setIsBulkFreightModalOpen(false);
      window.alert('변경할 항목이 없습니다.');
      return;
    }
    const ok = await saveBatchToCloud('yarns', updatedYarns);
    if (!ok) return;
    setYarnLibrary(updatedLibrary);
    setIsBulkFreightModalOpen(false);
    window.alert(doneMsg);
  };

  return (
    <div className="max-w-[1500px] mx-auto space-y-6 w-full print:hidden">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-bold text-slate-800">원사 라이브러리 ({total}개)</h2>
          {sameNameGroups.size > 0 && (
            <button
              onClick={toggleSameNameOnly}
              title="같은 이름(띄어쓰기·대소문자 무시)으로 두 번 이상 저장된 원사예요. 쓰지 않는 쪽을 지우거나 이름을 바꿔 주세요."
              className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${sameNameOnly ? 'bg-amber-500 border-amber-500 text-white' : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'}`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> 같은 이름 원사 {sameNameTotal}개 · {sameNameOnly ? '전체 보기' : '모아 보기'}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 items-center w-full sm:w-auto">
          <button onClick={handleOpenAddYarn} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-slate-800 transition-colors shadow-sm whitespace-nowrap"><Plus className="w-4 h-4" /> 새 원사 등록</button>

          <div className="flex bg-white border border-slate-200 rounded-lg overflow-hidden shrink-0 shadow-sm w-full sm:w-auto mt-2 sm:mt-0">
            <button onClick={openYarnSupplierManager} className="flex-1 sm:flex-none justify-center items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-50 border-r border-slate-200 text-sm font-bold flex"><Factory className="w-4 h-4 text-slate-400" /> 업체 관리</button>
            <button onClick={handleOpenBulkModal} className="flex-1 sm:flex-none justify-center items-center gap-2 px-3 py-2 text-emerald-700 hover:bg-emerald-50 border-r border-slate-200 text-sm font-bold flex"><Truck className="w-4 h-4 text-emerald-500" /> 업체별 일괄변경</button>
            {/* 폰에선 버튼 줄이 좁아 숨김 — 원사 수정 창의 [구간 금액 수정]·원단 관리의 [원가 설정]으로 열 수 있음 */}
            {onOpenCostSettings && (
              <button onClick={openImportFreightSettings} title="수입 원사 운반비 — 국가별 kg 구간 금액 (원가 설정)" className="hidden sm:flex sm:flex-none justify-center items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-50 border-r border-slate-200 text-sm font-bold whitespace-nowrap"><Settings className="w-4 h-4 text-emerald-500" /> 수입 운반비</button>
            )}
            <button onClick={handleBackupYarns} className="flex-1 sm:flex-none justify-center items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-50 border-r border-slate-200 text-sm font-bold flex"><Database className="w-4 h-4 text-blue-500" /> 백업</button>
            <button onClick={() => setIsYarnBulkModalOpen(true)} className="flex-1 sm:flex-none justify-center items-center gap-2 px-3 py-2 text-emerald-700 hover:bg-emerald-50 text-sm font-bold flex"><Upload className="w-4 h-4" /> 엑셀 등록</button>
          </div>
        </div>
      </div>

      {/* 검색 및 필터 영역 */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-6 flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative flex-1 w-full md:max-w-xl">
          <input
            type="text"
            placeholder="찾으시는 원사명이나 메모를 검색해 보세요..."
            value={yarnSearchTerm}
            onChange={(e) => setYarnSearchTerm(e.target.value.toUpperCase())}
            className="w-full pl-12 pr-4 py-3 border-2 border-slate-200 rounded-xl outline-none text-base font-bold bg-slate-50 focus:bg-white focus:border-blue-500 transition-all uppercase placeholder:normal-case placeholder:font-normal"
          />
          <Search className="w-6 h-6 text-slate-400 absolute left-4 top-3" />
          {yarnSearchTerm && (
            <button onClick={() => setYarnSearchTerm('')} className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 bg-slate-200 rounded-full p-0.5">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <select value={yarnFilterCategory} onChange={(e) => setYarnFilterCategory(e.target.value)} className="bg-white border border-slate-200 text-sm font-bold text-slate-600 rounded-lg px-4 py-3 outline-none shadow-sm cursor-pointer hover:border-slate-300 transition-colors uppercase shrink-0">
            <option value="All">전체 카테고리</option>
            {dynamicCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
          <select value={yarnFilterSupplier} onChange={(e) => setYarnFilterSupplier(e.target.value)} className="bg-white border border-slate-200 text-sm font-bold text-slate-600 rounded-lg px-4 py-3 outline-none shadow-sm cursor-pointer hover:border-slate-300 transition-colors uppercase shrink-0">
            {uniqueSuppliers.map(sup => <option key={sup} value={sup}>{sup === 'All' ? '모든 공급처' : sup}</option>)}
          </select>
          <button onClick={() => setIsCategoryModalOpen(true)} className="px-3 py-3 bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-lg text-sm font-bold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap">
            <Settings className="w-4 h-4" /> 카테고리
          </button>
        </div>
      </div>

      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[1000px]">
          <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-tight text-[13px]">
            <tr>
              <th className="px-6 py-3 w-28">Category</th>
              <th className="px-6 py-3">Yarn Name</th>
              <th className="px-6 py-3">Suppliers</th>
              <th className="px-6 py-3 text-right">Price(Exp) (/kg)</th>
              <th className="px-6 py-3 text-right">Tariff</th>
              <th className="px-6 py-3 text-right">Freight(￦) (/kg)</th>
              <th className="px-6 py-3 text-right text-blue-800">Price(Dom) (/kg)</th>
              <th className="px-6 py-3 text-center whitespace-nowrap">단가 수정일</th>
              <th className="px-6 py-3">Remarks</th>
              <th className="px-6 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageYarns.map((y) => (
              <YarnLibraryRow
                key={y.id}
                y={y}
                sameNameCount={sameNameCountOf(y)}
                exchangeRates={exchangeRates}
                handleEditYarn={(yarn) => { handleEditYarn(yarn); setIsYarnFormModalOpen(true); }}
                handleDeleteYarn={handleDeleteYarn}
                yarnLibrary={yarnLibrary}
                setYarnLibrary={setYarnLibrary}
                costSettings={costSettings}
              />
            ))}
            {total === 0 && <tr><td colSpan="10" className="p-16 text-center text-slate-500 font-medium">검색 결과가 없거나 등록된 원사가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>

      {/* 모바일 뷰 카드 리스트 */}
      <div className="md:hidden space-y-4 pb-2">
        {pageYarns.map((y) => (
          <MobileYarnCard
            key={y.id}
            y={y}
            sameNameCount={sameNameCountOf(y)}
            exchangeRates={exchangeRates}
            handleEditYarn={(yarn) => { handleEditYarn(yarn); setIsYarnFormModalOpen(true); }}
            handleDeleteYarn={handleDeleteYarn}
            yarnLibrary={yarnLibrary}
            setYarnLibrary={setYarnLibrary}
            costSettings={costSettings}
          />
        ))}
        {total === 0 && (
          <div className="bg-white rounded-xl p-8 text-center border border-slate-200 shadow-sm">
            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100">
              <Search className="w-8 h-8 text-slate-300" />
            </div>
            <p className="text-sm font-extrabold text-slate-700 mb-1">등록된 원사가 없습니다.</p>
            <p className="text-[11px] text-slate-400">검색 조건을 변경하거나 새 원사를 등록해주세요.</p>
          </div>
        )}
      </div>

      {Pagination}

      {/* 원사 등록/수정 모달 (Modal) */}
      {isYarnFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm transition-opacity">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">

            {/* Modal Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                {editingYarnId ? <Edit2 className="w-5 h-5 text-yellow-600" /> : <Plus className="w-5 h-5 text-blue-600" />}
                {editingYarnId ? '원사 정보 수정' : '새 원사 등록'}
              </h3>
              <button onClick={handleCloseYarnModal} className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto hidden-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="flex gap-4">
                  <div className="w-1/3">
                    <label className="text-xs font-bold text-slate-500 mb-1 block">Category <span className="text-red-500">*</span></label>
                    <select value={yarnInput.category || ''} onChange={e => setYarnInput({ ...yarnInput, category: e.target.value })} className="w-full border rounded-lg px-3 py-2.5 text-sm bg-slate-50 font-bold text-slate-700 uppercase cursor-pointer focus:border-blue-500 focus:bg-white transition-colors outline-none">
                      <option value="" disabled>분류 선택</option>
                      {dynamicCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="text-xs font-bold text-slate-500 mb-1 block">원사명 <span className="text-red-500">*</span></label>
                    <input type="text" value={yarnInput.name} onChange={e => setYarnInput({ ...yarnInput, name: e.target.value.toUpperCase() })} className={`w-full border rounded-lg px-3 py-2.5 text-sm font-bold uppercase focus:bg-white bg-slate-50 transition-colors outline-none ${nameDup.blocked ? 'border-red-400 focus:border-red-500' : 'focus:border-blue-500'}`} placeholder="예: 2/48 WOOL" />
                    {/* 같은 이름 원사 안내 — 빨강: 저장 막힘 / 노랑: 예전부터 겹쳐 있던 원사를 이름 그대로 고치는 중 (저장됨) */}
                    {nameDup.others.length > 0 && (
                      <div className={`mt-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${nameDup.blocked ? 'bg-red-50 border-red-200 text-red-700' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                        <div className="font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {nameDup.blocked ? '이미 있는 원사예요:' : '같은 이름 원사가 또 있어요:'}
                        </div>
                        {nameDup.others.map(o => <div key={o.id} className="ml-[18px] font-bold">{describeYarn(o)}</div>)}
                        <div className="ml-[18px] mt-0.5">
                          {nameDup.blocked
                            ? '이름을 바꾸거나, 목록에서 그 원사를 수정해 주세요.'
                            : '예전부터 이름이 겹쳐 있던 원사예요. 이름을 그대로 두면 저장돼요.'}
                        </div>
                        {nameDup.blocked && nameDupSpelledDiff && (
                          <div className="ml-[18px] mt-0.5 text-red-500">띄어쓰기·대소문자가 달라도 같은 이름으로 봐요.</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block">특이사항 (메모)</label>
                  <input type="text" value={yarnInput.remarks} onChange={e => setYarnInput({ ...yarnInput, remarks: e.target.value })} className="w-full border rounded-lg px-3 py-2.5 text-sm focus:border-blue-500 focus:bg-white bg-slate-50 transition-colors outline-none" placeholder="공용 메모 입력..." />
                </div>
              </div>

              {/* 섬유 조성 — 원단 섬유 혼용률 계산용 (2026-11-29) */}
              <YarnFiberEditor
                yarnName={yarnInput.name}
                fibers={yarnInput.fibers}
                onChange={(fibers) => setYarnInput(prev => ({ ...prev, fibers }))}
              />

              <div className="bg-slate-50/80 p-5 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-4">
                  <span className="font-bold text-sm text-slate-700 flex items-center gap-2"><Factory className="w-4 h-4 text-slate-400" /> 공급처(Supplier) 단가 관리</span>
                  <div className="flex gap-2">
                    <button onClick={openYarnSupplierManager} className="text-xs bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg font-bold shadow-sm hover:bg-slate-50 transition-colors active:scale-95 flex items-center gap-1"><Settings className="w-3.5 h-3.5" /> 업체 목록 관리</button>
                    <button onClick={handleAddSupplier} className="text-xs bg-white border border-emerald-200 text-emerald-700 px-3 py-1.5 rounded-lg font-bold shadow-sm hover:bg-emerald-50 transition-colors active:scale-95">+ 공급처 추가</button>
                  </div>
                </div>

                <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2 overflow-x-hidden min-w-[700px] md:min-w-0">
                  {yarnInput.suppliers.map((sup) => {
                    // 수입사: 운반비 칸 대신 수입 국가 선택 → 원가 설정의 국가별 kg 구간 운반비
                    const isImport = isImportSupplier(sup);
                    const country = isImport ? findImportCountry(costSettings, sup.importCountry) : null;
                    const keptFreight = Number(sup.freight) || 0;
                    return (
                    <div key={sup.id} className={`flex flex-col gap-2 bg-white p-3.5 rounded-xl border shadow-sm relative transition-all ${sup.isDefault ? 'border-blue-300 ring-2 ring-blue-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <div className="flex flex-nowrap gap-3 items-start">
                        <div className="flex flex-col items-center justify-center w-12 shrink-0 h-[38px] bg-slate-50 rounded-lg border border-slate-100 cursor-pointer hover:bg-slate-100 mt-5 transition-colors" onClick={() => handleSupplierChange(sup.id, 'isDefault', true)} title="기본(대표) 업체로 설정">
                          <label className="text-[10px] text-slate-500 font-bold cursor-pointer">대표</label>
                          <input type="radio" name="defaultSup" checked={sup.isDefault} readOnly className="w-3.5 h-3.5 text-blue-600 cursor-pointer" />
                        </div>
                        <div className="flex-1 min-w-[150px]">
                          <label className="text-[10px] text-slate-500 font-bold mb-1 block">업체명 (등록 업체에서 선택)</label>
                          <SearchableSelect
                            value={sup.name || ''}
                            options={supplierOptions}
                            onChange={(val) => handleSupplierChange(sup.id, 'name', val)}
                            placeholder="업체 검색·선택"
                          />
                        </div>
                        <div className="w-20 shrink-0">
                          <label className="text-[10px] text-slate-500 font-bold mb-1 block">화폐</label>
                          <select value={sup.currency} onChange={e => handleSupplierChange(sup.id, 'currency', e.target.value)} className="w-full border border-slate-200 bg-slate-50 rounded-lg px-2 py-2 text-sm font-bold focus:border-blue-500 outline-none">
                            <option value="KRW">KRW</option>
                            <option value="USD">USD</option>
                          </select>
                        </div>
                        <div className="w-28 shrink-0">
                          <label className="text-[10px] text-slate-500 font-bold mb-1 block">단가 (/kg)</label>
                          <input type="number" value={sup.price} onChange={e => handleSupplierChange(sup.id, 'price', e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-right font-mono font-bold focus:border-blue-500 outline-none bg-slate-50 focus:bg-white" placeholder="0" />
                        </div>
                        <div className="w-20 shrink-0">
                          <label className="text-[10px] text-blue-500 font-bold mb-1 block">관세(%)</label>
                          <input type="number" value={sup.tariff} onChange={e => handleSupplierChange(sup.id, 'tariff', e.target.value)} className="w-full border border-blue-200 bg-blue-50 rounded-lg px-2 py-2 text-sm text-right text-blue-700 font-bold focus:border-blue-500 outline-none" />
                        </div>
                        <div
                          className={`flex flex-col items-center justify-center w-12 shrink-0 h-[38px] rounded-lg border cursor-pointer mt-5 transition-colors ${isImport ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-100 hover:bg-slate-100'}`}
                          onClick={() => handleSupplierChange(sup.id, 'isImport', !isImport)}
                          title="수입사면 체크 — 운반비가 원가 설정의 국가별 kg 구간으로 계산돼요"
                        >
                          <label className={`text-[10px] font-bold cursor-pointer ${isImport ? 'text-emerald-700' : 'text-slate-500'}`}>수입</label>
                          <input type="checkbox" checked={isImport} readOnly className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer pointer-events-none" />
                        </div>
                        <div className="w-24 shrink-0 flex flex-col">
                          {isImport ? (
                            <>
                              <label className="text-[10px] text-emerald-600 font-bold mb-1 block">수입 국가</label>
                              <select value={country.id} onChange={e => handleSupplierChange(sup.id, 'importCountry', e.target.value)} className="w-full border border-emerald-300 bg-emerald-50 rounded-lg px-2 py-2 text-sm font-bold text-emerald-800 focus:border-emerald-500 outline-none">
                                {!importCountries.some(c => c.id === country.id) && <option value={country.id}>{country.name}</option>}
                                {importCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </select>
                            </>
                          ) : (
                            <>
                              <label className="text-[10px] text-emerald-500 font-bold mb-1 block whitespace-nowrap">운반비(￦) (/kg)</label>
                              <input type="number" value={sup.freight} onChange={e => handleSupplierChange(sup.id, 'freight', e.target.value)} className="w-full border border-emerald-200 bg-emerald-50 rounded-lg px-2 py-2 text-sm text-right text-emerald-700 font-bold focus:border-emerald-500 outline-none" />
                            </>
                          )}
                        </div>
                        {yarnInput.suppliers.length > 1 && (
                          <button onClick={() => handleRemoveSupplier(sup.id)} className="w-10 h-[38px] mt-5 flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 transition-colors shrink-0" title="업체 삭제">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {isImport && (
                        <div className="ml-[60px] bg-emerald-50/60 border border-emerald-100 p-2.5 rounded-lg flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1"><Truck className="w-3 h-3" /> {country.name} 운반비 (원사 kg 구간)</span>
                          {describeImportBrackets(country).map(b => (
                            <span key={b.label} className="text-[11px] font-mono text-slate-700 whitespace-nowrap"><span className="font-sans text-slate-400">{b.label}</span> ￦{num(b.perKg)}</span>
                          ))}
                          {keptFreight > 0 && <span className="text-[10px] text-slate-400">· 입력해 둔 운반비 ￦{num(keptFreight)}는 수입 해제 시 다시 사용</span>}
                          {!(Number(sup.tariff) > 0) && <span className="text-[11px] font-bold text-amber-700">· 관세 0%예요 — 관세가 있으면 넣어 주세요</span>}
                          {onOpenCostSettings && (
                            <button type="button" onClick={openImportFreightSettings} className="ml-auto text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1 whitespace-nowrap"><Settings className="w-3 h-3" /> 구간 금액 수정</button>
                          )}
                        </div>
                      )}

                      {sup.history && sup.history.length > 0 && (
                        <div className="ml-[60px] bg-slate-50 border border-slate-100 p-2.5 rounded-lg mt-1">
                          <p className="text-[10px] font-bold text-slate-400 mb-1.5 flex items-center gap-1"><History className="w-3 h-3" /> 단가 변경 기록 (최근 순)</p>
                          <div className="flex flex-wrap gap-2">
                            {sup.history.map((h, hIdx) => (
                              <div key={hIdx} className={`flex items-center gap-1.5 border px-2.5 py-1 rounded-md text-[11px] font-mono shadow-sm ${hIdx === 0 ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                                <span>{h.date}</span><span className="text-slate-300">|</span><span className="font-bold">{sup.currency === 'USD' ? '$' : '￦'}{sup.currency === 'USD' ? usd(h.price) : num(h.price)}</span>
                                {hIdx === 0 && <span className="text-[9px] font-sans font-bold bg-blue-100 text-blue-600 px-1 rounded ml-0.5">최신</span>}
                                <button onClick={() => handleDeleteHistoryItem(sup.id, hIdx)} className="ml-1 text-slate-300 hover:text-red-500"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                onClick={handleCloseYarnModal}
                className="px-6 py-2.5 rounded-xl font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleSaveModalYarn}
                className={`px-8 py-2.5 rounded-xl flex gap-2 items-center font-bold text-white transition-all shadow-md active:scale-95 ${editingYarnId ? 'bg-yellow-500 hover:bg-yellow-600 shadow-yellow-500/20' : 'bg-slate-900 hover:bg-slate-800'}`}
              >
                {editingYarnId ? <><Save className="w-4 h-4" /> 수정 완료</> : <><Plus className="w-4 h-4" /> 정보 등록</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 업체별 운반비·수입 일괄변경 모달 */}
      {isBulkFreightModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm transition-opacity">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Truck className="w-5 h-5 text-emerald-600" /> 업체별 운반비 · 수입 일괄변경
              </h3>
              <button onClick={() => setIsBulkFreightModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto">
              {/* 무엇을 바꿀지 */}
              <div>
                <label className="text-sm font-bold text-slate-700 mb-2 block">변경할 내용</label>
                <div className="grid grid-cols-3 gap-2">
                  {BULK_MODES.map(m => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setBulkMode(m.key)}
                      className={`px-2 py-2 rounded-lg border text-sm font-bold transition-colors ${bulkMode === m.key ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">{BULK_MODES.find(m => m.key === bulkMode)?.desc}</p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2.5">
                  <label className="text-sm font-bold text-slate-700">적용할 업체(공급처) 선택</label>
                  <div className="flex gap-2 text-xs">
                    <button onClick={selectAllBulkSuppliers} className="text-blue-600 font-bold hover:underline py-0.5">전체선택</button>
                    <span className="text-slate-300">|</span>
                    <button onClick={deselectAllBulkSuppliers} className="text-slate-500 font-bold hover:underline py-0.5">선택해제</button>
                  </div>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[36vh] overflow-y-auto">
                  {uniqueSuppliers.filter(s => s !== 'All').map(sup => {
                    const importNames = importStatusBySupplier[sup] ? [...importStatusBySupplier[sup]] : [];
                    return (
                      <label key={sup} onClick={() => toggleBulkSupplier(sup)} className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer border transition-all ${selectedBulkSuppliers.includes(sup) ? 'bg-blue-50 border-blue-200 text-blue-800' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                        <div className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${selectedBulkSuppliers.includes(sup) ? 'bg-blue-500 border-blue-500 text-white' : 'bg-white border-slate-300'}`}>
                          {selectedBulkSuppliers.includes(sup) && <Check className="w-3 h-3" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{sup}</div>
                          {importNames.length > 0 && <div className="text-[10px] font-bold text-emerald-700 truncate">수입 · {importNames.join(', ')}</div>}
                        </div>
                      </label>
                    );
                  })}
                  {uniqueSuppliers.filter(s => s !== 'All').length === 0 && (
                    <div className="col-span-full text-center text-slate-400 text-sm py-2">등록된 업체가 없습니다.</div>
                  )}
                </div>
                <p className="text-right text-[11px] text-slate-500 mt-1.5 font-medium">선택된 업체 수: <span className="text-blue-600 font-bold">{selectedBulkSuppliers.length}</span>개</p>
              </div>

              {bulkMode === 'freight' && (
                <div>
                  <label className="text-sm font-bold text-slate-700 mb-2 block">일괄 적용할 운반비 (￦) / kg</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">￦</span>
                    <input
                      type="number"
                      value={bulkFreightAmount}
                      onChange={e => setBulkFreightAmount(e.target.value)}
                      placeholder="0"
                      className="w-full border-2 border-emerald-200 rounded-xl pl-8 pr-4 py-3 text-lg font-bold text-slate-800 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50 outline-none transition-all"
                    />
                  </div>
                </div>
              )}

              {bulkMode === 'import' && (() => {
                const country = findImportCountry(costSettings, bulkCountryId);
                return (
                  <div>
                    <label className="text-sm font-bold text-slate-700 mb-2 block">수입 국가</label>
                    <select value={country.id} onChange={e => setBulkCountryId(e.target.value)} className="w-full border-2 border-emerald-200 rounded-xl px-4 py-3 text-base font-bold text-slate-800 focus:border-emerald-500 outline-none bg-white">
                      {importCountries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <div className="mt-2 bg-emerald-50/60 border border-emerald-100 rounded-lg p-2.5 flex flex-wrap gap-x-3 gap-y-1">
                      <span className="text-[10px] font-bold text-emerald-700 w-full">{country.name} 운반비 (원사 kg 구간 · 원가 설정)</span>
                      {describeImportBrackets(country).map(b => (
                        <span key={b.label} className="text-[11px] font-mono text-slate-700 whitespace-nowrap"><span className="font-sans text-slate-400">{b.label}</span> ￦{num(b.perKg)}</span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {bulkMode === 'domestic' && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                  선택한 업체의 [수입] 체크를 풀어요. 운반비는 원사마다 입력해 둔 금액(￦/kg)으로 다시 계산돼요.
                </p>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex gap-3 shrink-0">
              <button
                onClick={() => setIsBulkFreightModalOpen(false)}
                className="flex-1 py-3 rounded-xl font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={executeBulkFreightUpdate}
                className="flex-1 py-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all active:scale-95"
              >
                {bulkMode === 'import' ? '수입사로 지정' : bulkMode === 'domestic' ? '수입 해제' : '운반비 일괄 변경'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
