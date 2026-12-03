import React from 'react';
import { ZOOM_LEVELS } from '../../hooks/useZoomPref';

// ============================================================
// [글자 크기] 버튼 '가 · 가 · 가' (보통 · 크게 · 아주 크게) — 생산 현황 · 개발/설계 현황 공용 (2026-12-03)
//  값 고르기 · 기억은 hooks/useZoomPref. 모바일에서는 안 보임 (모바일 카드는 그대로)
// props: value(zoomKey), onChange(key), where — 툴팁에 넣을 화면 이름 ('현황표 · 간트' 등)
// ============================================================

export const ZoomToggle = ({ value, onChange, where = '화면', className = '' }) => (
  <div className={`hidden md:flex items-center bg-slate-100 rounded-lg p-0.5 ${className}`} role="group" aria-label="글자 크기">
    {ZOOM_LEVELS.map(z => (
      <button
        key={z.key}
        type="button"
        onClick={() => onChange?.(z.key)}
        aria-pressed={value === z.key}
        title={`글자 크기: ${z.label} — ${where}의 글자와 칸이 같이 커져요 (이 컴퓨터가 기억해요)`}
        className={`w-8 h-7 flex items-center justify-center rounded-md font-extrabold leading-none transition-all ${z.cls} ${
          value === z.key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        가
      </button>
    ))}
  </div>
);

export default ZoomToggle;
