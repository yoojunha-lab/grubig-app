import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import { addUnsavedCheck, addUnsavedMark, subscribeUnsaved, unsavedTabsText } from '../utils/unsavedStore';

// ============================================================
// 지금 이 부품이 어느 화면 안에 있는지 · 그 화면이 보이는지 (2026-12-30 — 화면 탭)
//  화면 탭을 옮기면 앞 화면은 숨기기만 하고 살려 둠(components/layout/ScreenPane) → body 에 그리는 창(ModalBackdrop · PopoverShell)은
//  화면과 같이 숨어야 해서 여기를 봄. 화면 밖(App 의 창)은 tab '' · 늘 보임
// ============================================================
export const ScreenContext = createContext({ tab: '', active: true });

/** 이 화면이 지금 보이는지 */
export const useScreenActive = () => useContext(ScreenContext).active;

/** 작성 화면의 '저장 안 한 변경이 있음' 알리기 — 화면 탭 ● · 탭 닫기 · 새로고침 경고 (utils/unsavedStore) */
export const useUnsavedMark = (dirty) => {
  const { tab } = useContext(ScreenContext);
  useEffect(() => (dirty ? addUnsavedMark(tab) : undefined), [dirty, tab]);
};

/** 떠 있는 창이 고쳐졌는지 물어볼 함수 걸어 두기 (on = 창이 떠 있는 동안) — 새로고침 경고 · 탭 닫기 */
export const useUnsavedCheck = (isDirty, on = true) => {
  const { tab } = useContext(ScreenContext);
  const ref = useRef(isDirty);
  useEffect(() => { ref.current = isDirty; });
  useEffect(() => (on ? addUnsavedCheck(tab, () => !!ref.current()) : undefined), [on, tab]);
};

/** ● 를 붙일 화면들 (Set) */
export const useUnsavedTabs = () => new Set(useSyncExternalStore(subscribeUnsaved, unsavedTabsText).split('|').filter(Boolean));
