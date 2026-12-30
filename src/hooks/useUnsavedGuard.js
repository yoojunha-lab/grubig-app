import { useEffect, useRef, useState } from 'react';
import { useUnsavedCheck } from './useScreen';

// ============================================================
// 저장 안 한 변경 확인 — 창이 열릴 때의 값을 기준으로, 지금 값과 다르면 '변경사항 있음' (2026-10-06)
//  · initial: 새 문서면 빈 양식을 기준으로 줌 → 불러오기·복제·의뢰에서 채운 내용도 '저장 안 함'으로 봄
//  · ignoreKeys: 맨 위 칸 중 비교에서 뺄 이름 — 바로 저장되면서 열린 화면도 같이 바뀌는 칸(단계·연결 등)
//  · id·createdAt·updatedAt은 어느 깊이든 뺌 (새 양식마다 시각값이 달라서)
//  · rebase(): 창을 연 채로 저장했을 때(연속 작성 등) 그때 값을 새 기준으로
//  · base(): 다른 곳에서 고친 값을 열린 창이 받아들이는 곳 — 그때그때의 기준을 돌려주는 함수 (설계서 창 · 비축사 창, 2026-12-30)
//      예전엔 열 때 값만 기준이라, 받아들인 값까지 '저장 안 한 변경'으로 세었음. 없거나 null 이면 열 때 값
//  · isOpen: 열려 있으면 true — 같은 창에서 다른 문서로 갈아탈 때는 문서마다 다른 숫자를 주면 그때 기준을 다시 잡음 (설계서 창 · PI)
//  · 새로고침 · 창 닫기 때 브라우저가 묻는 것도 여기서 (useUnsavedCheck — 2026-12-30)
//  · inPage: 떠 있는 창이 아니라 화면 안의 작성 칸이면 true — 탭 ● 와 '저장할까요?'는 useLeaveGuard 가 맡음 (PI)
// ============================================================
const VOLATILE_KEYS = new Set(['id', 'createdAt', 'updatedAt']);

const snapshot = (value, ignoreKeys) => {
  const ignore = new Set(ignoreKeys || []);
  return JSON.stringify(value ?? null, function replacer(key, v) {
    if (VOLATILE_KEYS.has(key)) return undefined;
    if (this === value && ignore.has(key)) return undefined;
    return v;
  });
};

export const useUnsavedGuard = (value, isOpen, { initial = null, ignoreKeys = null, inPage = false, base = null } = {}) => {
  const baselineRef = useRef(null);
  const [rebaseNonce, setRebaseNonce] = useState(0);

  // 창이 열릴 때 기준 잡기 (닫히면 지움) — 열릴 때만 잡아야 편집하는 동안 기준이 안 바뀜
  useEffect(() => {
    baselineRef.current = isOpen ? snapshot(initial ?? value, ignoreKeys) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // 창을 연 채로 저장한 뒤의 값을 새 기준으로
  useEffect(() => {
    if (rebaseNonce > 0 && isOpen) baselineRef.current = snapshot(value, ignoreKeys);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebaseNonce]);

  const baseline = () => {
    const live = base?.();
    return live === null || live === undefined ? baselineRef.current : snapshot(live, ignoreKeys);
  };
  const isDirty = () => {
    if (!isOpen) return false;
    const from = baseline();
    return from !== null && snapshot(value, ignoreKeys) !== from;
  };
  const rebase = () => setRebaseNonce(n => n + 1);
  useUnsavedCheck(isDirty, !!isOpen && !inPage);
  return { isDirty, rebase };
};
