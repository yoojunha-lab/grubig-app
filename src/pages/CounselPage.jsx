import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessagesSquare, FilePlus, Search, FilterX, Settings2 } from 'lucide-react';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { useFitToViewport } from '../hooks/useFitToViewport';
import { CounselForm } from '../components/counsel/CounselForm';
import { Pager } from '../components/common/Pager';
import { COUNSEL_PAGE_SIZE } from '../components/counsel/counselTableStyle';
import { clampPage, pageOfIndex, pageSlice } from '../utils/paging';
import { CounselKindSettingsModal } from '../components/counsel/CounselKindSettingsModal';
import { CounselTable, CounselCards, CounselSideList } from '../components/counsel/CounselList';
import {
  normalizeCounsel, counselSearchText, filterCounsels, sortCounsels, nextCounselNo, counselorNames, fabricMapOf,
  blankCounselFilters, hasCounselFilters, swatchStatus, quoteStatus, counselWhoValue, counselWhoPatch, COUNSEL_ART_SCOPES, counselKindOptions,
} from '../utils/counselModel';

// ============================================================
// GRUBIG ERP (GRP) - 영업 ▾ 고객 상담 관리 — 대표님 요청 2026-12-13 (docs/counsel.md)
//  EZ-TEX '고객 상담 관리'를 GRP로 (EZ-TEX 상담은 더 안 씀 · 예전 상담은 가져오지 않음 — 기능만)
//  - 목록: 상담일 최신순. 찾기(상담 번호 · 고객사 · 담당자 · 브랜드 · 상담자 · 비고 · Article · 원단명) +
//          거르기(전체 상담 ▾ = 내 상담 · 즐겨찾기 · 상담자 / 구분 / 내수 · 수출 / 스와치 / 견적 / 기간 / Article 찾을 곳) — EZ-TEX 조건 그대로
//  - 2026-12-29 컴팩트 (대표님 '간단하고 컴팩트하게 한눈에'): 제목 · 거르기 한 줄 · 상담 하나 = 한 줄 (▸ 펼치기 — CounselList) ·
//    상세 = 왼쪽 상담 목록 + 오른쪽 상세 (대표님 '옆에 목록도 띄워줘' — EZ-TEX 모양, PC lg~). 위 거르기 줄도 그대로 · 두 칸이 따로 스크롤
//    화면이 좁으면(휴대폰 · 태블릿) 상세만 — [‹ 목록] · 이전/다음 (지금 거른 목록 순서)
//  - 저장 안 한 변경이 있으면 다른 상담 · 목록 · 다른 메뉴로 갈 때 '저장할까요?' (navGuardRef)
// ============================================================

// 거르기 칸 — 거른 칸은 남색 (무엇으로 걸렀는지 한눈에)
const fCls = (on) => `h-8 border rounded-md px-1.5 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none ${on ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-600'}`;

export const CounselPage = ({
  counsels = [], counselKinds, onSaveKinds, savedFabrics = [], yarnLibrary = [], collections = [], quotes = [],
  partners = [], savePartner, deletePartner, makeEmptyPartner,
  navGuardRef, user, showToast = () => {}, onPrintQuote, onDownloadSwatchTags,
  exchangeRates, costSettings, tempDesignSheets = [], onExportEtcQuote,
  counselInput, setCounselInput, editingCounselId, counselDirty, favoriteKey,
  newCounsel, openCounsel, duplicateCounsel, discardCounsel, saveCounsel, deleteCounsel, toggleFavorite, loadAttachment, attachTotal,
}) => {
  const [view, setView] = useState('list');      // 'list' | 'form'
  const [filters, setFilters] = useState(blankCounselFilters);
  const [page, setPage] = useState(1);           // 목록 페이지 (30개씩 — 거르기 · 찾기를 바꾸면 1페이지)
  const [followed, setFollowed] = useState('');  // 왼쪽 목록이 이미 따라간 상담 (아래 '페이지' 참고)
  const [pending, setPending] = useState(null);  // '저장할까요?' 뒤에 할 일
  const pendingRef = useRef(null);               // 지금 기다리는 '할 일' — 저장이 끝났을 때 아직 그대로인지 ([계속 편집]을 눌렀으면 안 나감)
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [kindSettings, setKindSettings] = useState(false);   // [구분 설정] 창
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.counsel.zoom', 'normal');
  const me = user?.displayName || user?.email?.split('@')[0] || '';
  const setF = (p) => { setFilters(prev => ({ ...prev, ...p })); setPage(1); };

  const handleSave = async () => {
    setBusy(true);
    try { return await saveCounsel(); } finally { setBusy(false); }
  };

  // ── 저장 안 한 변경 확인 (다른 상담 · 새 상담 · 목록 · 다른 메뉴) ──
  const formDirty = view === 'form' && counselDirty;
  const ask = (action) => { pendingRef.current = action; setPending(() => action); };
  const guard = (action) => { if (formDirty) ask(action); else action(); };
  useEffect(() => {
    if (!navGuardRef) return undefined;
    navGuardRef.current = guard;
    return () => { navGuardRef.current = null; };
  });
  const keepEditing = () => ask(null);
  const leaveWithoutSave = () => { const act = pending; ask(null); discardCounsel(); if (act) act(); };
  const saveAndLeave = async () => {
    const act = pending;
    const saved = await handleSave();
    if (!saved || pendingRef.current !== act) return; // 저장 못 했거나 기다리는 동안 [계속 편집] · [저장 안 함]을 눌렀으면 그대로
    ask(null);
    if (act) act();
  };

  // ── 목록 ──
  const fabricMap = useMemo(() => fabricMapOf(savedFabrics), [savedFabrics]);
  const items = useMemo(() => (counsels || []).map(raw => {
    const c = normalizeCounsel(raw);
    return { id: raw.id, c, text: counselSearchText(c, fabricMap, counselKinds) };
  }), [counsels, fabricMap, counselKinds]);
  const kindCounts = useMemo(() => items.reduce((m, it) => m.set(it.c.kind, (m.get(it.c.kind) || 0) + 1), new Map()), [items]);
  const counselors = useMemo(() => counselorNames(counsels), [counsels]);
  const shown = useMemo(() => sortCounsels(filterCounsels(items, filters, { me, meKey: favoriteKey, fabricMap })),
    [items, filters, me, favoriteKey, fabricMap]);
  const waitingSwatch = useMemo(() => items.filter(it => swatchStatus(it.c) === 'waiting').length, [items]);
  const waitingQuote = useMemo(() => items.filter(it => quoteStatus(it.c) === 'waiting').length, [items]);
  const filtered = hasCounselFilters(filters);
  const nextNo = nextCounselNo(counsels, counselInput.counselDate);
  const isFav = (c) => (c.favoriteBy || []).includes(favoriteKey);

  // ── 화면 전환 ──
  //  formKey: 다른 상담으로 넘어가면 작성 화면을 새로 띄움 (붙여넣기 결과 · 펼친 견적 줄 같은 화면 안 상태가 앞 상담 것으로 남지 않게)
  const showForm = () => { setFormKey(k => k + 1); setView('form'); };
  const openNew = () => guard(() => { newCounsel(); showForm(); });
  const openEdit = (id) => {
    if (view === 'form' && String(id) === String(editingCounselId)) return;
    guard(() => { if (openCounsel(id)) showForm(); });
  };
  const backToList = () => guard(() => setView('list'));
  const duplicate = (id) => guard(() => { if (duplicateCounsel(id)) showForm(); });
  const remove = async (id) => {
    if (await deleteCounsel(id)) setView('list');
  };
  // 이전 · 다음 — 지금 목록(거른 것) 순서. 새 상담이거나 거른 목록에 없으면 안 보임
  const at = editingCounselId ? shown.findIndex(it => String(it.id) === String(editingCounselId)) : -1;
  const nav = at < 0 ? null : {
    at: at + 1, total: shown.length,
    onPrev: at > 0 ? () => openEdit(shown[at - 1].id) : null,
    onNext: at < shown.length - 1 ? () => openEdit(shown[at + 1].id) : null,
  };

  // ── 페이지 (30개씩) ── 거르기 · 찾기 · 이전/다음은 전체에서, 보이는 것만 나눔
  //  다른 상담을 열거나(이전 · 다음 포함) 새로 저장하거나 상담일을 바꿔 자리가 옮겨지면 그 상담이 있는 페이지로. 손으로 넘긴 페이지는 그대로 둠
  const opened = view === 'form' && editingCounselId ? items.find(it => String(it.id) === String(editingCounselId)) : null;
  const followKey = opened ? `${opened.id}@${opened.c.counselDate}` : '';
  if (followKey !== followed) {
    setFollowed(followKey);
    if (at >= 0 && followKey) setPage(pageOfIndex(at, COUNSEL_PAGE_SIZE));
  }
  const pageNow = clampPage(page, shown.length, COUNSEL_PAGE_SIZE);
  const pageItems = pageSlice(shown, pageNow, COUNSEL_PAGE_SIZE);
  const pager = (props) => <Pager page={pageNow} total={shown.length} size={COUNSEL_PAGE_SIZE} onPage={setPage} label="상담 목록" {...props} />;

  // 상세 왼쪽 목록 — 두 칸 높이를 화면에 남은 높이로 (페이지는 안 움직이고 칸마다 스크롤)
  const splitRef = useRef(null);
  const splitHeight = useFitToViewport(splitRef, { active: view === 'form', gap: 32 });   // 32 = 본문 아래 여백
  const paneRef = useRef(null);
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; }, [editingCounselId, view]);  // 다른 상담을 열면 위에서부터
  const sideList = items.length > 0;   // 첫 상담을 만드는 중이면 목록 없이

  // ════════════════════════════════════════════════════════
  // 제목 · 거르기 한 줄 (좁으면 다음 줄로)
  // ⚙ — 구분 거르기 칸 바로 옆 (글자 버튼으로 두면 거르기 한 줄이 두 줄로 밀림)
  const kindSettingsButton = (
    <button type="button" onClick={() => setKindSettings(true)} aria-label="구분 설정" title="구분 설정 — 상담 구분(상담 · 기타견적 · 스와치요청 …)을 더하고 빼요 (회사 공통)"
      className="h-8 w-8 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-indigo-700 hover:bg-slate-50 flex items-center justify-center shrink-0">
      <Settings2 className="w-3.5 h-3.5" />
    </button>
  );
  const header = (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-1.5 mr-1 whitespace-nowrap">
        <MessagesSquare className="w-5 h-5 text-indigo-600" /> 고객 상담 관리
        <span className="text-xs font-mono font-bold text-slate-500">{filtered ? `${shown.length}/${items.length}` : items.length}</span>
      </h2>
      <button type="button" onClick={openNew}
        className="h-8 bg-indigo-600 text-white px-3 rounded-md hover:bg-indigo-700 flex items-center gap-1 text-xs font-bold whitespace-nowrap mr-1">
        <FilePlus className="w-3.5 h-3.5" /> 새 상담
      </button>
      {items.length === 0 && <span className="flex items-center gap-1 text-xs font-bold text-slate-600">{kindSettingsButton} 구분 설정</span>}
      {items.length > 0 && (
        <>
          <select value={counselWhoValue(filters)} onChange={e => setF(counselWhoPatch(e.target.value))} className={fCls(counselWhoValue(filters) !== 'all')} aria-label="누구 상담" title={`내 상담 = 상담자가 나(${me || '-'})인 상담 · 즐겨찾기는 나만`}>
            <option value="all">전체 상담</option>
            <option value="mine">내 상담</option>
            <option value="favorite">★ 즐겨찾기</option>
            {counselors.length > 0 && <optgroup label="상담자">{counselors.map(n => <option key={n} value={`by:${n}`}>{n}</option>)}</optgroup>}
          </select>
          <span className="flex items-center gap-0.5">
            <select value={filters.kind} onChange={e => setF({ kind: e.target.value })} className={fCls(filters.kind !== 'all')} aria-label="구분">
              <option value="all">구분 전체</option>
              {counselKindOptions(counselKinds, [...kindCounts.keys(), filters.kind]).map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
            {kindSettingsButton}
          </span>
          <select value={filters.market} onChange={e => setF({ market: e.target.value })} className={fCls(filters.market !== 'all')} aria-label="내수/수출">
            <option value="all">내수 · 수출</option><option value="domestic">내수</option><option value="export">수출</option>
          </select>
          <select value={filters.swatch} onChange={e => setF({ swatch: e.target.value })} className={fCls(filters.swatch !== 'all')} aria-label="스와치">
            <option value="all">스와치 전체</option><option value="has">스와치 있음</option>
            <option value="waiting">스와치 미발송 ({waitingSwatch})</option><option value="sent">스와치 보냄</option>
          </select>
          <select value={filters.quote} onChange={e => setF({ quote: e.target.value })} className={fCls(filters.quote !== 'all')} aria-label="견적">
            <option value="all">견적 전체</option><option value="has">견적 있음</option>
            <option value="waiting">견적 미완료 ({waitingQuote})</option><option value="done">견적 완료</option>
          </select>
          <span className="flex items-center gap-1">
            <input type="date" value={filters.from} onChange={e => setF({ from: e.target.value })} className={`${fCls(!!filters.from)} font-mono w-[118px]`} aria-label="상담일 시작" title="상담일 — 이날부터" />
            <span className="text-slate-400 text-xs">~</span>
            <input type="date" value={filters.to} onChange={e => setF({ to: e.target.value })} className={`${fCls(!!filters.to)} font-mono w-[118px]`} aria-label="상담일 끝" title="상담일 — 이날까지" />
          </span>
          <span className="flex items-center gap-1">
            <input value={filters.article} onChange={e => setF({ article: e.target.value })} placeholder="Article"
              className={`${fCls(!!filters.article)} w-[84px] font-mono uppercase placeholder:normal-case placeholder-slate-400`} aria-label="Article로 찾기" />
            {filters.article && (
              <select value={filters.articleIn} onChange={e => setF({ articleIn: e.target.value })} className={fCls(filters.articleIn !== 'any')} aria-label="Article 찾을 곳">
                {COUNSEL_ART_SCOPES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            )}
          </span>
          {filtered && (
            <button type="button" onClick={() => setF(blankCounselFilters())} title="거르기 지우기" className="h-8 px-2 rounded-md text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1 whitespace-nowrap">
              <FilterX className="w-3.5 h-3.5" /> 지우기
            </button>
          )}
          {/* 찾기 · 글자 크기 — 자리가 모자라면 둘이 같이 다음 줄로 (휴대폰은 찾기가 한 줄 전체) */}
          <span className="w-full md:w-auto md:flex-1 md:min-w-[210px] flex items-center justify-end gap-1.5">
            <span className="relative flex-1 md:max-w-[280px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-[9px]" />
              <input value={filters.term} onChange={e => setF({ term: e.target.value })} placeholder="번호 · 고객사 · 담당자 · 비고 · Article" aria-label="상담 찾기"
                className="w-full h-8 border border-slate-200 rounded-md pl-7 pr-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400" />
            </span>
            <ZoomToggle value={zoomKey} onChange={setZoomKey} where="고객 상담 목록" />
          </span>
        </>
      )}
    </div>
  );

  const emptyAll = (
    <div className="bg-white rounded-lg border border-slate-200 py-12 text-center">
      <MessagesSquare className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm mb-4">아직 상담이 없어요. 고객사 상담 · 스와치 발송을 여기에 기록해요.</p>
      <button type="button" onClick={openNew}
        className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-5 py-2.5 rounded-lg hover:bg-indigo-700 text-sm font-bold shadow-lg shadow-indigo-200">
        <FilePlus className="w-4 h-4" /> 첫 상담 만들기
      </button>
    </div>
  );

  const list = (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      {shown.length === 0 ? (
        <div className="py-10 text-center text-slate-400 text-sm">찾는 상담이 없어요.</div>
      ) : (
        <>
          <div className="hidden md:block [zoom:var(--cs-zoom)]" style={{ '--cs-zoom': zoom }}>
            <CounselTable items={pageItems} kinds={counselKinds} fabricMap={fabricMap} isFav={isFav} onToggleFavorite={toggleFavorite} onOpen={openEdit} onDuplicate={duplicate} onDelete={remove} />
          </div>
          <div className="md:hidden"><CounselCards items={pageItems} kinds={counselKinds} isFav={isFav} onOpen={openEdit} /></div>
          {pager({ className: 'border-t border-slate-200 py-1.5', onPage: (p) => { setPage(p); window.scrollTo({ top: 0 }); } })}
        </>
      )}
    </div>
  );

  const isSaved = !!editingCounselId;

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
              className={sideList ? 'lg:grid lg:gap-2 lg:items-start lg:[--cs-side:264px] xl:[--cs-side:340px] 2xl:[--cs-side:400px] lg:[grid-template-columns:calc(var(--cs-side)*var(--cs-zoom))_minmax(0,1fr)]' : 'max-w-[1280px] mx-auto w-full'}>
              {sideList && (
                <aside aria-label="상담 목록" className="hidden lg:block h-[var(--cs-h)] bg-white rounded-lg border border-slate-200 overflow-hidden">
                  {shown.length === 0
                    ? <div className="py-10 text-center text-slate-400 text-sm">찾는 상담이 없어요.</div>
                    : <CounselSideList items={pageItems} currentId={editingCounselId} page={pageNow} footer={pager({ slots: 5, className: 'border-t border-slate-200 py-1 shrink-0' })} fabricMap={fabricMap} isFav={isFav} onToggleFavorite={toggleFavorite} onOpen={openEdit} zoom={zoom} />}
                </aside>
              )}
              <div ref={paneRef} className={sideList ? 'min-w-0 lg:max-h-[var(--cs-h)] lg:overflow-y-auto' : ''}>
                <CounselForm
                  key={formKey}
                  c={counselInput} setC={setCounselInput} kinds={counselKinds} isSaved={isSaved} dirty={counselDirty} busy={busy} nextNo={nextNo} nav={nav} sideList={sideList}
                  fabricMap={fabricMap} savedFabrics={savedFabrics} yarnLibrary={yarnLibrary} collections={collections} quotes={quotes}
                  counsels={counsels} counselors={counselors}
                  favoriteOn={isFav(counselInput)} onToggleFavorite={() => toggleFavorite(editingCounselId)}
                  onSave={handleSave} onClose={backToList} onNew={openNew} onDuplicate={() => duplicate(editingCounselId)} onDelete={() => remove(editingCounselId)}
                  onPrintQuote={onPrintQuote}
                  exchangeRates={exchangeRates} costSettings={costSettings} tempDesignSheets={tempDesignSheets} onExportEtcQuote={onExportEtcQuote}
                  onDownloadSwatchTags={onDownloadSwatchTags} loadAttachment={loadAttachment} attachTotal={attachTotal}
                  partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner}
                  showToast={showToast}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {kindSettings && <CounselKindSettingsModal kinds={counselKinds} counts={kindCounts} onSave={onSaveKinds} onClose={() => setKindSettings(false)} />}

      <UnsavedChangesDialog
        open={!!pending}
        busy={busy}
        message="저장하지 않은 상담 변경이 있어요. 저장할까요?"
        onSave={saveAndLeave}
        onDiscard={leaveWithoutSave}
        onKeepEditing={keepEditing}
      />
    </>
  );
};
