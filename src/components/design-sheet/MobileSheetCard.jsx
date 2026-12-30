import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Edit2, Trash2, History, RotateCcw } from 'lucide-react';
import { num, roundUsd } from '../../utils/helpers';
import { HistoryFieldLine, HistoryWho } from './HistoryFieldLine';
import { historyReasonLabel } from './constants';
import { STAGE_COLORS } from '../../constants/common';
import { COST_TABLE_TIERS } from '../../constants/costing';

export const MobileSheetCard = ({
  sheet, 
  knitAlarm = '',      // 편직 사양이 기계 현황에 없으면 글자 (2026-11-24)

  costData, 
  history = [], 
  viewMode, 
  isExpanded, 
  onToggle, 
  handleEditSheet, 
  handleDeleteSheet, 
  getCompositionText,
  isDropped = false,
  restoreFromDrop,
  dropInfo = null,     // DROP 카드 — { at, reason, memo, viaDev } (2026-11-24)
}) => {
  const [showHistory, setShowHistory] = useState(false);

  const prefix = viewMode === 'export' ? '$' : '₩';
  const priceFn = (val) => viewMode === 'export' ? roundUsd(val).toFixed(2) : num(val || 0);

  const getStageLabelAndColor = (stageKey) => {
    const colors = STAGE_COLORS[stageKey] || STAGE_COLORS.draft;
    const labels = { draft: '설계서 작성', sampling: '샘플 진행', articled: '아이템화' };   // EZ-TEX 단계는 설계서 작성에 합침 (2026-11-28)
    return { label: labels[stageKey] || '작성중', ...colors };
  };

  const stageInfo = getStageLabelAndColor(sheet.stage);

  return (
    <div className={`bg-white rounded-lg border shadow-sm overflow-hidden mb-3 transition-colors ${
      isDropped ? 'border-red-200 grayscale-[0.3]' : 'border-slate-200 hover:border-blue-300'
    }`}>
      {/* 요약 헤더 (언제나 보임) */}
      <div className="p-3 cursor-pointer select-none" onClick={onToggle}>
        <div className="flex justify-between items-start mb-2">
          <div className="flex flex-col gap-1 items-start">
            <div className="flex items-center gap-1.5">
              {!isDropped && <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${stageInfo.bg} ${stageInfo.text} ${stageInfo.border}`}>{stageInfo.label}</span>}
              {isDropped && <span className="text-[11px] leading-4 font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-px rounded">DROP</span>}
              
              {(sheet.articleNo || sheet.eztexOrderNo) && (
                <span className={`text-xs leading-4 font-mono font-black border px-1.5 py-px rounded ${isDropped ? 'text-violet-700 bg-violet-50 border-violet-100' : 'text-emerald-700 bg-emerald-50 border-emerald-100'}`}>
                  {isDropped ? (sheet.eztexOrderNo || 'EZ-TEX 없음') : (sheet.articleNo || sheet.eztexOrderNo)}
                </span>
              )}
            </div>
            <span className="text-xs font-bold text-slate-600 break-all">{sheet.devOrderNo || '자체설계'}</span>
          </div>

          <div className="flex items-center gap-1">
             {(isDropped && restoreFromDrop) && (
               <button type="button" onClick={(e) => { e.stopPropagation(); restoreFromDrop(sheet.id); }} title="이 설계서를 되살려요"
                 className="flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-bold rounded border border-blue-200 whitespace-nowrap mr-1">
                 <RotateCcw className="w-3 h-3" /> 복원
               </button>
             )}
             {!isDropped && (
               <button onClick={(e) => { e.stopPropagation(); handleEditSheet(sheet); }}
                 className="p-1 text-blue-500 hover:bg-blue-50 rounded transition-colors" title="수정">
                 <Edit2 className="w-3.5 h-3.5" />
               </button>
             )}
             {/* 🗑 는 아이템화 전 설계서에서만 (아이템화된 설계서는 지울 수 없음 — 2026-11-24) */}
             {sheet.stage !== 'articled' && handleDeleteSheet && (
               <button onClick={(e) => { e.stopPropagation(); handleDeleteSheet(sheet.id); }}
                 className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors mr-1" aria-label={`${sheet.fabricName || '설계서'} 삭제`} title="삭제">
                 <Trash2 className="w-4 h-4" />
               </button>
             )}
             <div className="p-1 text-slate-400 bg-slate-50 rounded">
               {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
             </div>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-extrabold text-slate-800 break-words pr-2">{sheet.fabricName || '원단명 미입력'}</h4>
          {isDropped && dropInfo && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
              <span className="text-slate-500">Drop {dropInfo.at ? new Date(dropInfo.at).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' }) : '-'}</span>
              {dropInfo.reason
                ? <span className={`font-bold px-1.5 py-0.5 rounded border ${dropInfo.reason.cls}`} title={dropInfo.viaDev ? '같이 Drop된 개발 의뢰의 사유' : 'Drop 사유'}>{dropInfo.reason.label}{dropInfo.viaDev ? ' (의뢰)' : ''}</span>
                : <span className="text-slate-500">사유 없음</span>}
              {dropInfo.memo && <span className="text-slate-700 break-words">📝 {dropInfo.memo}</span>}
            </div>
          )}
          <div className="flex justify-between items-end mt-1 text-[11px]">
            <div className={`text-slate-600 line-clamp-2 leading-snug break-words ${isDropped ? '' : 'w-[60%]'}`}>
              {getCompositionText(sheet.yarns) || '혼용률 없음'}
            </div>
            {!isDropped && (
               <div className="text-right shrink-0">
                 <span className="text-[11px] font-bold text-slate-500 block">3K 영업 기준원가</span>
                 <span className="font-mono font-black text-blue-600 text-[13px]">
                   {costData ? `${prefix}${priceFn(viewMode === 'export' ? costData.tier3k?.export?.priceBrand : costData.tier3k?.domestic?.priceBrand)}` : '-'}
                 </span>
               </div>
            )}
          </div>
        </div>
      </div>

      {/* 아코디언 상세 내역 */}
      {isExpanded && (
        <div className="border-t border-slate-100 bg-slate-50/50 p-3 text-xs space-y-3">
           <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-slate-700 bg-white p-2.5 rounded border border-slate-100">
             <div><span className="text-[11px] text-slate-500 block mb-0.5">편직처 / 기종</span> <span className="font-bold">{sheet.knitting?.factory || '-'}</span> <span className="text-slate-500">({sheet.knitting?.machineType || '-'})</span>
               {knitAlarm && <p title={knitAlarm} className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1 py-px rounded bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">⚠ 기계 현황에 없음</p>}</div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">염가공 / 후가공</span> <span className="font-bold">{sheet.dyeing?.factory || '-'}</span> <span className="text-slate-500">({sheet.finishing?.type || '-'})</span></div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">내폭 / 외폭</span> <span className="font-mono font-medium">"{sheet.costInput?.widthCut||'-'}" / "{sheet.costInput?.widthFull||'-'}"</span></div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">중량(GSM)</span> <span className="font-mono font-medium">{sheet.costInput?.gsm||'-'}g ({sheet.costInput?.costGYd||'-'}g/y)</span></div>
           </div>

           {/* 모바일용 단가 카드 */}
           {costData && !isDropped && (
             <div className="space-y-2">
               <h5 className="text-[11px] font-bold text-slate-500 pl-1">구간별 영업 기준원가 / 순원가</h5>
               <div className="grid grid-cols-4 gap-1.5">
                 {COST_TABLE_TIERS.map(({ key: tier, short: label }) => {
                    const data = viewMode === 'export' ? costData[tier]?.export : costData[tier]?.domestic;
                    return (
                      <div key={tier} className="bg-white border border-slate-200 rounded p-2 text-center shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                        <p className="text-[10px] font-black text-blue-700 mb-1">{label}</p>
                        <p className="text-[11px] font-mono font-bold text-slate-800">{prefix}{priceFn(data?.priceBrand)}</p>
                        <p className="text-[10px] font-mono text-slate-500 pt-0.5 border-t border-slate-100 mt-0.5">{prefix}{priceFn(data?.totalCostYd)}</p>
                      </div>
                    );
                 })}
               </div>
             </div>
           )}

           {/* 이력 */}
           {history && history.length > 0 && (
             <div className="mt-2 border border-amber-200 rounded overflow-hidden">
                <button
                  onClick={(e) => { e.stopPropagation(); setShowHistory(!showHistory); }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 transition-colors">
                  <span className="text-[11px] font-extrabold text-amber-800 flex items-center gap-1">
                    <History className="w-3 h-3" /> 이력 ({history.length})
                  </span>
                  {showHistory ? <ChevronUp className="w-3 h-3 text-amber-600" /> : <ChevronDown className="w-3 h-3 text-amber-600" />}
                </button>
                {showHistory && (
                  <div className="p-2.5 bg-white space-y-2 max-h-40 overflow-y-auto w-full text-left">
                    {history.map((entry, idx) => (
                      <div key={idx} className="relative pl-3 border-l-2 border-amber-300 mb-2 last:mb-0">
                        <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-amber-400" />
                        <p className="text-[11px] font-bold text-amber-700 mb-0.5">
                          {new Date(entry.date).toLocaleString('ko-KR', { month: 'short', day: 'numeric' })}
                          <HistoryWho entry={entry} />
                        </p>
                        {entry.reason && <p className="text-[11px] text-slate-700 bg-amber-50/50 px-1 py-0.5 rounded inline-block mb-1 italic">{historyReasonLabel(entry)}: {entry.reason}</p>}
                        <div className="space-y-0.5">
                           {Object.entries(entry.fields || {}).map(([fieldKey, oldValue]) => (
                             <HistoryFieldLine key={fieldKey} fieldKey={fieldKey} oldValue={oldValue} entry={entry} className="text-[11px]" />
                           ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
             </div>
           )}
        </div>
      )}
    </div>
  );
};
