// ============================================================
// 저장 안 한 내용이 있는 화면 모음 (2026-12-30 — 화면 탭)
//  · 화면 탭의 ● 표시 · 탭 × 닫을 때 '저장할까요?' · 새로고침/창 닫기 경고 · 로그아웃 확인이 모두 여기를 봄
//  · mark: 작성 화면이 '저장 안 함'인 동안 (고객 상담 · 견적서 · LAB-DIP · PI · 계산기 · 편직처 기계 수정) — 탭에 ● 가 붙음
//  · check: 떠 있는 창(팝업)이 고쳐졌는지 물어보는 함수 — 물어볼 때만 계산 (탭 표시는 안 함: 창이 떠 있으면 탭을 못 누름)
//  쓰는 법: hooks/useScreen 의 useUnsavedMark · useUnsavedCheck (이 파일을 바로 부르지 않음)
// ============================================================
const marks = new Map();    // 표(token) → 화면 tab
const checks = new Map();   // 표(token) → { tab, isDirty }
const listeners = new Set();
let snapshot = '';          // ● 붙일 화면들 'counsel|quotation' (바뀔 때만 새 글자 — useSyncExternalStore 용)

const refresh = () => {
  const next = [...new Set(marks.values())].sort().join('|');
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach(fn => fn());
};

/** 떠 있는 창 가운데 저장 안 한 것이 있는지 (tab 을 주면 그 화면의 창만) */
export const hasUnsavedWindow = (tab = null) => [...checks.values()].some(c => (tab === null || c.tab === tab) && c.isDirty());
/** 저장 안 한 내용이 있는지 — 작성 화면 + 떠 있는 창 */
export const hasUnsaved = (tab = null) => [...marks.values()].some(t => tab === null || t === tab) || hasUnsavedWindow(tab);

// 새로고침 · 창 닫기 — 저장 안 한 내용이 있을 때만 브라우저가 한 번 물음 (글은 브라우저가 정함)
const onBeforeUnload = (e) => {
  if (!hasUnsaved()) return;
  e.preventDefault();
  e.returnValue = '';
};
//  지켜볼 것이 있을 때만 걸어 둠
const watchUnload = () => {
  if (marks.size + checks.size > 0) window.addEventListener('beforeunload', onBeforeUnload);
  else window.removeEventListener('beforeunload', onBeforeUnload);
};

export const addUnsavedMark = (tab) => {
  const token = {};
  marks.set(token, tab);
  refresh();
  watchUnload();
  return () => { marks.delete(token); refresh(); watchUnload(); };
};
export const addUnsavedCheck = (tab, isDirty) => {
  const token = {};
  checks.set(token, { tab, isDirty });
  watchUnload();
  return () => { checks.delete(token); watchUnload(); };
};

export const subscribeUnsaved = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const unsavedTabsText = () => snapshot;
