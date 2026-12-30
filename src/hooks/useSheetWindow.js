import { useState } from 'react';
import { useUnsavedGuard } from './useUnsavedGuard';
import { useWideScreen } from './useWideScreen';
import { hasUnsavedWindow } from '../utils/unsavedStore';
import { isNewItemSheet } from '../utils/sheetSpec';

// ============================================================
// 설계서 창 — 열기 · 닫기 · [내려두기] · '저장할까요?' (App 에서 뺌 — 2026-12-30 리팩토링)
//  창 안의 값 · 저장은 hooks/domains/useDesignSheet, 여기는 '창'만
//  · 어느 화면에서든 열기는 openSheetWindow(값 채우기, { sheetId, source }) — 저장된 설계서면 openSavedSheet(설계서)
//  · 내려두기(docked): 창을 숨기고 화면 탭 줄에 '설계서 …' 탭으로. 적던 내용은 그대로 (대표님 결정 2026-12-30)
//  · 내려둔 설계서가 있는데 또 열 때 — 같은 설계서면 그대로 다시 보여 주고, 다른 설계서면 저장 안 한 변경을 물은 뒤 갈아탐
//    source: 새 설계서를 시작한 곳('dev:의뢰id' · 'order:오더id' · 'fabric:원단id' …) — 아직 저장 전인 새 설계서도 '같은 설계서'인지 알아봄
//      예전엔 같은 의뢰의 [설계 시작]을 다시 누르면 다른 설계서로 보고 빈 설계서를 또 열어서, 한 의뢰에 설계서가 둘 생길 수 있었음
// ============================================================
export const SHEET_PANE = 'designSheet';   // 설계서 창이 들어 있는 ScreenPane 이름 (저장 안 한 창 찾기 — utils/unsavedStore)

//  단계·연결·상태·이력은 누르는 즉시 저장되면서 열린 화면도 바뀌는 칸이라 '저장할까요?' 비교에서 뺌
const INSTANT_SAVE_KEYS = ['stage', 'stageEnteredAt', 'samplingSub', 'samplingSubEnteredAt', 'devRequestId', 'devOrderNo', 'linkedFabricId', 'status', 'changeHistory', 'fieldMeta', 'createdBy'];

const tabLabelOf = (sheet) => `설계서 ${sheet.articleNo || sheet.eztexOrderNo || sheet.devOrderNo || sheet.fabricName || '(새로 쓰는 중)'}`;

/**
 * @param sheetHook           useDesignSheet 가 돌려준 것
 * @param linkAndConfirm      저장 뒤 개발 의뢰와 잇기 (의뢰 id, 설계서 id)
 * @param openProductionOrder 생산 현황에서 그 오더 보기 (order#)
 */
export const useSheetWindow = ({ sheetHook, user, linkAndConfirm, openProductionOrder, showToast }) => {
  const {
    sheetInput, editingSheetId, getBlankSheetInput, openSheetBase, markSheetScreen,
    handleEditSheet, resetSheetForm, handleSaveSheet, handleDeleteSheet, saveSheetAndRegisterFabric,
  } = sheetHook;
  // seq: 창을 열 때마다 하나씩 (다른 설계서로 갈아타면 창을 새로 그림) · source: 위 설명
  const [win, setWin] = useState({ seq: 0, open: false, docked: false, source: null });
  const [leave, setLeave] = useState(null);   // '저장할까요?'를 물은 것 { next: 닫은 뒤 할 일 | null }
  const isWide = useWideScreen();
  const hidden = win.docked && isWide;        // 휴대폰 폭이 되면 탭 줄이 없으니 다시 보임

  // 닫을 때 저장 안 한 변경이 있으면 물음 — 새 설계서(개발 의뢰에서 채운 것 포함)는 빈 양식 기준,
  //  원단 관리에서 원단 값을 채워 연 새 설계서(원단 연결됨)는 연 때 값이 기준 (안 고치고 닫으면 묻지 않음 — 2026-12-18)
  //  저장된 설계서는 '창이 받아들인 저장소 값'이 기준 (openSheetBase) — 내려둔 사이 목록에서 EZ-TEX 등록 · 납기 연장 · Drop 을 해도 고친 것으로 세지 않음
  const guard = useUnsavedGuard(sheetInput, win.open ? win.seq : 0, {
    initial: !editingSheetId && !sheetInput.linkedFabricId && getBlankSheetInput ? getBlankSheetInput() : null,
    ignoreKeys: INSTANT_SAVE_KEYS,
    base: openSheetBase,
  });

  const closeWindow = () => setWin(prev => ({ ...prev, open: false, docked: false, source: null }));
  const closeAndReset = () => { setLeave(null); resetSheetForm(); closeWindow(); };
  const showWindow = () => setWin(prev => (prev.docked ? { ...prev, docked: false } : prev));
  const dock = () => {
    setWin(prev => ({ ...prev, docked: true }));
    showToast('설계서를 위 탭 줄에 내려뒀어요. 탭을 누르면 하던 그대로 다시 열려요.', 'info');
  };

  /** 닫기 — next: 닫은 뒤 할 일 (다른 설계서 열기). 저장 안 한 변경이 있으면 창을 보여 주고 물은 다음 */
  const requestClose = (next = null) => {
    if (!guard.isDirty()) { closeAndReset(); next?.(); return; }
    showWindow();
    setLeave({ next });
  };
  /** 내려둔 설계서를 닫거나 갈아타기 — 분석표 칸(설계안)도 저장 안 한 것이 있는지 봄 */
  const leaveDocked = (next = null) => {
    if (hasUnsavedWindow(SHEET_PANE)) {
      showWindow();
      showToast('내려둔 설계서의 분석표 칸에 저장하지 않은 설계안이 있어요. 먼저 저장하거나 닫아 주세요.', 'error');
      return;
    }
    requestClose(next);
  };

  /** 설계서 창 열기 — load: 창에 값 채우기 (false 를 돌려주면 안 엶) · sheetId: 저장된 설계서면 그 id · source: 새 설계서를 시작한 곳 */
  const openSheetWindow = (load, { sheetId = null, source = null } = {}) => {
    const open = () => { if (load() !== false) setWin(prev => ({ seq: prev.seq + 1, open: true, docked: false, source })); };
    if (!win.open) { open(); return; }
    if (sheetId && String(sheetId) === String(editingSheetId)) { showWindow(); return; }
    if (source && !editingSheetId && source === win.source) {
      showWindow();
      showToast('여기서 쓰고 있던 새 설계서를 그대로 다시 열었어요. (아직 저장 전)', 'info');
      return;
    }
    leaveDocked(open);
  };
  /** 저장된 설계서 열기 — opts 는 handleEditSheet 와 같음 ({ fabric }) */
  const openSavedSheet = (sheet, opts) => openSheetWindow(() => handleEditSheet(sheet, opts), { sheetId: sheet.id });

  /** 목록에서 설계서 지우기 — 내려둔 그 설계서면 탭도 닫음. 반환: 지웠으면 true */
  const deleteSheet = async (id) => {
    const ok = await handleDeleteSheet(id);
    if (ok && win.docked && String(id) === String(editingSheetId)) closeAndReset();
    return ok;
  };
  /** 설계서 창의 [생산 현황 열기] — PC 는 창을 내려두고 감. 휴대폰은 탭 줄이 없어서 저장 안 한 변경을 한 번 묻고 닫음 */
  const openOrder = (orderNumber) => {
    if (isWide) { dock(); openProductionOrder(orderNumber); return; }
    if (guard.isDirty() && !window.confirm('설계서에 저장하지 않은 변경이 있어요.\n저장하지 않고 생산 현황으로 갈까요? (먼저 저장하려면 [취소] 뒤 저장)')) return;
    closeAndReset();
    openProductionOrder(orderNumber);
  };
  /** 창을 연 채로 저장했을 때 — 폼 · '저장할까요?' 기준을 저장본으로 (단계 이동 · 인쇄 전 저장 · 원단 등록이 안 된 새 아이템) */
  const keepOpen = (saved) => { handleEditSheet(saved); guard.rebase(); };

  //  '저장할까요?'의 [저장하고 나가기] — 설계서 화면의 저장 버튼과 같은 저장 (검증 · 변경 이력 · 새 아이템이면 원단 등록까지)
  const saveAndLeave = async () => {
    const next = leave?.next;
    setLeave(null);
    const stillHere = markSheetScreen();
    const onLink = (devReqId, sheetId) => { linkAndConfirm?.(devReqId, sheetId); };
    const savedId = isNewItemSheet(sheetInput, editingSheetId)
      ? await saveSheetAndRegisterFabric(user, onLink, { onSavedKeepOpen: keepOpen })
      : await handleSaveSheet(user, onLink);
    if (!savedId || !stillHere()) return; // 저장되는 사이 다른 설계서를 열었으면 그 창은 그대로
    closeWindow();
    next?.();
  };

  return {
    isOpen: win.open, seq: win.seq, hidden,
    openSheetWindow, openSavedSheet, closeWindow, requestClose, dock, deleteSheet, openOrder, keepOpen,
    isDirty: guard.isDirty,
    // UnsavedChangesDialog 에 그대로 넘길 값
    leaveDialog: {
      open: !!leave,
      onSave: saveAndLeave,
      onDiscard: () => { const next = leave?.next; closeAndReset(); next?.(); },
      onKeepEditing: () => setLeave(null),
    },
    // 화면 탭 줄(ScreenTabs)의 '설계서 …' 탭 — 내려뒀을 때만
    dockedTab: win.docked ? {
      label: tabLabelOf(sheetInput),
      unsaved: guard.isDirty() || hasUnsavedWindow(SHEET_PANE),
      onOpen: showWindow,
      onClose: () => leaveDocked(),
    } : null,
  };
};
