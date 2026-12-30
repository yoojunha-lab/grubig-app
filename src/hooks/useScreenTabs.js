import { createRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HOME_TAB, SCREENS, isScreen, screenOf } from '../constants/screens';
import { hasUnsaved, hasUnsavedWindow } from '../utils/unsavedStore';
import { isWideScreen } from './useWideScreen';

// ============================================================
// 화면 탭 — 메뉴를 누르면 화면이 탭으로 쌓이고, 탭을 옮겨도 앞 화면이 그대로 (대표님 요청 2026-12-30)
//  tabs: 열어 둔 화면(홈은 늘 맨 앞 · 못 닫음) · active: 지금 화면 · visited: 한 번이라도 연 화면만 그림
//   (새로고침 뒤 되살린 탭은 처음 누를 때 그림 — 처음 켤 때 느려지지 않게)
//  · 탭을 옮길 때는 안 물음 · × 로 닫을 때만 '저장할까요?' (그 화면이 navGuardRef 에 걸어 둔 확인)
//  · 스크롤 자리(페이지)는 탭마다 기억
//  · 새로고침하면 열어 둔 탭 · 보던 탭이 돌아옴 (sessionStorage — 이 창만). 적던 내용은 안 남음 (그래서 새로고침 전에 브라우저가 물음)
//  · ?screen=이름 으로 열면 그 화면만 (탭 줄 [새 창으로 열기])
//  · 휴대폰(768px 아래)은 탭 줄 없이 예전처럼 한 화면씩 — 옮길 때 저장 안 한 변경을 묻고 앞 화면은 닫음 (홈은 남김)
// ============================================================
const SS_TABS = 'grubig.screenTabs';

const startState = () => {
  const home = { tabs: [HOME_TAB], active: HOME_TAB, visited: [HOME_TAB] };
  const asked = new URLSearchParams(window.location.search).get('screen');
  if (isScreen(asked) && asked !== HOME_TAB) return { tabs: [HOME_TAB, asked], active: asked, visited: [asked] };
  try {
    const saved = JSON.parse(sessionStorage.getItem(SS_TABS) || 'null');
    const tabs = [HOME_TAB, ...new Set((saved?.tabs || []).filter(t => isScreen(t) && t !== HOME_TAB))];
    const active = tabs.includes(saved?.active) ? saved.active : HOME_TAB;
    return { tabs, active, visited: [active] };
  } catch {
    return home;
  }
};

export const useScreenTabs = ({ showToast }) => {
  const [state, setState] = useState(startState);
  const { tabs, active, visited } = state;
  // 화면마다 '저장할까요?' 확인을 거는 자리 (화면이 숨어 있어도 자기 것이 남게 화면마다 하나 — 예전엔 App 에 하나)
  const [guardRefs] = useState(() => Object.fromEntries(SCREENS.map(s => [s.tab, createRef()])));
  const scrolls = useRef({});   // tab → 페이지 스크롤 자리

  // 주소의 ?screen= 은 한 번 쓰고 지움 (새로고침하면 그때 열어 둔 탭으로)
  useEffect(() => {
    if (window.location.search.includes('screen=')) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(SS_TABS, JSON.stringify({ tabs, active })); } catch { /* 저장 불가 환경은 무시 */ }
  }, [tabs, active]);
  useEffect(() => { document.title = active === HOME_TAB ? 'GRUBIG' : `${screenOf(active).label} — GRUBIG`; }, [active]);
  useLayoutEffect(() => { window.scrollTo(0, scrolls.current[active] || 0); }, [active]);

  const show = (tab, { without = null } = {}) => {
    scrolls.current[active] = window.scrollY;
    if (without) delete scrolls.current[without];
    setState(prev => {
      const keep = (list) => list.filter(t => t !== without);
      const add = (list) => (list.includes(tab) ? list : [...list, tab]);
      return { tabs: add(keep(prev.tabs)), active: tab, visited: add(keep(prev.visited)) };
    });
  };

  /** 화면 열기 — 메뉴 · 탭 · 다른 화면의 '바로 가기'가 모두 이것 (이미 열려 있으면 그 탭으로) */
  const openScreen = (tab) => {
    if (tab === active || !isScreen(tab)) return;
    if (isWideScreen() || active === HOME_TAB) { show(tab); return; }
    const go = () => show(tab, { without: active });
    const guard = guardRefs[active].current;
    if (guard) guard(go); else go();
  };

  /** 탭 닫기 (×) — 저장 안 한 내용이 있으면 그 화면을 보여 주고 물음 */
  const closeScreen = (tab) => {
    if (tab === HOME_TAB) return;
    const drop = () => {
      delete scrolls.current[tab];
      setState(prev => {
        const at = prev.tabs.indexOf(tab);
        const rest = prev.tabs.filter(t => t !== tab);
        const next = prev.active === tab ? rest[Math.min(at, rest.length - 1)] : prev.active;
        const seen = prev.visited.filter(t => t !== tab);
        return { tabs: rest, active: next, visited: seen.includes(next) ? seen : [...seen, next] };
      });
    };
    if (!visited.includes(tab) || !hasUnsaved(tab)) { drop(); return; }
    if (tab !== active) show(tab);
    if (hasUnsavedWindow(tab)) {
      showToast('이 화면에 저장하지 않은 창이 열려 있어요. 창을 먼저 저장하거나 닫아 주세요.', 'error');
      return;
    }
    const guard = guardRefs[tab].current;
    if (guard) guard(drop); else drop();
  };

  return { tabs, active, visited, guardRefs, openScreen, closeScreen };
};

/** 화면을 새 창으로 — 두 화면을 나란히 볼 때. 새 창은 따로 움직이고, 저장된 내용은 바로 같이 바뀜 (Firestore 실시간) */
export const openScreenWindow = (tab) => {
  const { availWidth, availHeight } = window.screen;
  const width = Math.min(1500, Math.round(availWidth * 0.75));
  const height = Math.round(availHeight * 0.9);
  window.open(`${window.location.pathname}?screen=${encodeURIComponent(tab)}`, '_blank',
    `noopener,popup,width=${width},height=${height},left=${Math.max(0, availWidth - width)},top=0`);
};
