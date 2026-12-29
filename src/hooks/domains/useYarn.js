import { useState, useRef, useEffect } from 'react';
import { clampNum, todayLocalISO, cleanYarnName, checkYarnNameDuplicate, describeYarn } from '../../utils/helpers';
import { isImportSupplier, findImportCountry } from '../../utils/costModel';
import { normalizeFibers, fibersError } from '../../utils/fiberContent';
import { etcLinesOfCounsels } from '../../utils/etcQuoteModel';
import { DEFAULT_SUPPLIER_TARIFF, yarnSaveWarnings } from '../../utils/yarnPriceCheck';

// GRUBIG ERP - 원사(Yarn) 도메인 로직 및 훅
//  · 공급처 줄 필드: name, currency, price, tariff(%), freight(원/kg, 국내 업체 운반비), history, isDefault
//    + isImport(수입사 체크) / importCountry(수입 국가 id) — 수입사는 freight 대신 원가 설정의 국가별 kg 구간 운반비
//    (수입 체크를 풀면 freight 값이 다시 쓰이도록 freight는 지우지 않고 보관)

// 새 공급처 줄 — 관세 0%에서 시작 (예전 8%는 국내 원사에 그대로 남아 내수 단가가 비싸졌음 — 2026-12-29)
const newSupplierRow = (isDefault) => ({
  id: 'sup_' + Date.now(), name: '', currency: 'KRW', price: '', tariff: DEFAULT_SUPPLIER_TARIFF, freight: 0, isImport: false, history: [], isDefault,
});

// costSettings: 원가 설정 (수입 국가 목록 — 수입 체크 시 기본 국가)
// counsels: 지우기 전 '쓰는 곳' 확인에 같이 봄 — 고객 상담 원단기타견적 (2026-12-28, 예전 가설계서 자리)
//  안 끝난 견적이 쓰면 막고, 보낸 견적(완료)은 단가가 고정돼 있어 알려만 줌
export const useYarn = (yarnLibrary, savedFabrics, saveDocToCloud, deleteDocFromCloud, showToast, designSheets, costSettings = null, counsels = []) => {
  const [editingYarnId, setEditingYarnId] = useState(null);
  // Y4: 빠른 더블클릭 삭제 race 방지 — 진행 중 yarn id (ref라 원사 행(memo)에 남은 옛 함수에서도 바로 보임)
  const deletingYarnRef = useRef(null);
  // 삭제 확인에 쓰는 최신 목록 — 원사 행은 원단·설계서가 바뀌어도 다시 그려지지 않아(memo) 옛 함수가 불릴 수 있음
  //  → 누른 순간의 최신 목록으로 '사용 중'을 판단 (그 사이 새 원단에 쓰인 원사가 지워지는 일 방지). 그리기가 끝난 뒤 갱신
  const latestRef = useRef({ savedFabrics, designSheets, counsels });
  useEffect(() => { latestRef.current = { savedFabrics, designSheets, counsels }; });

  //  fibers: 섬유 조성 [{ name, pct }] — 원단 '섬유 혼용률' 계산용 (utils/fiberContent, 2026-11-29). 비어 있어도 저장됨
  const initialYarnInput = {
    category: '소모', name: '', remarks: '', fibers: [],
    suppliers: [newSupplierRow(true)]
  };

  const [yarnInput, setYarnInput] = useState(initialYarnInput);

  const resetYarnForm = () => {
    setEditingYarnId(null);
    setYarnInput({
      category: '소모', name: '', remarks: '', fibers: [],
      suppliers: [newSupplierRow(true)]
    });
  };

  // 라이브러리에 이미 등록된 같은 업체의 수입 지정 — 없으면 null (새 업체)
  //  수입으로 지정된 줄이 하나라도 있으면 그 줄의 국가를 따름
  const knownImportStatus = (supplierName) => {
    const key = String(supplierName || '').trim().toUpperCase();
    if (!key) return null;
    const entries = (yarnLibrary || []).flatMap(y => (y.suppliers || []).filter(s => String(s.name || '').trim().toUpperCase() === key));
    if (entries.length === 0) return null;
    const imported = entries.find(isImportSupplier);
    return imported
      ? { isImport: true, importCountry: findImportCountry(costSettings, imported.importCountry).id }
      : { isImport: false };
  };

  const handleEditYarn = (yarn) => {
    const safeSuppliers = yarn.suppliers && yarn.suppliers.length > 0
      ? yarn.suppliers
      : [{ id: 'sup_legacy', name: yarn.supplier || '기본업체', currency: yarn.currency || 'KRW', price: yarn.price || 0, tariff: yarn.tariff || 0, freight: yarn.freight || 0, history: yarn.history || [], isDefault: true }];
    setYarnInput({
      category: yarn.category || '소모', name: yarn.name || '', remarks: yarn.remarks || '',
      fibers: normalizeFibers(yarn.fibers).map(f => ({ ...f })),
      suppliers: safeSuppliers,
    });
    setEditingYarnId(yarn.id);
  };

  const handleSaveYarn = async () => {
    // 저장 모양: 앞뒤 띄어쓰기 빼고, 여러 칸 띄어쓰기는 한 칸, 대문자 (띄어쓰기만 친 이름도 빈 이름으로 봄)
    const normalizedName = cleanYarnName(yarnInput.name);
    if (!normalizedName) {
      showToast('원사명을 입력해주세요', 'error');
      return false;
    }

    // [중복 이름 막기] 대소문자·띄어쓰기를 무시하고 같은 이름 원사가 있으면 저장 안 함 (수정 중인 자기 자신은 뺌)
    //  예전부터 겹쳐 있던 원사는 이름을 그대로 두면 저장됨 — 대표님 결정 2026-11-16 (helpers.checkYarnNameDuplicate)
    //  원사명 칸 아래에도 같은 안내가 바로 보임 (YarnLibraryPage)
    const { others, blocked } = checkYarnNameDuplicate(yarnLibrary, normalizedName, editingYarnId);
    if (blocked) {
      showToast(`같은 이름의 원사가 이미 있어요: ${others.map(describeYarn).join(', ')}`, 'error');
      return false;
    }

    // 섬유 조성 — 적었으면 합계 100% · 이름 · 같은 섬유 두 줄 확인 (원사 혼용률과 같은 규칙: 100% 아니면 저장 막기)
    const fibers = normalizeFibers(yarnInput.fibers);
    const fiberErr = fibersError(fibers);
    if (fiberErr) {
      showToast(fiberErr, 'error');
      return false;
    }

    // 수입 체크 · 관세 · 화폐를 잘못 넣은 것 같으면 물어보고 저장 (막지는 않음 — utils/yarnPriceCheck, 2026-12-29)
    const priceWarnings = yarnSaveWarnings(yarnInput.suppliers);
    if (priceWarnings.length > 0
      && !window.confirm(`확인해 주세요.\n\n• ${priceWarnings.join('\n• ')}\n\n그래도 저장할까요?`)) return false;

    // [Step 1] 단가 변경 자동 히스토리 기록 (변경일 = 오늘 날짜)
    const existingYarn = editingYarnId ? (yarnLibrary || []).find(y => y.id === editingYarnId) : null;
    const today = todayLocalISO();

    const suppliersWithHistory = yarnInput.suppliers.map(s => {
      const updatedSupplier = { ...s, name: String(s.name).toUpperCase(), history: [...(s.history || [])] };
      const hasPrice = s.price !== '' && s.price !== undefined && s.price !== null;

      if (existingYarn) {
        const oldSupplier = (existingYarn.suppliers || []).find(os => os.id === s.id);
        if (oldSupplier) {
          // 기존 공급처: 단가가 바뀌었을 때만 히스토리에 새 기록 추가
          if (hasPrice && Number(oldSupplier.price) !== Number(s.price)) {
            updatedSupplier.history = [{ date: today, price: Number(s.price) }, ...updatedSupplier.history];
          }
        } else {
          // 수정 중 새로 추가한 공급처: 최초 단가를 히스토리에 기록
          if (hasPrice && updatedSupplier.history.length === 0) {
            updatedSupplier.history = [{ date: today, price: Number(s.price) }];
          }
        }
      } else {
        // 새 원사 등록: 최초 단가를 히스토리에 기록
        if (hasPrice && updatedSupplier.history.length === 0) {
          updatedSupplier.history = [{ date: today, price: Number(s.price) }];
        }
      }
      return updatedSupplier;
    });

    const itemToSave = {
      id: editingYarnId || `y${Date.now()}`,
      ...yarnInput,
      name: normalizedName,
      category: String(yarnInput.category).toUpperCase(),
      fibers,
      suppliers: suppliersWithHistory,
      updatedAt: today // 단가 수정일 표시용(폴백)
    };

    // [저장 규약] await 후 성공(true)일 때만 폼 리셋·성공 토스트. 실패 시 입력값 보존.
    const ok = await saveDocToCloud('yarns', itemToSave);
    if (ok === false) return false;
    resetYarnForm();
    showToast('원사가 저장되었습니다.', 'success');
    return true;
  };

  const handleDeleteYarn = async (id, syncYarnLibraryStateCallback) => {
    // Y4: 같은 yarn 삭제가 이미 진행 중이면 무시 (빠른 더블클릭 race 방지)
    if (deletingYarnRef.current === id) return;

    // [방어] savedFabrics/fabric.yarns가 null/undefined일 때 크래시 방지 — 누른 순간의 최신 목록으로 확인
    const { savedFabrics: fabricsNow, designSheets: sheetsNow, counsels: counselsNow } = latestRef.current;
    const usesSlot = (y) => y?.yarnId && String(y.yarnId).split('::')[0] === String(id) && Number(y.ratio) > 0;
    const usesYarn = (doc) => (doc?.yarns || []).some(usesSlot);
    // [기획오류 #11 수정] 설계서에서도 원사 사용 체크 + 고객 상담 원단기타견적 (2026-12-28 — 가설계서 대신)
    const quoteLines = etcLinesOfCounsels(counselsNow);
    const used = [
      ['원단', (fabricsNow || []).filter(usesYarn).length],
      ['설계서', (sheetsNow || []).filter(usesYarn).length],
      ['고객 상담 견적(미완료)', quoteLines.open.filter(usesYarn).length],
    ].filter(([, n]) => n > 0);
    if (used.length) {
      alert(`🚨 이 원사를 쓰는 곳이 있어서 지울 수 없어요.\n\n${used.map(([label, n]) => `· ${label} ${n}개`).join('\n')}\n\n그곳에서 다른 원사로 바꾼 뒤 지워 주세요.`);
      return;
    }
    const sent = quoteLines.done.filter(usesYarn).length;
    if (!window.confirm(`이 원사와 등록된 모든 공급처 정보가 삭제됩니다. 삭제하시겠습니까?${sent ? `\n\n고객 상담에서 보낸 견적 ${sent}줄이 이 원사를 썼어요 — 적어 둔 단가는 그대로지만, 그 견적을 다시 계산하면 원사 단가가 빠져요.` : ''}`)) return;

    deletingYarnRef.current = id;
    try {
      // deleteDocFromCloud는 실패 시 false (실패 알림은 그쪽에서) → 지워졌을 때만 목록에서 뺌
      const ok = await deleteDocFromCloud('yarns', id);
      if (ok === false) return;
      if (syncYarnLibraryStateCallback) syncYarnLibraryStateCallback(id);
      showToast('삭제 완료', 'success');
    } finally {
      deletingYarnRef.current = null;
    }
  };

  // --- 공급처(Supplier) 하위 로직 ---
  const handleAddSupplier = () => {
    setYarnInput(prev => ({
      ...prev,
      suppliers: [...prev.suppliers, newSupplierRow(prev.suppliers.length === 0)]
    }));
  };

  // 공급처 줄 삭제 — 대표가 아닌 줄을 지우면 대표는 그대로, 대표 줄을 지우면 남은 첫 줄이 대표 (알림)
  //  (예전엔 어느 줄을 지워도 맨 위 줄이 대표가 돼서 원가 단가가 조용히 바뀌었음 — 2026-12-29)
  const handleRemoveSupplier = (supId) => {
    const withoutRow = (list) => {
      const rest = (list || []).filter(s => s.id !== supId);
      const defaultIdx = Math.max(0, rest.findIndex(s => s.isDefault));
      return rest.map((s, i) => ({ ...s, isDefault: i === defaultIdx }));
    };
    // 지금 대표 = 원가 계산과 같은 규칙 (대표 표시가 없는 예전 원사는 첫 줄 — costModel.buildMaterialLines)
    const list = yarnInput.suppliers || [];
    const currentDefault = list.find(s => s.isDefault) || list[0];
    const nextDefault = withoutRow(list).find(s => s.isDefault);
    setYarnInput(prev => ({ ...prev, suppliers: withoutRow(prev.suppliers) }));
    if (currentDefault?.id === supId && nextDefault) {
      showToast(`대표 공급처를 지웠어요 — 이제 대표는 '${nextDefault.name || '이름 없는 업체'}' (저장하면 이 업체 단가로 원가 계산)`, 'info');
    }
  };

  // 국내 줄이 수입으로 바뀌면 관세를 확인하라고 알림 — [수입] 체크 · 이미 수입사로 지정된 업체를 고를 때 (2026-12-29)
  const notifyImportTariff = (supId, field, value) => {
    const row = (yarnInput.suppliers || []).find(s => s.id === supId);
    if (!row || isImportSupplier(row)) return;
    const turnsImport = field === 'isImport' ? value === true
      : field === 'name' && knownImportStatus(value)?.isImport === true
        && !yarnInput.suppliers.some(s => s.id !== supId && String(s.name).toUpperCase() === String(value).toUpperCase()); // 겹친 이름은 바뀌지 않음
    if (turnsImport) showToast(`수입 원사예요 — 관세 ${Number(row.tariff) || 0}%가 맞는지 확인해 주세요`, 'info');
  };

  const handleSupplierChange = (supId, field, value) => {
    notifyImportTariff(supId, field, value);
    setYarnInput(prev => {
      // Y3: 이름 변경 시 같은 yarn 안에서 중복 검사
      if (field === 'name') {
        const newName = String(value).toUpperCase();
        const dup = (prev.suppliers || []).some(s => s.id !== supId && String(s.name).toUpperCase() === newName && newName.trim() !== '');
        if (dup) {
          showToast(`이미 존재하는 공급처명입니다: ${newName}`, 'error');
          return prev; // 변경 거부 (입력 자체 차단)
        }
      }
      return {
        ...prev, suppliers: (prev.suppliers || []).map(s => {
          if (field === 'isDefault' && value === true) return { ...s, isDefault: s.id === supId };
          if (s.id === supId) {
            // Y2: 음수 차단 (price/tariff/freight) — clampNum으로 0 이상으로 강제
            const numFields = ['price', 'tariff', 'freight'];
            const safeValue = field === 'name' ? String(value).toUpperCase()
              : numFields.includes(field) ? clampNum(value, 0, Infinity)
              : value;
            const next = { ...s, [field]: safeValue };
            // 수입 체크 시 국가가 비어 있으면 기본 국가(중국)
            if (field === 'isImport' && safeValue === true && !next.importCountry) {
              next.importCountry = findImportCountry(costSettings).id;
            }
            // 업체를 고르면 그 업체의 기존 수입 지정을 따라감 (라이브러리에 없는 새 업체면 그대로 둠)
            if (field === 'name') {
              const known = knownImportStatus(safeValue);
              if (known) {
                next.isImport = known.isImport;
                // 국내 업체로 바뀌면 국가를 비움 → 나중에 수입 체크 시 기본 국가(중국)부터
                next.importCountry = known.isImport ? known.importCountry : '';
              }
            }
            return next;
          }
          return s;
        })
      };
    });
  };

  const handleDeleteHistoryItem = (supId, hIdx) => {
    setYarnInput(prev => ({
      ...prev,
      suppliers: prev.suppliers.map(s => {
        if (s.id === supId) {
          const newHistory = [...(s.history || [])];
          newHistory.splice(hIdx, 1);
          return { ...s, history: newHistory };
        }
        return s;
      })
    }));
  };

  return {
    yarnInput, setYarnInput, editingYarnId,
    handleSaveYarn, handleEditYarn, handleDeleteYarn, resetYarnForm,
    handleAddSupplier, handleRemoveSupplier, handleSupplierChange, handleDeleteHistoryItem
  };
};
