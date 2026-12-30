import React, { useMemo, useRef, useState } from 'react';
import { X, Search, Package, LogIn, Check, ListPlus } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { Pager } from '../common/Pager';
import { sortByArticle } from '../../utils/helpers';
import { clampPage, pageSlice } from '../../utils/paging';
import { stickerFieldsFromFabric } from '../../utils/hangerSticker';

// ============================================================
// 원단 추가 창 — 표에서 줄마다 [추가]를 누르면 바로 담기고 '추가됨'으로 바뀜 (EZ-TEX 원단 선택 창과 같은 방식)
//  쓰는 곳: 영업 ▾ 견적서(기준 · 별도 견적) · 고객 상담(상담 원단 · 스와치 발송 · 원단기타견적 [아티클 불러오기] — 2026-12-29)
//  · 창은 닫히지 않음 → 계속 찾아서 추가, 끝나면 [완료] · 창 밖 · [X] (누를 때마다 바로 담겨서 '담을까요?'를 묻지 않음)
//  · onPick(fabricId): 담기는 부모가 처리 · existingFabricIds: 이미 담긴 원단
//  · onUnpick(fabricId): 주면 '추가됨'을 다시 눌러 뺄 수 있음 (견적서는 안 줌 — 이익율을 고친 줄이 지워질 수 있어서 표에서 뺌)
//  · onPickAll(fabrics): 주면 찾았을 때 [찾은 것 모두 추가] — 아직 안 담은 것만
//  · pickLabel · doneLabel: 단추 이름 ('추가' · '완료') — 설계서 [이미 있는 원단에 연결]은 '연결' · '닫기' (2026-12-30)
//  · repeat + counts(Map fabricId → 이번에 넣은 개수): 같은 원단을 여러 번 넣는 곳 (원단기타견적) — [추가]가 그대로 있고 옆에 '추가됨 n'
//  · 2026-12-30 (대표님): 글자를 적는 동안에는 표가 그대로 — Enter · [찾기]를 눌러야 찾음 / 20개씩 페이지 / 칸은 ARTICLE · 원단명 · 폭 · 중량만 (조성 뺌)
//    [찾은 것 모두 추가]는 이 페이지만이 아니라 찾은 것 전부
//  재고 · 컬러 · LOT은 없음 (EZ-TEX에만 있는 값 — 대표님 결정 2026-12-29 '담는 방식만')
// ============================================================

const PAGE_SIZE = 20;
const CONFIRM_ALL_FROM = 30;   // 한 번에 이만큼 넘게 담으면 물어봄

const ADD_BTN = 'inline-flex items-center gap-1 h-6 px-2 rounded border text-[11px] font-bold whitespace-nowrap transition-colors';
const ADDED_CLS = 'text-emerald-700 bg-emerald-50 border-emerald-200';

const AddedChip = ({ label, onClick, title }) => (onClick
  ? <button type="button" onClick={onClick} title={title} className={`${ADD_BTN} ${ADDED_CLS} hover:text-red-600 hover:bg-red-50 hover:border-red-200`}><Check className="w-3 h-3" /> {label}</button>
  : <span className={`${ADD_BTN} ${ADDED_CLS}`}><Check className="w-3 h-3" /> {label}</span>);

export const FabricPickerModal = ({
  isOpen, onClose, fabrics = [], existingFabricIds = [],
  onPick, onUnpick, onPickAll, repeat = false, counts, title = '원단 선택', hint = '', pickLabel = '추가', doneLabel = '완료', emptyText = '원단 관리에 원단이 없어요.',
}) => {
  const [draft, setDraft] = useState('');            // 적는 중인 글자
  const [searchTerm, setSearchTerm] = useState('');  // 찾은 글자 (Enter · [찾기])
  const [page, setPage] = useState(1);
  const listRef = useRef(null);

  const existingSet = useMemo(() => new Set((existingFabricIds || []).map(id => String(id))), [existingFabricIds]);
  const countOf = (f) => Number(counts?.get(String(f.id))) || 0;

  const rows = useMemo(() => sortByArticle(fabrics).map(f => ({ f, text: `${f.article || ''} ${f.itemName || ''}`.toLowerCase() })), [fabrics]);
  const term = searchTerm.toLowerCase();
  const shown = useMemo(() => (term ? rows.filter(r => r.text.includes(term)) : rows), [rows, term]);
  const pageNow = clampPage(page, shown.length, PAGE_SIZE);

  if (!isOpen) return null;

  const goPage = (p) => { setPage(p); if (listRef.current) listRef.current.scrollTop = 0; };
  const search = (text) => { setDraft(text); setSearchTerm(text.trim()); goPage(1); };
  const handleClose = () => { setDraft(''); setSearchTerm(''); setPage(1); onClose(); };
  const isAdded = (f) => existingSet.has(String(f.id)) || countOf(f) > 0;
  const remaining = shown.filter(r => !isAdded(r.f)).map(r => r.f);
  const addedCount = rows.filter(r => isAdded(r.f)).length;
  const pickAll = () => {
    if (remaining.length > CONFIRM_ALL_FROM && !window.confirm(`'${searchTerm}'(으)로 찾은 원단 ${remaining.length}개를 모두 추가할까요?`)) return;
    onPickAll(remaining);
  };

  return (
    <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-2 sm:p-4" onClose={handleClose}>
      <div role="dialog" aria-label={title} className="bg-white rounded-xl w-full max-w-3xl shadow-2xl flex flex-col h-[min(90vh,800px)]">
        {/* 제목 · 찾기 */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-2 shrink-0">
          <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5 whitespace-nowrap">
            <Package className="w-4 h-4 text-indigo-600" /> {title}
          </h3>
          {hint && <p className="text-[11px] text-slate-500 min-w-0">{hint}</p>}
          <button type="button" onClick={handleClose} aria-label="닫기" className="ml-auto order-1 sm:order-3 sm:ml-0 p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
          <div className="order-2 w-full sm:w-auto sm:ml-auto flex items-center gap-1.5">
            <form className="flex-1 flex items-center gap-1.5" onSubmit={e => { e.preventDefault(); search(draft); }}>
              <div className="relative flex-1 sm:w-52">
                <input type="text" value={draft} onChange={e => setDraft(e.target.value)} autoFocus placeholder="Article · 원단명" aria-label="원단 찾기" enterKeyHint="search"
                  className="w-full h-8 pl-7 pr-7 border border-slate-200 rounded-md outline-none text-xs bg-white focus:ring-2 focus:ring-indigo-500 placeholder-slate-400" />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
                {(draft || term) && (
                  <button type="button" onClick={() => search('')} aria-label="찾기 지우기" title="지우고 전체 보기" className="absolute right-1 top-1 p-1 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
                )}
              </div>
              <button type="submit" title="글자를 적고 Enter를 눌러도 돼요" className="h-8 px-3 rounded-md text-xs font-bold bg-slate-800 text-white hover:bg-slate-900 whitespace-nowrap">찾기</button>
            </form>
            {onPickAll && term && remaining.length > 0 && (
              <button type="button" onClick={pickAll} title="찾은 원단 중 아직 안 담은 것을 한 번에"
                className="h-8 px-2.5 rounded-md text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1 whitespace-nowrap">
                <ListPlus className="w-3.5 h-3.5" /> 찾은 것 모두 추가 ({remaining.length})
              </button>
            )}
          </div>
        </div>

        {/* 원단 표 — 한 줄에 하나 (휴대폰은 폭이 Article 아래 · 중량이 원단명 아래) */}
        <div ref={listRef} className="flex-1 overflow-y-auto">
          <table className="w-full table-fixed text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-extrabold text-slate-500 shadow-[inset_0_-1px_0_#e2e8f0]">
              <tr>
                <th className="pl-3 sm:pl-4 pr-1.5 py-1.5 w-[104px] sm:w-[124px]">ARTICLE</th>
                <th className="px-1.5 py-1.5">원단명</th>
                <th className="px-1.5 py-1.5 w-[84px] hidden sm:table-cell">폭 (내/외)</th>
                <th className="px-1.5 py-1.5 w-[136px] hidden sm:table-cell">중량</th>
                <th className={`pl-1.5 pr-3 sm:pr-4 py-1.5 text-center ${repeat ? 'w-[158px]' : 'w-[96px]'}`}>{pickLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.length === 0 && (
                <tr><td colSpan={5} className="py-14 text-center text-sm text-slate-400">{rows.length === 0 ? emptyText : '찾는 원단이 없어요.'}</td></tr>
              )}
              {pageSlice(shown, pageNow, PAGE_SIZE).map(({ f }) => {
                const { width, weight } = stickerFieldsFromFabric(f);   // 고객 상담 원단 표 · 헹거 스티커와 같은 글자
                const added = isAdded(f);
                const n = countOf(f);
                const name = f.article || '(번호 없음)';
                return (
                  <tr key={f.id} className={added ? 'bg-slate-50/70' : 'hover:bg-indigo-50/40'}>
                    <td className="pl-3 sm:pl-4 pr-1.5 py-1 font-mono font-extrabold text-xs text-slate-800 uppercase"><div className="truncate" title={name}>{name}</div>
                      <div className="sm:hidden text-[11px] leading-4 font-medium normal-case text-slate-500 whitespace-nowrap">{width}</div>
                    </td>
                    <td className="px-1.5 py-1 text-xs text-slate-700">
                      <div className="truncate" title={f.itemName || ''}>{f.itemName || <span className="text-slate-400">—</span>}</div>
                      <div className="sm:hidden font-mono text-[11px] leading-4 text-slate-500 truncate">{weight}</div>
                    </td>
                    <td className="px-1.5 py-1 font-mono text-[11px] text-slate-600 whitespace-nowrap hidden sm:table-cell">{width || <span className="text-slate-400">—</span>}</td>
                    <td className="px-1.5 py-1 font-mono text-[11px] text-slate-600 whitespace-nowrap hidden sm:table-cell">{weight || <span className="text-slate-400">—</span>}</td>
                    <td className="pl-1.5 pr-3 sm:pr-4 py-1">
                      <div className="flex items-center justify-center gap-1">
                        {repeat && n > 0 && <AddedChip label={`추가됨 ${n}`} onClick={onUnpick && (() => onUnpick(f.id))} title="방금 넣은 것 하나 빼기" />}
                        {repeat && n === 0 && added && <span className="text-[11px] text-slate-500 whitespace-nowrap">견적에 있음</span>}
                        {!repeat && added
                          ? <AddedChip label="추가됨" onClick={onUnpick && (() => onUnpick(f.id))} title="다시 누르면 빠져요" />
                          : (
                            <button type="button" onClick={() => onPick(f.id)} aria-label={`${name} ${pickLabel}`}
                              className={`${ADD_BTN} text-rose-600 bg-white border-rose-200 hover:text-white hover:bg-rose-600 hover:border-rose-600`}><LogIn className="w-3 h-3" /> {pickLabel}</button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-3 sm:px-4 py-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 shrink-0">
          <span className="text-xs text-slate-500 min-w-0 truncate">
            {term ? <><b className="text-slate-700">&lsquo;{searchTerm}&rsquo;</b> 찾은 원단</> : '원단'} <b className="font-mono text-slate-700">{shown.length}</b>개
            {addedCount > 0 && <> · 추가됨 <b className="font-mono text-emerald-700">{addedCount}</b>개</>}
          </span>
          <Pager page={pageNow} total={shown.length} size={PAGE_SIZE} onPage={goPage} label="원단" className="order-3 w-full sm:order-none sm:w-auto" />
          <button type="button" onClick={handleClose} className="h-8 px-5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md">{doneLabel}</button>
        </div>
      </div>
    </ModalBackdrop>
  );
};
