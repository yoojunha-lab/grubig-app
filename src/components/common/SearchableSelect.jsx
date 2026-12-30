import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useFloatingList } from '../../hooks/useFloatingList';

// ============================================================
// 찾아 고르는 칸 — 칸에 바로 적으면 목록이 좁혀지고, 눌러서 고름 (공용 — 원단 · 오더 · 개발 건)
//  2026-12-30 고침 (설계서 · 팝업 창 정리):
//   · 목록을 화면 맨 위에 따로 그림 → 스크롤되는 창 아래쪽에서 잘리지 않음
//   · 이미 고른 칸을 눌러도 목록이 다 보임 (예전엔 고른 것 하나만 보여서 글자를 먼저 지워야 했음)
//   · 띄어 적으면 그 말이 다 든 것만 · ↑ ↓ 로 옮겨 Enter 로 고름 · ESC 는 목록만 닫음
//   · typedNote: 목록에 없는 글자도 그대로 들어가는 칸 — 목록에 없을 때 그 말을 보여 줌
//     (메인 디테일 작성 Article — 예전엔 '직접 입력'이라 적혀 있는데 다른 곳을 누르면 적은 글자가 지워졌음)
//  글자를 다 지우거나 [비우기] = onChange('') (연결 풀기)
//  props: value(고른 valueKey 값) · options(note 를 주면 목록 오른쪽에 작게) · onChange · placeholder · labelKey · valueKey
//         size('small' = 서식 칸 안) · typedNote · ariaLabel · mono(번호 칸 — Article)
//  이름이 정해져 있고 그 자리에서 등록도 하는 칸은 SearchPickField (원사 창 공급처)
// ============================================================

const OptionList = ({ anchorRef, options, selectedKey, active, labelKey, valueKey, emptyText, onPick, onClear }) => {
  const listRef = useRef(null);
  useFloatingList(anchorRef, listRef, { minWidth: 280, maxHeight: 320 });
  // 열릴 때는 고른 줄, ↑ ↓ 로 옮길 때는 그 줄이 보이게
  useEffect(() => {
    listRef.current?.querySelector(active >= 0 ? '[data-active]' : '[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  return createPortal(
    // 누를 때 적는 칸이 포커스를 잃지 않게 (잃으면 목록이 먼저 닫혀서 못 고름)
    <div ref={listRef} role="listbox" onMouseDown={e => e.preventDefault()}
      className="fixed z-[10040] bg-white text-slate-800 border border-slate-300 rounded-lg shadow-xl overflow-y-auto overscroll-contain"
      style={{ left: 0, top: 0, visibility: 'hidden' }}>
      {options.map((opt, i) => {
        const on = selectedKey !== '' && String(opt[valueKey]) === selectedKey;
        return (
          <button key={String(opt[valueKey])} type="button" role="option" aria-selected={on} tabIndex={-1} data-active={i === active ? '' : undefined} onClick={() => onPick(opt)}
            className={`w-full flex items-center gap-2 px-2.5 py-2 text-left text-xs font-bold border-b border-slate-100 last:border-b-0 ${i === active ? 'bg-slate-100' : on ? 'bg-indigo-50' : 'hover:bg-slate-50'} ${on ? 'text-indigo-800' : 'text-slate-700'}`}>
            <span className="min-w-0 break-words">{String(opt[labelKey] || '')}</span>
            {opt.note && <span className="ml-auto shrink-0 max-w-[50%] truncate text-[11px] font-medium text-slate-500">{opt.note}</span>}
            {on && <Check className={`w-3.5 h-3.5 shrink-0 ${opt.note ? '' : 'ml-auto'}`} />}
          </button>
        );
      })}
      {options.length === 0 && <p className="px-3 py-3 text-center text-xs text-slate-500">{emptyText}</p>}
      {selectedKey !== '' && (
        <div className="sticky bottom-0 bg-white border-t border-slate-200 px-2.5 py-1.5 text-right">
          <button type="button" tabIndex={-1} onClick={onClear} className="text-[11px] font-bold text-slate-500 hover:text-red-600">비우기</button>
        </div>
      )}
    </div>,
    document.body
  );
};

export const SearchableSelect = ({ value, options = [], onChange, placeholder, labelKey = 'name', valueKey = 'id', size = 'default', typedNote = '', ariaLabel, mono = false }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null);     // 찾는 글자 — null 이면 찾는 중이 아님 (칸에는 고른 이름)
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const justFocusedRef = useRef(false);

  const list = options || [];
  const selectedKey = String(value ?? '');
  const selected = selectedKey === '' ? null : list.find(o => String(o?.[valueKey]) === selectedKey) || null;
  const label = selected ? String(selected[labelKey] || '') : (typedNote ? selectedKey : '');
  const words = String(text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length === 0 ? list : list.filter(o => {
    const hay = `${o?.[labelKey] || ''} ${o?.note || ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
  const activeIdx = active < shown.length ? active : -1;

  const openList = () => { setOpen(true); setActive(-1); };
  const resetList = () => { setOpen(false); setText(null); setActive(-1); };
  // 고르지 않고 닫기 (Enter · ESC · ▾ · 다른 곳 누름) — 직접 적은 글자는 앞뒤 빈칸을 떼고 (예전엔 다른 곳을 누를 때만 떼서 'PW1001 '로 저장될 수 있었음)
  const closeList = () => {
    if (typedNote && text !== null && text !== text.trim()) onChange(text.trim().toUpperCase());
    resetList();
  };
  const pick = (opt) => { resetList(); onChange(opt[valueKey]); };
  const clear = () => { resetList(); onChange(''); };

  const onType = (e) => {
    const next = e.target.value;
    setText(next);
    setOpen(true);
    setActive(-1);
    if (next === '') onChange('');
    else if (typedNote) onChange(next.toUpperCase());
  };
  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openList();
      else setActive(e.key === 'ArrowDown' ? Math.min(shown.length - 1, activeIdx + 1) : Math.max(-1, activeIdx - 1));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      // 직접 적는 칸은 적은 그대로가 값 — ↓ 로 고른 줄이 있을 때만 그 줄
      const hit = activeIdx >= 0 ? shown[activeIdx] : (!typedNote && words.length > 0 ? shown[0] : null);
      if (hit) pick(hit); else closeList();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // 창은 그대로 — 목록만 닫기
      closeList();
    }
  };

  const small = size === 'small';
  return (
    <div className="relative flex-1 min-w-0">
      <input ref={inputRef} type="text" role="combobox" aria-expanded={open} aria-label={ariaLabel || placeholder} autoComplete="off" spellCheck={false}
        value={text ?? label} placeholder={placeholder} title={label || undefined}
        onChange={onType} onBlur={closeList} onKeyDown={onKeyDown}
        onFocus={e => { justFocusedRef.current = true; e.target.select(); openList(); }}
        onClick={e => {
          if (justFocusedRef.current && e.target.selectionStart === e.target.selectionEnd) e.target.select(); // 바로 새로 적을 수 있게
          justFocusedRef.current = false;
          if (!open) openList();
        }}
        className={`w-full border outline-none placeholder-slate-400 ${mono ? 'font-mono font-bold placeholder:font-sans placeholder:font-normal' : ''} ${typedNote ? 'uppercase placeholder:normal-case' : ''} ${small
          ? 'border-transparent rounded py-1.5 pl-6 pr-6 text-xs text-slate-800 bg-transparent hover:bg-slate-50 focus:bg-white focus:border-blue-400 focus:ring-1 focus:ring-blue-500'
          : 'border-slate-200 rounded-lg pl-9 pr-8 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500'}`} />
      <Search className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${small ? 'w-3 h-3 left-1.5' : 'w-4 h-4 left-3'}`} />
      <button type="button" tabIndex={-1} aria-label={open ? '목록 닫기' : '목록 열기'}
        onMouseDown={e => e.preventDefault()} onClick={() => { if (open) closeList(); else { inputRef.current?.focus(); openList(); } }}
        className={`absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 ${small ? 'right-0.5 p-1' : 'right-1 p-1.5'}`}>
        <ChevronDown className={small ? 'w-3 h-3' : 'w-4 h-4'} />
      </button>
      {open && (
        <OptionList anchorRef={inputRef} options={shown} selectedKey={selectedKey} active={activeIdx} labelKey={labelKey} valueKey={valueKey}
          emptyText={list.length === 0 ? '아직 고를 것이 없어요' : typedNote || '찾는 것이 없어요 — 목록에 있는 것만 고를 수 있어요'}
          onPick={pick} onClear={clear} />
      )}
    </div>
  );
};
