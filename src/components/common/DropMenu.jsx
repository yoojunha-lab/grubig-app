import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PopoverShell } from '../order/common/PopoverShell';

// ============================================================
// 버튼 여러 개 → 드롭다운 하나 '[+ 담기 ▾]' (공용 — 2026-12-29 대표님 '드롭다운 방식으로 · 공간을 너무 넓게 써')
//  누르면 그 자리 아래에 고르는 목록 (PopoverShell — [+ 오더 추가 ▾] · [+ 새 L/D ▾] · [+ 새 원단 ▾]와 같은 모양)
//  items: [{ key, label, desc, icon, tone, disabled, onPick }] — 없는 항목(null · false)은 빠짐
//   disabled 는 흐리게 보이고 못 누름 (왜 못 누르는지는 desc 에)
//  줄 끝의 [⋯] 처럼 그림만 있는 버튼은 label(버튼 이름 — 마우스를 올리면 보임) + caret={false}(▾ 안 그림) (2026-12-30)
// ============================================================

export const DropMenu = ({ items = [], title, width = 280, className = '', label, caret = true, children }) => {
  const [anchorRect, setAnchorRect] = useState(null);
  const list = items.filter(Boolean);
  const firstOn = list.findIndex(it => !it.disabled);
  const pick = (it) => {
    setAnchorRect(null);
    it.onPick?.();
  };
  return (
    <>
      <button type="button" onClick={e => setAnchorRect(e.currentTarget.getBoundingClientRect())}
        className={className} aria-haspopup="menu" aria-expanded={!!anchorRect} aria-label={label} title={label}>
        {children} {caret && <ChevronDown className="w-3 h-3 opacity-80" />}
      </button>
      {anchorRect && (
        <PopoverShell anchorRect={anchorRect} width={width} title={title} onClose={() => setAnchorRect(null)}>
          <div className="p-1.5 space-y-0.5" role="menu">
            {list.map((it, i) => {
              const Icon = it.icon;
              return (
                <button key={it.key} type="button" role="menuitem" disabled={it.disabled} data-autofocus={i === firstOn ? '' : undefined} onClick={() => pick(it)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 focus:bg-slate-100 outline-none transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent">
                  <span className={`flex items-center gap-1.5 text-xs font-bold ${it.tone || 'text-slate-800'}`}>{Icon && <Icon className="w-3.5 h-3.5" />} {it.label}</span>
                  {it.desc && <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug">{it.desc}</span>}
                </button>
              );
            })}
          </div>
        </PopoverShell>
      )}
    </>
  );
};
