import React, { useState, useMemo } from 'react';
import { X, Archive, Search, RotateCcw, Link, Award, ArrowRight, Calendar, Target, FileText } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { DEV_DROP_REASONS } from '../../constants/common';
import { productionStateOf, devLeadDays, devItemLeadDays, liveSheetsOfDev, devItemNo, devItemLabel } from '../../utils/devFlowModel';
import { formatMonthDay } from '../../utils/helpers';

// 진입 날짜 → "MM/DD" (공용 helpers.formatMonthDay — 비었으면 '')
const formatDate = (iso) => formatMonthDay(iso);

// 검색어(소문자) 포함 여부 — 비었으면 통과
const textMatches = (q, text) => !q || String(text || '').toLowerCase().includes(q);

// Drop 사유 찾기 — 사유 기능 전에 Drop된 의뢰(값 없음)는 null
const findDropReason = (key) => DEV_DROP_REASONS.find(r => r.key === key) || null;

// 생산 현황 샘플 오더의 지금 상황 (보관함 '샘플 진행' 카드) — utils/devFlowModel.productionStateOf (개발/설계 현황 '샘플 진행' 표와 같이)

// 'inProgress' = 샘플 진행 (생산 현황) — EZ-TEX 를 등록해 생산 현황 샘플 오더로 넘어간 의뢰 (2026-10-10)
//  (설계서를 쓰는 중인 의뢰는 개발/설계 현황 표에 그대로 있음 — 예전 '진행중 (설계서 연결)' 탭)
const TABS = [
  { key: 'rejected',  label: 'Drop된 의뢰',     icon: X,      color: 'text-rose-600 bg-rose-100',     accent: 'rose' },
  { key: 'inProgress', label: '샘플 진행 (생산 현황)', icon: Link,   color: 'text-violet-600 bg-violet-100', accent: 'violet' },
  { key: 'articled',  label: '아이템화 완료',   icon: Award,  color: 'text-emerald-600 bg-emerald-100', accent: 'emerald' }
];

export const DevArchiveModal = ({
  isOpen,
  onClose,
  rejectedDevs = [],
  confirmedLinkedDevs = [],   // 샘플 진행 (생산 현황) 의뢰 — 설계서가 생산 현황 샘플 오더로 넘어간 의뢰
  articledSheets = [],
  designSheets = [],
  devRequests = [],         // 개발 의뢰 전체 — '아이템화 완료' 카드의 바이어 · 의뢰 → 아이템화 걸린 날 (2026-11-24)
  updateDevStatus,
  restoreSheet,             // (sheetId, { alsoSheetIds }) => 설계서 복원 (useDesignSheet.restoreFromDrop — 의뢰도 '개발 확정'으로 같이 되살림 · 같이 Drop된 아이템도)
  handleEditSheet,
  sampleOrderOf,            // (sheetId) => 생산 현황 샘플 오더 (없으면 null) — '샘플 진행' 카드 (order#·생산 상황)
  onOpenProductionOrder,    // (order#) => 생산 현황으로 가서 그 오더 보기
}) => {
  const [activeTab, setActiveTab] = useState('rejected');
  const [searchTerm, setSearchTerm] = useState('');
  // Drop 사유로 걸러 보기 — 'all' | 사유 key | 'none'(사유 기능 전에 Drop된 의뢰)
  const [dropFilter, setDropFilter] = useState('all');

  // 탭별 필터링 (Hook은 early return 이전에 호출되어야 함)
  const q = searchTerm.trim().toLowerCase();
  const searchedRejected = useMemo(() => (rejectedDevs || []).filter(d =>
    textMatches(q, d.buyerName) || textMatches(q, d.devOrderNo) || textMatches(q, d.devItem) || textMatches(q, d.targetSpec?.composition) || textMatches(q, d.dropMemo)
  ), [rejectedDevs, q]);
  const filteredRejected = useMemo(() => searchedRejected.filter(d => {
    if (dropFilter === 'all') return true;
    const reason = findDropReason(d.dropReason);
    if (dropFilter === 'none') return !reason;
    return reason?.key === dropFilter;
  }), [searchedRejected, dropFilter]);
  // 사유별 건수 (검색어 반영)
  const dropCounts = useMemo(() => {
    const counts = { all: searchedRejected.length, none: 0 };
    DEV_DROP_REASONS.forEach(r => { counts[r.key] = 0; });
    searchedRejected.forEach(d => {
      const reason = findDropReason(d.dropReason);
      if (reason) counts[reason.key] += 1; else counts.none += 1;
    });
    return counts;
  }, [searchedRejected]);
  const filteredInProgress = useMemo(() => (confirmedLinkedDevs || []).filter(d =>
    textMatches(q, d.buyerName) || textMatches(q, d.devOrderNo) || textMatches(q, d.devItem)
  ), [confirmedLinkedDevs, q]);
  // 아이템화 카드 — 바이어로도 찾기 (카드에 바이어가 보이므로 — 디버깅 2026-11-24)
  const devById = useMemo(() => new Map((devRequests || []).map(d => [d.id, d])), [devRequests]);
  const filteredArticled = useMemo(() => (articledSheets || []).filter(s =>
    textMatches(q, s.fabricName) || textMatches(q, s.devOrderNo) || textMatches(q, s.articleNo) || textMatches(q, s.eztexOrderNo)
    || textMatches(q, devById.get(s.devRequestId)?.buyerName) || textMatches(q, s.fromTemp?.buyerName)
  ), [articledSheets, q, devById]);

  if (!isOpen) return null;

  const counts = {
    rejected: rejectedDevs.length,
    inProgress: confirmedLinkedDevs.length,
    articled: articledSheets.length
  };
  const total = counts.rejected + counts.inProgress + counts.articled;

  //  의뢰의 아이템(설계서) 전부 (devFlowModel.liveSheetsOfDev — 개발/설계 현황 · 통계와 같은 규칙. 예전엔 linkedDesignSheetId 쪽은 Drop된 설계서도 찾았음)
  //  아이템이 여럿인 의뢰 (2026-12-18 '1 개발넘버로 2아이템') — 생산 현황으로 넘어간 아이템마다 한 줄
  const itemsOf = (devReq) => liveSheetsOfDev(devReq, designSheets);

  // 의뢰와 같이 Drop된 설계서 (의뢰 Drop 사유 창에서 설계서까지 같이 Drop한 경우 — droppedSheetId, 2026-10-10)
  //  아이템이 여럿이면 droppedSheetIds 전부 (2026-12-18)
  //  지금도 Drop 상태이고 이 의뢰를 가리킬 때만 (그사이 지워졌거나 따로 복원된 설계서는 아님)
  const droppedSheetsOf = (devReq) => {
    const ids = Array.isArray(devReq?.droppedSheetIds) && devReq.droppedSheetIds.length
      ? devReq.droppedSheetIds
      : (devReq?.droppedSheetId ? [devReq.droppedSheetId] : []);
    return ids
      .map(id => designSheets.find(x => x.id === id))
      .filter(s => s && s.status === 'dropped' && s.devRequestId === devReq.id);
  };

  // [복원] — 설계서까지 같이 Drop된 의뢰는 설계서를 복원 (의뢰도 '개발 확정'으로 같이, 확인 창은 설계서 훅)
  //  아이템이 여럿이면 같이 Drop된 설계서 전부를 한 번에 (확인 창 한 번 — useDesignSheet.restoreFromDrop alsoSheetIds)
  //  설계서 없이 Drop된 의뢰는 '의뢰 접수'로
  const handleRestore = (devReq) => {
    const [first, ...rest] = droppedSheetsOf(devReq);
    if (first && restoreSheet) {
      restoreSheet(first.id, { alsoSheetIds: rest.map(s => s.id) });
      return;
    }
    if (!window.confirm(`'${devReq.devOrderNo}' 의뢰를 복원할까요?\n('의뢰접수' 단계로 되돌리고, Drop 사유는 지워요)`)) return;
    updateDevStatus?.(devReq.id, 'pending');
  };

  // Drop 사유 걸러 보기 칩 — '사유 없음'(사유 기능 전에 Drop된 의뢰)은 있을 때만, 단 고른 상태면 0건이 돼도 보여 줌
  //  (복원해서 0건이 되면 칩이 사라져 빈 목록만 남던 문제)
  const dropChips = [
    { key: 'all', label: '전체', cls: 'bg-white text-slate-600 border-slate-300' },
    ...DEV_DROP_REASONS.map(r => ({ key: r.key, label: r.label, cls: r.cls })),
    ...(dropCounts.none > 0 || dropFilter === 'none' ? [{ key: 'none', label: '사유 없음', cls: 'bg-white text-slate-400 border-slate-200' }] : []),
  ];

  return (
    // 배경을 눌렀다가 배경에서 뗐을 때만 닫힘 — 검색칸에서 글자를 드래그하다 창 밖에서 떼도 닫히지 않음 (팝업 규약)
    <ModalBackdrop className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm" onClose={onClose}>

      {/* 모달 창 */}
      <div className="relative w-full max-w-4xl bg-slate-50 rounded-xl shadow-2xl flex flex-col max-h-[90vh] border border-slate-200 overflow-hidden" onClick={e => e.stopPropagation()}>

        {/* 헤더 */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-100 text-slate-600 rounded-lg">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">개발의뢰 보관함</h2>
              <p className="text-[11px] text-slate-500 flex items-center gap-2">
                총 <span className="font-bold text-slate-700">{total}</span>건 (Drop {counts.rejected} / 샘플 진행 {counts.inProgress} / 아이템화 {counts.articled})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 탭 */}
        <div className="flex bg-white border-b border-slate-200 px-2 overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); setSearchTerm(''); setDropFilter('all'); }}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? `text-${tab.accent}-700 border-${tab.accent}-500`
                    : 'text-slate-500 border-transparent hover:text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${isActive ? tab.color : 'bg-slate-100 text-slate-500'}`}>
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        {/* 검색창 */}
        <div className="p-3 bg-white border-b border-slate-100 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" placeholder={activeTab === 'rejected' ? '바이어/개발번호/품목/Drop 메모 검색...' : '바이어/개발번호/원단명/아티클 검색...'}
              value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-300 transition-shadow"
            />
          </div>
          {/* Drop 사유로 걸러 보기 (예: 가격 때문에 Drop된 건만) */}
          {activeTab === 'rejected' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 mr-0.5">Drop 사유</span>
              {dropChips.map(c => {
                const on = dropFilter === c.key;
                return (
                  <button key={c.key} type="button" onClick={() => setDropFilter(c.key)} aria-pressed={on}
                    className={`text-[10px] font-extrabold px-2 py-1 rounded-full border transition-all ${c.cls} ${on ? 'ring-2 ring-offset-1 ring-slate-400' : 'opacity-70 hover:opacity-100'}`}>
                    {c.label} {dropCounts[c.key] ?? 0}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 컨텐츠 */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-50">

          {/* TAB 1: Drop된 의뢰 */}
          {activeTab === 'rejected' && (
            filteredRejected.length === 0 ? (
              <EmptyMessage icon={X} text={dropFilter === 'all' ? 'Drop된 의뢰가 없습니다.' : '이 사유로 Drop된 의뢰가 없습니다.'} />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredRejected.map(d => {
                  const reason = findDropReason(d.dropReason);
                  const targetPrice = String(d.targetSpec?.targetPrice || '').trim();
                  const droppedSheets = droppedSheetsOf(d);
                  const droppedSheet = droppedSheets[0] || null;
                  return (
                    <div key={d.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm">
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-rose-50 text-rose-700 border-rose-200">Drop</span>
                          {reason
                            ? <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${reason.cls}`} title={reason.desc}>{reason.label}</span>
                            : <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-white text-slate-400 border-slate-200">사유 없음</span>}
                        </div>
                        <span className="text-xs font-mono font-extrabold text-violet-600">{d.devOrderNo}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-800">{d.buyerName}</p>
                      <div className="flex gap-1.5 text-[10px] text-slate-500 mt-1 flex-wrap">
                        {d.devItem && <span className="bg-slate-100 px-1 py-0.5 rounded">{d.devItem}</span>}
                        {d.targetSpec?.composition && <span>{d.targetSpec.composition.substring(0,30)}</span>}
                      </div>
                      {/* 바이어 타겟 단가 (원가 견적 · 견적가 배지는 2026-11-29 원가 견적을 없애면서 뺌) */}
                      {targetPrice && (
                        <div className="flex gap-1.5 text-[10px] mt-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                            <Target className="w-2.5 h-2.5" /> 타겟 {targetPrice}
                          </span>
                        </div>
                      )}
                      {d.dropMemo && (
                        <p className="text-[10px] text-slate-600 bg-slate-50 border border-slate-100 rounded px-1.5 py-1 mt-1.5 break-words">📝 {d.dropMemo}</p>
                      )}
                      {droppedSheet && (
                        <p className="flex items-center gap-1 text-[10px] font-bold text-indigo-700 mt-1.5 min-w-0" title="이 의뢰와 같이 Drop된 설계서 — [복원]하면 같이 돌아와요">
                          <FileText className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {droppedSheets.length > 1 ? `설계서 ${droppedSheets.length}개도 같이 Drop · ` : '설계서도 같이 Drop · '}
                            {droppedSheets.map(s => s.fabricName || '원단명 미입력').join(', ')}
                          </span>
                        </p>
                      )}
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                        <span className="flex items-center gap-1 text-[9px] text-slate-400">
                          <Calendar className="w-2.5 h-2.5" />
                          Drop: {formatDate(d.statusEnteredAt?.rejected || d.updatedAt) || '-'}
                          {d.droppedBy && <span> · {String(d.droppedBy).split('@')[0]}</span>}
                        </span>
                        <button onClick={() => handleRestore(d)}
                          title={droppedSheet
                            ? "의뢰·설계서(·생산 현황 샘플 오더)를 같이 되살려요 — 의뢰는 '개발 확정'으로"
                            : "의뢰를 '의뢰 접수'로 되살려요 (Drop 사유는 지워져요)"}
                          className="flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 text-[10px] font-bold rounded border border-blue-200">
                          <RotateCcw className="w-3 h-3" /> 복원
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 2: 진행중 (설계서 연결) */}
          {activeTab === 'inProgress' && (
            filteredInProgress.length === 0 ? (
              <EmptyMessage icon={Link} text="생산 현황에서 샘플 진행 중인 의뢰가 없습니다." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredInProgress.map(d => {
                  const items = itemsOf(d);
                  // 생산 현황으로 넘어간 아이템 (아이템이 하나면 예전처럼 그 설계서 하나)
                  const prodItems = items.filter(s => s.stage !== 'articled' && sampleOrderOf?.(s.id));
                  const shown = prodItems.length ? prodItems : items.slice(0, 1);
                  const sheet = shown[0] || null;
                  return (
                    <div key={d.id}
                      onClick={() => shown.length === 1 && sheet && handleEditSheet?.(sheet)}
                      className={`bg-white rounded-xl border border-slate-200 p-3 shadow-sm transition-all ${shown.length === 1 ? 'hover:border-violet-300 cursor-pointer' : ''}`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-violet-50 text-violet-700 border-violet-200">샘플 진행 (생산 현황)</span>
                        <span className="text-xs font-mono font-extrabold text-violet-600">{d.devOrderNo}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-800">{d.buyerName}</p>
                      {shown.map(s => {
                        const stageLabel = {
                          draft: '설계서 작성', sampling: '샘플 진행', articled: '아이템화'
                        }[s.stage] || '-';
                        const order = sampleOrderOf ? sampleOrderOf(s.id) : null;
                        const orderNo = order?.orderNumber || '';
                        const prodState = productionStateOf(order, s);
                        const item = devItemNo(s, items);
                        return (
                          <div key={s.id}
                            onClick={e => { if (shown.length > 1) { e.stopPropagation(); handleEditSheet?.(s); } }}
                            className={shown.length > 1 ? 'mt-1.5 pt-1.5 border-t border-dashed border-slate-200 rounded hover:bg-violet-50/40 cursor-pointer' : ''}
                            title={shown.length > 1 ? '눌러서 이 아이템의 설계서 열기' : undefined}>
                            {(s.fabricName || item) && (
                              <p className="text-[11px] text-slate-600 font-semibold mt-0.5 flex items-center gap-1.5 flex-wrap">
                                {item && <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded border bg-teal-50 text-teal-700 border-teal-200">{devItemLabel(item)}</span>}
                                {s.fabricName}
                              </p>
                            )}
                            <div className="flex gap-1.5 text-[10px] mt-1.5 flex-wrap items-center">
                              <span className="bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded font-bold">{stageLabel}</span>
                              {s.eztexOrderNo && <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{s.eztexOrderNo}</span>}
                              {prodState && (
                                <span className={`px-1.5 py-0.5 rounded border font-bold ${prodState.cls}`} title="생산 현황 샘플 오더의 지금 상황">
                                  생산: {prodState.label}
                                </span>
                              )}
                              {orderNo && onOpenProductionOrder && (
                                <button
                                  type="button"
                                  onClick={e => { e.stopPropagation(); onClose?.(); onOpenProductionOrder(orderNo); }}
                                  className="ml-auto px-1.5 py-0.5 rounded border border-purple-200 bg-purple-50 text-purple-700 font-bold hover:bg-purple-100"
                                  title={`생산 현황에서 샘플 오더 ${orderNo} 보기`}
                                >
                                  생산 현황 →
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                        <span className="flex items-center gap-1 text-[9px] text-slate-400">
                          <Calendar className="w-2.5 h-2.5" />
                          현재단계 진입: {formatDate(sheet?.stageEnteredAt?.[sheet?.stage] || sheet?.updatedAt) || '-'}
                        </span>
                        {shown.length === 1 && (
                          <span className="flex items-center gap-0.5 text-[10px] text-violet-600 font-bold">
                            설계서 열기 <ArrowRight className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 3: 아이템화 완료 */}
          {activeTab === 'articled' && (
            filteredArticled.length === 0 ? (
              <EmptyMessage icon={Award} text="아이템화 완료 항목이 없습니다." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredArticled.map(s => {
                  const dev = s.devRequestId ? devById.get(s.devRequestId) || null : null;
                  // 아이템이 여럿인 의뢰는 아이템마다 그 아이템이 아이템화된 날까지 (2026-12-18 — 의뢰 통계는 첫 아이템까지)
                  const items = dev ? itemsOf(dev) : [];
                  const item = devItemNo(s, items);
                  const lead = dev ? (item ? devItemLeadDays(dev, s) : devLeadDays(dev, s)) : null;
                  return (
                  <div key={s.id}
                    onClick={() => handleEditSheet?.(s)}
                    className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm hover:border-emerald-300 cursor-pointer transition-all">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">아이템화</span>
                      <span className="flex items-center gap-1.5">
                        {item && <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded border bg-teal-50 text-teal-700 border-teal-200">{devItemLabel(item)}</span>}
                        <span className="text-xs font-mono font-extrabold text-violet-600">{s.devOrderNo || '자체'}</span>
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-slate-800 uppercase">{s.fabricName || '원단명 미입력'}</p>
                    {dev?.buyerName && <p className="text-[11px] font-bold text-slate-600">{dev.buyerName}</p>}
                    <div className="flex gap-1.5 text-[10px] mt-1.5 flex-wrap">
                      {s.articleNo && <span className="font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">{s.articleNo}</span>}
                      {s.eztexOrderNo && <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{s.eztexOrderNo}</span>}
                      {lead != null && <span className="bg-slate-50 text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded font-bold" title="의뢰 일자부터 아이템화까지">의뢰 → 아이템화 {lead}일</span>}
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                      <span className="flex items-center gap-1 text-[9px] text-slate-400">
                        <Calendar className="w-2.5 h-2.5" />
                        아이템화: {formatDate(s.stageEnteredAt?.articled || s.updatedAt) || '-'}
                      </span>
                      <span className="flex items-center gap-0.5 text-[10px] text-emerald-600 font-bold">
                        설계서 열기 <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>
    </ModalBackdrop>
  );
};

const EmptyMessage = ({ icon: Icon, text }) => (
  <div className="text-center py-12">
    <Icon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
    <p className="text-sm font-bold text-slate-500">{text}</p>
  </div>
);
