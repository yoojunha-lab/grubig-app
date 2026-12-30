import React, { useEffect, useRef } from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { HOME_TAB, screenOf } from '../../constants/screens';
import { useUnsavedTabs } from '../../hooks/useScreen';
import { openScreenWindow } from '../../hooks/useScreenTabs';

// ============================================================
// 화면 탭 줄 — 위 메뉴 바로 아래 (대표님 요청 2026-12-30 · PC · 태블릿만)
//  · 누르면 그 화면으로 (하던 그대로) · × 또는 마우스 가운데 버튼 = 닫기 · ● = 저장 안 한 내용이 있음
//  · 내려둔 설계서는 맨 끝에 보라 탭 (App 의 설계서 창 [내려두기])
//  · 오른쪽 끝 [새 창으로] = 지금 화면을 새 창에 하나 더
// ============================================================
const ICON_COLOR = {
  slate: 'text-slate-600', indigo: 'text-indigo-600', violet: 'text-violet-600', teal: 'text-teal-600', amber: 'text-amber-600',
};
const TOP_LINE = {
  slate: 'border-t-slate-500', indigo: 'border-t-indigo-500', violet: 'border-t-violet-500', teal: 'border-t-teal-500', amber: 'border-t-amber-500',
};

const Tab = ({ icon: Icon, label, color = 'slate', on = false, unsaved = false, title, onPick, onClose = null, tone = '' }) => {
  const ref = useRef(null);
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [on]);
  return (
    <div
      ref={ref}
      onMouseDown={e => { if (e.button === 1) e.preventDefault(); }}  // 가운데 버튼 자동 스크롤 막기
      onAuxClick={e => { if (e.button === 1) onClose?.(); }}
      className={`shrink-0 flex items-center rounded-t-lg border border-b-0 border-t-2 ${
        on ? `bg-slate-50 border-slate-300 ${TOP_LINE[color]}` : `border-transparent ${tone || 'hover:bg-slate-100'}`
      }`}
    >
      <button
        type="button"
        onClick={onPick}
        aria-current={on ? 'page' : undefined}
        title={title}
        className={`h-[31px] flex items-center gap-1.5 pl-2.5 text-xs font-bold whitespace-nowrap ${onClose ? 'pr-1' : 'pr-2.5'} ${
          on ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Icon className={`w-3.5 h-3.5 ${ICON_COLOR[color]}`} />
        <span className="max-w-[220px] truncate">{label}</span>
        {unsaved && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="저장하지 않은 내용이 있어요" />}
      </button>
      {onClose && (
        <button type="button" onClick={onClose} aria-label={`${label} 닫기`} title={unsaved ? '닫기 — 저장할지 먼저 물어요' : '닫기'}
          className="mr-1 p-0.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

/** docked: 내려둔 설계서 { label, unsaved, onOpen, onClose } — 없으면 null */
export const ScreenTabs = ({ tabs, active, onOpen, onClose, docked = null }) => {
  const unsaved = useUnsavedTabs();
  // 탭이 많아 줄을 넘치면 마우스 휠로 옆으로 (휠은 원래 위아래라 직접 옮겨 줌 — preventDefault 하려면 passive 가 아니어야 함)
  const stripRef = useRef(null);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return undefined;
    const onWheel = (e) => {
      if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      strip.scrollLeft += e.deltaY;
    };
    strip.addEventListener('wheel', onWheel, { passive: false });
    return () => strip.removeEventListener('wheel', onWheel);
  }, []);
  return (
    <div className="hidden md:flex items-end h-9 bg-slate-200 border-b border-slate-300 pl-3 lg:pl-5 pr-2 gap-1">
      <div ref={stripRef} className="flex-1 min-w-0 flex items-end gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="navigation" aria-label="열어 둔 화면">
        {tabs.map(tab => {
          const s = screenOf(tab);
          const dirty = unsaved.has(tab);
          return (
            <Tab
              key={tab}
              icon={s.icon}
              label={s.label}
              color={s.color}
              on={tab === active}
              unsaved={dirty}
              title={`${s.label}${dirty ? ' — 저장하지 않은 내용이 있어요' : ''}`}
              onPick={() => onOpen(tab)}
              onClose={tab === HOME_TAB ? null : () => onClose(tab)}
            />
          );
        })}
        {docked && (
          <Tab
            icon={FileText}
            label={docked.label}
            color="violet"
            unsaved={docked.unsaved}
            title={`내려둔 설계서 — 누르면 다시 열려요${docked.unsaved ? ' (저장하지 않은 내용이 있어요)' : ''}`}
            tone="bg-violet-100 hover:bg-violet-200"
            onPick={docked.onOpen}
            onClose={docked.onClose}
          />
        )}
        {tabs.length === 1 && !docked && (
          <span className="self-center pl-2 text-[11px] text-slate-500 whitespace-nowrap">메뉴에서 연 화면이 여기 탭으로 남아요 — 옮겨 다녀도 하던 그대로예요</span>
        )}
      </div>
      <button
        type="button"
        onClick={() => openScreenWindow(active)}
        title={`지금 화면(${screenOf(active).label})을 새 창으로 하나 더 열어요 — 두 화면을 나란히 볼 때. 저장하지 않은 내용은 이 창에만 있어요`}
        className="self-center shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-slate-600 hover:text-slate-900 hover:bg-white"
      >
        <ExternalLink className="w-3.5 h-3.5" /> 새 창으로
      </button>
    </div>
  );
};
