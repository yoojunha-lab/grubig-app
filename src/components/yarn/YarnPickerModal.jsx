import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Check, List, PenLine } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { getCategoryColor, YarnFiberLine, yarnPickInfo, filterYarnPicks, thicknessVs, fiberKeysOfType } from './yarnRowModel';
import { num } from '../../utils/helpers';
import { defaultSupplierOf } from '../../utils/costModel';

// ============================================================
// 원사 고르는 창 — 원사 라이브러리에서 고르기 (대표님 2026-12-20 '원사 고를 때 창을 띄워서 · 지금 고르기 너무 어려움')
//  번수 바꿔보기 설계 원사 · 설계서 원사 칸 공용. 거래처 고르는 창(PartnerPickerModal)과 같은 모양 — 맨 위 찾기 · 줄 누르면 고르기
//  찾기: 이름 · 분류 · 공급처 · 섬유 · 번수(D · Nm · Ne) — 띄어쓰기로 여러 말 · 분류 칩 · [같은 섬유만] · 번수 가까운 순
//  basis: 비교할 분석 원사 { label, denier, type } (번수 바꿔보기 — 굵기 비교 · 같은 섬유) · onTyped: 주면 '직접 적기'도 (목록에 없는 원사)
//  body 포털 (분석표 창 · 설계서 옆 칸 · 설계서 창 위에 늘 보이게)
// ============================================================

const THICK_TONE = { same: 'text-emerald-700 bg-emerald-50 border-emerald-200', thick: 'text-rose-700 bg-rose-50 border-rose-200', thin: 'text-blue-700 bg-blue-50 border-blue-200' };
const priceText = (r) => (r.price ? `${r.currency === 'USD' ? '$' : '₩'}${num(r.price, r.currency === 'USD' ? 'export' : 'domestic')}/kg` : '');

export const YarnPickerModal = ({ yarns = [], value = '', onPick, onClose, onTyped, typedValue = '', basis = null, title = '원사 고르기' }) => {
  const infos = useMemo(() => (yarns || []).map(yarnPickInfo), [yarns]);
  const categories = useMemo(() => {
    const m = new Map();
    infos.forEach(r => { if (r.category) m.set(r.category, (m.get(r.category) || 0) + 1); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ko'));
  }, [infos]);
  const basisType = basis?.type || '';
  const basisDenier = basis?.denier || null;
  const basisFibers = useMemo(() => (basisType ? fiberKeysOfType(basisType) : []), [basisType]);
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [sameFiberOnly, setSameFiberOnly] = useState(false);
  const [sort, setSort] = useState(basisDenier ? 'count' : 'name');
  const [typed, setTyped] = useState(typedValue || '');
  const allowTyped = typeof onTyped === 'function';
  const pickedId = String(value || '').split('::')[0];

  const list = useMemo(() => filterYarnPicks(infos, {
    text, category, fiberKeys: sameFiberOnly ? basisFibers : [], sort, basisDenier,
  }), [infos, text, category, sameFiberOnly, basisFibers, sort, basisDenier]);

  const pick = (r) => { onPick?.(r ? r.yarn : null); onClose(); };
  const applyTyped = (name) => { const t = String(name || '').trim(); if (!t) return; onTyped?.(t); onClose(); };

  return createPortal(
    <ModalBackdrop className="fixed inset-0 z-[210] bg-black/40 backdrop-blur-sm flex items-start md:items-center justify-center p-2 md:p-6" onClose={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
        {/* 머리 · 찾기 */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200 space-y-2">
          <div className="flex items-center gap-2">
            <List className="w-4 h-4 text-sky-600" />
            <h3 className="text-base font-black text-slate-800">{title}</h3>
            <span className="text-[11px] font-semibold text-slate-500">원사 라이브러리 {infos.length}개</span>
            <button type="button" onClick={onClose} className="ml-auto p-1.5 hover:bg-slate-100 rounded-lg" aria-label="닫기"><X className="w-5 h-5 text-slate-400" /></button>
          </div>
          {basis?.label && (
            <p className="text-[11px] text-slate-600">
              비교할 분석 원사 <b className="font-mono text-slate-800">{basis.label}</b> — 줄마다 굵기(분석보다 몇 % 굵은지)를 보여 줘요
            </p>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
            <input autoFocus value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && list.length === 1) pick(list[0]); }}
              placeholder="이름 · 분류 · 공급처 · 섬유 · 번수로 찾기 (예: merino · 2/48 · 40수 · 75D)"
              className="w-full h-9 pl-8 pr-3 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 ring-sky-300 placeholder-slate-400" />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => setCategory('')}
              className={`h-7 px-2.5 text-[11px] font-bold rounded-full border ${!category ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
              전체 {infos.length}
            </button>
            {categories.map(([c, n]) => (
              <button key={c} type="button" onClick={() => setCategory(category === c ? '' : c)}
                className={`h-7 px-2.5 text-[11px] font-bold rounded-full border uppercase ${category === c ? 'ring-2 ring-offset-1 ring-sky-400 ' : ''}${getCategoryColor(c)}`}>
                {c} {n}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-2">
              {basisFibers.length > 0 && (
                <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 cursor-pointer select-none" title={`분석 원사 사종(${basisType})과 같은 섬유가 들어간 원사만`}>
                  <input type="checkbox" checked={sameFiberOnly} onChange={e => setSameFiberOnly(e.target.checked)} className="accent-sky-600" /> 같은 섬유만
                </label>
              )}
              {basisDenier > 0 && (
                <select value={sort} onChange={e => setSort(e.target.value)} className="h-7 text-[11px] font-bold text-slate-600 border border-slate-200 rounded px-1 bg-white cursor-pointer outline-none">
                  <option value="count">번수 가까운 순</option>
                  <option value="name">이름순</option>
                </select>
              )}
            </span>
          </div>
        </div>

        {/* 목록 */}
        <div className="flex-1 overflow-y-auto">
          {list.length ? list.map(r => {
            const on = r.id === pickedId;
            const vs = thicknessVs(r.denier, basisDenier);
            return (
              <button key={r.id} type="button" onClick={() => pick(r)}
                className={`w-full text-left px-4 py-2 border-b border-slate-100 flex flex-wrap md:flex-nowrap items-center gap-x-3 gap-y-1 transition-colors ${on ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 min-w-0">
                    {on && <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                    <span className={`text-sm font-bold break-all md:truncate ${on ? 'text-sky-800' : 'text-slate-800'}`}>{r.name}</span>
                    {r.category && <span className={`shrink-0 px-1.5 py-px text-[10px] font-bold rounded border uppercase ${getCategoryColor(r.category)}`}>{r.category}</span>}
                  </p>
                  <YarnFiberLine fibers={r.fibers} guessed={r.fibersGuessed} className="mt-0.5" />
                </div>
                <div className="w-full md:w-[190px] shrink-0 flex md:block flex-wrap items-center gap-x-2">
                  {r.triple ? <p className="font-mono text-[11px] font-semibold text-slate-700">{r.triple}</p> : <p className="text-[11px] text-slate-400">이름에서 번수를 못 읽었어요</p>}
                  {vs && <span className={`inline-block mt-0.5 px-1.5 py-px text-[10px] font-bold rounded border ${THICK_TONE[vs.tone]}`}>분석보다 {vs.text}</span>}
                </div>
                <div className="w-full md:w-[150px] shrink-0 flex md:block items-baseline gap-2 md:text-right">
                  <p className="text-[11px] font-semibold text-slate-600 truncate">{r.supplier || '공급처 없음'}</p>
                  {priceText(r) && <p className="font-mono text-[11px] text-slate-500">{priceText(r)}</p>}
                </div>
              </button>
            );
          }) : (
            <div className="px-4 py-10 text-center text-sm text-slate-500 space-y-2">
              <p>찾는 원사가 없어요{text && <> — <b className="text-slate-700">'{text}'</b></>}</p>
              {allowTyped && text.trim() && (
                <button type="button" onClick={() => applyTyped(text)} className="h-8 px-3 text-xs font-bold rounded-lg bg-sky-600 text-white hover:bg-sky-700">
                  '{text.trim()}'(으)로 직접 적기
                </button>
              )}
            </div>
          )}
        </div>

        {/* 아래 — 직접 적기 · 고른 원사 빼기 */}
        <div className="px-4 py-2.5 border-t border-slate-200 flex flex-wrap items-center gap-2 bg-slate-50 rounded-b-2xl">
          {allowTyped && (
            <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
              <PenLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="text-[11px] font-bold text-slate-600 shrink-0">목록에 없으면</span>
              <input value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') applyTyped(typed); }}
                placeholder="원사 이름 직접 (예: MERINO 1/60Nm)" className="flex-1 min-w-0 h-8 px-2 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:ring-1 ring-sky-400 bg-white placeholder-slate-400 placeholder:font-normal" />
              <button type="button" disabled={!typed.trim()} onClick={() => applyTyped(typed)}
                className="h-8 px-2.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40">이 이름으로</button>
            </div>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            {pickedId && (
              <button type="button" onClick={() => pick(null)} className="h-8 px-2.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-red-600 hover:border-red-200">고른 원사 빼기</button>
            )}
            <button type="button" onClick={onClose} className="h-8 px-3 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100">닫기</button>
          </span>
        </div>
      </div>
    </ModalBackdrop>,
    document.body,
  );
};

/**
 * 원사 칸 — 고른 원사 이름표(누르면 다시 고르기 · ✕ 빼기) / 직접 적는 칸 + [고르기] / [원사 고르기…] 버튼
 *  value: 고른 원사 id · onPick(yarn | null) · onTyped(이름): 주면 직접 적기도 (번수 바꿔보기) — 안 주면 원사 라이브러리에서만 (설계서)
 *  typed: 직접 적은 이름 · basis: 창에서 비교할 분석 원사 · disabled: 잠긴 설계서 (보기만)
 *  missingName: 원사 라이브러리에 없는 원사의 이름 (엑셀로 들어온 원사 tempName — 'UNREGISTERED_TENCEL 40S' 대신 'TENCEL 40S', 2026-12-20 디버깅)
 */
export const YarnPickField = ({ yarns = [], value = '', typed = '', onPick, onTyped, basis = null, disabled = false, placeholder, showSupplier = false, className = '', missingName = '' }) => {
  const [open, setOpen] = useState(false);
  const id = String(value || '').split('::')[0];
  const lib = id ? (yarns || []).find(y => String(y.id) === id) || null : null;
  const goneName = String(missingName || '').trim() || id.replace(/^UNREGISTERED_/, '');
  const allowTyped = typeof onTyped === 'function';
  const supplier = lib && showSupplier ? defaultSupplierOf(lib)?.name : '';

  let body;
  if (id) {
    body = (
      <div className="flex items-center gap-1 min-w-0 w-full">
        <button type="button" disabled={disabled} onClick={() => setOpen(true)}
          title={lib ? (disabled ? '' : '눌러서 다른 원사 고르기') : `'${goneName}'은(는) 원사 라이브러리에 없어요 — 원가 · 섬유 혼용률을 못 셈${disabled ? '' : ' · 눌러서 원사 라이브러리 원사로 바꾸기'}`}
          className={`min-w-0 flex-1 h-7 px-2 flex items-center gap-1 text-left text-xs font-bold rounded border uppercase print:border-transparent print:bg-transparent print:px-0 ${lib ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-amber-200 bg-amber-50 text-amber-800'} ${disabled ? 'cursor-default' : 'hover:bg-sky-100'}`}>
          <span className="truncate">{lib ? lib.name : goneName}</span>
          {!lib && <span className="shrink-0 text-[10px] font-bold text-amber-700 normal-case">원사 라이브러리에 없음</span>}
          {supplier && <span className="shrink-0 text-[10px] font-semibold text-slate-500 normal-case">[{supplier}]</span>}
        </button>
        {!disabled && (
          <button type="button" onClick={() => onPick?.(null)} className="shrink-0 h-7 w-6 flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50 print:hidden" title="고른 원사 빼기">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  } else if (allowTyped) {
    body = (
      <div className="flex items-center gap-1 min-w-0 w-full">
        <input value={typed || ''} onChange={e => onTyped(e.target.value)} disabled={disabled} placeholder={placeholder || '직접 적기'}
          title="원사 라이브러리에 없는 원사는 이름을 직접 적어요 (예: MERINO 1/60Nm — 번수도 이름에서 읽어요)"
          className="min-w-0 flex-1 h-7 px-1.5 text-xs font-semibold border border-slate-200 rounded outline-none focus:ring-1 ring-sky-400 placeholder-slate-400 placeholder:font-normal" />
        {!disabled && (
          <button type="button" onClick={() => setOpen(true)} title="원사 라이브러리에서 고르기"
            className="shrink-0 h-7 px-1.5 flex items-center gap-0.5 text-[11px] font-bold rounded border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100">
            <List className="w-3 h-3" /> 고르기
          </button>
        )}
      </div>
    );
  } else {
    body = (
      <button type="button" disabled={disabled} onClick={() => setOpen(true)}
        className={`w-full h-7 px-2 flex items-center gap-1 text-left text-xs rounded border border-dashed print:hidden ${disabled ? 'border-slate-200 text-slate-400 cursor-default' : 'border-slate-300 text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>
        <List className="w-3 h-3" /> {placeholder || '원사 고르기…'}
      </button>
    );
  }

  return (
    <div className={`flex-1 min-w-0 flex items-center ${className}`}>
      {body}
      {open && (
        <YarnPickerModal yarns={yarns} value={id} basis={basis} typedValue={typed}
          onPick={y => onPick?.(y)} onTyped={allowTyped ? onTyped : undefined} onClose={() => setOpen(false)} />
      )}
    </div>
  );
};
