import { useSyncExternalStore } from 'react';

// ============================================================
// PC · 태블릿 폭인지 (768px 이상 — Tailwind md 와 같음). 휴대폰은 화면 탭 없이 한 화면씩 (2026-12-30)
// ============================================================
const QUERY = '(min-width: 768px)';
const list = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;

export const isWideScreen = () => (list ? list.matches : true);
const subscribe = (fn) => { list?.addEventListener('change', fn); return () => list?.removeEventListener('change', fn); };
export const useWideScreen = () => useSyncExternalStore(subscribe, isWideScreen);
