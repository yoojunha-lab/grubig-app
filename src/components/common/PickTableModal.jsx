import React, { useMemo, useRef, useState } from 'react';
import { LogIn } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { MODAL_CANCEL, PICK_BTN } from './modalStyle';
import { Pager } from './Pager';
import { PickSearch } from './PickSearch';
import { clampPage, pageSlice } from '../../utils/paging';

// ============================================================
// 표에서 하나 고르는 창 (공용 — 2026-12-30) — 줄을 누르거나 줄 끝 [고르기]를 누르면 고르고 닫힘
//  예전엔 거래처 · 설계서 불러오기 · 의뢰 연결 · 컬렉션 · 예전 가설계서 창이 저마다 다른 모양이었음 → 원단 추가 창(quote/FabricPickerModal)과 같은 표로
//  · 찾기는 Enter · [찾기] (PickSearch) · 20개씩 (Pager) · 고르기만 하는 창이라 '저장할까요?'는 없음
//  · 여러 개를 담는 창은 quote/FabricPickerModal
// props: title · icon · hint · onClose · z · width
//        rows · keyOf(줄 id) · textOf(찾을 글자) · columns: [{ label, width('w-[84px]'), phone(false = 휴대폰에서 숨김), className, cell(row) }]
//        onPick(row) — 닫기는 부르는 쪽 · pickLabel(줄 끝 단추 이름) · canPick(row) · lastWidth(줄 끝 칸 폭) · actions(row)(단추 옆에 더 — 고치기 · 지우기)
//        headExtra(찾기 옆 버튼) · unit('거래처' — '거래처 12개') · searchHint(찾기 칸 안내) · emptyText(하나도 없을 때)
//        defaultTerm · onTerm: 창 안에서 다른 칸에 다녀와도 찾던 그대로 두고 싶을 때
// ============================================================

const PAGE_SIZE = 20;
const FIXED_FROM = 10;   // 이보다 많으면 창 높이를 고정 — 찾을 때마다 창이 줄었다 늘었다 하지 않게

export const PickTableModal = ({
  title, icon, hint, onClose, z, width = 'max-w-3xl',
  rows = [], keyOf = r => r.id, textOf, columns, onPick, pickLabel = '고르기', canPick = () => true, lastWidth = 'w-[96px]', actions,
  headExtra, unit = '', searchHint, emptyText = '아직 없어요.', defaultTerm = '', onTerm,
}) => {
  const [term, setTerm] = useState(defaultTerm);
  const [page, setPage] = useState(1);
  const bodyRef = useRef(null);
  const shown = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return rows;
    return rows.filter(r => { const text = String(textOf(r) || '').toLowerCase(); return words.every(w => text.includes(w)); });
  }, [rows, term, textOf]);
  const pageNow = clampPage(page, shown.length, PAGE_SIZE);
  const goPage = (p) => { setPage(p); if (bodyRef.current) bodyRef.current.scrollTop = 0; };
  const search = (text) => { setTerm(text); onTerm?.(text); goPage(1); };
  const hide = (c) => (c.phone === false ? 'hidden sm:table-cell' : '');

  return (
    <ModalFrame title={title} icon={icon} sub={hint} onClose={onClose} z={z} width={width} tall={rows.length > FIXED_FROM} bodyRef={bodyRef} bodyClass=""
      bar={(rows.length > 0 || headExtra) && (
        <>
          <PickSearch onSearch={search} defaultText={defaultTerm} placeholder={searchHint} label={`${unit || title} 찾기`} className="flex-1 min-w-[200px]" />
          {headExtra}
        </>
      )}
      footer={(
        <>
          <span className="mr-auto text-xs text-slate-500 min-w-0 truncate">
            {term ? <><b className="text-slate-700">&lsquo;{term}&rsquo;</b> 찾은 {unit}</> : unit} <b className="font-mono text-slate-700">{shown.length}</b>개
          </span>
          <Pager page={pageNow} total={shown.length} size={PAGE_SIZE} onPage={goPage} label={unit || title} className="order-3 w-full sm:order-none sm:w-auto" />
          <button type="button" onClick={onClose} className={MODAL_CANCEL}>닫기</button>
        </>
      )}>
      <table className="w-full table-fixed text-left border-collapse">
        <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-extrabold text-slate-500 shadow-[inset_0_-1px_0_#e2e8f0]">
          <tr>
            {columns.map(c => <th key={c.label} className={`px-1.5 first:pl-4 sm:first:pl-5 py-1.5 ${c.width || ''} ${hide(c)}`}>{c.label}</th>)}
            <th className={`pl-1.5 pr-4 sm:pr-5 py-1.5 text-center ${lastWidth}`}>{pickLabel}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {shown.length === 0 && (
            <tr><td colSpan={columns.length + 1} className="px-4 py-12 text-center text-sm text-slate-500">{rows.length === 0 ? emptyText : '찾는 것이 없어요.'}</td></tr>
          )}
          {pageSlice(shown, pageNow, PAGE_SIZE).map(r => {
            const ok = canPick(r);
            return (
              <tr key={keyOf(r)} onClick={ok ? () => onPick(r) : undefined} className={ok ? 'group cursor-pointer hover:bg-indigo-50/50' : 'opacity-50'}>
                {columns.map(c => <td key={c.label} className={`px-1.5 first:pl-4 sm:first:pl-5 py-1.5 text-xs text-slate-700 ${c.className || ''} ${hide(c)}`}>{c.cell(r)}</td>)}
                <td className="pl-1.5 pr-4 sm:pr-5 py-1.5" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-center gap-1">
                    <button type="button" disabled={!ok} onClick={() => onPick(r)} className={`${PICK_BTN} group-hover:text-white group-hover:bg-rose-600 group-hover:border-rose-600 disabled:cursor-not-allowed`}><LogIn className="w-3 h-3" /> {pickLabel}</button>
                    {actions?.(r)}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ModalFrame>
  );
};

/** 빈 값 — '—' */
export const PickNone = () => <span className="text-slate-400">—</span>;
