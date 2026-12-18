import { useRef, useState } from 'react';
import { DESIGN_STAGES, DEV_DROP_REASONS } from '../../constants/common';
import { makeInitialCostFields, pickItemCostFields, syncItemCostFields, pickItemLotFields, sheetPatchFromFabric, ITEM_LOT_KEYS } from '../../utils/costFields';
import { resolveKnitKgRate, normalizeExtraCosts, sumYarnRatio, isYarnRatioComplete, normalizeYarnSlots, clampYarnRatio } from '../../utils/costModel';
import { todayLocalISO, yarnNameById, editorNameOf } from '../../utils/helpers';
import { sameHistoryValue, defaultedCostValue, TEXT_COST_KEYS, COST_LIST_SUMMARIES, costListChange, inspectorHistoryText } from '../../utils/sheetHistory';
import { finalSpecError, widthOrderError, makeSheetKnitExtras, makeSheetDyeExtras, makeSheetFinishExtras } from '../../utils/sheetSpec';
import { specFieldChanges, isReasonField } from '../../utils/sheetFieldLog';
import { fieldLabel } from '../../components/design-sheet/constants';
import { findLinkedSheet, fabricCreatedAt } from '../../components/fabric/fabricRowModel';
import { devDocAfterItems, liveSheetsOfDev, devItemsProgressText, devItemNo, devItemLabel, devItemListText, devClosesWith, byItemOrder, sheetMadeAt, droppedSheetsOfDev, devWithoutDrop, devUnpointDoc } from '../../utils/devFlowModel';
import { cleanTagInfo, isTagInfoEmpty } from '../../utils/tagInfo';

// GRUBIG ERP - 원단 설계서 도메인 로직 훅
//
// sampleOrderLink (App 이 생산 오더 훅과 이어 줌 — 대표님 요청 2026-10-10 '설계서 진행 = 샘플 → 생산 현황에서 관리'):
//   checkEztexConflict(sheet, eztexNo)    → '' | 막는 까닭                         저장 전 확인 (다른 설계서의 샘플 오더 번호 등)
//   onEztexRegistered(sheet, prevEztexNo) → { ok, action, orderNumber, message }  EZ-TEX O/D NO. 등록 → 샘플 오더 만들기·연결
//   onArticled(sheet, fabric)             → { ok, changed, closed, orderNumber } | null  아이템화 → 샘플 오더 article# 연결 + 완료
//   onSheetFields(sheet)                  → { ok, changed, orderNumber, diffs } | null  설계서 → 샘플 오더 article# · detail · 폭 · GSM
//                                            (대표님 결정 2026-12-03 — 설계서가 기준, 저장 · EZ-TEX 등록 뒤 늘 부름 · 같으면 그대로)
//   onDropped(sheet) / onRestored(sheet)  → { ok, changed, orderNumber(, status) } | null
//                                            Drop → 샘플 오더 'Drop'(완료 + Drop 표시) / 복원 → Drop 전 상태로
//   onDeleted(sheetId)                    → { ok, orderNumber } | null           삭제 → 샘플 오더는 남기고 연결만 풂
//   getOrderNumber(sheetId)               → 연결된 샘플 오더 order# ('' = 없음) — 삭제 확인 창 안내용
//   getOrderInfo(sheetId)                 → { orderNumber, status, openWork } | null — 단계 이동·아이템화 확인 창
//   (없으면 설계서만 저장 — 생산 현황 연동은 건너뜀)

// 연결 칸 — 단계 버튼·EZ-TEX 등록·의뢰 연결/해제·원단 등록처럼 다른 곳에서 바로 저장되는 값
//  편집 창을 연 뒤 다른 곳(다른 PC 포함)에서 바뀌었는데 이 창에서 손대지 않았으면, 저장할 때 저장소 값을 씀
const LINK_KEYS = ['eztexOrderNo', 'devRequestId', 'devOrderNo', 'linkedFabricId'];
const pickLinkFields = (src) => Object.fromEntries(LINK_KEYS.filter(k => k in (src || {})).map(k => [k, src[k]]));
const sameLinkValue = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();

// 저장된 설계서의 스펙 칸(원사·편직·염가공·후가공·원가)을 지금 양식 모양으로 — 빠진 칸은 기본값, 예전 원가 칸은 지금 방식으로
//  수정 모드 진입(handleEditSheet)·기존 설계서 불러오기(loadSheetAsTemplate) 공용
//  initial = getInitialSheetInput() (빈 양식)
const normalizeSheetSpec = (sheet, initial) => ({
  knitting: { ...initial.knitting, ...(sheet.knitting || {}) },
  dyeing: { ...initial.dyeing, ...(sheet.dyeing || {}) },
  finishing: { ...initial.finishing, ...(sheet.finishing || {}) },
  costInput: {
    ...initial.costInput,
    ...(sheet.costInput || {}),
    losses: {
      tier1k: { ...initial.costInput.losses.tier1k, ...(sheet.costInput?.losses?.tier1k || {}) },
      tier3k: { ...initial.costInput.losses.tier3k, ...(sheet.costInput?.losses?.tier3k || {}) },
      tier5k: { ...initial.costInput.losses.tier5k, ...(sheet.costInput?.losses?.tier5k || {}) }
    },
    brandExtra: { ...initial.costInput.brandExtra, ...(sheet.costInput?.brandExtra || {}) },
    // [원가 개편] 기존 설계서: kg단가는 옛 5,000YD 편직료에서 가져오고(목록 계산과 같은 값),
    //   추가비용은 예전 기본 3항목(외관/이화학/운임 — 이제 원가 설정)을 빼고 품목 항목만 남김
    knitKgRate: resolveKnitKgRate(sheet.costInput),
    etcCosts: normalizeExtraCosts(sheet.costInput?.etcCosts)
  },
  yarns: sheet.yarns || initial.yarns,
});

// 스펙 칸에 빈 양식과 다른 값이 있는지 — 기존 설계서 불러오기 전 '덮어쓸까요?' 확인용
//  (직접 적은 값이 있으면 true — 예전엔 개발 의뢰 원가 견적에서 이어받은 값도)
const SPEC_KEYS = ['yarns', 'knitting', 'dyeing', 'finishing', 'costInput'];
const hasSpecInput = (input, initial) =>
  SPEC_KEYS.some(k => JSON.stringify(input?.[k] ?? null) !== JSON.stringify(initial[k] ?? null));

// 불러온 설계서를 가리키는 짧은 이름 (출처 표시·알림) — 'PW1050 · 코튼 스판 저지'
export const sheetSourceLabel = (sheet) => {
  const no = String(sheet?.articleNo || sheet?.eztexOrderNo || sheet?.devOrderNo || '').trim();
  const name = String(sheet?.fabricName || '').trim();
  return [no, name].filter(Boolean).join(' · ') || '이름 없는 설계서';
};

// costSettings: 원가 설정 (resolveCostSettings 결과) — 변경 이력에 외관검사 검사소 이름을 남길 때 (2026-12-09)
export const useDesignSheet = (designSheets, savedFabrics, yarnLibrary, saveDocToCloud, deleteDocFromCloud, showToast, calculateCost, exchangeRates, saveFabricFromSheet, devRequests, sampleOrderLink = null, costSettings = null) => {
  const [editingSheetId, setEditingSheetId] = useState(null);
  // 편집 창을 열 때의 연결 칸 값 (LINK_KEYS) — 저장 때 '이 창에서 바꿨는지' 비교용
  const loadedLinksRef = useRef(null);
  // 개발/설계 현황 [+ 아이템]으로 연 새 설계서의 의뢰 id — 저장할 때 '아이템 N으로 만들까요?'를 다시 묻지 않게 (2026-12-18)
  const addItemDevRef = useRef(null);
  // 변경 이력용 — 원사 id → 이름 (없으면 '(빈 칸)') (2026-11-24)
  const yarnNameOfId = (yarnId) => yarnNameById(yarnLibrary, yarnId, (id) => `(지운 원사 ${id})`);

  // 저장할 때 '바꾼 칸 사유' 창 (대표님 요청 2026-11-30 — 저장돼 있던 스펙 칸을 바꾸면 칸마다 사유를 받아야 저장)
  //  handleSaveSheet 가 창을 띄우고 답을 기다림 (App 이 SpecReasonDialog 로 그림)
  //  specReasonAsk: { changes: [{ key, from, to }], firsts: [{ key, to }], drafts: { 칸: 사유 } } | null
  const [specReasonAsk, setSpecReasonAsk] = useState(null);
  const reasonResolveRef = useRef(null);
  //  적다가 [취소]한 사유 — 다시 저장할 때 그대로 채워 둠 (설계서가 바뀌면 버림, 저장되면 지움)
  const reasonDraftRef = useRef({ sheetId: null, reasons: {} });
  const askSpecReasons = (sheetId, changes, firsts) => new Promise(resolve => {
    // 앞서 띄운 창이 답 없이 남아 있으면 그 저장은 취소로 끝냄 (저장 두 번 누름 — 예전 창을 기다리다 저장이 영영 막히지 않게)
    if (reasonResolveRef.current) reasonResolveRef.current(null);
    reasonResolveRef.current = resolve;
    const drafts = reasonDraftRef.current.sheetId === sheetId ? reasonDraftRef.current.reasons : {};
    setSpecReasonAsk({ id: Date.now(), changes, firsts, drafts });
  });
  // 창의 답 — reasons: { 칸: 사유 } (저장) | null (취소). typed: 창에 적혀 있던 사유 (취소해도 남겨 둠)
  const answerSpecReasons = (reasons, typed) => {
    const resolve = reasonResolveRef.current;
    reasonResolveRef.current = null;
    setSpecReasonAsk(null);
    if (typed) reasonDraftRef.current = { sheetId: editingSheetId, reasons: { ...typed } };
    if (resolve) resolve(reasons || null);
  };

  // 설계서 초기 입력 폼
  const getInitialSheetInput = () => ({
    devOrderNo: '',
    eztexOrderNo: '',
    articleNo: '',
    fabricName: '',       // 원단명
    orderNumbers: [],
    stage: 'draft',
    changeHistory: [],       // 변경 이력 [{date, fields:{필드: 이전값}, to:{필드: 새 값}, by, reason, reasons:{스펙 칸: 사유}}]
    changeReason: '',        // 원가·번호 칸 변경 사유 (저장 시 이력에 기록 후 제거) — 스펙 칸 사유는 저장할 때 칸마다 (2026-11-30)
    //  담당자 확인칸(fieldConfirm · fieldConfirmValue · fieldMeta)은 2026-11-30 없앰 — 예전 설계서에 남은 값은 안 씀
    //  fieldFirst: 새 설계서를 처음 저장할 때 쓴 칸 { 칸: { at, by, value } } (칸 이력 '처음 씀') — 저장할 때 만듦
    status: 'active',        // active | dropped
    devRequestId: null,      // 연결된 개발의뢰 ID
    deadline: '',            // 납기 (설계서 전체 납기 관리)
    registeredDate: todayLocalISO(), // 등록 날짜 (사용자 수동 입력, YYYY-MM-DD)

    // (1) 원사 정보 (기존 원사 라이브러리 연동)
    yarns: [
      { yarnId: '', ratio: 100 },
      { yarnId: '', ratio: 0 },
      { yarnId: '', ratio: 0 },
      { yarnId: '', ratio: 0 }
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
      ...makeSheetKnitExtras()     // 생지 목표 · 스판 · 침 배열 (2026-11-29 — utils/sheetSpec)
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
      ...makeSheetDyeExtras()      // 염색 방식 · 프리세팅 (2026-11-29)
    },

    // (4) 후가공 정보
    finishing: {
      factory: '',
      type: '',
      method: '',
      remarks: '',
      ...makeSheetFinishExtras()   // 가공 후 밀도 (코스 · 웨일 /인치, 2026-11-29)
    },

    // (실측 데이터 actualData 묶음은 2026-11-29부터 새 설계서에 안 만듦 — 화면에 칸이 없었음.
    //  실측은 메인/QC 디테일 시트가 맡음. 예전 설계서에 있던 값은 그대로 저장돼 있고 변경 이력 비교도 그대로)

    // Cost 연동용 (기존 fabricInput 호환 구조)
    //  폭 · GSM은 빈칸으로 시작 (개발 고도화 2026-11-24 — 예전엔 58/56/300이 미리 들어 있어서
    //  아무도 안 적어도 아이템화가 통과되고 원단이 300g으로 등록될 수 있었음. 예전 설계서 값은 그대로)
    costInput: {
      widthFull: '',
      widthCut: '',
      gsm: '',
      costGYd: '',
      ...makeInitialCostFields() // 원가 칸 초기값 (utils/costFields — 원단·설계서·가설계서 같음)
    }
  });

  const [sheetInput, setSheetInput] = useState(getInitialSheetInput);

  // --- 필드 변경 핸들러들 ---

  // 최상위 필드 변경
  const handleSheetChange = (e) => {
    const { name, value } = e.target;
    //  Article 은 대문자로 (원단 Article 과 같은 규칙 — 원가 계산기를 설계서로 합치면서 2026-12-18, 원단 관리 ✎ 도 이 칸)
    const v = name === 'articleNo' ? String(value || '').toUpperCase() : value;
    setSheetInput(prev => ({ ...prev, [name]: v }));
  };

  // 중첩 섹션 필드 변경 (knitting.factory 등)
  const handleSectionChange = (section, field, value) => {
    setSheetInput(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  // 원사 슬롯 변경 — 항상 4칸 이상 유지(건너뛴 칸에 null이 생기지 않게), 혼용률은 0~100
  const handleSheetYarnChange = (index, field, value) => {
    setSheetInput(prev => {
      const yarns = normalizeYarnSlots(prev.yarns, Math.max(4, index + 1));
      yarns[index] = {
        ...yarns[index],
        [field]: field === 'ratio' ? clampYarnRatio(value) : String(value || '')
      };
      return { ...prev, yarns };
    });
  };

  // 편집 창에 열려 있는 설계서를 저장소와 같게 맞춤 — 단계 이동·원단 등록·연결 등이 저장소만 바꾸고
  //  열린 폼은 옛 값으로 남아 있다가 [설계서 저장] 때 덮어쓰던 문제 방지
  const syncOpenSheet = (sheetId, patch) => {
    if (String(editingSheetId) !== String(sheetId)) return;
    setSheetInput(prev => ({ ...prev, ...patch }));
    // 저장소와 같게 맞춘 연결 칸은 '창을 열 때 값'도 같이 (이 창에서 바꾼 것으로 보지 않게)
    if (loadedLinksRef.current) loadedLinksRef.current = { ...loadedLinksRef.current, ...pickLinkFields(patch) };
  };

  // --- 개발 의뢰 '아이템화 완료' (개발 고도화 2026-11-24 — 예전엔 아이템화돼도 의뢰가 '개발 확정'에 영원히 남았음) ---
  //  설계서가 아이템화되면 그 의뢰도 '아이템화 완료'(articled)로 닫음 · 아이템화를 되돌리면 '개발 확정'으로
  //  articledInfo: { sheetId, articleNo, fabricId, at, prevStatus } — 통계(의뢰 → 아이템화 걸린 날)·보관함에 씀
  //  의뢰 저장이 실패해도 설계서·원단 쪽은 그대로 (알림에 결과만 붙임). Drop된 의뢰는 건드리지 않음
  //  아이템이 여럿인 의뢰 (2026-12-18 '1 개발넘버로 2아이템'): 모든 아이템이 아이템화(또는 Drop)되면 닫힘, 안 끝난 아이템이 생기면 '개발 확정'
  //   — 아이템화 · 되돌리기 · Drop · 복원 · 삭제 · 연결 · 연결 해제가 같은 규칙 (devFlowModel.devDocAfterItems)
  const devOfSheet = (sheet) => (sheet?.devRequestId ? (devRequests || []).find(d => d.id === sheet.devRequestId) || null : null);
  // 바뀐 뒤 이 의뢰의 아이템 — 목록(designSheets)은 아직 옛 값일 수 있어서, 방금 바뀐 설계서는 새 값으로 넣고 빠진 설계서는 뺌
  //  changed: 바뀐 설계서 (새 값 — Drop 이면 빠짐) · removedId: 지우거나 연결을 푼 설계서 id
  const devItemsAfter = (dev, { changed = null, removedId = null } = {}) => {
    const list = liveSheetsOfDev(dev, designSheets).filter(s => s.id !== removedId && s.id !== changed?.id);
    if (changed && changed.status !== 'dropped' && changed.id !== removedId && changed.devRequestId === dev.id) list.push(changed);
    return list;
  };
  // 의뢰 문서를 아이템에 맞춰 저장 — 알림 뒤에 붙일 말 ('' = 바꾼 것 없음)
  const syncDevWithItems = async (dev, items, opts = {}) => {
    const next = devDocAfterItems(dev, items, opts);
    if (!next) return '';
    const ok = await saveDocToCloud('devRequests', next);
    const no = dev.devOrderNo || '';
    if (ok === false) return next.status !== dev.status ? ` (개발 의뢰 ${no} 상태는 저장하지 못했어요)` : '';
    if (next.status === 'articled' && dev.status !== 'articled') {
      const progress = devItemsProgressText(items);
      return ` 개발 의뢰 ${no}도 '아이템화 완료'로 닫았어요${progress ? ` (${progress})` : ''}.`;
    }
    if (next.status === 'confirmed' && dev.status === 'articled') return ` 개발 의뢰 ${no}는 다시 '개발 확정'이에요.`;
    return '';
  };
  const markDevArticled = async (sheet, fabric) => {
    const dev = devOfSheet(sheet);
    if (!dev || dev.status === 'rejected') return '';
    const items = devItemsAfter(dev, { changed: sheet });
    const note = await syncDevWithItems(dev, items, { sheet, fabric });
    // 아이템이 여럿이고 아직 안 끝난 아이템이 있으면 의뢰는 그대로 — 몇 개 남았는지 알려 줌
    if (!note && dev.status !== 'articled' && items.length > 1) {
      return ` 개발 의뢰 ${dev.devOrderNo || ''}는 ${devItemsProgressText(items)} — 남은 아이템이 끝나면 '아이템화 완료'로 닫혀요.`;
    }
    return note;
  };
  // 아이템화를 되돌림 — 의뢰가 '아이템화 완료'면 다시 '개발 확정' (아이템이 여럿이면 어느 아이템을 되돌려도)
  //  예전 자료: 같은 의뢰의 Drop된 옛 설계서는 아이템이 아니라서 의뢰를 건드리지 않음
  const reopenDevFromArticled = async (sheet) => {
    const dev = devOfSheet(sheet);
    if (!dev || dev.status !== 'articled') return '';
    return syncDevWithItems(dev, devItemsAfter(dev, { changed: sheet }));
  };

  // --- 생산 현황 샘플 오더 연동 (sampleOrderLink — 맨 위 설명) ---
  // 연동이 실패해도 설계서 쪽 저장·처리는 그대로 (결과만 알림에 붙임)
  const notifyOrder = async (fnName, ...args) => {
    const fn = sampleOrderLink?.[fnName];
    if (typeof fn !== 'function') return null;
    try {
      return await fn(...args);
    } catch {
      return { ok: false };
    }
  };

  // EZ-TEX 등록 결과 → 알림 뒤에 붙일 말
  const eztexOrderNote = (res) => {
    if (!res) return '';
    if (!res.ok) return res.message ? ` ${res.message}` : ' (생산 현황 샘플 오더는 저장하지 못했어요 — 생산 현황에서 확인해 주세요)';
    if (res.action === 'created') return ` 생산 현황에 샘플 오더(${res.orderNumber})를 만들었어요.`;
    if (res.action === 'linked') return ` 생산 현황 오더(${res.orderNumber})에 연결했어요.`;
    if (res.action === 'renamed') return ` 생산 현황 오더 번호도 바꿨어요 (${res.orderNumber}).`;
    if (res.action === 'exists') return ` 생산 현황 샘플 오더(${res.orderNumber})와 연결돼 있어요.`;
    if (res.action === 'skipped') return ' (아이템화·Drop된 설계서라 생산 현황 샘플 오더는 만들지 않았어요)';
    return '';
  };

  // 설계서 → 샘플 오더 article# · detail · 폭 · GSM 결과 → 알림 뒤에 붙일 말 (바뀐 게 없으면 '')
  //  예) ' 생산 현황 샘플 오더(F-26S055)도 설계서대로 바꿨어요 (article# PW1061 · detail).'
  const sheetFieldsNote = (res) => {
    if (!res || (res.ok && !res.changed)) return '';
    if (!res.ok) return ` (생산 현황 샘플 오더(${res.orderNumber || '-'})는 설계서대로 바꾸지 못했어요 — 생산 현황에서 확인해 주세요)`;
    const parts = (res.diffs || []).map(d => (d.key === 'articleNo' ? `article# ${d.to || '빈칸'}` : d.label));
    return ` 생산 현황 샘플 오더(${res.orderNumber})도 설계서대로 바꿨어요${parts.length ? ` (${parts.join(' · ')})` : ''}.`;
  };

  // 아이템화·Drop·복원 결과 → 알림 뒤에 붙일 말 (done: '도 완료로 닫았어요.' 등 — '오더' 뒤에 붙는 말)
  //  오더가 이미 그 상태라 바뀐 게 없으면(changed === false) 붙이지 않음
  const sheetOrderNote = (res, done) => {
    if (!res || (res.ok && res.changed === false)) return '';
    return res.ok
      ? ` 생산 현황 샘플 오더(${res.orderNumber})${done}`
      : ` (생산 현황 샘플 오더(${res.orderNumber || '-'})는 바꾸지 못했어요 — 생산 현황에서 확인해 주세요)`;
  };
  // 아이템화 → 오더를 이번에 닫았는지(closed)에 따라 (이미 완료였으면 article# 연결만)
  const articledOrderNote = (res) => sheetOrderNote(
    res,
    res?.closed === false ? '도 이 Article로 연결했어요.' : '도 이 Article로 연결하고 완료로 닫았어요.'
  );
  // 복원 → 오더를 Drop 전 어느 상태로 돌렸는지 (useOrder.reopenSheetOrder 의 status)
  const reopenedOrderNote = (res) => sheetOrderNote(
    res,
    res?.status === 'completed' ? "는 Drop 전처럼 '완료'로 두었어요 — 아이템화 대기 (아이템화 또는 Drop으로 끝내 주세요)."
      : res?.status === 'on_hold' ? "를 Drop 전처럼 '보류'로 돌렸어요."
        : '를 다시 진행중으로 열었어요.'
  );

  // '샘플 진행' 진입 패치 (단계·진입 시각) — EZ-TEX 등록 때 자동 이동
  //  (샘플 진행 세부단계 '원사 발주/편직/염가공'은 없앰 — 샘플 진행은 생산 현황 샘플 오더로 봄, 2026-10-10)
  const samplingEntryPatch = (sheet, now) => ({
    stage: 'sampling',
    stageEnteredAt: { ...(sheet.stageEnteredAt || {}), sampling: now },
  });

  // Cost 입력 필드 변경 (brandExtra_tier1k 같은 네스트 키도 처리)
  const handleCostInputChange = (e) => {
    const { name, value } = e.target;
    // brandExtra_tier1k → costInput.brandExtra.tier1k
    if (name.startsWith('brandExtra_')) {
      const tier = name.split('_')[1];
      setSheetInput(prev => ({
        ...prev,
        costInput: {
          ...prev.costInput,
          brandExtra: { ...(prev.costInput?.brandExtra || {}), [tier]: Number(value) }
        }
      }));
      return;
    }
    setSheetInput(prev => ({
      ...prev,
      costInput: {
        ...prev.costInput,
        // 빈 칸은 빈 칸 그대로 (디버깅 2026-11-24 — 예전엔 폭을 지우면 0이 돼서 '외폭(0")' 안내로 저장이 막히고 다시 빈 칸이 안 됐음)
        [name]: (name === 'costGYd' || value === '') ? value : Number(value)
      }
    }));
  };

  // Cost 중첩 필드(losses, brandExtra) 변경
  const handleCostNestedChange = (section, tier, field, value) => {
    setSheetInput(prev => ({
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
  const resetSheetForm = () => {
    setSheetInput(getInitialSheetInput());
    setEditingSheetId(null);
    loadedLinksRef.current = null;
    addItemDevRef.current = null;
  };

  // --- 진행 단계 관리 ---

  // 단계 직접 선택 (수동 전이) — 설계서 창 단계 바·개발 의뢰 현황 단계 칸에서 고르면 호출됨
  // 앞/뒤 양방향 이동 모두 허용. articled 진입 시에만 필수값 검증 + 원단 자동 등록.
  // 생산 현황 [아이템화]도 이 함수 (대표님 요청 2026-10-10 '아이템화·설계서 ARTICLE 연동까지 동일하게')
  //  → 아이템화되면 연결된 샘플 오더도 article# 연결 + '완료' (registerFabricFromSheet → sampleOrderLink.onArticled)
  // 생산 현황 샘플 오더와 맞추기 (2026-10-10):
  //  · '샘플 진행' = EZ-TEX 등록과 같음 — 샘플 오더가 없으면 EZ-TEX 번호로 만들면서 넘어감 (번호가 없으면 막음)
  //  · 샘플 오더가 있는 '샘플 진행' 설계서·아이템화된 설계서를 앞 단계로 되돌리면 확인 (오더·원단은 그대로)
  //  · 진행 중인 샘플 오더가 있는데 아이템화하면 확인 (오더가 '완료'로 닫힘 — 끝나지 않은 공정 안내)
  // opts.confirmed: 부른 쪽에서 이미 확인함 (생산 현황 [아이템화] 확인 창)
  // opts.base: 방금 저장한 설계서 (목록에 아직 안 들어왔을 때 — 설계서 창에서 저장하고 바로 단계를 바꿀 때)
  // 반환: 단계를 바꿨으면 true (막힘·취소·실패·같은 단계면 false)
  const setStage = async (sheetId, targetStage, { confirmed = false, base = null } = {}) => {
    const sheet = base || designSheets.find(s => s.id === sheetId);
    if (!sheet) return false;
    if (!DESIGN_STAGES.some(s => s.key === targetStage)) return false;
    if (sheet.stage === targetStage) return false;

    // Drop된 설계서는 복원부터 (보관함에 있는 채로 단계가 바뀌거나 아이템화되면 현황·보관함 어디에도 맞지 않음)
    if (sheet.status === 'dropped') {
      showToast(`Drop된 설계서예요. 먼저 복원한 뒤 ${targetStage === 'articled' ? '아이템화' : '단계를 바꿔'} 주세요.`, 'error');
      return false;
    }

    // 생산 현황 샘플 오더 { orderNumber, status, openWork } (없으면 null)
    const order = sampleOrderLink?.getOrderInfo?.(sheetId) || null;
    const targetLabel = DESIGN_STAGES.find(s => s.key === targetStage)?.label || targetStage;

    // '샘플 진행' = EZ-TEX 등록 (설계서 작성·EZ-TEX 단계에서, 생산 현황 샘플 오더가 아직 없을 때)
    //  예전엔 단계만 바뀌고 생산 현황에는 아무것도 안 생겼음
    if (targetStage === 'sampling' && !order && ['draft', 'eztex', undefined, ''].includes(sheet.stage)) {
      const no = String(sheet.eztexOrderNo || '').trim();
      if (!no) {
        showToast("'샘플 진행'은 EZ-TEX O/D NO.를 [등록]하면 넘어가요. 번호를 먼저 넣어 주세요 (등록하면 생산 현황에 샘플 오더가 생겨요).", 'error');
        return false;
      }
      return registerEztexOrderNo(sheetId, no, { base: sheet });
    }

    if (targetStage === 'articled') {
      if (!sheet.articleNo) {
        showToast('Article 번호를 먼저 입력해주세요.', 'error');
        return false;
      }
      //  최종 스펙 — 원단 등록과 같은 규칙 (빈 칸 · 0 · 내폭 > 외폭, utils/sheetSpec.finalSpecError — 리팩토링 2026-11-24)
      const specErr = finalSpecError(sheet.costInput, '아이템화 전에');
      if (specErr) {
        showToast(specErr, 'error');
        return false;
      }
      // [원가 확인] 혼용률 100%가 아니면 원가가 틀어진 원단이 등록되므로 아이템화 막기
      if (!isYarnRatioComplete(sheet.yarns)) {
        showToast(`아이템화 전에 원사 혼용률 합계를 100%로 맞춰 주세요. (현재 ${sumYarnRatio(sheet.yarns)}%)`, 'error');
        return false;
      }
      // 진행 중인 샘플 오더가 있으면 한 번 확인 — 생산 관리자가 진행 중인 오더가 모르는 새 닫히지 않게
      if (!confirmed && order && order.status !== 'completed') {
        const work = order.openWork?.length ? `\n아직 끝나지 않은 공정: ${order.openWork.join(', ')}` : '';
        if (!window.confirm(
          `생산 현황 샘플 오더(${order.orderNumber})가 아직 진행 중이에요.${work}\n\n`
          + "아이템화하면 원단이 등록되고 이 오더는 '완료'로 닫혀요. 계속할까요?"
        )) return false;
      }
    } else if (sheet.stage === 'articled') {
      // 아이템화 → 앞 단계로 되돌림 (원단·샘플 오더는 그대로)
      const fabricMsg = sheet.linkedFabricId ? `\n· 등록된 원단(Article ${sheet.articleNo || '-'})은 원단 관리에 그대로 남아요.` : '';
      const orderMsg = order?.status === 'completed'
        ? `\n· 생산 현황 샘플 오더(${order.orderNumber})는 '완료' 그대로라 '아이템화 대기'로 보여요.` : '';
      if (!window.confirm(`아이템화된 설계서예요. 단계를 '${targetLabel}'(으)로 되돌릴까요?${fabricMsg}${orderMsg}`)) return false;
    } else if (order && sheet.stage === 'sampling') {
      // 샘플 진행 → 설계서 작성·EZ-TEX (생산 현황 샘플 오더는 그대로)
      if (!window.confirm(
        `생산 현황 샘플 오더(${order.orderNumber})가 있는 설계서예요.\n`
        + `설계서 단계만 '${targetLabel}'(으)로 바뀌고 샘플 오더는 그대로예요. 바꿀까요?`
      )) return false;
    }

    const now = new Date().toISOString();
    const updatedSheet = {
      ...sheet,
      stage: targetStage,
      stageEnteredAt: { ...(sheet.stageEnteredAt || {}), [targetStage]: now },
      updatedAt: now
    };

    // articled 진입: 이미 원단이 연결돼 있으면 신규 등록 없이 stage만 복원
    // (사용자가 역방향으로 이동 후 다시 articled로 돌아오는 자연스러운 흐름 지원)
    const stagePatch = {
      stage: updatedSheet.stage,
      stageEnteredAt: updatedSheet.stageEnteredAt,
      updatedAt: updatedSheet.updatedAt,
    };
    if (targetStage === 'articled') {
      if (sheet.linkedFabricId) {
        const ok = await saveDocToCloud('designSheets', updatedSheet);
        if (ok === false) return false;
        syncOpenSheet(sheetId, stagePatch);
        // 생산 현황 샘플 오더도 그 원단에 연결 + 완료
        const fabric = (savedFabrics || []).find(f => String(f.id) === String(sheet.linkedFabricId)) || null;
        const res = await notifyOrder('onArticled', updatedSheet, fabric);
        // 예전에 아이템화했다 되돌린 설계서 = '복원' / '기존 원단에서 연결'로 원단이 먼저 붙은 설계서 = 처음 아이템화
        const head = sheet.stageEnteredAt?.articled
          ? '아이템화 단계로 복원되었습니다 (기존 원단 유지).'
          : `아이템화했어요 — 연결된 원단(${fabric?.article || sheet.articleNo || '-'})을 그대로 써요.`;
        const devNote = await markDevArticled(updatedSheet, fabric);
        showToast(`${head}${articledOrderNote(res)}${devNote}`, res && !res.ok ? 'error' : 'success');
        return true;
      }
      if (saveFabricFromSheet) {
        // 원단 등록이 가드(Article 중복 등)에 막히면 단계 이동도 취소 — 오해 소지 있는 성공 토스트 방지
        //  (단계 이동 알림은 원단 등록 알림에 합침 — 따로 띄우면 생산 현황 샘플 오더 결과가 가려짐)
        return registerFabricFromSheet(updatedSheet, { toastPrefix: `'아이템화' 단계로 이동 — ` });
      }
    }

    const ok = await saveDocToCloud('designSheets', updatedSheet);
    if (ok === false) return false;
    syncOpenSheet(sheetId, stagePatch);
    // 아이템화를 되돌리면 의뢰도 '개발 확정'으로 (2026-11-24)
    const devNote = sheet.stage === 'articled' ? await reopenDevFromArticled(updatedSheet) : '';
    showToast(`'${DESIGN_STAGES.find(s => s.key === targetStage).label}' 단계로 이동했습니다.${devNote}`, 'success');
    return true;
  };

  // [EZ-TEX O/D NO. 등록] 개발/설계 현황 줄의 입력칸 [등록] · [생산 현황에 올리기] (대표님 요청 2026-10-10)
  //  번호 저장(대문자) → 설계서 작성·EZ-TEX 단계면 '샘플 진행'으로 자동 이동(대표님 결정) → 생산 현황에 샘플 오더 만들기·연결
  //  번호가 그대로면 설계서는 저장하지 않고 샘플 오더만 확인 (예전에 등록해 오더가 없는 설계서 → 이걸로 생산 현황에 올림)
  //  단계 칸에서 '샘플 진행'을 골라도 이 함수 (setStage)
  //  opts.base: 방금 저장한 설계서 (목록에 아직 안 들어왔을 때)
  //  opts.strict: 생산 현황 샘플 오더 연결까지 돼야 true — 생산 현황 [작성 중인 설계서 연결] 창 (실패하면 창을 그대로 둬서
  //    다시 고를 수 있게 — 2026-10-19 검토)
  //  반환: 처리했으면 true (빈 번호·Drop된 설계서·저장 실패면 false. strict 면 샘플 오더 연결 실패도 false)
  const registerEztexOrderNo = async (sheetId, rawValue, { base = null, strict = false } = {}) => {
    const sheet = base || designSheets.find(s => s.id === sheetId);
    if (!sheet) return false;
    if (sheet.status === 'dropped') {
      showToast('Drop된 설계서예요. 먼저 복원한 뒤 EZ-TEX O/D NO.를 등록해 주세요.', 'error');
      return false;
    }
    const typed = String(rawValue ?? '').trim();
    if (!typed) {
      showToast('EZ-TEX O/D NO.를 입력해 주세요.', 'error');
      return false;
    }
    const prevNo = String(sheet.eztexOrderNo || '').trim();
    const changed = typed.toUpperCase() !== prevNo.toUpperCase();
    const value = changed ? typed.toUpperCase() : prevNo;
    // 다른 설계서의 샘플 오더 번호면 설계서도 저장하지 않고 막음 (번호를 잘못 넣은 경우가 대부분)
    const conflict = sampleOrderLink?.checkEztexConflict?.(sheet, value) || '';
    if (conflict) {
      showToast(conflict, 'error');
      return false;
    }
    const now = new Date().toISOString();
    const toSampling = sheet.stage === 'draft' || sheet.stage === 'eztex';
    const patch = {
      ...(changed ? { eztexOrderNo: value } : {}),
      ...(toSampling ? samplingEntryPatch(sheet, now) : {}),
    };
    let saved = sheet;
    if (Object.keys(patch).length) {
      const fullPatch = { ...patch, updatedAt: now };
      saved = { ...sheet, ...fullPatch };
      const ok = await saveDocToCloud('designSheets', saved);
      if (ok === false) return false;
      syncOpenSheet(sheetId, fullPatch);
    }
    const res = await notifyOrder('onEztexRegistered', saved, changed ? prevNo : '');
    // 이미 연결돼 있던 샘플 오더([생산 현황에 올리기])도 article# · detail · 폭 · GSM 은 설계서대로 (2026-12-03)
    const artRes = res?.ok ? await notifyOrder('onSheetFields', saved) : null;
    // 예) 'EZ-TEX O/D NO. F-26S046 등록 — '샘플 진행'으로 넘겼어요. 생산 현황에 샘플 오더(F-26S046)를 만들었어요.'
    const head = `EZ-TEX O/D NO. ${value}${changed ? ' 등록' : ''}`;
    const rest = [toSampling ? `'샘플 진행'으로 넘겼어요.` : '', eztexOrderNote(res).trim(), sheetFieldsNote(artRes).trim()].filter(Boolean).join(' ');
    showToast(rest ? `${head} — ${rest}` : head, (res && !res.ok) || (artRes && !artRes.ok) ? 'error' : 'success');
    return strict ? !!res?.ok : true;
  };

  // 생산 현황에서 샘플 오더 order# 를 고치면 설계서 EZ-TEX O/D NO.도 같이 (2026-10-10 — 번호가 어긋나지 않게)
  //  설계서 변경 이력에 '생산 현황에서 order# 변경'으로 남김. 반환: 바꿨으면 true
  const syncEztexFromOrder = async (sheetId, orderNumber) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    const no = String(orderNumber || '').trim().toUpperCase();
    if (!sheet || !no) return false;
    const prev = String(sheet.eztexOrderNo || '').trim();
    if (prev.toUpperCase() === no) return false;
    const now = new Date().toISOString();
    const patch = {
      eztexOrderNo: no,
      changeHistory: [
        { date: now, fields: { eztexOrderNo: prev }, to: { eztexOrderNo: no }, reason: '생산 현황에서 order# 변경' },
        ...(sheet.changeHistory || []),
      ],
      updatedAt: now,
    };
    const ok = await saveDocToCloud('designSheets', { ...sheet, ...patch });
    if (ok === false) return false; // saveDocToCloud가 실패 알림
    syncOpenSheet(sheetId, patch);
    showToast(`설계서 EZ-TEX O/D NO.도 ${no}(으)로 바꿨어요.`, 'success');
    return true;
  };

  // [개발 의뢰 수정 → 설계서 납기] (개발 고도화 2026-11-24 — 예전엔 의뢰 샘플 납기를 고쳐도 설계서는 옛 날짜)
  //  개발/설계 현황에서 의뢰를 고쳐 저장한 뒤 '설계서 · 샘플 오더도 바꿀까요?'에 [예] 하면 (App.handleSaveDevRequestSynced)
  //  변경 이력에 '개발 의뢰 수정에서 납기 변경'. 반환: 저장됐으면 true
  //  opts (납기 연장 2026-11-28): reason = 변경 이력 사유 · by = 누가 · extension = 이 설계서에 쌓을 연장 기록 한 건
  //   (자체개발처럼 의뢰가 없는 개발 건은 설계서에 연장 기록을 남김 — deadline 이 null 이면 납기는 그대로 두고 기록만)
  const applyDevDeadlineToSheet = async (sheetId, deadline, { reason = '개발 의뢰 수정에서 샘플 납기 변경', by = '', extension = null } = {}) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    const next = String(deadline || '').trim();
    if (!sheet || (!next && !extension)) return false;
    const prev = String(sheet.deadline || '').trim();
    const changeDue = !!next && prev !== next;
    if (!changeDue && !extension) return true;
    const now = new Date().toISOString();
    const patch = {
      ...(changeDue ? {
        deadline: next,
        changeHistory: [
          { date: now, fields: { deadline: prev }, to: { deadline: next }, reason, ...(by ? { by } : {}) },
          ...(sheet.changeHistory || []),
        ],
      } : {}),
      ...(extension ? { deadlineExtensions: [...(sheet.deadlineExtensions || []), extension] } : {}),
      updatedAt: now,
    };
    const ok = await saveDocToCloud('designSheets', { ...sheet, ...patch });
    if (ok === false) return false;
    syncOpenSheet(sheetId, patch);
    return true;
  };

  // --- 의뢰 ↔ 설계서 수동 연결 (설계서 쪽에서 진행) ---

  // 자체개발(또는 미연결) 설계서에 기존 개발 의뢰를 수동으로 연결
  //  이미 설계서(아이템)가 있는 의뢰면 한 번 물어보고 아이템으로 더 붙임 (2026-12-18 — 예전엔 '이미 연결된 설계서가 있습니다'로 막음)
  const linkSheetToDevRequest = (sheetId, devReqId) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    const dev = (devRequests || []).find(d => d.id === devReqId);
    if (!sheet || !dev) return;

    const others = liveSheetsOfDev(dev, designSheets).filter(s => s.id !== sheetId);
    //  아이템 번호는 만든 차례 — 이 설계서가 먼저 만든 것이면 맨 뒤가 아니라 앞 번호가 됨 (디버깅 2026-12-18 — 예전 창은 늘 'N+1'이라고 했음)
    const itemAfter = devItemNo(sheet, [...others, sheet].sort(byItemOrder));
    if (others.length > 0) {
      const list = devItemListText([...others, sheet], { markId: sheetId });
      if (!window.confirm(`개발 의뢰 ${dev.devOrderNo || ''}에는 설계서(아이템)가 ${others.length}개 있어요.\n이 설계서(${sheet.fabricName || '원단명 미입력'})를 ${devItemLabel(itemAfter)}로 같이 붙일까요? 붙이면 이렇게 돼요 (만든 차례):\n${list}\n\n(아이템마다 EZ-TEX 번호 · 샘플 오더 · Article이 따로예요)`)) return;
    }

    const now = new Date().toISOString();
    // 설계서 쪽: 의뢰 ID + 개발번호 기록
    const linkPatch = { devRequestId: devReqId, devOrderNo: dev.devOrderNo || sheet.devOrderNo || '', updatedAt: now };
    saveDocToCloud('designSheets', { ...sheet, ...linkPatch });
    syncOpenSheet(sheetId, linkPatch);
    // 의뢰 쪽: 아이템에 맞춰 (모두 아이템화된 설계서면 '아이템화 완료' — 2026-11-24) + 안 끝났으면 '개발투입확정' 승격
    //  (confirmed 신규 진입 시에만 시점 기록 — 예전과 같음). Drop된 의뢰는 연결 후보에 없음
    if (dev.status !== 'rejected') {
      const linkedSheet = { ...sheet, ...linkPatch };
      let next = devDocAfterItems(dev, [...others, linkedSheet], { at: now, sheet: linkedSheet, fillLink: true });
      const base = next || dev;
      if (base.status !== 'articled' && base.status !== 'confirmed') {
        next = {
          ...base,
          linkedDesignSheetId: base.linkedDesignSheetId || sheetId,
          status: 'confirmed',
          statusEnteredAt: { ...(base.statusEnteredAt || {}), confirmed: now },
          updatedAt: now,
        };
      }
      if (next) saveDocToCloud('devRequests', next);
    }
    showToast(`개발 의뢰 ${dev.devOrderNo || ''}와(과) 연결되었습니다.${itemAfter ? ` (${devItemLabel(itemAfter)})` : ''}`, 'success');
  };

  // 설계서 ↔ 의뢰 연결 해제 (설계서는 자체개발로 전환, 의뢰는 유지)
  const unlinkSheetFromDevRequest = (sheetId) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    if (!sheet || !sheet.devRequestId) return;
    const dev = (devRequests || []).find(d => d.id === sheet.devRequestId);
    const otherItems = dev ? liveSheetsOfDev(dev, designSheets).filter(s => s.id !== sheetId) : [];
    //  남은 아이템이 모두 아이템화돼 있으면 의뢰가 닫힘 — 미리 알려 줌 (디버깅 2026-12-18)
    const closes = sheet.status !== 'dropped' && devClosesWith(dev, otherItems);
    if (!window.confirm(otherItems.length
      ? `이 설계서(아이템)만 개발 의뢰 ${dev?.devOrderNo || ''}에서 떼어 낼까요?\n(이 설계서는 자체개발로 전환되고, 의뢰와 다른 아이템 ${otherItems.length}개는 그대로예요)`
        + (closes ? `\n\n남은 아이템이 모두 아이템화돼서, 개발 의뢰는 '아이템화 완료'로 닫혀요.` : '')
      : '이 설계서와 개발 의뢰의 연결을 해제할까요?\n(설계서는 자체개발로 전환되고, 개발 의뢰 자체는 유지됩니다)')) return;

    const now = new Date().toISOString();
    // 설계서 쪽: 의뢰 참조 제거 (자체개발화)
    const unlinkPatch = { devRequestId: null, devOrderNo: '', updatedAt: now };
    saveDocToCloud('designSheets', { ...sheet, ...unlinkPatch });
    syncOpenSheet(sheetId, unlinkPatch);
    // 의뢰 쪽: soft-unlink — linkedDesignSheetId만 해제(다른 아이템이 있으면 그 아이템으로)하고 status(confirmed)는 유지
    //  '아이템화 완료' 의뢰는 아이템이 없어지면 '개발 확정'으로 (설계서가 없으니 다시 설계 대기 — 2026-11-24, 확정 날짜도 새로)
    //  남은 아이템이 모두 아이템화돼 있으면 '아이템화 완료'로 닫힘 (2026-12-18 — devDocAfterItems)
    //  같은 의뢰의 Drop된 옛 설계서의 연결을 풀면 의뢰는 그대로 (아이템이 아님 — 디버깅 2026-11-24)
    //  Drop된 설계서인데 의뢰가 아직 가리키고 있으면 그 칸만 고침 (예전과 같음 — 디버깅 2026-12-18 devUnpointDoc)
    const next = dev && (sheet.status !== 'dropped'
      ? devDocAfterItems(dev, otherItems, { at: now })
      : devUnpointDoc(dev, sheetId, designSheets, now));
    if (next) saveDocToCloud('devRequests', next);
    showToast('개발 의뢰 연결이 해제되었습니다.', 'success');
  };

  // --- CRUD ---

  // 저장 (새로 생성 or 수정)
  // onLinkToDevRequest: (devReqId, sheetId) => void — 설계서 저장 시 의뢰에 자동 연결
  // opts.keepForm: true 면 저장 후 폼을 비우지 않음 (저장 → 원단 등록을 이어서 할 때)
  // 반환: 저장한 설계서 문서(성공) / null(검증 실패·취소·저장 실패 — 폼은 그대로)
  const handleSaveSheet = async (user, onLinkToDevRequest, opts = {}) => {
    let finalInput = { ...sheetInput };
    const storedSheet = editingSheetId ? designSheets.find(s => s.id === editingSheetId) || null : null;

    // [두 사람이 같은 설계서를 볼 때 — 2026-10-10] 창을 연 뒤 다른 곳(다른 PC의 EZ-TEX 등록·의뢰 연결/해제·원단 등록)에서
    //  바뀐 연결 칸은, 이 창에서 손대지 않았으면 저장소 값을 씀 → 열어 둔 창의 옛 값으로 번호·연결이 지워지지 않게
    if (storedSheet && loadedLinksRef.current) {
      const loaded = loadedLinksRef.current;
      LINK_KEYS.forEach(k => {
        if (k in loaded && sameLinkValue(finalInput[k], loaded[k])) {
          finalInput[k] = storedSheet[k] ?? (k === 'devRequestId' || k === 'linkedFabricId' ? null : '');
        }
      });
    }

    // [생산 현황 연동 보호] 샘플 오더가 있는 설계서는 EZ-TEX O/D NO.를 비울 수 없음 (번호는 새 번호로 바꾸기만)
    if (storedSheet && String(storedSheet.eztexOrderNo || '').trim() && !String(finalInput.eztexOrderNo || '').trim()) {
      const linkedNo = sampleOrderLink?.getOrderNumber?.(editingSheetId) || '';
      if (linkedNo) {
        showToast(`생산 현황 샘플 오더(${linkedNo})와 연결된 설계서라 EZ-TEX O/D NO.를 비울 수 없어요. 번호를 바꾸려면 새 번호를 넣어 주세요.`, 'error');
        return null;
      }
    }

    // [New] 자체 설계서인 경우 개발오더넘버를 필수값에서 제외
    // 의뢰가 연결된 설계서만 개발번호 필수 입력 검증
    if (finalInput.devRequestId && !finalInput.devOrderNo) {
      showToast('연결된 개발 의뢰의 개발번호(devOrderNo)가 누락되었습니다.', 'error');
      return null;
    }

    // [방어] 원단명 필수 입력 검증
    if (!finalInput.fabricName?.trim()) {
      showToast('원단명(Name)을 반드시 입력해주세요.', 'error');
      return null;
    }

    // 내폭은 외폭보다 클 수 없음 (원단 관리와 같은 규칙 — 2026-11-24, 예전엔 설계서에만 없었음). 둘 다 적혀 있을 때만
    {
      const err = widthOrderError(finalInput.costInput);
      if (err) {
        showToast(err, 'error');
        return null;
      }
    }

    // [원가 확인] 원사 혼용률 합계가 100%가 아니면 저장 막기 (원단 등록과 같은 규칙 — 대표님 결정 2026-10-03)
    //   비율만큼 원가가 덜/더 잡히고, 연결 원단으로 동기화되면 견적까지 틀어짐
    if (!isYarnRatioComplete(finalInput.yarns)) {
      showToast(`원사 혼용률 합계가 100%가 아닙니다 (현재 ${sumYarnRatio(finalInput.yarns)}%). 비율을 맞춘 뒤 저장해 주세요.`, 'error');
      return null;
    }

    // [연동 보호] 이미 원단이 연결된(아이템화된) 설계서는 재편집 저장 시에도 필수값을 유지해야 한다.
    //   handleSaveSheet가 아래에서 연결 원단으로 역동기화하므로, 빈 Article/스펙이 원단을
    //   조용히 오염시키는 것을 차단한다. (아이템화 전이 검증과 동일한 규칙을 재편집에도 적용)
    if (finalInput.linkedFabricId) {
      const ci = finalInput.costInput || {};
      if (!finalInput.articleNo?.trim()) {
        showToast('원단이 연결된 설계서는 Article 번호를 비울 수 없습니다.', 'error');
        return null;
      }
      if (finalSpecError(ci)) {
        showToast('원단이 연결된 설계서는 최종 스펙(GSM, 내폭, 외폭)을 비울 수 없습니다.', 'error');
        return null;
      }
      // Article을 '다른' 원단과 중복되게 바꾸면 차단 (원단 Article 유일성 보호)
      const a = String(finalInput.articleNo).trim().toUpperCase();
      const collide = (savedFabrics || []).find(
        f => String(f.id) !== String(finalInput.linkedFabricId) &&
             String(f.article || '').trim().toUpperCase() === a
      );
      if (collide) {
        showToast(`같은 Article의 다른 원단이 이미 있습니다: ${a}`, 'error');
        return null;
      }
    }

    // (예전 '설계 변경 사유가 비어있습니다' 확인은 아래 변경 이력에서 — 스펙 칸은 칸마다 사유, 원가·번호 칸이 바뀌었을 때만 묻기 2026-11-30)
    const now = new Date().toISOString();
    const isNew = !editingSheetId;
    const existing = isNew ? null : designSheets.find(s => s.id === editingSheetId);

    // 같은 의뢰에 이미 설계서(아이템)가 있는데 새로 저장하는 경우 — 아이템으로 더 붙일지 한 번 물어봄
    //  (예전 [기획 #3]은 막았음 — 2026-12-18 '1 개발넘버로 2아이템을 개발'부터 의뢰 하나에 아이템 여럿.
    //   개발/설계 현황 [+ 아이템]으로 시작한 설계서는 이미 고른 거라 안 물어봄 — initFromDevRequest addItem)
    if (isNew && finalInput.devRequestId) {
      const dev = (devRequests || []).find(d => d.id === finalInput.devRequestId);
      const items = dev ? liveSheetsOfDev(dev, designSheets) : [];
      const chosen = addItemDevRef.current === finalInput.devRequestId;
      if (items.length > 0 && !chosen) {
        //  새 설계서는 지금 만드니까 늘 맨 뒤 번호 (아이템 N+1)
        if (!window.confirm(`개발 의뢰 ${finalInput.devOrderNo || dev?.devOrderNo || ''}에는 설계서(아이템)가 이미 ${items.length}개 있어요.\n${devItemListText(items)}\n\n이 설계서를 아이템 ${items.length + 1}로 새로 만들까요?\n(아이템마다 EZ-TEX 번호 · 샘플 오더 · Article이 따로예요. 있던 설계서를 고치려던 거면 [취소])`)) return null;
      }
    }

    // [EZ-TEX 등록 → 샘플 진행] (대표님 결정 2026-10-10) 이번 저장으로 EZ-TEX O/D NO.가 새로 들어오거나 바뀌면
    //  번호는 대문자로 맞추고, 설계서 작성·EZ-TEX 단계면 '샘플 진행'으로 넘긴 뒤 생산 현황에 샘플 오더 (아래 저장 끝에서)
    const typedEztex = String(finalInput.eztexOrderNo || '').trim();
    const prevEztex = String(existing?.eztexOrderNo || '').trim();
    const eztexRegistered = !!typedEztex && typedEztex.toUpperCase() !== prevEztex.toUpperCase();
    if (eztexRegistered) {
      finalInput = { ...finalInput, eztexOrderNo: typedEztex.toUpperCase() };
      // 다른 설계서의 샘플 오더 번호면 저장하지 않음 (폼은 그대로 — 번호를 고쳐서 다시 저장)
      const conflict = sampleOrderLink?.checkEztexConflict?.(
        { ...(existing || {}), id: editingSheetId || '' }, finalInput.eztexOrderNo
      ) || '';
      if (conflict) {
        showToast(conflict, 'error');
        return null;
      }
    }

    // [칸 사유 — 대표님 요청 2026-11-30] 저장돼 있던 스펙 칸을 바꿨으면 칸마다 사유를 받아야 저장 (빈 칸에 처음 쓴 건 사유 없이)
    //  [취소]면 저장하지 않고 설계서 창 그대로 (적던 사유는 다음 저장 때 다시 채워 둠)
    const editorName = editorNameOf(user);
    const specChanges = (!isNew && existing) ? specFieldChanges(existing, finalInput, { yarnName: yarnNameOfId }) : [];
    const reasonChanges = specChanges.filter(c => !c.first);
    let specReasons = {};
    if (reasonChanges.length) {
      const answer = await askSpecReasons(editingSheetId, reasonChanges, specChanges.filter(c => c.first));
      if (!answer) return null;
      specReasons = answer; // (적은 사유는 answerSpecReasons 가 저장될 때까지 남겨 둠 — 아래 확인에서 멈춰도 다시 채움)
    }

    // [신규] stageEnteredAt: 신규는 현재 stage로 초기화, 기존은 보존
    //  원단 관리에서 원단으로 만든 설계서(✎ · [설계서 만들기])는 아이템화 날짜 = 원단 처음 등록한 날 (startSheetFromFabric — 2026-12-18)
    const fabricArticledAt = finalInput.stage === 'articled' && finalInput.linkedFabricId ? finalInput.stageEnteredAt?.articled : '';
    const stageEnteredAt = isNew
      ? { [finalInput.stage || 'draft']: fabricArticledAt || now }
      : (existing?.stageEnteredAt || {});

    const itemToSave = {
      ...finalInput,
      // 단계·세부단계·상태·오더넘버·연결 원단은 폼이 아니라 단계 버튼·원단 등록 등이 바꾸는 값 →
      //  수정 저장 때는 저장소 값을 우선 (편집 창이 열린 사이 바뀐 값을 옛 폼 값으로 되돌리지 않게)
      ...(existing ? {
        stage: existing.stage || finalInput.stage,
        orderNumbers: existing.orderNumbers ?? finalInput.orderNumbers,
        linkedFabricId: finalInput.linkedFabricId || existing.linkedFabricId || null,
      } : {}),
      // Drop 날짜 · 사유도 저장소 값 (디버깅 2026-11-24 — 열어 둔 창의 옛 값으로 다른 PC가 남긴 Drop 사유를 지우거나 되살리지 않게)
      ...(existing ? {
        droppedAt: existing.droppedAt ?? null,
        dropReason: existing.dropReason ?? null,
        dropMemo: existing.dropMemo ?? null,
      } : {}),
      // TAG · 부가 정보 — 칸마다 띄어쓰기 정리해서 (SWATCH TAG · 헹거 스티커가 쓰는 값 — 2026-12-13). 칸을 안 건드린 설계서는 그대로 없음
      ...(finalInput.tagInfo ? { tagInfo: cleanTagInfo(finalInput.tagInfo) } : {}),
      // 납기 연장 기록도 저장소 값 (2026-11-28 — 창을 열어 둔 사이 개발/설계 현황에서 연장해도 창 저장이 기록을 지우지 않게)
      ...(existing?.deadlineExtensions ? { deadlineExtensions: existing.deadlineExtensions } : {}),
      // 새 설계서 — 처음 저장할 때 쓴 스펙 칸은 칸 이력 '처음 씀' (누가 · 언제 · 값). 고칠 때는 저장소 값 그대로
      ...(isNew
        ? { fieldFirst: Object.fromEntries(specFieldChanges({}, finalInput, { yarnName: yarnNameOfId }).map(c => [c.key, { at: now, by: editorName, value: c.to }])) }
        : (existing?.fieldFirst ? { fieldFirst: existing.fieldFirst } : {})),
      id: editingSheetId || `ds_${Date.now()}`,
      status: existing?.status || finalInput.status || 'active',
      stageEnteredAt,
      createdBy: isNew ? (user?.email || '') : (existing?.createdBy || ''),
      // createdAt 이 없는 예전 설계서는 id 안 시각으로 채움 — 지금 시각을 넣으면 아이템 차례가 뒤바뀜 (디버깅 2026-12-18 — 아이템 1/2 ↔ 2/2)
      createdAt: isNew ? now : (existing?.createdAt || sheetMadeAt(existing) || now),
      updatedAt: now
    };
    // EZ-TEX O/D NO. 등록 → '샘플 진행' (설계서 작성·EZ-TEX 단계일 때만 — 아이템화 등 뒤 단계·Drop된 설계서는 그대로)
    const autoSampling = eztexRegistered && itemToSave.status !== 'dropped'
      && ['draft', 'eztex', undefined, ''].includes(itemToSave.stage);
    if (autoSampling) Object.assign(itemToSave, samplingEntryPatch(itemToSave, now));

    // === 변경 이력 감지 (수정 모드에서만) ===
    //  ① 스펙 칸 (원단명 · 폭 · GSM · 원사 · 편직 · 조직도 · 염가공 · 후가공) — 위 specChanges, 칸마다 사유 (reasons)
    //  ② 그 밖의 칸 (번호 · 납기 · 원가 · 예전 실측) — 아래 '원가 · 번호 칸 변경 사유' 한 줄 (reason)
    if (!isNew && existing) {
      // ① 스펙 칸 — 처음 쓴 칸은 사유 없이 (칸 이력 '처음 씀')
      const specFields = {};
      const specTo = {};
      const reasons = {};
      specChanges.forEach(c => {
        specFields[c.key] = c.from;
        specTo[c.key] = c.to;
        if (!c.first) reasons[c.key] = String(specReasons[c.key] || '').trim();
      });
      // ② 그 밖의 칸
      const changedFields = {};
      // 바뀐 뒤 값도 같이 남김 (개발 고도화 3단계 2026-11-24 — 예전엔 '옛 값 ▶ 변경됨'만 보였음)
      const changedTo = {};
      // 최상위 필드 비교 (원단명은 ① 스펙 칸)
      ['eztexOrderNo', 'articleNo', 'deadline', 'devOrderNo'].forEach(key => {
        const newVal = String(finalInput[key] || '');
        const oldVal = String(existing[key] || '');
        if (newVal !== oldVal) {
          changedFields[key] = existing[key] || '';
          changedTo[key] = newVal;
        }
      });
      // 중첩 섹션 비교 (knitting, dyeing, finishing, actualData) — 스펙 칸은 ①에서, 조직도 피더 줄도 ①에서 칸마다
      ['knitting', 'dyeing', 'finishing', 'actualData'].forEach(section => {
        Object.keys(finalInput[section] || {}).forEach(field => {
          if (field === 'feeders') return;
          if (isReasonField(`${section}.${field}`)) return;
          const newVal = String(finalInput[section]?.[field] || '');
          const oldVal = String(existing[section]?.[field] || '');
          if (newVal !== oldVal) {
            changedFields[`${section}.${field}`] = oldVal;
            changedTo[`${section}.${field}`] = newVal;
          }
        });
      });
      // costInput 주요 필드 비교 (폭 · GSM · 생산 G/YD 는 ① 스펙 칸)
      //  [원가 개편] 새 원가 필드가 없던 기존 설계서는 기본값(A · 옛 편직료 · 일반)으로 계산돼 왔으므로
      //  그 값과 비교 → 원가를 안 건드리고 저장해도 헛 변경 이력이 남지 않음
      const prevCostValue = (key) => defaultedCostValue(existing.costInput, key);
      ['knitGrade', 'knitKgRate', 'processType', 'dyeingFee', 'marginTier'].forEach(key => {
        const newVal = String(finalInput.costInput?.[key] ?? '');
        const oldVal = String(prevCostValue(key) ?? '');
        //  숫자 칸은 '58' 과 58, '' 와 0 을 같게 (리팩토링 2026-11-24 — 헛 이력 방지). 글자 칸(난이도 · 가공 유형)은 그대로 비교
        const numeric = !TEXT_COST_KEYS.has(key);
        if (!sameHistoryValue(oldVal, newVal, { numeric })) {
          changedFields[`costInput.${key}`] = prevCostValue(key) ?? '';
          changedTo[`costInput.${key}`] = newVal;
        }
      });
      // 외관검사 검사소 — id 대신 검사소 이름으로 비교 · 기록 (원단 관리 동기화 이력과 같은 함수 — utils/sheetHistory, 2026-12-09)
      const prevInspector = inspectorHistoryText(costSettings, existing.costInput);
      const nextInspector = inspectorHistoryText(costSettings, finalInput.costInput);
      if (prevInspector !== nextInspector) {
        changedFields['costInput.visualInspector'] = prevInspector;
        changedTo['costInput.visualInspector'] = nextInspector;
      }
      // 원가 표의 나머지 항목 — 위험마진(%)·kg단가 구간·후가공·추가비용 (예전엔 바꿔도 이력에 안 남았음)
      //  목록은 내용을 통째로 비교하고(줄 id 제외), 이력에는 바뀌기 전 내용을 짧은 글자로
      const prevRisk = existing.costInput?.riskMarginPct ?? '';
      if (!sameHistoryValue(prevRisk, finalInput.costInput?.riskMarginPct ?? '', { numeric: true })) {
        changedFields['costInput.riskMarginPct'] = prevRisk;
        changedTo['costInput.riskMarginPct'] = String(finalInput.costInput?.riskMarginPct ?? '');
      }
      // 원단 MOQ · MCQ · 원단 비고 (2026-12-13 설계서에 칸 — 칸이 없던 예전 설계서는 연결된 원단 값과 비교해 헛 이력을 안 남김)
      {
        const lf = existing.linkedFabricId ? (savedFabrics || []).find(f => String(f.id) === String(existing.linkedFabricId)) : null;
        ITEM_LOT_KEYS.forEach(key => {
          const prev = existing.costInput?.[key] ?? lf?.[key] ?? '';
          if (!sameHistoryValue(prev, finalInput.costInput?.[key] ?? '', { numeric: true })) {
            changedFields[`costInput.${key}`] = String(prev);
            changedTo[`costInput.${key}`] = String(finalInput.costInput?.[key] ?? '');
          }
        });
        const prevRemarks = String(existing.fabricRemarks ?? lf?.remarks ?? '');
        if (prevRemarks.trim() !== String(finalInput.fabricRemarks ?? '').trim()) {
          changedFields.fabricRemarks = prevRemarks;
          changedTo.fabricRemarks = String(finalInput.fabricRemarks ?? '');
        }
      }
      //  (요약 글자 · 비교는 원단 관리 동기화 이력과 같은 함수 — utils/sheetHistory, 리팩토링 2026-11-24)
      Object.keys(COST_LIST_SUMMARIES).forEach(key => {
        const c = costListChange(key, existing.costInput?.[key], finalInput.costInput?.[key]);
        if (c) {
          changedFields[`costInput.${key}`] = c.from;
          changedTo[`costInput.${key}`] = c.to;
        }
      });
      // (원사 · 비율 · 조직도 피더 줄은 2026-11-30부터 ① 스펙 칸 — 칸마다 사유. 예전 이력의 'knitting.feeders' 요약 줄은 그대로 보임)
      // 원가 칸이 바뀌었는데 아래 사유 칸이 비었으면 한 번 물음 (예전엔 아무것도 안 바꿔도 물었음)
      //  번호 칸(EZ-TEX · Article · 개발번호) · 납기는 등록 · 연장 같은 일의 순서라 묻지 않음 (적었으면 같이 남음)
      const costKeys = Object.keys(changedFields).filter(k => k.startsWith('costInput.'));
      if (costKeys.length > 0 && !String(finalInput.changeReason || '').trim()) {
        if (!window.confirm(`원가 칸이 바뀌었어요 (${costKeys.map(fieldLabel).join(', ')}).\n'단가' 탭 맨 아래 '원가 · 번호 칸 변경 사유'가 비어 있어요.\n\n사유 없이 저장할까요?`)) {
          return null;
        }
      }
      // 변경사항이 있으면 이력에 추가 (누가 · 바뀐 뒤 값도 — 2026-11-24 / 스펙 칸 사유 reasons — 2026-11-30)
      //  reasons 가 있는 이력 = 새 이력 (칸 이력은 칸마다 reasons[칸], reason 은 원가 · 번호 칸 것)
      if (specChanges.length > 0 || Object.keys(changedFields).length > 0) {
        const historyEntry = {
          date: now,
          fields: { ...specFields, ...changedFields },
          to: { ...specTo, ...changedTo },
          by: editorName,
          reason: String(finalInput.changeReason || '').trim(),
          reasons,
        };
        itemToSave.changeHistory = [
          historyEntry,
          ...(existing.changeHistory || [])
        ];
      }
    }
    // changeReason은 임시 필드이므로 Firebase에 저장하지 않음
    delete itemToSave.changeReason;

    const saved = await saveDocToCloud('designSheets', itemToSave);
    if (saved === false) return null; // 저장 실패 → 폼 그대로 (saveDocToCloud가 실패 알림)
    reasonDraftRef.current = { sheetId: null, reasons: {} }; // 저장됐으니 적어 둔 칸 사유는 버림
    // [양방향 동기화] 연결된 원단이 있다면 해당 원단 DB도 같은 값으로 덮어씀
    // [B4 수정] ?? 연산자로 사용자가 의도한 0값을 보존
    if (itemToSave.linkedFabricId) {
      const linkedFabric = savedFabrics?.find(f => String(f.id) === String(itemToSave.linkedFabricId));
      if (linkedFabric) {
        const ci = itemToSave.costInput || {};
        // [Step 3] DB 저장 전 객체 복사 후 임시 플래그 제거 → DB 스키마 오염 방지
        const fabricToSync = {
          ...linkedFabric,
          linkedSheetId: itemToSave.id, // [Step 1] 원단 DB에 연동 설계서 ID 삽입 (양방향 참조 매듭)
          // [기획오류 #2 수정] article, itemName도 동기화
          article: itemToSave.articleNo ?? linkedFabric.article,
          itemName: itemToSave.fabricName ?? linkedFabric.itemName,
          widthFull: ci.widthFull ?? linkedFabric.widthFull,
          widthCut: ci.widthCut ?? linkedFabric.widthCut,
          gsm: ci.gsm ?? linkedFabric.gsm,
          costGYd: ci.costGYd ?? linkedFabric.costGYd,
          knittingFee1k: ci.knittingFee1k ?? linkedFabric.knittingFee1k,
          knittingFee3k: ci.knittingFee3k ?? linkedFabric.knittingFee3k,
          knittingFee5k: ci.knittingFee5k ?? linkedFabric.knittingFee5k,
          dyeingFee: ci.dyeingFee ?? linkedFabric.dyeingFee,
          extraFee1k: ci.extraFee1k ?? linkedFabric.extraFee1k,
          extraFee3k: ci.extraFee3k ?? linkedFabric.extraFee3k,
          extraFee5k: ci.extraFee5k ?? linkedFabric.extraFee5k,
          losses: ci.losses ?? linkedFabric.losses,
          marginTier: ci.marginTier ?? linkedFabric.marginTier,
          brandExtra: ci.brandExtra ?? linkedFabric.brandExtra,
          // [원가 개편] 편직 난이도·kg단가·구간 단가·가공 유형·외관검사 검사소·후가공·추가비용·위험마진 (원단은 맨 위 칸에 보관)
          //  (원단 → 설계서 동기화와 같은 칸 목록 — utils/costFields.ITEM_COST_SYNC_KEYS)
          ...syncItemCostFields(ci, linkedFabric),
          // 원단 비고 — 설계서 '원단 비고' 칸 (원단 관리 목록 · 원가 계산기 '원단 비고'와 같은 값 — 2026-12-13)
          remarks: itemToSave.fabricRemarks ?? linkedFabric.remarks ?? '',
          // TAG · 부가 정보 — 설계서 칸 값 그대로 원단에 (원단 비고와 같은 방식 — 2026-12-13)
          tagInfo: itemToSave.tagInfo ?? linkedFabric.tagInfo,
          yarns: itemToSave.yarns || linkedFabric.yarns || []
        };
        await saveDocToCloud('fabrics', fabricToSync);
      }
    }

    // 의뢰 연결: devRequestId가 있으면 의뢰에 설계서 ID를 기록
    //  Drop된 설계서는 연결·확정하지 않음 — 보관함의 설계서를 열어 고쳐 저장해도 의뢰가 되살아나지 않게 (복원은 [복원]으로)
    if (itemToSave.devRequestId && onLinkToDevRequest && itemToSave.status !== 'dropped') {
      // '아이템화 완료'로 닫힌 의뢰에 아직 안 끝난 새 아이템이 생기면 의뢰를 다시 '개발 확정'으로 (2026-12-18 — linkAndConfirm 은 아이템화 완료 의뢰를 안 건드림)
      const itemDev = devOfSheet(itemToSave);
      if (isNew && itemDev?.status === 'articled' && itemToSave.stage !== 'articled') {
        await syncDevWithItems(itemDev, devItemsAfter(itemDev, { changed: itemToSave }));
      } else {
        onLinkToDevRequest(itemToSave.devRequestId, itemToSave.id);
      }
    }

    // [제거됨] draft → eztex 자동 전환 로직 제거
    // 이유: 설계서 저장 ≠ 단계 전환. 아직 작성 중인 설계서가 강제로 다음 단계로 넘어가는 것을 방지
    // 단계 전환은 생산관리자가 '다음 단계로' 버튼을 명시적으로 클릭해야만 진행됩니다.
    //  ※ 예외 (대표님 결정 2026-10-10): EZ-TEX O/D NO.를 새로 넣어 저장하면 '샘플 진행'으로 (위 autoSampling)

    // EZ-TEX O/D NO. 등록 → 생산 현황 샘플 오더 만들기·연결 (결과는 저장 알림에 붙임)
    const orderRes = eztexRegistered ? await notifyOrder('onEztexRegistered', itemToSave, prevEztex) : null;
    // 설계서 → 생산 현황 샘플 오더 article# · detail · 폭 · GSM (대표님 결정 2026-12-03 — 설계서가 기준). 연결된 오더가 없거나 같으면 그대로
    const articleRes = await notifyOrder('onSheetFields', itemToSave);

    if (!opts.keepForm) resetSheetForm();
    const savedMsg = isNew ? '설계서가 저장되었습니다.' : '설계서가 수정되었습니다.';
    const stageMsg = autoSampling ? ` EZ-TEX O/D NO. 등록 — '샘플 진행'으로 넘겼어요.` : '';
    showToast(
      `${savedMsg}${stageMsg}${eztexOrderNote(orderRes)}${sheetFieldsNote(articleRes)}`,
      (orderRes && !orderRes.ok) || (articleRes && !articleRes.ok) ? 'error' : 'success'
    );
    return itemToSave;
  };

  // 수정 모드 진입
  //  opts.fabric: 원단 관리 목록에서 열 때 그 줄의 원단 — 원단 쪽만 이어진 예전 설계서(linkedFabricId 없음)면 이 창에서 원단을 이어 줌
  //   (디버깅 2026-12-13 — 예전엔 목록엔 설계서 칩이 보이는데, 설계서를 고쳐 저장해도 원단으로 안 넘어갔음.
  //    연결 칸은 '저장할까요?' 비교에서 빠지는 칸이라 열자마자 묻지 않음. 아래 loadedLinksRef 는 저장된 그대로 → 저장하면 이 연결이 남음)
  const handleEditSheet = (sheet, opts) => {
    const fabric = opts?.fabric || null;   // (다른 곳은 설계서만 넘김 — onClick 으로 바로 넘겨도 괜찮게)
    const initial = getInitialSheetInput();
    const spec = normalizeSheetSpec(sheet, initial);
    const noFabricLink = sheet.linkedFabricId == null || String(sheet.linkedFabricId) === '';
    const linkFix = fabric && noFabricLink ? { linkedFabricId: String(fabric.id) } : {};
    const linkedFabricId = linkFix.linkedFabricId ?? sheet.linkedFabricId;
    // 원단이 연결된 설계서 — '원단 비고' · 원단 MOQ · MCQ 칸이 아직 없으면(예전 설계서) 원단 값으로 채움 (2026-12-13)
    //  설계서 창 하나로 고치게 되면서 생긴 칸 — 열자마자 '저장할까요?'가 뜨지 않게 처음 값으로 (저장하면 그대로 원단에)
    const fab = linkedFabricId ? (savedFabrics || []).find(f => String(f.id) === String(linkedFabricId)) : null;
    const fromFab = fab ? {
      ...(sheet.fabricRemarks == null ? { fabricRemarks: String(fab.remarks || '') } : {}),
      // TAG · 부가 정보도 — 설계서에 아직 없으면 원단 값 (EZ-TEX TAG 가져오기 · 원가 계산기에서 넣은 값 — 2026-12-13)
      ...(sheet.tagInfo == null && fab.tagInfo ? { tagInfo: fab.tagInfo } : {}),
      costInput: { ...spec.costInput, ...Object.fromEntries(ITEM_LOT_KEYS.filter(k => sheet.costInput?.[k] == null).map(k => [k, fab[k] ?? ''])) },
    } : {};
    setSheetInput({
      ...initial,
      ...sheet,
      ...linkFix,
      ...spec,
      ...fromFab,
      orderNumbers: sheet.orderNumbers || []
    });
    setEditingSheetId(sheet.id);
    loadedLinksRef.current = pickLinkFields({ ...Object.fromEntries(LINK_KEYS.map(k => [k, null])), ...sheet });
  };

  // [설계서 만들기 — 원단 관리 합침 2026-12-13] 설계서 없이 등록한 원단에 설계서를 붙임
  //  원단 값(스펙 · 원사 · 원가 칸 · MOQ · MCQ · 비고)으로 새 설계서 폼을 채우고 그 원단에 연결 — 이미 아이템이라 단계는 '아이템화'
  //  저장하면 원단에도 설계서가 연결됨 (handleSaveSheet 의 원단 동기화 — linkedSheetId). 편직 · 염가공 칸은 설계서 창에서 채움
  //  반환: 폼을 채웠으면 true (이미 설계서가 있는 원단이면 false)
  const startSheetFromFabric = (fab) => {
    if (!fab) return false;
    //  이미 설계서가 있는지 — 원단 관리 목록 칩과 같은 규칙 (fabricRowModel.findLinkedSheet — 다른 원단으로 옮겨 간 예전 연결은 없는 것으로)
    const taken = findLinkedSheet(fab, designSheets);
    if (taken) {
      showToast(`이 원단에는 이미 설계서가 있어요 (${sheetSourceLabel(taken)}).`, 'error');
      return false;
    }
    const initial = getInitialSheetInput();
    //  아이템화 날짜 = 원단을 처음 등록한 날 (원단 관리 '아이템화 · 등록 날짜 순'이 설계서를 만든 날로 튀지 않게 — 2026-12-18)
    //  예전 원단(id 에 만든 때가 없는 것)은 저장한 때
    const fabAt = fabricCreatedAt(fab);
    setSheetInput({
      ...initial,
      ...sheetPatchFromFabric(initial, fab),
      stage: 'articled',
      ...(fabAt ? { stageEnteredAt: { articled: fabAt } } : {}),
    });
    setEditingSheetId(null);
    loadedLinksRef.current = null;
    addItemDevRef.current = null;
    return true;
  };

  // [아이템으로 바로 등록 — 원단 관리 [+ 새 원단 ▾] 2026-12-18 원가 계산기를 설계서로 합침]
  //  빈 설계서를 '아이템화' 단계로 — 저장하면 설계서 저장 + 원단 등록을 한 번에 (saveSheetAndRegisterFabric)
  //  예전 '설계 없이 등록'(원가 계산기) 대신. 개발 흐름(의뢰 · 샘플)을 거치지 않는 아이템
  const startItemSheet = () => {
    resetSheetForm();
    setSheetInput(prev => ({ ...prev, stage: 'articled' }));
  };

  // [기존 설계서 불러오기 — 대표님 요청 2026-11-11] 새 설계서(저장 전)에 다른 설계서의 스펙을 복사해서 시작
  //  · 복사: 원사 배합 · 편직 · 염가공 · 후가공 · 원가 칸 / 원단명은 비었거나 앞서 불러온 이름 그대로일 때만
  //  · 그대로: 지금 폼의 번호·연결·납기·등록 날짜 ([설계 시작] = 그 의뢰 것, 생산 현황 [새 설계서 작성] = 그 오더 번호)
  //  · 안 가져옴: 원본의 EZ-TEX·Article·개발번호·단계·변경 이력·담당자 확인 표시·실측 데이터·원단/샘플 오더 연결
  //  · 원본 설계서는 바꾸지 않음 (값만 복사 — 원사·피더 줄도 새 객체로). 출처는 copiedFrom 에 적어 저장 (화면 위 '📋 ○○에서 불러옴')
  //  · 저장된 설계서를 고치는 중이면 하지 않음 (다른 설계서 값으로 덮어쓰면 변경 이력이 꼬임 — 버튼도 새 설계서에서만 보임)
  //  반환: 불러왔으면 true (취소·막힘이면 false — 창은 그대로)
  const loadSheetAsTemplate = (source) => {
    if (!source) return false;
    if (editingSheetId) {
      showToast('저장된 설계서에는 불러올 수 없어요. 새 설계서에서 불러와 주세요.', 'error');
      return false;
    }
    const initial = getInitialSheetInput();
    const label = sheetSourceLabel(source);
    // 직접 적은 스펙이 있으면 덮어쓰기 전에 물어봄
    if (hasSpecInput(sheetInput, initial) && !window.confirm(
      `'${label}' 설계서의 스펙(원사·편직·염가공·후가공·원가 칸)을 불러올까요?\n\n` +
      `지금 적혀 있는 스펙은 불러온 값으로 바뀌어요. (개발번호·납기 등 번호 칸은 그대로)`
    )) return false;

    const spec = normalizeSheetSpec(source, initial);
    setSheetInput(prev => {
      // 원단명: 비었거나, 앞서 불러온 설계서 이름 그대로면(손대지 않음) 이번 설계서 이름으로 — 직접 적은 이름은 그대로
      const prevName = String(prev.fabricName || '').trim();
      const prevSource = prev.copiedFrom?.sheetId
        ? (designSheets || []).find(s => String(s.id) === String(prev.copiedFrom.sheetId))
        : null;
      //  가설계서에서 불러온 이름도 '불러온 이름'으로 봄 (디버깅 2026-11-24 — 예전엔 직접 친 이름으로 보고 남겼음)
      const nameFromPrevLoad = (!!prevSource && prevName === String(prevSource.fabricName || '').trim())
        || (!!prev.fromTemp?.tempId && prevName === String(prev.fromTemp.fabricName || '').trim());
      return {
        ...prev,
        fabricName: (!prevName || nameFromPrevLoad) ? String(source.fabricName || '') : prev.fabricName,
        ...spec,
        // 원단 MOQ · MCQ 직접 값은 원단마다 정하는 값이라 불러오지 않음 — 이 설계서 칸 그대로 (2026-12-13)
        costInput: { ...spec.costInput, ...pickItemLotFields(prev.costInput) },
        knitting: {
          ...spec.knitting,
          ...(Array.isArray(spec.knitting.feeders) ? { feeders: spec.knitting.feeders.map(f => ({ ...f })) } : {})
        },
        yarns: (spec.yarns || []).map(s => (s ? { ...s } : s)),
        // 원본의 칸 이력(처음 씀 · 변경 이력)은 가져오지 않음 — 이 설계서를 저장할 때 '처음 씀'으로 새로 남음
        copiedFrom: { sheetId: source.id, label, at: new Date().toISOString() },
        // 앞서 가설계서를 불러왔어도 스펙은 이제 이 설계서 것 — 가설계서 출처는 지움 ('정식 전환됨'이 엉뚱하게 붙지 않게, 2026-11-24)
        fromTemp: null,
      };
    });
    showToast(`'${label}' 설계서 스펙을 불러왔어요. 고친 뒤 저장하면 새 설계서로 저장돼요 (원본은 그대로).`, 'success');
    return true;
  };

  // 반환: 삭제했으면 true (취소·차단·실패면 false — 편집 창은 그대로 두도록)
  // 설계서 삭제 — 설계서 창의 [삭제]와 개발/설계 현황 목록의 🗑 가 같이 씀
  //  반환: 지웠으면 true (막힘·취소·실패면 false — 호출부에서 창 닫기 판단)
  const handleDeleteSheet = async (id) => {
    const sheet = designSheets.find(s => s.id === id);

    // [방어] 아이템화 완료 설계서는 삭제 차단 — 확정된 생산 데이터 보호
    if (sheet?.stage === 'articled') {
      showToast('아이템화가 완료된 설계서는 삭제할 수 없습니다. (데이터 보호)', 'error');
      return false;
    }

    // 지우면 같이 정리되는 연결 — 확인 창에 미리 알려 줌 (목록에서 바로 지울 때도 어떤 설계서인지 알 수 있게 이름도)
    //  아이템이 여럿인 의뢰면 남은 아이템으로 이어짐 (2026-12-18 — 남은 아이템이 모두 아이템화돼 있으면 의뢰가 '아이템화 완료'로 닫힘)
    const sheetDev = devOfSheet(sheet);
    const otherItems = sheetDev && sheet?.status !== 'dropped' ? liveSheetsOfDev(sheetDev, designSheets).filter(s => s.id !== id) : [];
    const linkedDev = sheetDev && (sheetDev.linkedDesignSheetId === id || otherItems.length > 0) && sheet?.status !== 'dropped' ? sheetDev : null;
    // '기존 원단에서 연결'로 이어 둔 원단 — 원단은 남기고 연결만 풂 (대표님 결정 2026-10-06)
    //  (예전엔 원단 쪽 연결이 남아 그 원단을 다른 설계서에 다시 연결할 수 없었음)
    const linkedFabrics = (savedFabrics || []).filter(f => String(f.linkedSheetId) === String(id));
    const linkedOrderNo = sampleOrderLink?.getOrderNumber?.(id) || '';
    const label = [sheet?.eztexOrderNo, sheet?.devOrderNo, sheet?.fabricName].filter(Boolean).join(' · ');
    const notes = [];
    if (linkedDev) {
      notes.push(otherItems.length > 0
        ? `개발 의뢰(${linkedDev.devOrderNo || '-'})의 다른 아이템 ${otherItems.length}개는 그대로예요.`
          + (devClosesWith(linkedDev, otherItems) ? ` 남은 아이템이 모두 아이템화돼서, 의뢰는 '아이템화 완료'로 닫혀요.` : '')
        : `연결된 개발 의뢰(${linkedDev.devOrderNo || '-'})는 남고 연결만 풀려요 — 개발 의뢰 현황에 '설계 대기'로 다시 보여요.`);
    }
    if (linkedFabrics.length > 0) notes.push(`연결된 원단(${linkedFabrics.map(f => f.article || f.itemName || '-').join(', ')})은 원단 리스트에 남고, 설계서 연결만 풀려요.`);
    if (linkedOrderNo) notes.push(`생산 현황 샘플 오더(${linkedOrderNo})는 남고 설계서 연결만 풀려요.`);

    // [방어] 샘플 진행 중인 설계서는 이중 경고
    const head = sheet?.stage === 'sampling' ? '⚠️ 샘플 진행 중인 설계서입니다!\n' : '';
    const msg = `${head}${label ? `'${label}' 설계서` : '이 설계서'}를 영구 삭제할까요? (삭제된 설계서는 복구할 수 없습니다.)`
      + (notes.length ? `\n\n· ${notes.join('\n· ')}` : '');

    if (!window.confirm(msg)) return false;

    // 먼저 지우고, 지워졌을 때만 연결 정리 (삭제가 실패했는데 연결만 끊기는 일 방지)
    const ok = await deleteDocFromCloud('designSheets', id);
    if (ok === false) return false; // deleteDocFromCloud가 '삭제 실패' 알림

    // [A4 수정] 연결된 의뢰의 linkedDesignSheetId 해제(다른 아이템이 있으면 그 아이템으로) → 의뢰 영구잠김 방지
    //  남은 아이템이 모두 아이템화돼 있으면 '아이템화 완료'로 닫힘 (devFlowModel.devDocAfterItems — 2026-12-18)
    let devNote = '';
    if (linkedDev) devNote = await syncDevWithItems(linkedDev, otherItems);
    else {
      //  Drop된 설계서(아이템 아님)인데 의뢰가 아직 가리키고 있으면 그 칸만 고침 (예전과 같음 — 디버깅 2026-12-18)
      const unpointed = devUnpointDoc(sheetDev, id, designSheets);
      if (unpointed) await saveDocToCloud('devRequests', unpointed);
    }
    // 연결된 원단의 linkedSheetId 해제 → 그 원단을 다른 설계서에 다시 연결할 수 있게
    linkedFabrics.forEach(f => saveDocToCloud('fabrics', { ...f, linkedSheetId: null }));
    // 생산 현황 샘플 오더는 남기고 설계서 연결만 풂
    await notifyOrder('onDeleted', id);
    showToast(`설계서가 삭제되었습니다.${devNote}`, 'success');
    return true;
  };

  // --- 버전(개선) 관리 제거됨 → 변경 이력 방식으로 대체 ---
  // 설계서 수정 시 handleSaveSheet 내부에서 자동으로 changeHistory에 이력 축적

  // --- Cost 연동 ---
  // 설계서의 costInput + yarns 데이터를 기존 calculateCost에 전달
  //  생지 러닝 아이템은 원단에만 있는 값 (원단 관리 [생지 러닝] 체크) — 연결된 원단 값을 같이 넘김 (설계서 MOQ 칸 · 원가 표 'MOQ 없음', 2026-12-13 7차)
  const getDesignCost = (sheet) => {
    if (!sheet || !calculateCost) return null;
    const linked = (savedFabrics || []).find(f => (sheet.linkedFabricId && String(f.id) === String(sheet.linkedFabricId))
      || (sheet.id && String(f.linkedSheetId) === String(sheet.id)));
    const fabricData = {
      ...(sheet.costInput || {}),
      yarns: sheet.yarns || [],
      ...(linked?.greigeRunning === true ? { greigeRunning: true } : {}),
    };
    return calculateCost(fabricData);
  };

  // 개발 의뢰에서 설계서로 연동 시 초기값 세팅 (buyerName 제거 — 의뢰에서 참조)
  //  (2026-10-06 ~ 11-29 에는 개발 의뢰 원가 견적의 예상 스펙도 채웠음 — 원가 견적을 없애면서 뺌. 비슷한 원단은 [설계서 불러오기])
  //  addItem: 개발/설계 현황 [+ 아이템]으로 시작 — 이미 설계서가 있는 의뢰에 아이템을 더 만드는 거라 저장할 때 다시 묻지 않음 (2026-12-18)
  const initFromDevRequest = (devData) => {
    const initial = getInitialSheetInput();
    setSheetInput({
      ...initial,
      devOrderNo: devData.devOrderNo || '',
      devRequestId: devData.devRequestId || null,
      deadline: devData.sampleDeadline || ''  // 샘플 생산 납기 자동 연동
    });
    setEditingSheetId(null);
    loadedLinksRef.current = null;
    addItemDevRef.current = devData.addItem ? (devData.devRequestId || null) : null;
  };

  // 생산 현황 신제품 샘플 오더 → 새 설계서 (⋯ 메뉴 [새 설계서 작성] — 대표님 요청 2026-10-19
  //  '개발/설계 현황을 거치지 않더라도 설계서 작성해서 아이템화')
  //  EZ-TEX O/D NO. = order# · 원단명 = detail · 납기 = 오더 납기 · Article = 오더 article#(원단 관리와 연결 안 된 것만)
  //  편직처·염색처는 목록에서 고르는 칸이라 채우지 않음. 저장하면 EZ-TEX 등록과 같이 '샘플 진행' + 이 오더와 연결 (handleSaveSheet)
  const initFromOrder = (order) => {
    if (!order) return;
    const initial = getInitialSheetInput();
    setSheetInput({
      ...initial,
      eztexOrderNo: String(order.orderNumber || '').trim().toUpperCase(),
      fabricName: String(order.detail || '').trim(),
      deadline: order.finalDueDate || '',
      articleNo: order.linkedFabricId ? '' : String(order.articleNo || '').trim(),
    });
    setEditingSheetId(null);
    loadedLinksRef.current = null;
    addItemDevRef.current = null;
  };

  // [D3] generateSelfDevOrderNo 제거됨 — 자체 설계서는 빈칸 유지 정책 (데드코드 정리)

  // 아이템화 시 원단 자동 등록 (savedFabrics에 변환 저장)
  // 반환값: 등록 성공 true / 가드에 막혀 미등록·저장 실패 false (호출부에서 단계 이동·모달 닫기 판단에 사용)
  // 등록되면 생산 현황 샘플 오더도 그 원단(article#)에 연결 + '완료' (sampleOrderLink.onArticled — 대표님 요청 2026-10-10)
  // opts.toastPrefix: 알림 앞에 붙일 말 (단계 이동에서 부를 때 — 알림을 하나로 합침)
  const registerFabricFromSheet = async (sheet, { toastPrefix = '' } = {}) => {
    if (!saveFabricFromSheet) return false;

    // Drop된 설계서는 복원부터 — 'Drop인데 아이템화'(보관함에도 아이템화 목록에도 안 맞는 상태)가 되지 않게
    if (sheet.status === 'dropped') {
      showToast('Drop된 설계서예요. 먼저 복원한 뒤 원단으로 등록해 주세요.', 'error');
      return false;
    }

    // [A2 방어] 이미 원단이 등록된 설계서는 중복 등록 차단
    if (sheet.linkedFabricId) {
      showToast('이미 원단이 등록된 설계서입니다.', 'error');
      return false;
    }

    // [원가 확인] 혼용률 100%가 아니면 원단으로 등록하지 않음 (원가가 틀어진 원단이 견적에 들어가는 것 방지)
    if (!isYarnRatioComplete(sheet.yarns)) {
      showToast(`원사 혼용률 합계를 100%로 맞춘 뒤 원단으로 등록해 주세요. (현재 ${sumYarnRatio(sheet.yarns)}%)`, 'error');
      return false;
    }

    // 최종 스펙(GSM · 내폭 · 외폭) — 어디서 불러도 한 번 더 (2026-11-24 — 빈칸이면 예전엔 58/56/300으로 등록됐음)
    {
      const specErr = finalSpecError(sheet.costInput, '원단 등록 전에');
      if (specErr) {
        showToast(specErr, 'error');
        return false;
      }
    }

    // [연동 보호] 동일 Article 원단이 이미 있으면 자동 등록 차단 (수동 원단 저장과 동일한 유일성 규칙)
    //   → 수동 등록만 막혀 있고 자동 등록/동기화로 중복 Article이 새는 비대칭 제거
    const dupArticle = String(sheet.articleNo || '').trim().toUpperCase();
    if (dupArticle) {
      const dupFabric = (savedFabrics || []).find(
        f => String(f.article || '').trim().toUpperCase() === dupArticle
      );
      if (dupFabric) {
        showToast(`이미 같은 Article의 원단이 있습니다: ${dupArticle}. 다른 Article로 변경 후 등록하세요.`, 'error');
        return false;
      }
    }

    // [B3 수정] ID를 문자열로 생성하여 타입 불일치 방지
    const fabricId = `fab_${Date.now()}`;
    const ci = sheet.costInput || {};
    const srcDev = devOfSheet(sheet); // 어느 개발 건에서 왔는지 (원단 devSource · 비고)
    const fabricData = {
      id: fabricId,
      linkedSheetId: sheet.id,
      date: new Date().toLocaleDateString(),
      article: sheet.articleNo || '',
      itemName: sheet.fabricName || '',
      // TAG · 부가 정보 (설계서 칸 — 2026-12-13)
      ...(sheet.tagInfo && !isTagInfoEmpty(sheet.tagInfo) ? { tagInfo: cleanTagInfo(sheet.tagInfo) } : {}),
      // 최종 스펙은 위에서 확인했으므로 그대로 숫자로 (예전 58/56/300 대체값은 없앰 — 2026-11-24)
      widthFull: Number(ci.widthFull),
      widthCut: Number(ci.widthCut),
      gsm: Number(ci.gsm),
      costGYd: (ci.costGYd === '' || ci.costGYd == null) ? '' : Number(ci.costGYd),
      knittingFee1k: (ci.knittingFee1k === '' || ci.knittingFee1k == null) ? 3000 : Number(ci.knittingFee1k),
      knittingFee3k: (ci.knittingFee3k === '' || ci.knittingFee3k == null) ? 2000 : Number(ci.knittingFee3k),
      knittingFee5k: (ci.knittingFee5k === '' || ci.knittingFee5k == null) ? 2000 : Number(ci.knittingFee5k),
      dyeingFee: (ci.dyeingFee === '' || ci.dyeingFee == null) ? 8800 : Number(ci.dyeingFee),
      extraFee1k: (ci.extraFee1k === '' || ci.extraFee1k == null) ? 900 : Number(ci.extraFee1k),
      extraFee3k: (ci.extraFee3k === '' || ci.extraFee3k == null) ? 700 : Number(ci.extraFee3k),
      extraFee5k: (ci.extraFee5k === '' || ci.extraFee5k == null) ? 500 : Number(ci.extraFee5k),
      losses: ci.losses ?? { tier1k:{knit:5,dye:10}, tier3k:{knit:3,dye:10}, tier5k:{knit:3,dye:9} },
      marginTier: ci.marginTier ?? 3,
      brandExtra: ci.brandExtra ?? { tier1k:1000, tier3k:700, tier5k:500 },
      // [원가 개편] 원가 모델 칸 (없으면 A · 옛 편직료 · 일반 · 기본 검사소) + 위험마진 보존
      //  (원단 수정 열기 · 설계서에 원단 불러오기와 같은 함수 — utils/costFields)
      ...pickItemCostFields(ci),
      ...pickItemLotFields(ci),   // 원단 MOQ · MCQ 직접 값 (설계서 칸 — 2026-12-13)
      riskMarginPct: Number(ci.riskMarginPct || 0),
      yarns: normalizeYarnSlots(sheet.yarns),
      // 어느 개발 건에서 왔는지 — 개발번호 · 바이어 (2026-11-24 — 예전엔 개발번호만 메모에)
      devSource: srcDev ? { devRequestId: srcDev.id, devOrderNo: srcDev.devOrderNo || sheet.devOrderNo || '', buyerName: srcDev.buyerName || '' } : null,
      //  설계서 '원단 비고' 칸에 적었으면 그 글 (2026-12-13), 아니면 예전처럼 어디서 왔는지
      remarks: String(sheet.fabricRemarks || '').trim() || (() => {
        //  [+ 새 원단 ▾] '아이템으로 바로 등록' — 설계서 작성 · 샘플 진행 없이 아이템화 단계로 시작한 설계서 (2026-12-18)
        const at = sheet.stageEnteredAt || {};
        if (!sheet.devRequestId && !at.draft && !at.sampling) return '원단 관리에서 아이템으로 바로 등록';
        const src = [sheet.devOrderNo || srcDev?.devOrderNo, srcDev?.buyerName].filter(Boolean).join(' · ');
        return `설계서 아이템화 자동 등록${src ? ` (${src})` : ''}`;
      })()
    };
    // 원단이 실제로 저장됐을 때만 설계서를 연결 (실패했는데 '없는 원단'에 연결된 채 아이템화로 굳는 일 방지)
    const fabricSaved = await saveFabricFromSheet(fabricData);
    if (fabricSaved === false) return false; // saveDocToCloud가 실패 알림

    // 설계서 쪽에도 linkedFabricId 기록
    const now = new Date().toISOString();
    const linkPatch = {
      stage: 'articled',
      linkedFabricId: fabricId,
      // articled 진입 시점 기록 (setStage에서 이미 기록됐을 수 있으나 보강)
      stageEnteredAt: { ...(sheet.stageEnteredAt || {}), articled: sheet.stageEnteredAt?.articled || now },
      updatedAt: now
    };
    // 설계서 저장이 실패하면 샘플 오더 · 의뢰는 건드리지 않음 (디버깅 2026-11-24 — 예전엔 결과를 안 봐서 원단 · 오더 · 의뢰만 아이템화된 채
    //  설계서는 그대로 남고, 다시 하려면 같은 Article 원단 때문에 막혔음)
    const linked = await saveDocToCloud('designSheets', { ...sheet, ...linkPatch });
    if (linked === false) {
      showToast(`원단(${sheet.articleNo})은 등록했는데 설계서에 연결하지 못했어요. 인터넷 연결을 확인한 뒤 원단 관리에서 그 원단을 이 설계서에 연결해 주세요.`, 'error');
      return false;
    }
    syncOpenSheet(sheet.id, linkPatch);

    // 생산 현황 샘플 오더: article# = 이 원단(보관함 연결) + 완료
    const orderRes = await notifyOrder('onArticled', { ...sheet, ...linkPatch }, fabricData);
    // 개발 의뢰: '아이템화 완료'로 닫기 (2026-11-24)
    const devNote = await markDevArticled({ ...sheet, ...linkPatch }, fabricData);
    showToast(
      `${toastPrefix}Article ${sheet.articleNo} 원단이 자동 등록되었습니다.${articledOrderNote(orderRes)}${devNote}`,
      orderRes && !orderRes.ok ? 'error' : 'success'
    );
    return true;
  };

  // [원단 리스트에 등록] 버튼 — 설계서를 먼저 저장(검증·변경 이력 포함)하고, 저장에 성공했을 때만 그 저장본으로 원단 등록
  //  (예전: 저장이 실패·취소돼도 원단이 등록되고, 저장 직후 이력을 옛 내용으로 덮어쓰던 문제)
  //  반환: 등록까지 끝났으면 true (편집 창 닫기), 아니면 false (폼 그대로)
  //  새 설계서도 됨 — 원단 관리 [+ 새 원단 ▾] '아이템으로 바로 등록' (startItemSheet — 2026-12-18).
  //   설계서 저장 전에 원단 등록 조건(Article · 스펙 · 같은 Article · 원단명 · 혼용률)을 다 봄 → 원단 없는 '아이템화' 설계서가 남지 않게
  const saveSheetAndRegisterFabric = async (user, onLinkToDevRequest) => {
    if (sheetInput.status === 'dropped') {
      showToast('Drop된 설계서예요. 먼저 복원한 뒤 원단으로 등록해 주세요.', 'error');
      return false;
    }
    if (!sheetInput.articleNo?.trim()) {
      showToast('원단을 등록하려면 상단의 [Article 번호]를 입력해 주세요.', 'error');
      return false;
    }
    {
      const specErr = finalSpecError(sheetInput.costInput, '원단 등록 전에');
      if (specErr) {
        showToast(specErr, 'error');
        return false;
      }
    }
    if (sheetInput.linkedFabricId) {
      showToast('이미 원단이 등록된 설계서입니다.', 'error');
      return false;
    }
    const art = String(sheetInput.articleNo).trim().toUpperCase();
    if ((savedFabrics || []).some(f => String(f.article || '').trim().toUpperCase() === art)) {
      showToast(`이미 같은 Article의 원단이 있습니다: ${art}. 다른 Article로 변경 후 등록하세요.`, 'error');
      return false;
    }
    if (!editingSheetId) {
      // 새 설계서 — 설계서만 저장되고 원단 등록에서 막히지 않게 먼저 봄 (원단명은 설계서 저장 · 혼용률은 원단 등록 규칙)
      if (!String(sheetInput.fabricName || '').trim()) {
        showToast('원단명(Name)을 입력해 주세요.', 'error');
        return false;
      }
      if (!isYarnRatioComplete(sheetInput.yarns)) {
        showToast(`원사 혼용률 합계를 100%로 맞춘 뒤 등록해 주세요. (현재 ${sumYarnRatio(sheetInput.yarns)}%)`, 'error');
        return false;
      }
    }
    const wasNew = !editingSheetId;
    const savedDoc = await handleSaveSheet(user, onLinkToDevRequest, { keepForm: true });
    if (!savedDoc) return false;
    const ok = await registerFabricFromSheet(savedDoc);
    if (ok) resetSheetForm();
    //  새 설계서는 저장됐는데 원단 등록이 안 됐으면 — 창을 그 저장본으로 (다시 [저장]을 눌러 설계서가 하나 더 생기지 않게)
    else if (wasNew) handleEditSheet(savedDoc);
    return ok;
  };

  // DROP 처리 (설계서를 보관함으로 이동, 현황에서 숨김)
  //  생산 현황 샘플 오더는 'Drop'으로 닫음 (완료 + Drop 표시 — 샘플은 아이템화 아니면 Drop으로 끝남, 대표님 2026-10-10)
  //  복원하면 오더는 Drop 전 상태로
  //  opts (개발/설계 현황에서 의뢰를 Drop할 때 설계서도 같이 — 대표님 결정 2026-10-10):
  //   confirm: false = 확인 창 없이 (의뢰 Drop 사유 창에서 이미 확인함)
  //   quiet: true   = 알림 안 띄움 (의뢰 Drop 알림에 합침)
  //   keepDevLink: true = 의뢰 쪽 연결을 여기서 풀지 않음 (바로 뒤 의뢰 Drop 저장이 같이 풂 — 두 번 덮어쓰지 않게)
  //   reason · memo: 자체개발 설계서 Drop 사유 (DEV_DROP_REASONS key — 개발/설계 현황 사유 창, 2026-11-24). 의뢰와 같이 Drop하면 사유는 의뢰에
  //  반환: Drop 했으면 { order: 생산 현황 샘플 오더 처리 결과(없으면 null) } — quiet 일 때 부른 쪽 알림에 붙이려고
  //        못 했으면(막힘·취소·저장 실패) false
  const dropDesignSheet = async (sheetId, { confirm = true, quiet = false, keepDevLink = false, reason = '', memo = '' } = {}) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    if (!sheet) return false;

    // [방어] 아이템화 완료 설계서는 DROP 차단 — 이미 원단 등록 완료
    if (sheet.stage === 'articled') {
      showToast('아이템화가 완료된 설계서는 DROP할 수 없습니다. (이미 원단 등록 완료)', 'error');
      return false;
    }

    if (confirm) {
      const orderNo = sampleOrderLink?.getOrderNumber?.(sheetId) || '';
      const orderMsg = orderNo ? `\n생산 현황 샘플 오더(${orderNo})는 'Drop'으로 닫혀요. (복원하면 Drop 전 상태로)` : '';
      if (!window.confirm(`이 설계서를 DROP 처리하시겠습니까?\n(보관함으로 이동되며 현황에서 숨겨집니다)${orderMsg}`)) return false;
    }

    // 설계서를 먼저 Drop으로 저장하고, 저장됐을 때만 연결 정리 (저장 실패인데 의뢰 연결만 풀리는 일 방지)
    //  Drop 날짜 · 사유도 남김 (설계서 보관함 DROP 카드 — 2026-11-24)
    const droppedAt = new Date().toISOString();
    const dropPatch = {
      status: 'dropped', droppedAt, updatedAt: droppedAt,
      // 사유 없이 Drop하면 예전 사유도 지움 (옛 사유가 남아 보이지 않게)
      dropReason: reason || null,
      dropMemo: reason ? String(memo || '').trim() : null,
    };
    const ok = await saveDocToCloud('designSheets', { ...sheet, ...dropPatch });
    if (ok === false) return false; // saveDocToCloud가 실패 알림
    syncOpenSheet(sheetId, dropPatch);

    // [B3] DROP 시 연결된 의뢰의 linkedDesignSheetId만 해제 (status는 보존 — 다른 아이템이 있으면 그 아이템으로)
    // → 의뢰는 confirmed 상태 그대로 유지되어 다른 설계서로 재시도 가능
    //  아이템이 여럿인 의뢰: 남은 아이템이 모두 아이템화돼 있으면 '아이템화 완료'로 닫힘 (대표님 결정 2026-12-18 — devDocAfterItems)
    let devNote = '';
    const linkedDev = !keepDevLink ? devOfSheet(sheet) : null;
    if (linkedDev) devNote = await syncDevWithItems(linkedDev, devItemsAfter(linkedDev, { changed: { ...sheet, ...dropPatch } }), { at: droppedAt });

    const res = await notifyOrder('onDropped', { ...sheet, ...dropPatch });
    if (!quiet) showToast(`DROP 처리되었습니다.${sheetOrderNote(res, "는 'Drop'으로 닫았어요.")}${devNote}`, res && !res.ok ? 'error' : 'success');
    return { order: res, devNote };
  };

  // DROP 복원 (실수로 Drop한 것 되돌리기) — 생산 현황 샘플 오더도 Drop 전 상태로 (Drop 때 닫았던 것)
  //  opts.lead: 확인 창 맨 앞에 붙일 말 (생산 현황에서 Drop된 샘플 오더를 '진행중'으로 바꾸려 할 때 — 왜 복원을 묻는지)
  //  반환: 복원했으면 true
  //  같은 의뢰가 다른 설계서(아이템)로 진행 중이어도 복원됨 — 아이템으로 다시 붙음 (2026-12-18 '1 개발넘버로 2아이템'.
  //   예전 2026-10-10 엔 '한 의뢰에 설계서가 둘이 됨'이라 막았음)
  //  '의뢰 전체'로 같이 Drop된 설계서(의뢰 droppedSheetIds) 중 하나를 복원하면 나머지도 같이 — 의뢰가 되살아나니까
  //   (어느 화면에서 복원해도 같음: 보관함 · 원단 관리 DROP 보관함 · 설계서 창 · 생산 현황 — 확인 창 한 번 · 의뢰 저장 한 번.
  //    디버깅 2026-12-18 — 예전엔 개발/설계 현황 보관함에서만 같이 돌아오고, 다른 곳에서 복원하면 나머지 아이템은 Drop에 남았음)
  const restoreFromDrop = async (sheetId, { lead = '' } = {}) => {
    const sheet = designSheets.find(s => s.id === sheetId);
    if (!sheet) return false;
    // 다시 연결할 개발 의뢰 — 의뢰가 그사이 Drop(미진행)됐으면 같이 되살아나므로 확인 창에 미리 알려 줌 (2026-10-06)
    //  (예전엔 '가격' 사유로 Drop한 의뢰가 확인 없이 '개발 확정'으로 돌아가고 Drop 사유도 남았음)
    const dev = devOfSheet(sheet);
    const revivesDropped = dev?.status === 'rejected';
    const droppedTogether = revivesDropped ? droppedSheetsOfDev(dev, designSheets) : [];
    const also = droppedTogether.some(s => s.id === sheetId) ? droppedTogether.filter(s => s.id !== sheetId) : [];
    const restoring = [sheet, ...also];
    const otherLive = dev ? liveSheetsOfDev(dev, designSheets).filter(s => !restoring.some(r => r.id === s.id)) : [];
    const dropLabel = DEV_DROP_REASONS.find(r => r.key === dev?.dropReason)?.label;
    const reviveNote = revivesDropped
      ? `\n\n연결된 개발 의뢰(${dev.devOrderNo || '-'})는 Drop${dropLabel ? `(사유: ${dropLabel})` : ''} 상태예요.\n설계서를 복원하면 의뢰도 '개발 확정'으로 되살아나고 Drop 사유는 지워져요.`
      : '';
    const alsoNote = also.length
      ? `\n\n의뢰와 같이 Drop된 아이템 ${also.length}개도 같이 복원해요: ${also.map(s => s.fabricName || '원단명 미입력').join(', ')}`
      : '';
    const itemNote = otherLive.length
      ? `\n\n개발 의뢰(${dev?.devOrderNo || sheet.devOrderNo || '-'})는 다른 설계서(아이템) ${otherLive.length}개로 진행 중이에요 — 이 설계서는 아이템으로 다시 붙어요.`
      : '';
    const orderNos = restoring.map(s => sampleOrderLink?.getOrderNumber?.(s.id) || '').filter(Boolean);
    const orderMsg = orderNos.length ? `\n\n생산 현황 샘플 오더(${orderNos.join(', ')})도 Drop 전 상태로 돌아가요.` : '';
    if (!window.confirm(`${lead}이 설계서를 복원하시겠습니까?\n(Drop 전 단계로 복원됩니다)${alsoNote}${reviveNote}${itemNote}${orderMsg}`)) return false;
    const now = new Date().toISOString();
    // [기획오류 #3 수정] 복원 이력을 changeHistory에 기록
    const restoreHistory = {
      date: now,
      fields: { status: 'dropped' },
      to: { status: 'active' },
      reason: 'DROP 복원'
    };
    const restorePatchOf = (s) => ({ status: 'active', droppedAt: null, dropReason: null, dropMemo: null, changeHistory: [restoreHistory, ...(s.changeHistory || [])], updatedAt: now });
    const saved = await saveDocToCloud('designSheets', { ...sheet, ...restorePatchOf(sheet) });
    if (saved === false) return false; // saveDocToCloud가 실패 알림
    syncOpenSheet(sheetId, restorePatchOf(sheet));
    const restored = [{ ...sheet, ...restorePatchOf(sheet) }];
    for (const s of also) {
      const ok = await saveDocToCloud('designSheets', { ...s, ...restorePatchOf(s) });
      if (ok !== false) { syncOpenSheet(s.id, restorePatchOf(s)); restored.push({ ...s, ...restorePatchOf(s) }); }
    }

    // [Step 1] 복원 시 의뢰 ↔ 설계서 연결 복구 — linkedDesignSheetId 가 비었거나 없는 설계서를 가리키면 첫 아이템으로
    // [기획 #4 수정] dev 상태는 rejected일 때만 confirmed로 복구 →
    //   DROP 후 사용자가 수동으로 바꾼 상태(pending/analyzing 등)를 덮어쓰지 않음
    //   rejected → confirmed 로 되살릴 때는 Drop 사유·메모를 지우고 확정 날짜를 기록 (보관함 복원과 같은 규칙)
    //  '아이템화 완료'로 닫힌 의뢰(다른 아이템이 모두 아이템화)는 이 아이템이 안 끝났으니 다시 '개발 확정' (devDocAfterItems)
    let devNote = '';
    if (dev) {
      const items = [...otherLive, ...restored];
      if (revivesDropped) {
        const revived = { ...devWithoutDrop(dev), status: 'confirmed', statusEnteredAt: { ...(dev.statusEnteredAt || {}), confirmed: now }, updatedAt: now };
        const ok = await saveDocToCloud('devRequests', devDocAfterItems(revived, items, { at: now, fillLink: true }) || revived);
        if (ok === false) devNote = ` (개발 의뢰 ${dev.devOrderNo || ''}는 되살리지 못했어요 — 개발/설계 현황 보관함에서 다시 복원해 주세요)`;
      } else {
        devNote = await syncDevWithItems(dev, items, { at: now, fillLink: true });
      }
    }

    const results = [];
    for (const s of restored) results.push(await notifyOrder('onRestored', s));
    const orderNote = results.map(r => reopenedOrderNote(r)).join('');
    const failed = also.length + 1 - restored.length;
    showToast(
      `복원되었습니다.${restored.length > 1 ? ` (설계서 ${restored.length}개)` : ''}${orderNote}${devNote}${failed ? ` 설계서 ${failed}개는 저장하지 못했어요 — 보관함에서 다시 복원해 주세요.` : ''}`,
      results.some(r => r && !r.ok) || failed ? 'error' : 'success'
    );
    return true;
  };

  return {
    sheetInput, setSheetInput,
    editingSheetId,
    handleSheetChange, handleSectionChange,
    handleSheetYarnChange, handleCostInputChange, handleCostNestedChange,
    handleSaveSheet, handleEditSheet, handleDeleteSheet,
    resetSheetForm, setStage, registerEztexOrderNo, syncEztexFromOrder,
    linkSheetToDevRequest, unlinkSheetFromDevRequest,
    getDesignCost, initFromDevRequest, initFromOrder, dropDesignSheet, restoreFromDrop,
    loadSheetAsTemplate,
    startSheetFromFabric,      // 원단 관리 [설계서 만들기] · 설계서 없는 원단 ✎ (2026-12-13 · 12-18)
    startItemSheet,            // 원단 관리 [+ 새 원단 ▾] '아이템으로 바로 등록' (2026-12-18)
    saveSheetAndRegisterFabric,
    applyDevDeadlineToSheet,
    getBlankSheetInput: getInitialSheetInput, // 저장 안 한 변경 확인용 빈 양식 (새 설계서 기준)
    specReasonAsk, answerSpecReasons,         // 저장할 때 '바꾼 칸 사유' 창 (App 이 SpecReasonDialog 로 그림 — 2026-11-30)
  };
};
