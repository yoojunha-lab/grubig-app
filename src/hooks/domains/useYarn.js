import { useState, useRef, useEffect } from 'react';
import { useLiveDocs } from '../useLiveDocs';
import { clampNum, todayLocalISO, cleanYarnName, checkYarnNameDuplicate, describeYarn } from '../../utils/helpers';
import { isImportSupplier, findImportCountry, defaultSupplierOf } from '../../utils/costModel';
import { normalizeFibers, fibersError } from '../../utils/fiberContent';
import { etcLinesOfCounsels } from '../../utils/etcQuoteModel';
import { mergeYarn, withPriceHistory, yarnFormOf } from '../../utils/yarnDocModel';
import { DEFAULT_SUPPLIER_TARIFF, yarnSaveWarnings } from '../../utils/yarnPriceCheck';

// GRUBIG ERP - 원사(Yarn) 도메인 로직 및 훅
//  · 공급처 줄 필드: name, currency, price, tariff(%), freight(원/kg, 국내 업체 운반비), history, isDefault
//    + isImport(수입사 체크) / importCountry(수입 국가 id) — 수입사는 freight 대신 원가 설정의 국가별 kg 구간 운반비
//    (수입 체크를 풀면 freight 값이 다시 쓰이도록 freight는 지우지 않고 보관)
//  · 창을 연 사이 다른 곳에서 바뀐 값은 그대로 두고 저장 (utils/yarnDocModel.mergeYarn — 2026-12-30)

// 새 공급처 줄 — 관세 0%에서 시작 (예전 8%는 국내 원사에 그대로 남아 내수 단가가 비싸졌음 — 2026-12-29)
const newSupplierRow = (isDefault) => ({
  id: 'sup_' + Date.now(), name: '', currency: 'KRW', price: '', tariff: DEFAULT_SUPPLIER_TARIFF, freight: 0, isImport: false, history: [], isDefault,
});

// 새 원사 창의 빈 양식
//  fibers: 섬유 조성 [{ name, pct }] — 원단 '섬유 혼용률' 계산용 (utils/fiberContent, 2026-11-29). 비어 있어도 저장됨
const emptyYarnInput = () => ({ category: '소모', name: '', remarks: '', fibers: [], suppliers: [newSupplierRow(true)] });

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

  const [yarnInput, setYarnInput] = useState(emptyYarnInput);
  const openedRef = useRef(null);   // 창을 열었을 때 값 — 저장할 때 '여기서 고친 칸'을 알아보는 기준
  const newIdRef = useRef(null);    // 새 원사 번호 — 저장이 안 돼서 다시 눌러도 같은 원사로
  const savingRef = useRef(false);  // 저장 중 잠금 (빠르게 두 번 눌러도 한 번만)
  // 저장소 원사 — 늘 지금 것으로
  const { findDoc, remember, forget } = useLiveDocs(yarnLibrary);

  const resetYarnForm = () => {
    openedRef.current = null;
    newIdRef.current = null;
    setEditingYarnId(null);
    setYarnInput(emptyYarnInput());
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
    const form = yarnFormOf(yarn);
    openedRef.current = form;
    setYarnInput(form);
    setEditingYarnId(yarn.id);
  };

  /** 저장 — 성공 true / 막히거나 실패하면 false (입력값은 그대로). 창 닫기 · 비우기는 부르는 쪽에서 */
  const handleSaveYarn = async () => {
    if (savingRef.current) { showToast('저장하는 중이에요. 잠시만 기다려 주세요.', 'info'); return false; }
    if (!cleanYarnName(yarnInput.name)) {
      showToast('원사명을 적어 주세요', 'error');
      return false;
    }

    // [두 PC] 창을 연 사이 다른 곳에서 바뀐 값은 그대로 두고, 여기서 고친 칸만 얹음 — 아래 확인은 모두 '저장될 값'으로
    const before = openedRef.current;
    const existing = editingYarnId ? findDoc(editingYarnId) : null;
    if (editingYarnId && !existing && !window.confirm('이 원사는 다른 곳에서 지워졌어요.\n지금 화면 내용으로 다시 저장할까요?')) return false;
    const { yarn: toCheck, took, clashes } = existing ? mergeYarn(yarnInput, before, existing) : { yarn: yarnInput, took: false, clashes: [] };
    // 저장 모양: 앞뒤 띄어쓰기 빼고, 여러 칸 띄어쓰기는 한 칸, 대문자
    const normalizedName = cleanYarnName(toCheck.name);

    // [중복 이름 막기] 대소문자·띄어쓰기를 무시하고 같은 이름 원사가 있으면 저장 안 함 (수정 중인 자기 자신은 뺌)
    //  예전부터 겹쳐 있던 원사는 이름을 그대로 두면 저장됨 — 대표님 결정 2026-11-16 (helpers.checkYarnNameDuplicate)
    //  원사명 칸 아래에도 같은 안내가 바로 보임 (YarnEditModal)
    const { others, blocked } = checkYarnNameDuplicate(yarnLibrary, normalizedName, editingYarnId || newIdRef.current);
    if (blocked) {
      showToast(`같은 이름의 원사가 이미 있어요: ${others.map(describeYarn).join(', ')}`, 'error');
      return false;
    }

    // 섬유 조성 — 적었으면 합계 100% · 이름 · 같은 섬유 두 줄 확인 (원사 혼용률과 같은 규칙: 100% 아니면 저장 막기)
    const fibers = normalizeFibers(toCheck.fibers);
    const fiberErr = fibersError(fibers);
    if (fiberErr) {
      showToast(fiberErr, 'error');
      return false;
    }

    if (clashes.length > 0 && !window.confirm(
      `그 사이 다른 곳에서도 이 원사의 같은 곳을 고쳤어요: ${clashes.join(' · ')}\n\n` +
      '[확인] 지금 화면 값으로 저장 (그쪽에서 고친 값은 없어져요)\n[취소] 저장하지 않고 그대로 두기'
    )) return false;

    // 수입 체크 · 관세 · 화폐를 잘못 넣은 것 같으면 물어보고 저장 (막지는 않음 — utils/yarnPriceCheck, 2026-12-29)
    const priceWarnings = yarnSaveWarnings(toCheck.suppliers);
    if (priceWarnings.length > 0
      && !window.confirm(`확인해 주세요.\n\n• ${priceWarnings.join('\n• ')}\n\n그래도 저장할까요?`)) return false;

    // 단가가 바뀐 공급처는 오늘 날짜로 단가 기록에 한 줄 — 저장소의 지금 단가와 비교 (다른 곳에서 지운 원사면 창을 열었을 때 단가와)
    const today = todayLocalISO();
    const oldSuppliers = (existing ? yarnFormOf(existing) : before)?.suppliers || [];
    const suppliers = toCheck.suppliers.map(s => withPriceHistory(
      { ...s, name: String(s.name || '').toUpperCase(), tariff: Number(s.tariff) || 0, freight: Number(s.freight) || 0 },
      oldSuppliers.find(o => String(o.id) === String(s.id)),
      today,
    ));

    if (!editingYarnId && !newIdRef.current) newIdRef.current = `y${Date.now()}`;
    // 화면에 없는 칸(나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3) — 공급처 칸이 생기기 전 원사에 있던 단가 칸은 공급처로 옮겼으니 뺌
    const { supplier: _supplier, currency: _currency, price: _price, tariff: _tariff, freight: _freight, history: _history, ...kept } = existing || {};
    const itemToSave = {
      ...kept,
      id: editingYarnId || newIdRef.current,
      name: normalizedName,
      category: String(toCheck.category).toUpperCase(),
      remarks: toCheck.remarks,
      fibers,
      suppliers,
      updatedAt: today // 단가 수정일 표시용(폴백)
    };

    // [저장 규약] await 후 성공(true)일 때만 알림 · 창 닫기. 실패 시 입력값 보존 (실패 알림은 saveDocToCloud가 띄움)
    savingRef.current = true;
    try {
      const ok = await saveDocToCloud('yarns', itemToSave);
      if (ok === false) return false;
      remember(itemToSave);
      showToast(`원사를 저장했어요.${took ? ' (그 사이 다른 곳에서 고친 값도 그대로 남겼어요)' : ''}`, 'success');
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  const handleDeleteYarn = async (id) => {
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
      forget(id);
      showToast('원사를 삭제했어요.', 'success');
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
    const currentDefault = defaultSupplierOf(yarnInput);
    const nextDefault = defaultSupplierOf({ suppliers: withoutRow(yarnInput.suppliers) });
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
            // Y2: 음수 차단 (price/tariff/freight) — clampNum으로 0 이상으로 강제. 지운 칸은 빈칸 그대로 (예전엔 0이 바로 들어가 다시 적기 불편했음)
            const numFields = ['price', 'tariff', 'freight'];
            const safeValue = field === 'name' ? String(value).toUpperCase()
              : numFields.includes(field) ? (value === '' ? '' : clampNum(value, 0, Infinity))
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
