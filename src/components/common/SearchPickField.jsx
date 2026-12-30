import React, { useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { PopoverShell } from '../order/common/PopoverShell';

// ============================================================
// 이름 고르는 칸 — 누르면 그 자리 아래에 [찾기 + 목록] (공용 — 원사 창 공급처, 2026-12-30)
//  PopoverShell 이라 스크롤되는 창 안에서도 목록이 안 잘림 (예전 SearchableSelect 는 칸 안에 목록을 그려서 창 아래쪽에서 잘렸음)
//  Enter = 찾은 것 가운데 맨 위 · ESC · 바깥 = 닫기
// props: value(지금 이름) · options([{ value, note(오른쪽 작은 글자), disabled }]) · onPick(이름 — [비우기]는 '')
//        label(무엇을 고르는지) · placeholder · manage({ label, onClick } — 목록에 없을 때 등록하러 가는 버튼)
// ============================================================

const PickList = ({ value, options, onPick, label, manage }) => {
  const [text, setText] = useState('');
  const key = text.trim().toUpperCase();
  const list = key ? options.filter(o => o.value.toUpperCase().includes(key)) : options;
  const first = list.find(o => !o.disabled);
  return (
    <div className="p-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
        <input type="text" value={text} data-autofocus="" onChange={e => setText(e.target.value)} placeholder={`${label} 찾기`} aria-label={`${label} 찾기`}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && first) { e.preventDefault(); onPick(first.value); } }}
          className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500 placeholder-slate-400" />
      </div>
      <div className="mt-1 max-h-[240px] overflow-y-auto" role="listbox" aria-label={label}>
        {list.map(o => {
          const on = o.value === value;
          return (
            <button key={o.value} type="button" role="option" aria-selected={on} disabled={o.disabled} onClick={() => onPick(o.value)}
              className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded text-left text-xs font-bold outline-none focus:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed ${on ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-100'}`}>
              <span className="min-w-0 truncate" title={o.value}>{o.value}</span>
              {o.note && <span className="ml-auto shrink-0 text-[10px] font-bold text-slate-500">{o.note}</span>}
              {on && <Check className={`w-3.5 h-3.5 shrink-0 ${o.note ? '' : 'ml-auto'}`} />}
            </button>
          );
        })}
        {list.length === 0 && <p className="py-4 text-center text-xs text-slate-500">{options.length ? '찾는 이름이 없어요' : '등록된 이름이 없어요'}</p>}
      </div>
      {(manage || value) && (
        <div className="mt-1 pt-1.5 px-1 border-t border-slate-200 flex items-center gap-2 text-[11px]">
          {manage && <span className="text-slate-500">목록에 없으면 <button type="button" onClick={manage.onClick} className="font-bold text-indigo-700 hover:underline">{manage.label}</button></span>}
          {value && <button type="button" onClick={() => onPick('')} className="ml-auto font-bold text-slate-500 hover:text-red-600">비우기</button>}
        </div>
      )}
    </div>
  );
};

export const SearchPickField = ({ value = '', options = [], onPick, label, placeholder = '고르기', manage, className = '' }) => {
  const [anchorRect, setAnchorRect] = useState(null);
  const close = () => setAnchorRect(null);
  return (
    <>
      <button type="button" onClick={e => setAnchorRect(e.currentTarget.getBoundingClientRect())} aria-haspopup="listbox" aria-expanded={!!anchorRect}
        aria-label={`${label} 고르기`} title={value || undefined} className={`w-full flex items-center justify-between gap-1 text-left ${className}`}>
        <span className={`min-w-0 truncate ${value ? '' : 'font-normal text-slate-400'}`}>{value || placeholder}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
      </button>
      {anchorRect && (
        <PopoverShell anchorRect={anchorRect} width={280} title={`${label} 고르기`} onClose={close}>
          <PickList value={value} options={options} label={label} onPick={v => { close(); onPick(v); }}
            manage={manage && { ...manage, onClick: () => { close(); manage.onClick(); } }} />
        </PopoverShell>
      )}
    </>
  );
};
