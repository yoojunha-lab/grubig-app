import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Plus, Printer, Trash2, Microscope, FolderOpen } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { useSheetPrint, printSafeName } from '../../hooks/useSheetPrint';
import {
  sortAnalyses, filterAnalyses, analysesOfDev, analysisHeadline, yarnSummary, sourceLabel, normalizeAnalysis, printablePlans,
} from '../../utils/swatchAnalysisModel';
import { AnalysisEditorModal } from './AnalysisEditorModal';
import { AnalysisPrintSheet } from './AnalysisPrintSheet';
import { AnalysisDevChip, AnalysisPrintMenu } from './AnalysisParts';

// ============================================================
// 분석표 보관함 + 작성 창 묶음 — 개발/설계 현황 (머리 [분석표] · 의뢰 줄 [분석표]) · 설계서 옆 칸 [크게 열기] 공용 (2026-12-20)
//  늘 body 포털 (설계서 창 안에서 열어도 위치가 안 틀어지게)
//  state: { list: true, dev } → 목록 (dev 가 있으면 그 의뢰 것만 먼저) / { list: false, dev, analysis } → 작성 창만 바로
//  onSaved(saved, wasNew) — 새로 저장했을 때 화면이 할 일 (개발/설계 현황 '← 의뢰 접수에서' 표시 등)
//  보관함에서 지울 때는 확인 창 (지우면 되돌릴 수 없음)
// ============================================================

export const AnalysisHub = ({ state, bag, onClose, onSaved }) => {
  const [editing, setEditing] = useState(state && !state.list ? { analysis: state.analysis || null, dev: state.dev || null } : null);
  if (!state) return null;
  const closeEditor = () => { setEditing(null); if (!state.list) onClose(); };
  // body 포털 — 설계서 창(흐린 배경 · 스크롤 상자) 안에서 열어도 화면 가운데 뜨게
  return createPortal(
    <>
      {state.list && (
        <AnalysisListModal bag={bag} dev={state.dev || null} onClose={onClose}
          onOpen={(analysis) => setEditing({ analysis, dev: null })}
          onNew={(dev) => setEditing({ analysis: null, dev })} />
      )}
      {editing && (
        <AnalysisEditorModal key={editing.analysis?.id || `new_${editing.dev?.id || 'none'}`}
          initial={editing.analysis} dev={editing.dev} bag={bag} onClose={closeEditor}
          onSaved={(saved, wasNew) => onSaved?.(saved, wasNew)} />
      )}
    </>,
    document.body,
  );
};

const AnalysisListModal = ({ bag, dev, onClose, onOpen, onNew }) => {
  const { analyses = [], devRequests = [], yarnLibrary = [], deleteAnalysis } = bag || {};
  const [term, setTerm] = useState('');
  const [onlyDev, setOnlyDev] = useState(!!dev);
  const [printMenu, setPrintMenu] = useState(null); // { id, anchor } — 메뉴는 누른 버튼 자리에 (목록 스크롤 상자에 안 잘리게)
  const { printJob, startPrint } = useSheetPrint();

  const list = useMemo(() => {
    const base = onlyDev && dev ? analysesOfDev(analyses, dev.id) : sortAnalyses(analyses);
    return filterAnalyses(base, term);
  }, [analyses, dev, onlyDev, term]);

  const doPrint = (a, { withPlans }) => startPrint('analysis', { analysis: a, withPlans }, printSafeName(`GRUBIG 분석표 ${a.analysisNo || ''} ${a.devOrderNo || a.artNo || ''}`));
  const doDelete = async (a) => {
    if (!window.confirm(`분석표 ${a.analysisNo}을(를) 지울까요?\n지우면 되돌릴 수 없어요 (설계안도 같이 없어져요).`)) return;
    await deleteAnalysis?.(a.id);
  };

  return (
    <ModalBackdrop className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 md:p-6" onClose={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-4 md:px-5 py-3 border-b border-slate-200 flex flex-wrap items-center gap-2">
          <Microscope className="w-5 h-5 text-sky-600" />
          <h2 className="text-lg font-black text-slate-800">분석표</h2>
          <span className="text-xs font-semibold text-slate-500">바이어 · 참고 스와치를 풀어 본 기록 — 설계할 때 설계서 옆에 띄워 볼 수 있어요</span>
          <button type="button" onClick={onClose} className="ml-auto p-1.5 hover:bg-slate-100 rounded-lg" aria-label="닫기"><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="px-4 md:px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
            <input value={term} onChange={e => setTerm(e.target.value)} placeholder="번호 · 의뢰 · 바이어 · Art No. · 사종 · 번수 · 혼용률"
              className="w-full h-8 pl-8 pr-2 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 ring-sky-300 placeholder-slate-400" />
          </div>
          {dev && (
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-[11px] font-bold">
              <button type="button" onClick={() => setOnlyDev(true)} className={`px-2.5 h-7 rounded-md ${onlyDev ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500'}`}>
                <span className="font-mono">{dev.devOrderNo}</span> 것만
              </button>
              <button type="button" onClick={() => setOnlyDev(false)} className={`px-2.5 h-7 rounded-md ${!onlyDev ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500'}`}>전체</button>
            </div>
          )}
          <button type="button" onClick={() => onNew(dev && onlyDev ? dev : null)}
            className="h-8 px-3 text-xs font-bold rounded-lg bg-sky-600 text-white hover:bg-sky-700 flex items-center gap-1 shadow-sm"
            title={dev && onlyDev ? `${dev.devOrderNo} 의뢰에 붙는 분석표` : '의뢰 없이 참고 스와치로 — 나중에 의뢰를 골라 붙일 수 있어요'}>
            <Plus className="w-3.5 h-3.5" /> 새 분석표{dev && onlyDev ? ` (${dev.devOrderNo})` : ''}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-1.5">
          {list.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-10">
              {term ? '찾는 분석표가 없어요.' : dev && onlyDev ? `${dev.devOrderNo} 의뢰의 분석표가 아직 없어요 — [새 분석표]로 써 보세요.` : '저장된 분석표가 없어요.'}
            </p>
          ) : list.map(raw => {
            const a = normalizeAnalysis(raw);
            return (
              <div key={a.id} className="border border-slate-200 rounded-xl px-3 py-2 hover:border-sky-300 hover:bg-sky-50/30 transition-colors">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-extrabold text-slate-800">{a.analysisNo}</span>
                  <AnalysisDevChip analysis={a} devRequests={devRequests} />
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">{sourceLabel(a.source)}</span>
                  {a.buyerName && <span className="text-xs font-bold text-slate-700">{a.buyerName}</span>}
                  {a.artNo && <span className="font-mono text-xs text-slate-600">{a.artNo}</span>}
                  {a.plans.length > 0 && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-sky-50 text-sky-700 border-sky-200">설계안 {a.plans.length}</span>}
                  <div className="ml-auto flex items-center gap-1">
                    <button type="button" onClick={() => onOpen(raw)} className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 flex items-center gap-1">
                      <FolderOpen className="w-3 h-3" /> 열기
                    </button>
                    <div className="relative">
                      <button type="button" onClick={e => setPrintMenu(printMenu?.id === a.id ? null : { id: a.id, anchor: e.currentTarget.getBoundingClientRect() })} className="h-7 px-2 text-[11px] font-bold rounded-lg bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 flex items-center gap-1" title="인쇄">
                        <Printer className="w-3 h-3" />
                      </button>
                      {printMenu?.id === a.id && <AnalysisPrintMenu anchor={printMenu.anchor} hasPlans={printablePlans(raw, yarnLibrary).length > 0} onSelect={opt => doPrint(raw, opt)} onClose={() => setPrintMenu(null)} />}
                    </div>
                    {deleteAnalysis && (
                      <button type="button" onClick={() => doDelete(a)} className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200" title="분석표 지우기 (되돌릴 수 없어요)">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-0.5 text-xs text-slate-600"><span className="font-mono text-slate-500">{a.analysisDate}</span> · {analysisHeadline(a).split(' · ').slice(1).join(' · ') || '중량 · 혼용률 없음'}</p>
                {yarnSummary(a) && <p className="text-[11px] font-mono text-slate-500 truncate" title={yarnSummary(a)}>{yarnSummary(a)}</p>}
              </div>
            );
          })}
        </div>
      </div>
      {printJob?.kind === 'analysis' && (
        <AnalysisPrintSheet analysis={printJob.data.analysis} withPlans={printJob.data.withPlans} devRequests={devRequests} yarnLibrary={yarnLibrary} />
      )}
    </ModalBackdrop>
  );
};
