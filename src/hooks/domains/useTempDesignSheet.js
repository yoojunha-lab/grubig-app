import { useState, useCallback } from 'react';
import { DEFAULT_KNIT_GRADE_ID, DEFAULT_PROCESS_TYPE_ID, DEFAULT_VISUAL_INSPECTOR_ID } from '../../constants/costing';
import { makeInitialCostFields } from '../../utils/costFields';
import { resolveKnitKgRate, normalizeExtraCosts, sumYarnRatio, isYarnRatioComplete, normalizeYarnSlots, clampYarnRatio } from '../../utils/costModel';
import { makeTempQuoteDefaults, normalizeTempQuoteFields } from '../../utils/tempQuoteModel';
import { makeSheetKnitExtras, makeSheetDyeExtras, makeSheetFinishExtras } from '../../utils/sheetSpec';

// [원가 개편] 다른 문서의 costInput에서 새 원가 필드를 꺼냄 — 값이 없는 옛 문서는 기본값(A · 옛 편직료 · 일반)
const pickCostAttrs = (ci = {}) => ({
  knitGrade: ci.knitGrade || DEFAULT_KNIT_GRADE_ID,
  knitKgRate: resolveKnitKgRate(ci),
  knitKgRateTiers: Array.isArray(ci.knitKgRateTiers) ? ci.knitKgRateTiers : [],
  processType: ci.processType || DEFAULT_PROCESS_TYPE_ID,
  visualInspector: ci.visualInspector || DEFAULT_VISUAL_INSPECTOR_ID, // 외관검사 검사소 (2026-12-09)
  etcCosts: normalizeExtraCosts(ci.etcCosts),
});

// GRUBIG ERP - 가설계서(Temp Design Sheet) 독립 도메인 훅
// ⚠️ 기존 useDesignSheet.js는 수정하지 않음 (사이드이펙트 차단)
// Firestore 컬렉션: tempDesignSheets (designSheets와 완전 분리)

// 가설계서 초기 입력 폼 (정식 설계서 기반, 추적 필드 제거 + buyerName 추가) — 새 가설계서 · 저장 안 한 변경 확인의 빈 양식
export const makeBlankTempInput = () => ({
  // === 가설계서 전용 식별자 ===
  buyerName: '',       // 가설계서 전용 바이어명 (정식에서는 의뢰 참조)
  fabricName: '',      // 원단명

  // === 영업 견적 시뮬레이션 · 가견적서 (가설계서 전용 — 견적서와 같은 계산, 2026-11-24) ===
  // 판매가 = 영업 기준원가 ÷ (1 − 매출이익율%) + YD당 정액 (utils/tempQuoteModel.js)
  //  · marketType: 시장 구분 'domestic' 내수 ₩ / 'export' 수출 $ (그 시장의 공통 환율로 계산)
  //  · excludeVisual · excludeChem: 외관검사 제외 · 시험성적서(이화학) 제외
  //  · quoteMarginRate · quoteMarginAdd: 6구간(300·500·700·1k·3k·5k) 매출이익율(%) · YD당 정액(원화) — 견적서 기본값으로 시작
  //  · quoteShownTiers: 가견적서에 나갈 구간 · quoteValidityOption: 유효기간 · quoteSpec: 가견적서 Spec 칸(선택)
  ...makeTempQuoteDefaults(),

  // (1) 원사 정보 (가설계서 전용: priceOverride 추가)
  // priceOverride: 가설계서에서만 사용하는 슬롯별 단가(KRW/kg) override.
  // 빈 문자열이면 yarn library 기본 공급처 가격 사용. 정식 변환 시 폐기됨.
  yarns: [
    { yarnId: '', ratio: 100, priceOverride: '' },
    { yarnId: '', ratio: 0,   priceOverride: '' },
    { yarnId: '', ratio: 0,   priceOverride: '' },
    { yarnId: '', ratio: 0,   priceOverride: '' }
  ],

  // (2) 편직 정보
  knitting: {
    factory: '',
    structure: '',
    machineType: '',
    gauge: '',
    machineInch: '',
    needleCount: '',
    hasOpenWidth: false,
    isOpenWidth: false,
    feederCount: '',
    structureDiagram: '',
    remarks: '',
    ...makeSheetKnitExtras()     // 생지 목표 · 스판 · 침 배열 (정식 설계서와 같음 — 2026-11-29)
  },

  // (3) 염가공 정보
  dyeing: {
    factory: '',
    dyedWidth: '',
    tenterWidth: '',
    tenterTemp: '',
    fabricSpeed: '',
    overFeeder: '',
    processMethod: '',
    remarks: '',
    ...makeSheetDyeExtras()      // 염색 방식 · 프리세팅
  },

  // (4) 후가공 정보
  finishing: {
    factory: '',
    type: '',
    method: '',
    remarks: '',
    ...makeSheetFinishExtras()   // 가공 후 밀도
  },

  // Cost 연동용 (기존 fabricInput 호환 구조)
  costInput: {
    widthFull: 58,
    widthCut: 56,
    gsm: 300,
    costGYd: '',
    ...makeInitialCostFields() // 원가 칸 초기값 (utils/costFields — 원단·설계서·가설계서 같음)
  }
});

/**
 * 저장된 가설계서 → 편집 창 값 (빈 칸은 새 가설계서 기본값 · 옛 원가 칸 맞춤 · 판매가 칸 6구간)
 *  편집 창(handleEditTemp)과 목록의 판매가·[PDF]·[엑셀]이 같은 값으로 계산되게 한 곳에서 (2026-11-24 리팩토링 —
 *  예전엔 목록이 저장된 문서를 그대로 계산해서, 염가공료가 비어 있는 옛 가설계서는 목록 0원 · 편집 창 8,800원처럼 달랐음)
 *  여러 번 거쳐도 같은 값 (편집 창 값을 다시 넣어도 그대로)
 */
export const toEditableTempInput = (tempSheet) => {
  const initial = makeBlankTempInput();
  if (!tempSheet) return initial;
  return {
    ...initial,
    ...tempSheet,
    knitting: { ...initial.knitting, ...(tempSheet.knitting || {}) },
    dyeing: { ...initial.dyeing, ...(tempSheet.dyeing || {}) },
    finishing: { ...initial.finishing, ...(tempSheet.finishing || {}) },
    costInput: {
      ...initial.costInput,
      ...(tempSheet.costInput || {}),
      losses: {
        tier1k: { ...initial.costInput.losses.tier1k, ...(tempSheet.costInput?.losses?.tier1k || {}) },
        tier3k: { ...initial.costInput.losses.tier3k, ...(tempSheet.costInput?.losses?.tier3k || {}) },
        tier5k: { ...initial.costInput.losses.tier5k, ...(tempSheet.costInput?.losses?.tier5k || {}) }
      },
      brandExtra: { ...initial.costInput.brandExtra, ...(tempSheet.costInput?.brandExtra || {}) },
      ...pickCostAttrs(tempSheet.costInput)
    },
    // 구버전 문서 호환: priceOverride 필드가 없는 슬롯에 기본값('')을 채워준다.
    yarns: (tempSheet.yarns || initial.yarns).map((s, i) => ({
      yarnId: '',
      ratio: i === 0 ? 100 : 0,
      priceOverride: '',
      ...(s || {})
    })),
    // 판매가·가견적서 칸 — 6구간으로 맞춤 (예전 가설계서: 1K/3K/5K 값 그대로 + 새 구간은 견적서 기본값, 시장은 내수)
    ...normalizeTempQuoteFields(tempSheet)
  };
};

export const useTempDesignSheet =(tempDesignSheets, saveDocToCloud, deleteDocFromCloud, showToast, calculateCost) => {
  const [editingTempId, setEditingTempId] = useState(null);

  // 가설계서 초기 입력 폼 — 파일 위 makeBlankTempInput (목록 화면의 판매가·가견적서도 같은 기본값을 씀)
  const getInitialTempInput = makeBlankTempInput;

  const [tempInput, setTempInput] = useState(getInitialTempInput);

  // --- 필드 변경 핸들러들 (useDesignSheet와 동일 패턴) ---

  // 최상위 필드 변경
  const handleTempChange = (e) => {
    const { name, value } = e.target;
    setTempInput(prev => ({ ...prev, [name]: value }));
  };

  // 중첩 섹션 필드 변경 (knitting.factory 등)
  const handleTempSectionChange = (section, field, value) => {
    setTempInput(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  // 원사 슬롯 변경 — functional update로 stale closure 차단
  const handleTempYarnChange = (index, field, value) => {
    let nextValue;
    if (field === 'ratio') {
      nextValue = clampYarnRatio(value); // 0~100 (음수·100 초과 막기)
    } else if (field === 'priceOverride') {
      // 빈 문자열은 그대로 둠 (override 없음) — 값이 있으면 숫자화 (음수 막기)
      nextValue = value === '' || value === null || value === undefined ? '' : Math.max(0, Number(value) || 0);
    } else {
      nextValue = String(value || '');
    }
    setTempInput(prev => {
      // 항상 4칸 이상 유지 — 건너뛴 칸에 빈 값(null)이 생겨 저장되는 일 방지
      const newYarns = normalizeYarnSlots(prev.yarns, Math.max(4, index + 1)).map(y => ({ priceOverride: '', ...y }));
      newYarns[index] = { ...newYarns[index], [field]: nextValue };
      return { ...prev, yarns: newYarns };
    });
  };

  // Cost 입력 필드 변경
  const handleTempCostInputChange = (e) => {
    const { name, value } = e.target;
    // brandExtra_tier1k → costInput.brandExtra.tier1k
    if (name.startsWith('brandExtra_')) {
      const tier = name.split('_')[1];
      setTempInput(prev => ({
        ...prev,
        costInput: {
          ...prev.costInput,
          brandExtra: { ...(prev.costInput?.brandExtra || {}), [tier]: Number(value) }
        }
      }));
      return;
    }
    setTempInput(prev => ({
      ...prev,
      costInput: {
        ...prev.costInput,
        [name]: (name === 'costGYd') ? value : Number(value)
      }
    }));
  };

  // Cost 중첩 필드(losses, brandExtra) 변경
  const handleTempCostNestedChange = (section, tier, field, value) => {
    setTempInput(prev => ({
      ...prev,
      costInput: {
        ...prev.costInput,
        [section]: {
          ...prev.costInput[section],
          [tier]: field
            ? { ...prev.costInput[section][tier], [field]: Number(value) }
            : Number(value)
        }
      }
    }));
  };

  // 폼 리셋
  const resetTempForm = () => {
    setTempInput(getInitialTempInput());
    setEditingTempId(null);
  };

  // --- CRUD ---

  // 저장 (새로 생성 or 수정)
  // [버그수정] 저장을 await 하고 '성공했을 때만' 폼 리셋 + 성공 토스트 + id 반환.
  //   이전에는 await 없이 즉시 성공 처리해서, Firestore 쓰기 실패(예: undefined 필드 거부)가
  //   "저장되었습니다"로 가려지고 입력값(원사 등)이 사라지는 것처럼 보였음.
  const handleSaveTemp = async (user) => {
    const finalInput = { ...tempInput };

    // [방어] 원단명 필수 입력 검증
    if (!finalInput.fabricName?.trim()) {
      showToast('원단명(Name)을 반드시 입력해주세요.', 'error');
      return;
    }

    // [원가 확인] 원사 혼용률 합계가 100%가 아니면 저장 막기 (원단·설계서와 같은 규칙 — 대표님 결정 2026-10-03)
    if (!isYarnRatioComplete(finalInput.yarns)) {
      showToast(`원사 혼용률 합계가 100%가 아닙니다 (현재 ${sumYarnRatio(finalInput.yarns)}%). 비율을 맞춘 뒤 저장해 주세요.`, 'error');
      return;
    }

    const now = new Date().toISOString();
    const isNew = !editingTempId;
    const existing = isNew ? null : (tempDesignSheets || []).find(s => s.id === editingTempId);

    const itemToSave = {
      ...finalInput,
      id: editingTempId || `tds_${Date.now()}`,
      // [방어] undefined 방지 (Firestore는 undefined 필드를 거부함)
      createdBy: isNew ? (user?.email || '') : (existing?.createdBy || ''),
      createdAt: isNew ? now : (existing?.createdAt || now),
      updatedAt: now
    };

    // Firestore의 tempDesignSheets 컬렉션에 저장 — 성공 여부 확인
    const ok = await saveDocToCloud('tempDesignSheets', itemToSave);
    if (!ok) return; // 저장 실패 시: 입력값 보존(폼 유지), 성공 토스트 미표시

    resetTempForm();
    showToast(isNew ? '가설계서가 저장되었습니다.' : '가설계서가 수정되었습니다.', 'success');
    return itemToSave.id;
  };

  // 수정 모드 진입
  //  빈 칸 기본값·옛 원가 칸·판매가 6구간 맞춤은 toEditableTempInput (목록의 판매가·가견적서와 같은 값)
  const handleEditTemp = (tempSheet) => {
    setTempInput(toEditableTempInput(tempSheet));
    setEditingTempId(tempSheet.id);
  };

  // 삭제 — deleteDocFromCloud 내부에서 에러 토스트를 이미 처리하므로,
  // 성공 시에만 별도 토스트 표시 (BUG-1 수정)
  // 반환: 삭제했으면 true (취소·실패면 false — 편집 창은 그대로)
  const handleDeleteTemp = async (id) => {
    if (!window.confirm('이 가설계서를 삭제하시겠습니까?\n(삭제된 가설계서는 복구할 수 없습니다.)')) return false;
    const ok = await deleteDocFromCloud('tempDesignSheets', id);
    if (ok === false) return false; // deleteDocFromCloud가 '삭제 실패' 알림
    showToast('가설계서가 삭제되었습니다.', 'success');
    return true;
  };

  // --- Cost 연동 ---
  //  useCallback: 가설계서 목록이 판매가를 useMemo로 계산함 — 함수가 매번 새로 만들어지면 편집 창에서 한 글자 칠 때마다
  //  목록의 모든 가설계서 원가(6구간)를 다시 계산했음 (2026-11-24 리팩토링). calculateCost는 원사·환율·원가 설정이 바뀔 때만 바뀜
  const getTempDesignCost = useCallback((tempSheet) => {
    if (!tempSheet || !calculateCost) return null;
    const fabricData = {
      ...(tempSheet.costInput || {}),
      yarns: tempSheet.yarns || []
    };
    return calculateCost(fabricData);
  }, [calculateCost]);

  // --- 가설계서 → 정식 설계서로 불러오기 유틸 ---
  // 이 함수는 정식 설계서의 setSheetInput에 스펙(레시피)만 덮어씌움
  // 관리번호(devOrderNo, articleNo 등)는 절대 건드리지 않음
  // [C2] options.skipConfirm: 호출 측에서 이미 확인을 받은 경우 내부 confirm을 건너뜀
  const loadTempToSheet = (tempSheet, setSheetInput, options = {}) => {
    if (!tempSheet || !setSheetInput) return;

    if (!options.skipConfirm) {
      if (!window.confirm('가설계서의 스펙 데이터를 현재 설계서에 불러옵니다.\n기존 입력된 스펙 데이터가 덮어씌워집니다. 계속하시겠습니까?')) {
        return false;
      }
    }

    setSheetInput(prev => {
      // [REF-1] marginTier는 바이어별로 달라질 수 있는 핵심 마진 설정이므로
      // 가설계서 값으로 덮어쓰지 않고, 정식 설계서의 기존값을 보존
      const prevMarginTier = prev.costInput?.marginTier;
      const tempCost = { ...(tempSheet.costInput || {}) };
      delete tempCost.marginTier; // 가설계서의 marginTier는 무시

      // [REF-2] priceOverride는 가설계서 전용 임시 단가 override.
      // 정식 설계서로 승급할 때는 폐기하여 yarn library 가격으로 자동 재계산되게 한다.
      const cleanYarns = (tempSheet.yarns || prev.yarns || []).map(slot => {
        if (!slot) return slot;
        const { priceOverride: _priceOverride, ...rest } = slot; // priceOverride 폐기 (승급 시 라이브러리 단가로 재계산)
        return rest;
      });

      return {
        ...prev,
        // 어느 가설계서에서 왔는지 (개발 고도화 3단계 2026-11-24) — 가설계서 목록 '정식 전환됨' · 두 번 전환 경고 · 바이어
        //  저장된 설계서에는 넣지 않음 (새 설계서에서만 불러오기가 보임 — 2026-11-24 1단계)
        fromTemp: { tempId: tempSheet.id, fabricName: tempSheet.fabricName || '', buyerName: tempSheet.buyerName || '', at: new Date().toISOString() },
        // 앞서 다른 설계서를 불러왔어도 스펙은 이제 가설계서 것 — '○○ 설계서에서 불러옴'은 지움 (2026-11-24)
        copiedFrom: null,
        // 스펙 데이터만 덮어쓰기 (관리번호·연결정보는 유지)
        fabricName: tempSheet.fabricName || prev.fabricName,
        yarns: cleanYarns,
        knitting: { ...(prev.knitting || {}), ...(tempSheet.knitting || {}) },
        dyeing: { ...(prev.dyeing || {}), ...(tempSheet.dyeing || {}) },
        finishing: { ...(prev.finishing || {}), ...(tempSheet.finishing || {}) },
        costInput: {
          ...(prev.costInput || {}),
          ...tempCost,
          marginTier: prevMarginTier ?? prev.costInput?.marginTier ?? 3,
          losses: {
            tier1k: { ...(prev.costInput?.losses?.tier1k || {}), ...(tempSheet.costInput?.losses?.tier1k || {}) },
            tier3k: { ...(prev.costInput?.losses?.tier3k || {}), ...(tempSheet.costInput?.losses?.tier3k || {}) },
            tier5k: { ...(prev.costInput?.losses?.tier5k || {}), ...(tempSheet.costInput?.losses?.tier5k || {}) }
          },
          brandExtra: { ...(prev.costInput?.brandExtra || {}), ...(tempSheet.costInput?.brandExtra || {}) },
          // 편직 난이도·kg단가·가공 유형도 가설계서 레시피 그대로 (옛 가설계서는 기본값)
          ...pickCostAttrs(tempSheet.costInput)
        }
      };
    });

    // 단가 직접입력(priceOverride)은 가설계서 전용 → 정식 설계서에서는 원사 라이브러리 단가로 다시 계산.
    //  원사를 고르지 않고 단가만 넣은 칸은 정식 설계서에서 '원사를 고르지 않은 칸'(그 칸 재료비 0원)이 되므로 알려 줌
    const slots = Array.isArray(tempSheet.yarns) ? tempSheet.yarns : [];
    const priceOnly = slots.filter(sl => sl && !sl.yarnId && Number(sl.priceOverride) > 0 && Number(sl.ratio) > 0).length;
    const priceWithYarn = slots.filter(sl => sl && sl.yarnId && Number(sl.priceOverride) > 0).length;
    if (priceOnly > 0 || priceWithYarn > 0) {
      const lines = [];
      if (priceOnly > 0) lines.push(`• 원사를 고르지 않고 단가만 넣은 칸 ${priceOnly}개 → 정식 설계서에서 원사를 골라야 원가가 계산돼요 (지금은 그 칸 재료비 0원).`);
      if (priceWithYarn > 0) lines.push(`• 단가를 직접 넣은 칸 ${priceWithYarn}개 → 원사 라이브러리 단가로 다시 계산돼요.`);
      alert(`가설계서 "${tempSheet.fabricName || ''}" 스펙을 불러왔어요.\n\n단가 직접입력은 가설계서에서만 써요:\n${lines.join('\n')}`);
    } else {
      showToast(`가설계서 "${tempSheet.fabricName || ''}" 스펙이 불러와졌습니다.`, 'success');
    }
    return true;
  };

  // --- 정식 설계서 → 가설계서로 불러오기 (loadTempToSheet의 반대 방향) ---
  // 등록된 정식 설계서의 스펙·원가 데이터를 '새 가설계서'로 복제하여 costing 시뮬레이션에 사용.
  // ⚠️ 정식 설계서·원단 원본은 절대 수정하지 않음 (읽어서 새 가설계서로 복사만).
  //  - 추적 필드(관리번호·단계·이력·연결정보)는 제외 (getInitialTempInput 기본값 사용)
  //  - 원사 슬롯엔 가설계서 전용 priceOverride('')를 부여 (라이브러리 단가로 계산, 필요시 직접 입력)
  //  - 판매가 칸(시장 구분·제외·구간별 이익율/정액)은 새 가설계서 기본값 (견적서 기본 이익율·정액, 내수)
  const loadSheetToTemp = (designSheet) => {
    if (!designSheet) return false;
    const initial = getInitialTempInput();
    setTempInput({
      ...initial,
      fabricName: designSheet.fabricName || '',
      // buyerName: 정식 설계서엔 바이어가 직접 없음(의뢰 참조) → 빈칸(사용자 입력)
      knitting: { ...initial.knitting, ...(designSheet.knitting || {}) },
      dyeing: { ...initial.dyeing, ...(designSheet.dyeing || {}) },
      finishing: { ...initial.finishing, ...(designSheet.finishing || {}) },
      costInput: {
        ...initial.costInput,
        ...(designSheet.costInput || {}),
        losses: {
          tier1k: { ...initial.costInput.losses.tier1k, ...(designSheet.costInput?.losses?.tier1k || {}) },
          tier3k: { ...initial.costInput.losses.tier3k, ...(designSheet.costInput?.losses?.tier3k || {}) },
          tier5k: { ...initial.costInput.losses.tier5k, ...(designSheet.costInput?.losses?.tier5k || {}) }
        },
        brandExtra: { ...initial.costInput.brandExtra, ...(designSheet.costInput?.brandExtra || {}) },
        ...pickCostAttrs(designSheet.costInput)
      },
      // 원사 배합을 가져오되 가설계서 전용 priceOverride('')를 부여
      yarns: ((designSheet.yarns && designSheet.yarns.length) ? designSheet.yarns : initial.yarns).map((s, i) => ({
        yarnId: '',
        ratio: i === 0 ? 100 : 0,
        ...(s || {}),
        priceOverride: ''
      }))
    });
    setEditingTempId(null); // 새 가설계서로 생성 (저장 시 새 id 부여)
    showToast(`설계서 "${designSheet.fabricName || ''}"를 가설계서로 불러왔습니다.`, 'success');
    return true;
  };

  return {
    tempInput, setTempInput,
    editingTempId,
    handleTempChange, handleTempSectionChange,
    handleTempYarnChange, handleTempCostInputChange, handleTempCostNestedChange,
    handleSaveTemp, handleEditTemp, handleDeleteTemp,
    resetTempForm, getTempDesignCost, loadTempToSheet, loadSheetToTemp,
    getBlankTempInput: getInitialTempInput, // 저장 안 한 변경 확인용 빈 양식 (새 가설계서 기준)
  };
};
