import React, { useMemo, useState } from 'react';
import { FileText, FilePlus, Search, FilterX } from 'lucide-react';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { Pager } from '../components/common/Pager';
import { TitleCount } from '../components/common/TitleCount';
import { filterCls } from '../components/counsel/counselTableStyle';
import { QUOTE_PAGE_SIZE } from '../components/quote/quoteTableStyle';
import { QuoteCards, QuoteSideList, QuoteTable } from '../components/quote/QuoteList';
import { QuoteForm } from '../components/quote/QuoteForm';
import { useListWorkspace } from '../hooks/useListWorkspace';
import { useZoomPref } from '../hooks/useZoomPref';
import { blankQuoteFilters, filterQuotes, hasQuoteFilters, quoteAuthors, quoteSearchText, sortQuotes } from '../utils/quoteDocModel';

// ============================================================
// GRUBIG ERP (GRP) - 영업 ▾ 견적서 (2026-12-30 고객 상담 관리와 같은 짜임으로 — 대표님 '보기 쉽고 직관적으로')
//  - 목록: 견적일 최신순. 찾기(바이어 · 담당자 · 비고 · 작성자 · Article · 원단명) + 거르기(내수 · 수출 / 작성자 / 기간)
//          견적 하나 = 한 줄, 줄을 누르면 견적서가 열림 (▸는 단가만 펼쳐 보기 — components/quote/QuoteList)
//  - 견적서 = 왼쪽 견적 목록 + 오른쪽 견적서 (PC lg~, 두 칸이 따로 스크롤). 좁으면 견적서만 — [‹ 목록] · 이전/다음 (지금 거른 목록 순서)
//  - 저장 안 한 변경이 있으면 다른 견적 · 목록 · 다른 메뉴로 갈 때 '저장할까요?' (navGuardRef)
//  목록 ↔ 견적서 움직임(열기 · 이전/다음 · 페이지 · 나가기 확인)은 hooks/useListWorkspace (고객 상담과 공용)
//  quotation: hooks/domains/useQuotation 결과 그대로 (열기 · 저장 · 삭제 · 단가 계산)
// ============================================================

export const QuotationWorkspacePage = ({
  quotation, quotes = [], savedFabrics = [], exchangeRates, handleDownloadPDF, handleDownloadQuoteExcel,
  partners = [], savePartner, deletePartner, makeEmptyPartner, navGuardRef,
}) => {
  const { editingQuoteId, quoteDirty, newQuote, openQuote, duplicateQuote, discardQuote, saveQuote, deleteQuote } = quotation;
  const [filters, setFilters] = useState(blankQuoteFilters);
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.quote.zoom', 'normal');

  // ── 목록 ── 저장된 값 그대로 보여 줌 (예전 방식 견적도 보낸 단가 그대로) · raw: PDF · 엑셀에 넘기는 문서
  const items = useMemo(() => (quotes || []).map(raw => {
    const q = { ...raw, items: raw.items || [], customItems: raw.customItems || [] };
    return { id: raw.id, raw, q, text: quoteSearchText(q) };
  }), [quotes]);
  const authors = useMemo(() => quoteAuthors(quotes), [quotes]);
  const shown = useMemo(() => sortQuotes(filterQuotes(items, filters)), [items, filters]);
  const filtered = hasQuoteFilters(filters);

  // ── 목록 ↔ 견적서 ── (고객 상담과 같은 훅)
  const {
    view, busy, formKey, leaveDialog, nav, handleSave, openNew, openEdit, backToList, duplicate, remove,
    page, setPage, pageItems, splitRef, splitHeight, paneRef,
  } = useListWorkspace({
    items, shown, currentId: editingQuoteId, dirty: quoteDirty, dateOf: it => it.q.date, pageSize: QUOTE_PAGE_SIZE, navGuardRef,
    create: newQuote, open: openQuote, duplicate: duplicateQuote, discard: discardQuote, save: saveQuote, remove: deleteQuote,
  });
  const setF = (p) => { setFilters(prev => ({ ...prev, ...p })); setPage(1); };   // 거르기 · 찾기를 바꾸면 1페이지
  const pager = (props) => <Pager page={page} total={shown.length} size={QUOTE_PAGE_SIZE} onPage={setPage} label="견적 목록" {...props} />;
  const sideList = items.length > 0;   // 첫 견적을 만드는 중이면 목록 없이

  // ════════════════════════════════════════════════════════
  // 제목 · 거르기 한 줄 (좁으면 다음 줄로)
  const header = (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-1.5 mr-1 whitespace-nowrap">
        <FileText className="w-5 h-5 text-indigo-600" /> 견적서
        <TitleCount total={items.length} shown={filtered ? shown.length : null} unit="건" />
      </h2>
      <button type="button" onClick={openNew}
        className="h-8 bg-indigo-600 text-white px-3 rounded-md hover:bg-indigo-700 flex items-center gap-1 text-xs font-bold whitespace-nowrap mr-1">
        <FilePlus className="w-3.5 h-3.5" /> 새 견적서
      </button>
      {items.length > 0 && (
        <>
          <select value={filters.market} onChange={e => setF({ market: e.target.value })} className={filterCls(filters.market !== 'all')} aria-label="내수/수출">
            <option value="all">내수 · 수출</option><option value="domestic">내수</option><option value="export">수출</option>
          </select>
          <select value={filters.author} onChange={e => setF({ author: e.target.value })} className={filterCls(filters.author !== 'all')} aria-label="작성자">
            <option value="all">작성자 전체</option>
            {authors.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <span className="flex items-center gap-1">
            <input type="date" value={filters.from} onChange={e => setF({ from: e.target.value })} className={`${filterCls(!!filters.from)} font-mono w-[118px]`} aria-label="견적일 시작" title="견적일 — 이날부터" />
            <span className="text-slate-400 text-xs">~</span>
            <input type="date" value={filters.to} onChange={e => setF({ to: e.target.value })} className={`${filterCls(!!filters.to)} font-mono w-[118px]`} aria-label="견적일 끝" title="견적일 — 이날까지" />
          </span>
          {filtered && (
            <button type="button" onClick={() => setF(blankQuoteFilters())} title="거르기 지우기" className="h-8 px-2 rounded-md text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1 whitespace-nowrap">
              <FilterX className="w-3.5 h-3.5" /> 지우기
            </button>
          )}
          <span className="w-full md:w-auto md:flex-1 md:min-w-[210px] flex items-center justify-end gap-1.5">
            <span className="relative flex-1 md:max-w-[280px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
              <input value={filters.term} onChange={e => setF({ term: e.target.value })} placeholder="바이어 · 담당자 · Article · 비고" aria-label="견적 찾기"
                title="띄어 쓰면 둘 다 들어 있는 견적만 — 예) NIKE GB100"
                className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
            </span>
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="견적 목록" />
          </span>
        </>
      )}
    </div>
  );

  const emptyAll = (
    <div className="bg-white rounded-lg border border-slate-200 py-12 text-center">
      <FileText className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-500 text-sm mb-4">아직 견적서가 없어요. 바이어를 고르고 원단을 넣으면 단가가 바로 계산돼요.</p>
      <button type="button" onClick={openNew}
        className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-5 py-2.5 rounded-lg hover:bg-indigo-700 text-sm font-bold shadow-lg shadow-indigo-200">
        <FilePlus className="w-4 h-4" /> 첫 견적서 만들기
      </button>
    </div>
  );
  const noMatch = <div className="py-10 text-center text-slate-500 text-sm">찾는 견적서가 없어요.</div>;

  const list = (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      {shown.length === 0 ? noMatch : (
        <>
          <div className="hidden md:block [zoom:var(--cs-zoom)]" style={{ '--cs-zoom': zoom }}>
            <QuoteTable items={pageItems} onOpen={openEdit} onDuplicate={duplicate} onDelete={remove} onPdf={(quote, kind) => handleDownloadPDF(quote, kind)} onExcel={(quote, kind) => handleDownloadQuoteExcel(quote, kind)} />
          </div>
          <div className="md:hidden"><QuoteCards items={pageItems} onOpen={openEdit} /></div>
          {pager({ className: 'border-t border-slate-200 py-1.5', onPage: (p) => { setPage(p); window.scrollTo({ top: 0 }); } })}
        </>
      )}
    </div>
  );

  return (
    <>
      <div className="max-w-[1600px] mx-auto w-full print:hidden">
        {view === 'list' ? (
          <>
            {header}
            {items.length === 0 ? emptyAll : list}
          </>
        ) : (
          <>
            {sideList && <div className="hidden lg:block">{header}</div>}
            <div ref={splitRef} style={{ '--cs-h': splitHeight ? `${splitHeight}px` : 'calc(100vh - 140px)', '--cs-zoom': zoom }}
              className={sideList ? 'lg:grid lg:gap-2 lg:items-start lg:[--cs-side:264px] xl:[--cs-side:300px] 2xl:[--cs-side:360px] lg:[grid-template-columns:calc(var(--cs-side)*var(--cs-zoom))_minmax(0,1fr)]' : 'max-w-[1280px] mx-auto w-full'}>
              {sideList && (
                <aside aria-label="견적 목록" className="hidden lg:block h-[var(--cs-h)] bg-white rounded-lg border border-slate-200 overflow-hidden">
                  {shown.length === 0 ? noMatch
                    : <QuoteSideList items={pageItems} currentId={editingQuoteId} page={page} footer={pager({ slots: 5, className: 'border-t border-slate-200 py-1 shrink-0' })} onOpen={openEdit} zoom={zoom} />}
                </aside>
              )}
              <div ref={paneRef} className={sideList ? 'min-w-0 lg:max-h-[var(--cs-h)] lg:overflow-y-auto' : ''}>
                <QuoteForm
                  key={formKey}
                  quotation={quotation} quotes={quotes} isSaved={!!editingQuoteId} dirty={quoteDirty} busy={busy} nav={nav} sideList={sideList}
                  savedFabrics={savedFabrics} exchangeRates={exchangeRates}
                  onSave={handleSave} onClose={backToList} onNew={openNew} onDuplicate={() => duplicate(editingQuoteId)} onDelete={() => remove(editingQuoteId)}
                  onPdf={kind => handleDownloadPDF(null, kind)} onExcel={kind => handleDownloadQuoteExcel(null, kind)}
                  partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner}
                />
              </div>
            </div>
          </>
        )}
      </div>

      <UnsavedChangesDialog {...leaveDialog} message="저장하지 않은 견적서 변경이 있어요. 저장할까요?" />
    </>
  );
};
