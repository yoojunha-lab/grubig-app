import React, { useEffect, useMemo, useState } from 'react';
import { MessagesSquare, FilePlus, Search, Copy, Trash2, Plus, Star, User, FilterX } from 'lucide-react';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { CounselForm } from '../components/counsel/CounselForm';
import { MarketBadge, FavoriteStar, SwatchCell, QuoteCell, FabricSummary } from '../components/counsel/CounselParts';
import { formatMonthDay } from '../utils/helpers';
import {
  normalizeCounsel, counselSearchText, filterCounsels, sortCounsels, nextCounselNo, counselorNames, fabricMapOf,
  blankCounselFilters, hasCounselFilters, swatchStatus, quoteStatus, COUNSEL_ART_SCOPES,
} from '../utils/counselModel';

// ============================================================
// GRUBIG ERP (GRP) - 영업 ▾ 고객 상담 관리 — 대표님 요청 2026-12-13 (docs/counsel.md)
//  EZ-TEX '고객 상담 관리'를 GRP로 (EZ-TEX 상담은 더 안 씀 · 예전 상담은 가져오지 않음 — 기능만)
//  - 목록: 상담일 최신순. 찾기(상담 번호 · 고객사 · 브랜드 · 상담자 · 비고 · Article · 원단명) +
//          거르기(기간 · 내수/수출 · 상담자 · 내 상담 · 즐겨찾기 · 스와치 · 견적 · Article 찾을 곳) — EZ-TEX 조건 그대로
//  - [+ 새 상담] → 작성 화면(CounselForm) — 왼쪽에 좁은 목록 (LAB-DIP와 같은 모양)
//  - 저장 안 한 변경이 있으면 다른 상담 · 목록 · 다른 메뉴로 갈 때 '저장할까요?' (navGuardRef)
// ============================================================

const selCls = 'border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-600 bg-white focus:ring-2 focus:ring-indigo-500 outline-none';
const toggleCls = (on) => `px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition-colors ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`;

export const CounselPage = ({
  counsels = [], savedFabrics = [], yarnLibrary = [], collections = [], quotes = [],
  partners = [], savePartner, deletePartner, makeEmptyPartner,
  navGuardRef, user, showToast = () => {}, onPrintQuote, onDownloadSwatchTags,
  exchangeRates, costSettings, tempDesignSheets = [], onExportEtcQuote,
  counselInput, setCounselInput, editingCounselId, counselDirty, favoriteKey,
  newCounsel, openCounsel, duplicateCounsel, discardCounsel, saveCounsel, deleteCounsel, toggleFavorite,
}) => {
  const [view, setView] = useState('list');      // 'list' | 'form'
  const [filters, setFilters] = useState(blankCounselFilters);
  const [pending, setPending] = useState(null);  // '저장할까요?' 뒤에 할 일
  const [busy, setBusy] = useState(false);
  const me = user?.displayName || user?.email?.split('@')[0] || '';
  const setF = (p) => setFilters(prev => ({ ...prev, ...p }));

  // ── 저장 안 한 변경 확인 (다른 상담 · 새 상담 · 목록 · 다른 메뉴) ──
  const formDirty = view === 'form' && counselDirty;
  const guard = (action) => { if (formDirty) setPending(() => action); else action(); };
  useEffect(() => {
    if (!navGuardRef) return undefined;
    navGuardRef.current = (proceed) => { if (formDirty) setPending(() => proceed); else proceed(); };
    return () => { navGuardRef.current = null; };
  });
  const keepEditing = () => setPending(null);
  const leaveWithoutSave = () => { const act = pending; setPending(null); discardCounsel(); if (act) act(); };
  const saveAndLeave = async () => {
    const saved = await saveCounsel();
    if (!saved) return; // 저장 못 하면 그대로 (입력값 보존)
    const act = pending;
    setPending(null);
    if (act) act();
  };

  // ── 목록 ──
  const fabricMap = useMemo(() => fabricMapOf(savedFabrics), [savedFabrics]);
  const items = useMemo(() => (counsels || []).map(raw => {
    const c = normalizeCounsel(raw);
    return { id: raw.id, c, text: counselSearchText(c, fabricMap) };
  }), [counsels, fabricMap]);
  const counselors = useMemo(() => counselorNames(counsels), [counsels]);
  const shown = useMemo(() => sortCounsels(filterCounsels(items, filters, { me, meKey: favoriteKey, fabricMap })),
    [items, filters, me, favoriteKey, fabricMap]);
  const waitingSwatch = useMemo(() => items.filter(it => swatchStatus(it.c) === 'waiting').length, [items]);
  const waitingQuote = useMemo(() => items.filter(it => quoteStatus(it.c) === 'waiting').length, [items]);
  const filtered = hasCounselFilters(filters);
  const nextNo = nextCounselNo(counsels, counselInput.counselDate);
  const isFav = (c) => (c.favoriteBy || []).includes(favoriteKey);

  // ── 화면 전환 ──
  const openNew = () => guard(() => { newCounsel(); setView('form'); });
  const openEdit = (id) => {
    if (view === 'form' && String(id) === String(editingCounselId)) return;
    guard(() => { if (openCounsel(id)) setView('form'); });
  };
  const backToList = () => guard(() => setView('list'));
  const duplicate = (id) => guard(() => { if (duplicateCounsel(id)) setView('form'); });
  const remove = async (id) => {
    const ok = await deleteCounsel(id);
    if (ok && view === 'form' && String(id) === String(editingCounselId)) setView('list');
  };
  const handleSave = async () => {
    setBusy(true);
    try { await saveCounsel(); } finally { setBusy(false); }
  };

  // ════════════════════════════════════════════════════════
  const header = (
    <div className="mb-4 space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <MessagesSquare className="w-6 h-6 text-indigo-600" /> 고객 상담 관리
          <span className="text-base font-bold text-slate-400">({items.length})</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
            <input value={filters.term} onChange={e => setF({ term: e.target.value })} placeholder="상담 번호 · 고객사 · 브랜드 · 비고 · Article 검색"
              className="border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-sm w-72 focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>
          <button type="button" onClick={openNew}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 flex items-center justify-center gap-1.5 text-sm font-bold shadow-lg shadow-indigo-200">
            <FilePlus className="w-4 h-4" /> 새 상담
          </button>
        </div>
      </div>

      {/* 거르기 — EZ-TEX 조건 그대로 */}
      {view === 'list' && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <span className="text-[11px] font-extrabold text-slate-500">상담일</span>
          <input type="date" value={filters.from} onChange={e => setF({ from: e.target.value })} className={`${selCls} font-mono`} aria-label="상담일 시작" />
          <span className="text-slate-400 text-xs">~</span>
          <input type="date" value={filters.to} onChange={e => setF({ to: e.target.value })} className={`${selCls} font-mono`} aria-label="상담일 끝" />
          <select value={filters.market} onChange={e => setF({ market: e.target.value })} className={selCls} aria-label="내수/수출">
            <option value="all">내수 · 수출</option><option value="domestic">내수</option><option value="export">수출</option>
          </select>
          <select value={filters.counselor} onChange={e => setF({ counselor: e.target.value })} className={selCls} aria-label="상담자">
            <option value="all">상담자 전체</option>
            {counselors.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <button type="button" onClick={() => setF({ mine: !filters.mine })} className={toggleCls(filters.mine)} aria-pressed={filters.mine} title={`상담자가 나(${me || '-'})인 상담만`}><User className="w-3.5 h-3.5" /> 내 상담</button>
          <button type="button" onClick={() => setF({ favorite: !filters.favorite })} className={toggleCls(filters.favorite)} aria-pressed={filters.favorite} title="내가 즐겨찾기한 상담만"><Star className="w-3.5 h-3.5" /> 즐겨찾기</button>
          <select value={filters.swatch} onChange={e => setF({ swatch: e.target.value })} className={selCls} aria-label="스와치">
            <option value="all">스와치 전체</option><option value="has">스와치 있음</option>
            <option value="waiting">스와치 미발송 ({waitingSwatch})</option><option value="sent">스와치 보냄</option>
          </select>
          <select value={filters.quote} onChange={e => setF({ quote: e.target.value })} className={selCls} aria-label="견적">
            <option value="all">견적 전체</option><option value="has">견적 있음</option>
            <option value="waiting">견적 미완료 ({waitingQuote})</option><option value="done">견적 완료</option>
          </select>
          <div className="flex items-center gap-1">
            <input value={filters.article} onChange={e => setF({ article: e.target.value })} placeholder="Article"
              className={`${selCls} w-24 font-mono uppercase`} aria-label="Article로 찾기" />
            <select value={filters.articleIn} onChange={e => setF({ articleIn: e.target.value })} className={selCls} aria-label="Article 찾을 곳">
              {COUNSEL_ART_SCOPES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          {filtered && (
            <button type="button" onClick={() => setFilters(blankCounselFilters())} className="ml-auto px-2 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center gap-1">
              <FilterX className="w-3.5 h-3.5" /> 거르기 지우기
            </button>
          )}
        </div>
      )}
    </div>
  );

  const emptyAll = (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 py-20 text-center">
      <MessagesSquare className="w-12 h-12 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm mb-4">아직 상담이 없어요. 고객사 상담 · 스와치 발송을 여기에 기록해요.</p>
      <button type="button" onClick={openNew}
        className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-5 py-2.5 rounded-lg hover:bg-indigo-700 text-sm font-bold shadow-lg shadow-indigo-200">
        <FilePlus className="w-4 h-4" /> 첫 상담 만들기
      </button>
    </div>
  );

  const fullList = (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {shown.length === 0 ? (
        <div className="py-14 text-center text-slate-400 text-sm">찾는 상담이 없어요.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1180px]">
            <thead>
              <tr className="text-left text-[11px] font-extrabold text-slate-500 bg-slate-50 border-b border-slate-200">
                <th className="py-2.5 px-2 w-9" />
                <th className="py-2.5 px-3">상담 번호</th>
                <th className="py-2.5 px-3">상담일</th>
                <th className="py-2.5 px-3">고객사 · 브랜드</th>
                <th className="py-2.5 px-3">내수/수출</th>
                <th className="py-2.5 px-3">상담자</th>
                <th className="py-2.5 px-3">상담 원단</th>
                <th className="py-2.5 px-3">스와치</th>
                <th className="py-2.5 px-3">견적</th>
                <th className="py-2.5 px-3">비고</th>
                <th className="py-2.5 px-3 text-center">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map(({ id, c }) => (
                <tr key={id} onClick={() => openEdit(id)} className="hover:bg-indigo-50/40 cursor-pointer align-top">
                  <td className="py-2 px-2" onClick={e => e.stopPropagation()}><FavoriteStar on={isFav(c)} onClick={() => toggleFavorite(id)} /></td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono text-xs font-extrabold text-slate-800">{c.counselNo || '-'}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono text-sm text-slate-600">{c.counselDate}</td>
                  <td className="py-2.5 px-3 max-w-[220px]">
                    <div className="text-xs font-bold text-slate-800 uppercase line-clamp-2" title={c.buyerName}>{c.buyerName || <span className="text-slate-400">—</span>}</div>
                    {c.brand && <div className="text-[11px] text-slate-500 truncate" title={c.brand}>{c.brand}</div>}
                  </td>
                  <td className="py-2.5 px-3"><MarketBadge market={c.marketType} /></td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">{c.counselor || '-'}</td>
                  <td className="py-2.5 px-3 max-w-[200px]"><FabricSummary rows={c.fabrics} fabricMap={fabricMap} /></td>
                  <td className="py-2.5 px-3"><SwatchCell c={c} /></td>
                  <td className="py-2.5 px-3"><QuoteCell c={c} /></td>
                  <td className="py-2.5 px-3 max-w-[260px]">
                    {c.note ? <div className="text-[11px] text-slate-600 line-clamp-2 whitespace-pre-line" title={c.note}>{c.note}</div> : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-1">
                      <button type="button" onClick={() => duplicate(id)} title="복제 — 같은 원단으로 다른 고객사 상담" className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Copy className="w-4 h-4" /></button>
                      <button type="button" onClick={() => remove(id)} title="삭제" className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered && shown.length > 0 && <div className="px-3 py-2 border-t border-slate-100 text-[11px] text-slate-500">거른 결과 {shown.length}건 / 전체 {items.length}건</div>}
    </div>
  );

  const compactList = (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full max-h-[calc(100vh-180px)]">
      <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
        <span className="text-xs font-extrabold text-slate-500">상담 ({shown.length})</span>
        <button type="button" onClick={openNew} className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-0.5">
          <Plus className="w-3.5 h-3.5" /> 새 상담
        </button>
      </div>
      <div className="overflow-y-auto flex-1 max-h-64 lg:max-h-none">
        {shown.length === 0 ? (
          <div className="py-10 text-center text-slate-400 text-xs">상담이 없어요.</div>
        ) : shown.map(({ id, c }) => {
          const active = String(editingCounselId) === String(id);
          const sw = swatchStatus(c);
          return (
            <button key={id} type="button" onClick={() => openEdit(id)}
              className={`w-full text-left px-3 py-2.5 border-b border-slate-100 transition-colors ${active ? 'bg-indigo-50 border-l-[3px] border-l-indigo-500' : 'border-l-[3px] border-l-transparent hover:bg-indigo-50/50'}`}>
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="text-xs font-mono font-extrabold text-slate-800">{c.counselNo}</span>
                <span className="text-[10px] font-mono text-slate-400">{formatMonthDay(c.counselDate)}</span>
              </div>
              <div className="text-xs font-bold text-slate-700 truncate uppercase">{c.buyerName || '(고객사 없음)'}{c.brand ? ` · ${c.brand}` : ''}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                <MarketBadge market={c.marketType} />
                {sw === 'waiting' && <span className="font-extrabold text-amber-600">스와치 미발송</span>}
                {sw === 'sent' && <span className="font-bold text-slate-500">스와치 보냄</span>}
                {quoteStatus(c) === 'waiting' && <span className="font-extrabold text-amber-600">견적 미완료</span>}
                {isFav(c) && <Star className="w-3 h-3 text-amber-500" fill="currentColor" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const isSaved = !!editingCounselId;

  return (
    <>
      <div className="max-w-[1600px] mx-auto w-full print:hidden">
        {header}
        {view === 'list' ? (
          items.length === 0 ? emptyAll : fullList
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 items-start">
            <aside className="w-full lg:w-72 shrink-0">{compactList}</aside>
            <div className="flex-1 min-w-0 w-full max-w-6xl">
              <CounselForm
                c={counselInput} setC={setCounselInput} isSaved={isSaved} dirty={counselDirty} busy={busy} nextNo={nextNo}
                fabricMap={fabricMap} savedFabrics={savedFabrics} yarnLibrary={yarnLibrary} collections={collections} quotes={quotes}
                counsels={counsels} counselors={counselors}
                favoriteOn={isFav(counselInput)} onToggleFavorite={() => toggleFavorite(editingCounselId)}
                onSave={handleSave} onClose={backToList} onDuplicate={() => duplicate(editingCounselId)} onDelete={() => remove(editingCounselId)}
                onPrintQuote={onPrintQuote}
                exchangeRates={exchangeRates} costSettings={costSettings} tempDesignSheets={tempDesignSheets} onExportEtcQuote={onExportEtcQuote}
                onDownloadSwatchTags={onDownloadSwatchTags}
                partners={partners} savePartner={savePartner} deletePartner={deletePartner} makeEmptyPartner={makeEmptyPartner}
                showToast={showToast}
              />
            </div>
          </div>
        )}
      </div>

      <UnsavedChangesDialog
        open={!!pending}
        message="저장하지 않은 상담 변경이 있어요. 저장할까요?"
        onSave={saveAndLeave}
        onDiscard={leaveWithoutSave}
        onKeepEditing={keepEditing}
      />
    </>
  );
};
