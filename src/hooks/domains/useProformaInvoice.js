import { useState, useRef, useMemo } from 'react';
import { useLiveDocs } from '../useLiveDocs';
import { PI_DEFAULT_TERMS } from '../../constants/proformaInvoice';
import { todayLocalISO } from '../../utils/helpers';
import { isPIItemFilled, mergePI, piCompareShape } from '../../utils/piDocModel';
import { clashQuestion, TOOK_NOTE } from '../../utils/mergeDocs';

const snapshotOf = (pi) => JSON.stringify(piCompareShape(pi));
const GONE = '이 문서는 다른 곳에서 지워졌어요. 목록을 다시 확인해 주세요.';
const SAVING = '저장하는 중이에요. 잠시만 기다려 주세요.';

// 품목 임시 id 생성용 (모듈 로드 시 1회 세션값 + 증가 카운터 → render 중 Date.now/Math.random 호출 회피)
const PI_ITEM_SESSION = Date.now().toString(36);
let piItemSeq = 0;

// ============================================================
// PI(수출용 Proforma Invoice) / 거래확인서(내수) 로직 훅
//  - Firestore 컬렉션: proformaInvoices
//  - 문서번호 연도별 자동 채번(GB-PI-YYYY-###) + 저장 시 중복 검사
//  - 수출/내수(marketType) 문서마다 선택 → 통화·거래조건 기본값 자동 전환
//  - 품목(items)은 원단 리스트에서 불러오거나 수동 행추가 (게이지 칸 없음)
//  - 저장 안 한 변경(piDirty) · 두 곳에서 같은 문서를 고칠 때 합치기는 견적서 · 고객 상담과 같음 (utils/piDocModel, 2026-12-30)
//  useCollection / useQuotation 패턴을 그대로 따름
// ============================================================
export const useProformaInvoice = (proformaInvoices, saveDocToCloud, deleteDocFromCloud, showToast, user) => {
  const [editingPIId, setEditingPIId] = useState(null);
  const savingRef = useRef(false); // 저장 in-flight 가드 (빠른 더블클릭 중복 저장 방지)

  const today = () => todayLocalISO(); // YYYY-MM-DD (현지 날짜)

  // 새 품목 빈 행
  const makeEmptyItem = () => ({
    id: `piitem_${PI_ITEM_SESSION}_${piItemSeq++}`,
    article: '',
    description: '',
    hsCode: '',          // HS Code (품목별) — 요구사항: 품목 옆에 표기
    color: '',
    qty: '',
    unit: 'YDS',
    unitPrice: '',
  });

  const getInitialPIInput = (marketType = 'export') => {
    const isExport = marketType === 'export';
    const t = isExport ? PI_DEFAULT_TERMS.export : PI_DEFAULT_TERMS.domestic;
    return {
      piNo: '',
      marketType,                          // 'export' | 'domestic'
      currency: isExport ? 'USD' : 'KRW',
      date: today(),
      validUntil: '',
      buyerPoNo: '',

      // 매수인 (공급받는 자 / consignee)
      buyerCompany: '',
      buyerAddress: '',
      buyerTel: '',
      buyerContact: '',                    // 담당자 / Contact person
      buyerEmail: '',                      // 이메일(수출) / 연락처(내수) — Contact와 분리된 별도 칸
      buyerBizNo: '',                      // 내수: 매수인 사업자등록번호

      // 통지처(수출) / 납품처(내수)
      notifyCompany: isExport ? (t.notifyCompany || '') : (t.deliverToCompany || ''),
      notifyAddress: '',
      notifyTel: '',
      notifyContact: '',

      // 거래조건 (기본값 시드 — 편집 가능)
      //  · HS Code는 문서가 아닌 "품목별" 필드 → items 시드에서 t.hsCode 사용
      //  · 물류 필드(분할선적/환적/포장/양륙항/운송방법/보험)와 내수 MOQ·원화계좌는 화면에서 제거됨 → 더 이상 저장하지 않음
      //    (구 문서의 값은 handleEditPI 의 ...pi 스프레드로 보존되므로 데이터 손실 없음)
      priceTerm: t.priceTerm || '',
      paymentTerms: t.paymentTerms || '',
      leadTime: t.leadTime || '',
      portLoading: t.portLoading || '',
      finalDest: t.finalDest || '',
      qtyTolerance: t.qtyTolerance || '',    // 수량 허용오차 (수출·내수 공통)
      // 내수 전용
      taxInvoice: t.taxInvoice || '',
      deliveryMethod: t.deliveryMethod || '',
      freightBearer: t.freightBearer || '',
      vatNote: t.vatNote || '',

      // 품목 + 합계 조정 (첫 행 HS Code는 기본값으로 시드)
      items: [{ ...makeEmptyItem(), hsCode: t.hsCode || '' }],
      freightAmt: '',                      // 운반비/FREIGHT
      insuranceAmt: '',                    // 보험료 (수출만)
      discountAmt: '',                     // 할인/DISCOUNT

      remarks: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  };

  const [piInput, setPIInput] = useState(getInitialPIInput('export'));
  // 마지막으로 불러오거나 저장했을 때의 모양 — 지금 값과 다르면 '저장 안 한 변경'
  const [baseline, setBaseline] = useState(() => snapshotOf(piInput));
  const piDirty = useMemo(() => snapshotOf(piInput) !== baseline, [piInput, baseline]);
  const screenRef = useRef(0);     // 화면에 띄운 문서가 바뀔 때마다 +1 — 저장을 기다리는 동안 다른 문서를 열었는지 (고객 상담과 같음)
  const { listDocs, findDoc, remember, forget } = useLiveDocs(proformaInvoices); // 늘 지금 저장소 값으로

  // 화면에 문서를 띄우고 그 모양을 기준으로 (base: 복제처럼 아직 저장 안 한 새 문서면 빈 양식)
  const show = (pi, id, base = pi) => {
    screenRef.current += 1;
    setPIInput(pi);
    setEditingPIId(id);
    setBaseline(snapshotOf(base));
  };

  const resetPIForm = () => show(getInitialPIInput('export'), null);

  const handlePIChange = (e) => {
    const { name, value } = e.target;
    setPIInput(prev => ({ ...prev, [name]: value }));
  };

  // 수출/내수 전환 — 통화 + 언어별 거래조건 기본값 재시드 (이미 입력한 매수인/품목은 보존)
  const setMarketType = (marketType) => {
    setPIInput(prev => {
      const seed = getInitialPIInput(marketType);
      return {
        ...seed,
        // 사용자가 이미 입력한 값은 보존
        piNo: prev.piNo,
        date: prev.date,
        validUntil: prev.validUntil,
        buyerPoNo: prev.buyerPoNo,
        buyerCompany: prev.buyerCompany,
        buyerAddress: prev.buyerAddress,
        buyerTel: prev.buyerTel,
        buyerContact: prev.buyerContact,
        buyerEmail: prev.buyerEmail,
        buyerBizNo: prev.buyerBizNo,
        notifyAddress: prev.notifyAddress,
        notifyTel: prev.notifyTel,
        notifyContact: prev.notifyContact,
        items: prev.items,
        freightAmt: prev.freightAmt,
        insuranceAmt: prev.insuranceAmt,
        discountAmt: prev.discountAmt,
        remarks: prev.remarks,
        createdAt: prev.createdAt,
      };
    });
  };

  // ── 문서번호 자동 채번 (연도별 최대 시퀀스 + 1) ──────────────
  const generatePINo = (dateStr) => {
    const year = String(dateStr || today()).slice(0, 4);
    const prefix = `GB-PI-${year}-`;
    let maxSeq = 0;
    (proformaInvoices || []).forEach(pi => {
      const no = String(pi.piNo || '');
      if (no.startsWith(prefix)) {
        const seq = parseInt(no.slice(prefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  };

  // 새 PI 시작 (자동 채번된 번호로)
  const handleNewPI = (marketType = 'export') => {
    const fresh = getInitialPIInput(marketType);
    fresh.piNo = generatePINo(fresh.date);
    show(fresh, null);
  };

  // 문서번호만 다시 채번 — 작성 중인 나머지 입력값은 그대로 유지
  //  (기존에는 이 자리에 handleNewPI가 연결되어 있어 🔄 클릭 시 폼 전체가 초기화되는 사고가 있었음)
  const handleRegeneratePINo = () => {
    setPIInput(prev => ({ ...prev, piNo: generatePINo(prev.date) }));
  };

  // ── 품목 조작 ──────────────────────────────────────────────
  // 새 행의 HS Code는 직전 품목 값을 상속(대개 같은 HS) — 없으면 빈칸
  const addPIItem = () => {
    setPIInput(prev => {
      const lastHs = (prev.items || []).slice(-1)[0]?.hsCode || '';
      return { ...prev, items: [...(prev.items || []), { ...makeEmptyItem(), hsCode: lastHs }] };
    });
  };

  const removePIItem = (itemId) => {
    setPIInput(prev => ({ ...prev, items: (prev.items || []).filter(it => it.id !== itemId) }));
  };

  const handleItemChange = (itemId, field, value) => {
    setPIInput(prev => ({
      ...prev,
      items: (prev.items || []).map(it => it.id === itemId ? { ...it, [field]: value } : it),
    }));
  };

  // 원단에서 불러오기 — 자동완성된 품목 1건 추가 (품번·Description 채움, 단가는 직접 입력)
  const addItemFromFabric = ({ article, description, unit = 'YDS' }) => {
    setPIInput(prev => {
      const items = prev.items || [];
      // 첫 행이 완전히 비어있으면 그 행을 채우고, 아니면 새 행 추가
      const firstEmptyIdx = items.findIndex(it =>
        !String(it.article).trim() && !String(it.description).trim() &&
        !String(it.color).trim() && !String(it.qty).trim() && !String(it.unitPrice).trim()
      );
      const lastHs = items.slice(-1)[0]?.hsCode || '';
      const newItem = { ...makeEmptyItem(), article, description, unit, hsCode: lastHs };
      if (firstEmptyIdx >= 0) {
        const copy = [...items];
        copy[firstEmptyIdx] = { ...copy[firstEmptyIdx], article, description, unit };
        return { ...prev, items: copy };
      }
      return { ...prev, items: [...items, newItem] };
    });
  };

  // ── 저장 (중복 문서번호 검사) — 반환: 저장된 문서 id (확인에 막히거나 실패하면 false — 입력값은 그대로) ──
  const handleSavePI = async () => {
    if (savingRef.current) { showToast(SAVING, 'info'); return false; }
    const src = piInput;
    const screen = screenRef.current;
    const existing = editingPIId ? findDoc(editingPIId) : null;
    if (editingPIId && !existing && !window.confirm('이 문서는 다른 곳에서 지워졌어요.\n지금 화면 내용으로 다시 저장할까요?')) return false;
    // [두 곳에서] 문서를 연 사이 다른 창 · 다른 PC가 고친 칸은 그대로 두고, 여기서 고친 칸만 — 아래 확인은 모두 '저장될 값'으로
    const { pi: merged, took, clashes } = existing ? mergePI(src, JSON.parse(baseline), openShape(existing)) : { pi: src, took: false, clashes: [] };

    const piNo = String(merged.piNo || '').trim();
    if (!piNo) { showToast('문서번호를 입력하거나 자동 채번해주세요.', 'error'); return false; }
    if (!String(merged.buyerCompany || '').trim()) { showToast('매수인(바이어) 상호를 입력해주세요.', 'error'); return false; }
    const validItems = (merged.items || []).filter(isPIItemFilled);
    if (validItems.length === 0) { showToast('품목을 최소 1개 이상 입력해주세요.', 'error'); return false; }
    // 중복 문서번호 검사 (자기 자신 제외)
    const dup = listDocs().find(pi => String(pi.piNo || '').trim().toUpperCase() === piNo.toUpperCase() && pi.id !== editingPIId);
    if (dup) {
      showToast(`문서번호 '${piNo}'가 이미 존재합니다. 다른 번호를 사용해주세요.`, 'error');
      return false;
    }
    if (clashes.length > 0 && !window.confirm(clashQuestion('문서', clashes, existing.updatedBy))) return false;

    const who = user?.displayName || user?.email?.split('@')[0] || '';
    const now = new Date().toISOString();
    const toSave = {
      // 화면에 없는 칸(예전 문서의 칸 · 나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3)
      ...(existing || {}),
      ...merged,
      id: editingPIId || `pi_${Date.now()}`,
      piNo,
      items: validItems,
      authorName: existing?.authorName || src.authorName || user?.displayName || user?.email || '',
      createdAt: existing?.createdAt || src.createdAt || now,
      updatedAt: now,
      updatedBy: who,
    };

    savingRef.current = true; // 검증 통과 → 저장 시작 (가드 잠금)
    try {
      const ok = await saveDocToCloud('proformaInvoices', toSave);
      if (ok === false) return false; // 실패 알림은 saveDocToCloud가 띄움
      remember(toSave);
      showToast(`${editingPIId ? '문서가 수정되었습니다.' : `새 문서(${piNo})가 저장되었습니다.`}${took ? TOOK_NOTE : ''}`, 'success');
      // 저장을 기다리는 동안 다른 문서를 열었으면 그 화면은 건드리지 않음 — 예전엔 앞 문서 값으로 덮였음
      if (screenRef.current !== screen) return toSave.id;
      // 저장을 기다리는 동안 더 고친 값은 그대로 두고 (번호 · 작성자 + 다른 곳에서 고친 칸만 채움), 저장할 때 뺀 빈 품목 줄은 화면에서도 뺌
      const sent = piCompareShape(src);
      const dropped = new Set((src.items || []).filter(it => !isPIItemFilled(it)).map(it => it.id));
      setPIInput(prev => {
        const { pi: next } = mergePI(prev, sent, toSave);
        return {
          ...next, id: toSave.id, authorName: toSave.authorName, createdAt: toSave.createdAt, updatedAt: now, updatedBy: who,
          items: (next.items || []).filter(it => isPIItemFilled(it) || !dropped.has(it.id)),
        };
      });
      setEditingPIId(toSave.id);
      setBaseline(snapshotOf(toSave));
      return toSave.id;
    } finally {
      savingRef.current = false;
    }
  };

  // 저장된 문서 → 화면에 여는 모양 (예전 문서에 없는 칸은 기본값) — 열 때도, 저장하며 합칠 때도 같은 모양이어야 빈 칸을 '다른 곳에서 고친 것'으로 안 셈
  function openShape(pi) {
    return { ...getInitialPIInput(pi.marketType || 'export'), ...pi, items: (pi.items && pi.items.length) ? pi.items : [makeEmptyItem()] };
  }

  /** 저장된 문서 열기 — 반환: 열었으면 true (다른 곳에서 지웠으면 false) */
  const handleEditPI = (id) => {
    const pi = findDoc(id);
    if (!pi) { showToast(GONE, 'error'); return false; }
    show(openShape(pi), id);
    return true;
  };

  /** 복제 (새 문서번호로) — 아직 저장 안 한 새 문서라 빈 양식이 기준 → 저장 전에 나가면 물어봄. 반환: 복제했으면 true */
  const handleDuplicatePI = (id) => {
    const pi = findDoc(id);
    if (!pi) { showToast(GONE, 'error'); return false; }
    const { id: _id, updatedBy: _updatedBy, ...rest } = pi;
    const blank = getInitialPIInput(pi.marketType || 'export');
    show({ ...blank, ...rest, piNo: generatePINo(today()), date: today(), createdAt: blank.createdAt, updatedAt: blank.updatedAt }, null, blank);
    showToast('문서를 복제했습니다. (새 번호 발급) 저장을 눌러 보관하세요.', 'info');
    return true;
  };

  const handleDeletePI = async (id) => {
    const label = findDoc(id)?.piNo || '문서';
    if (!window.confirm(`'${label}' 문서를 삭제하시겠습니까?`)) return;
    const ok = await deleteDocFromCloud('proformaInvoices', id);
    if (ok === false) return; // 실패 알림은 deleteDocFromCloud가 띄움 (예전엔 실패해도 '삭제되었습니다'가 떴음)
    forget(id);
    if (editingPIId === id) resetPIForm();
    showToast('문서가 삭제되었습니다.', 'success');
  };

  return {
    piInput, setPIInput, editingPIId, piDirty,
    resetPIForm, handlePIChange, setMarketType,
    handleNewPI, handleRegeneratePINo,
    addPIItem, removePIItem, handleItemChange, addItemFromFabric,
    handleSavePI, handleEditPI, handleDuplicatePI, handleDeletePI,
  };
};
