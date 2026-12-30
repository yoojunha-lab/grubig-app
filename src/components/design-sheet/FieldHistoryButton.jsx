import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { History, X } from 'lucide-react';
import { specFieldLabel } from './constants';
import { historyValueText } from '../../utils/sheetHistory';

// ============================================================
// 설계서 칸 이력 — 칸 오른쪽 위 작은 🕘 버튼 → 누가 · 언제 · 무슨 사유로 바꿨는지 (대표님 요청 2026-11-30)
//  · 처음 씀 (누가 · 언제 · 값) / 바꿈 (옛 값 → 새 값 · 누가 · 언제 · 사유) / 처음 값 (이 기능 전에 쓴 값 — 누가 썼는지 기록 없음)
//  · 저장 전에 바꾼 값도 맨 아래 '저장 전'으로 (저장할 때 사유를 물어요)
//  · 창은 body 에 띄움 (칸 밖으로 나가도 잘리지 않게) — 바깥을 누르거나 스크롤하면 닫힘
//  items: utils/sheetFieldLog.fieldTimeline · pending: [{ key, from, to, first }] (저장 전 바뀐 값)
//  keys: 이 칸의 값 이름들 (칸 하나에 값 둘이면 줄마다 이름을 붙여 보여 줌)
//  hoverEmpty: 기록이 없는 빈 칸도 마우스를 올리면 흐린 🕘 (누르면 '아직 기록 없음') — 칸(부모)에 'group/spec' 이 있어야 함
//   (대표님 요청 2026-12-18 '생지 폭 · 중량 · 롤 무게도 볼 수 있는 버튼' — 빈 칸이라 안 보였던 것. 늘 떠 있으면 지저분해서 마우스를 올릴 때만)
// ============================================================

const when = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
};
const who = (by) => String(by || '').split('@')[0];

const KIND_CHIP = {
  first: { text: '처음 씀', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  legacy: { text: '처음 값', cls: 'bg-slate-50 text-slate-500 border-slate-200' },
  change: { text: '바꿈', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  refill: { text: '다시 씀', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { text: '저장 전', cls: 'bg-amber-50 text-amber-700 border-amber-300' },
};

export const FieldHistoryButton = ({ items = [], pending = [], keys = [], title = '', className = '', hoverEmpty = false }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const boxRef = useRef(null);

  // 창 위치 — 버튼 아래(화면 밖이면 위), 화면 안으로
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const w = 300;
    const h = boxRef.current?.offsetHeight || 200;
    let left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    setPos({ left, top });
  }, [open, items.length, pending.length]);

  // 바깥을 누르거나 · 스크롤하거나 · Esc 면 닫힘
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (boxRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const empty = !items.length && !pending.length;
  if (empty && !hoverEmpty) return null;
  const many = keys.length > 1;
  // 노란 버튼 = 저장할 때 사유를 물을 칸 (빈 칸에 처음 쓴 값만 있으면 초록 테두리)
  const hasPending = pending.some(p => !p.first);
  const firstPending = !hasPending && pending.length > 0;
  const changes = items.filter(it => it.kind === 'change').length;
  const label = title || specFieldLabel(keys[0] || '');

  return (
    <>
      <button ref={btnRef} type="button" onClick={(e) => { e.stopPropagation(); setOpen(v => !v); }}
        title={`${label} 이력 보기${empty ? ' — 아직 기록 없음' : ''}${changes ? ` — ${changes}번 바뀜` : ''}${hasPending ? ' · 저장 전 바뀐 값 있음 (저장할 때 사유)' : firstPending ? ' · 저장 전 처음 쓴 값' : ''}`}
        className={`print:hidden w-4 h-4 rounded-full flex items-center justify-center border shadow-sm transition-[color,background-color,border-color,opacity] ${empty && !open ? 'opacity-0 group-hover/spec:opacity-100 focus:opacity-100' : ''} ${hasPending
          ? 'bg-amber-400 border-amber-500 text-white'
          : firstPending ? 'bg-white border-emerald-400 text-emerald-500 hover:bg-emerald-50'
            : changes ? 'bg-white border-blue-300 text-blue-500 hover:bg-blue-50' : 'bg-white border-slate-200 text-slate-300 hover:text-slate-500 hover:border-slate-300'} ${className}`}>
        <History className="w-2.5 h-2.5" strokeWidth={2.5} />
      </button>
      {open && createPortal(
        <div ref={boxRef} onMouseDown={e => e.stopPropagation()}
          className="fixed z-[10030] w-[300px] max-h-[60vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-2xl text-left"
          style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }}>
          <div className="sticky top-0 bg-white px-3 py-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1"><History className="w-3.5 h-3.5 text-slate-400" /> {label} 이력</span>
            <button aria-label="닫기" title="닫기" type="button" onClick={() => setOpen(false)} className="p-0.5 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
          </div>
          <ol className="px-3 py-2 space-y-2">
            {empty && <li className="text-[11px] text-slate-500">아직 기록 없음 — 이 칸에 값을 써서 저장하면 누가 · 언제 썼는지 남아요</li>}
            {items.map((it, i) => <Row key={`h${i}`} it={it} many={many} />)}
            {pending.map((p, i) => <Row key={`p${i}`} it={{ ...p, kind: 'pending' }} many={many} />)}
          </ol>
        </div>,
        document.body
      )}
    </>
  );
};

const Row = ({ it, many }) => {
  const chip = KIND_CHIP[it.kind] || KIND_CHIP.change;
  const v = (val) => historyValueText(it.key, val);
  return (
    <li className="text-[10px] leading-snug">
      <div className="flex items-center gap-1 flex-wrap">
        <span className={`px-1.5 py-px rounded border font-bold ${chip.cls}`}>{chip.text}</span>
        {many && <span className="font-bold text-slate-500">{specFieldLabel(it.key)}</span>}
        {it.kind !== 'pending' && it.kind !== 'legacy' && (
          <span className="text-slate-400">{when(it.at)}{it.by ? ` · ${who(it.by)}` : ''}</span>
        )}
      </div>
      <div className="mt-0.5 pl-0.5 break-all">
        {it.kind === 'first' || it.kind === 'legacy' || it.kind === 'refill'
          ? <span className="font-bold text-slate-800">{v(it.to)}</span>
          : (
            <>
              <span className="text-red-400 line-through">{v(it.from)}</span>
              <span className="text-slate-300 mx-1">→</span>
              {it.to === null
                ? <span className="text-emerald-600">바뀜</span>
                : <span className="font-bold text-emerald-700">{v(it.to)}</span>}
            </>
          )}
      </div>
      {it.kind === 'legacy' && <div className="text-slate-400 mt-0.5">이 기능 전에 쓴 값이라 누가 썼는지 기록이 없어요</div>}
      {it.kind === 'change' && (
        it.reason
          ? <div className="mt-0.5 text-amber-800 bg-amber-50 rounded px-1.5 py-0.5">사유: {it.reason}</div>
          : <div className="mt-0.5 text-slate-400">사유 없음 (예전 기록)</div>
      )}
      {it.kind === 'pending' && (
        <div className="mt-0.5 text-amber-700">{it.first ? '처음 쓰는 값 — 저장하면 \'처음 씀\'으로 남아요' : '저장할 때 사유를 물어요'}</div>
      )}
    </li>
  );
};
