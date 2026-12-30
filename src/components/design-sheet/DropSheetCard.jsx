import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Trash2, History, RotateCcw } from 'lucide-react';
import { HistoryFieldLine, HistoryWho } from './HistoryFieldLine';
import { historyReasonLabel } from './constants';

// ============================================================
// DROP 보관함의 설계서 카드 — 누르면 스펙 · 이력이 펼쳐짐 (DropSheetModal 전용)
//  예전 설계서 보관함 휴대폰 카드(MobileSheetCard)에서 Drop된 설계서 모양만 남김 (2026-12-30 — 다른 화면에서는 안 쓰고 있었음)
// props: dropInfo — { at, reason, memo, viaDev } (Drop 날짜 · 사유 · 메모, viaDev: 같이 Drop된 의뢰의 사유)
// ============================================================
export const DropSheetCard = ({ sheet, history = [], isExpanded, onToggle, handleDeleteSheet, getCompositionText, restoreFromDrop, dropInfo = null }) => {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="bg-white rounded-lg border shadow-sm overflow-hidden mb-3 transition-colors border-red-200 grayscale-[0.3]">
      {/* 요약 헤더 (언제나 보임) */}
      <div className="p-3 cursor-pointer select-none" onClick={onToggle}>
        <div className="flex justify-between items-start mb-2">
          <div className="flex flex-col gap-1 items-start">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] leading-4 font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-px rounded">DROP</span>
              {(sheet.articleNo || sheet.eztexOrderNo) && (
                <span className="text-xs leading-4 font-mono font-black border px-1.5 py-px rounded text-violet-700 bg-violet-50 border-violet-100">{sheet.eztexOrderNo || 'EZ-TEX 없음'}</span>
              )}
            </div>
            <span className="text-xs font-bold text-slate-600 break-all">{sheet.devOrderNo || '자체설계'}</span>
          </div>

          <div className="flex items-center gap-1">
             {restoreFromDrop && (
               <button type="button" onClick={(e) => { e.stopPropagation(); restoreFromDrop(sheet.id); }} title="이 설계서를 되살려요"
                 className="flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-bold rounded border border-blue-200 whitespace-nowrap mr-1">
                 <RotateCcw className="w-3 h-3" /> 복원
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
          {dropInfo && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
              <span className="text-slate-500">Drop {dropInfo.at ? new Date(dropInfo.at).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' }) : '-'}</span>
              {dropInfo.reason
                ? <span className={`font-bold px-1.5 py-0.5 rounded border ${dropInfo.reason.cls}`} title={dropInfo.viaDev ? '같이 Drop된 개발 의뢰의 사유' : 'Drop 사유'}>{dropInfo.reason.label}{dropInfo.viaDev ? ' (의뢰)' : ''}</span>
                : <span className="text-slate-500">사유 없음</span>}
              {dropInfo.memo && <span className="text-slate-700 break-words">📝 {dropInfo.memo}</span>}
            </div>
          )}
          <div className="flex justify-between items-end mt-1 text-[11px]">
            <div className="text-slate-600 line-clamp-2 leading-snug break-words">
              {getCompositionText(sheet.yarns) || '혼용률 없음'}
            </div>
          </div>
        </div>
      </div>

      {/* 아코디언 상세 내역 */}
      {isExpanded && (
        <div className="border-t border-slate-100 bg-slate-50/50 p-3 text-xs space-y-3">
           <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-slate-700 bg-white p-2.5 rounded border border-slate-100">
             <div><span className="text-[11px] text-slate-500 block mb-0.5">편직처 / 기종</span> <span className="font-bold">{sheet.knitting?.factory || '-'}</span> <span className="text-slate-500">({sheet.knitting?.machineType || '-'})</span></div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">염가공 / 후가공</span> <span className="font-bold">{sheet.dyeing?.factory || '-'}</span> <span className="text-slate-500">({sheet.finishing?.type || '-'})</span></div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">내폭 / 외폭</span> <span className="font-mono font-medium">"{sheet.costInput?.widthCut||'-'}" / "{sheet.costInput?.widthFull||'-'}"</span></div>
             <div><span className="text-[11px] text-slate-500 block mb-0.5">중량(GSM)</span> <span className="font-mono font-medium">{sheet.costInput?.gsm||'-'}g ({sheet.costInput?.costGYd||'-'}g/y)</span></div>
           </div>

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
