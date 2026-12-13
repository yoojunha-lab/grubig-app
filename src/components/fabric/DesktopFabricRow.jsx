import React, { useMemo } from 'react';
import { ChevronUp, ChevronDown, Edit2, Trash2, Factory, TrendingUp } from 'lucide-react';
import { num, fmtMan } from '../../utils/helpers';
import { KNIT_FEE_MODE_LABEL } from '../../constants/costing';
import { CostWarningBadge, CostWarningBox } from '../cost/CostWarnings';
import { fabricFiberLabel, fabricYarnMix, findLinkedSheet, fabricLotQty } from './fabricRowModel';
import { FabricLotQtyCell } from './FabricLotQty';

export const DesktopFabricRow = React.memo(({
  f,
  viewMode,
  isExpanded,
  onToggleExpand,
  handleEditFabric,
  handleDeleteFabric,
  setActiveTab,
  calculateCost,
  yarnLibrary,
  designSheets,
  handleEditSheet,
  setIsDesignSheetModalOpen,
}) => {
  // calculateCost를 f와 calculateCost 의존성으로만 재계산 (렌더 최적화)
  //  (원가 설정·환율이 바뀌면 calculateCost가 새로 만들어져 다시 계산됨 — 아래 memo 비교에도 포함)
  const c = useMemo(() => calculateCost(f), [f, calculateCost]);
  const fiberLabel = useMemo(() => fabricFiberLabel(f, yarnLibrary), [f, yarnLibrary]);
  const d1k = c.tier1k[viewMode];
  const d3k = c.tier3k[viewMode];
  const d5k = c.tier5k[viewMode];
  const sym = viewMode === 'domestic' ? '￦' : '$';
  const tierCount = (Array.isArray(f.knitKgRateTiers) ? f.knitKgRateTiers : []).filter(t => Number(t?.fromKg) > 0).length;

  return (
    <React.Fragment>
      <tr className={`group cursor-pointer transition-colors duration-200 ${isExpanded ? 'bg-blue-50/30' : 'hover:bg-slate-50'}`} onClick={onToggleExpand}>
        <td className="p-3 text-slate-400 text-center border-r border-slate-50">{isExpanded ? <ChevronUp className="w-4 h-4 mx-auto text-blue-500" /> : <ChevronDown className="w-4 h-4 mx-auto group-hover:text-blue-500 transition-colors" />}</td>
        <td className="p-3 border-r border-slate-50 max-w-[250px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <b className="truncate text-sm">{f.article}</b>
            {/* 원가 확인 필요 (혼용률·미등록 원사·단가 0원·중량 0) — 사유는 마우스를 올리거나 행을 펼치면 보임 */}
            <CostWarningBadge warnings={c.costWarnings} />
            {Number(f.widthCut) > Number(f.widthFull) && (
              <span title="오류: 내폭이 외폭보다 큽니다" className="cursor-help cursor-help-icon text-red-500 shrink-0">🚨</span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{f.itemName}</div>
        </td>
        {/* 새 연동 설계서 컬럼 */}
        <td className="p-2 border-r border-slate-50 text-center align-middle">
          {(() => {
            const sheet = findLinkedSheet(f, designSheets);

            return sheet ? (
              <div className="flex flex-col items-center justify-center gap-0.5">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEditSheet(sheet);
                    setIsDesignSheetModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200 shadow-sm whitespace-nowrap cursor-pointer transition-colors active:scale-95"
                >
                  🔗 {sheet.devOrderNo || '연결됨'}
                </button>
              </div>
            ) : <span className="text-slate-300 text-[10px]">-</span>;
          })()}
        </td>
        <td className="p-2 border-r border-slate-50 align-middle">
          <div className="flex flex-col gap-1 w-full text-[11px]">
            <span className="text-blue-900 leading-tight flex justify-between">
              <span className="font-medium">폭 (Cut/Full)</span>
              <span className="font-extrabold text-blue-700 bg-blue-50 px-1 rounded">{f.widthCut}/{f.widthFull}"</span>
            </span>
            <span className="text-blue-900 leading-tight flex justify-between">
              <span className="font-medium">GSM</span>
              <span className="font-extrabold text-blue-700 bg-blue-50 px-1 rounded">{f.gsm}</span>
            </span>
            <span className="text-blue-900 leading-tight flex justify-between">
              <span className="font-medium">생산 G/YD</span>
              <span className="font-extrabold text-emerald-700 bg-emerald-50 px-1 rounded">{Math.round(f.costGYd) || '-'}</span>
            </span>
            <span className="text-blue-900 leading-tight flex justify-between" title="GSM 기준 면적 환산 실제 중량(g/yd)">
              <span className="font-medium">실제 G/YD</span>
              <span className="font-extrabold text-blue-700 bg-blue-50 px-1 rounded">{Math.round(Number(f.gsm) * Number(f.widthFull) * 0.00064516 * 36)}</span>
            </span>
          </div>
        </td>

        <td className="p-2 border-r border-slate-50 align-middle">
          <div className="flex flex-col gap-1 w-full text-[11px]">
            {fabricYarnMix(f, yarnLibrary).map((y, idx) => (
              <span key={idx} className="text-blue-900 leading-tight">
                <span className="font-medium mr-1.5">{y.name}</span>
                <span className="font-extrabold text-blue-700 bg-blue-50 px-1 rounded">{y.ratio}%</span>
              </span>
            ))}
            {fiberLabel && <span className="text-[10px] font-bold text-slate-600 leading-tight" title="섬유 혼용률 (원사 섬유 조성 × 비율)">{fiberLabel}</span>}
          </div>
        </td>

        <td className="p-2 border-r border-slate-50 text-[11px] font-mono align-middle min-w-[180px]">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1 gap-2">
              <span className="text-slate-500 font-bold text-[10px] font-sans">난이도</span>
              <span className="text-indigo-700 font-bold bg-indigo-50 px-1.5 rounded">{c.knitGrade?.name} <span className="font-normal text-indigo-400">정액 {fmtMan(c.knitGrade?.fixedFee)}</span></span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold text-[10px] font-sans">kg단가</span>
              <span className="text-slate-800 font-bold">￦{num(c.knitKgRate)}{tierCount > 0 && <span className="font-normal text-slate-400"> +구간{tierCount}</span>}</span>
            </div>
          </div>
        </td>

        <td className="p-2 border-r border-slate-50 text-[11px] font-mono align-middle min-w-[170px]">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1 gap-2">
              <span className="text-slate-500 font-bold text-[10px] font-sans">유형</span>
              <span className="text-orange-600 font-bold">{c.processType?.name} <span className="font-normal">LOSS {c.processLossPct}%</span></span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold text-[10px] font-sans">염가공료</span>
              <span className="text-slate-800 font-bold">￦{num(f.dyeingFee)}</span>
            </div>
            {/* 외관검사 검사소 (원가 설정의 검사소별 YD당 단가 — 2026-12-09) */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-1 gap-2" title="외관검사 검사소 · YD당 단가">
              <span className="text-slate-500 font-bold text-[10px] font-sans">외관검사</span>
              <span className="text-slate-700 font-bold font-sans truncate">{c.visualInspector?.name} <span className="font-normal font-mono text-slate-500">￦{num(c.visualInspector?.perYd)}/yd</span></span>
            </div>
          </div>
        </td>

        <td className="p-2 border-r border-slate-50 text-center align-middle">
          <span className="font-extrabold text-[12px] text-rose-700 bg-rose-50 border border-rose-100 rounded px-2 py-1 inline-flex items-center justify-center">
            {Number(f.riskMarginPct || 0)}%
          </span>
        </td>

        {/* 원단 MOQ · MCQ (2026-12-13 — 견적서 서차지 기준, 원가 엔진 값) */}
        <td className="p-2 border-r border-slate-50 text-right align-middle">
          <FabricLotQtyCell q={fabricLotQty(c)} />
        </td>

        <td className="p-3 text-right font-mono text-emerald-600 text-[11px] border-r border-emerald-50 bg-emerald-50/10">{sym}{num(d1k?.priceConverter, viewMode)}</td>
        <td className="p-4 text-right font-mono text-emerald-700 font-extrabold text-[14px] border-r border-emerald-100 bg-emerald-50/50 shadow-inner">{sym}{num(d3k?.priceConverter, viewMode)}</td>
        <td className="p-3 text-right font-mono text-emerald-600 text-[11px] border-r border-slate-100 bg-emerald-50/10">{sym}{num(d5k?.priceConverter, viewMode)}</td>

        <td className="p-3 text-center border-l border-slate-50 relative">
          <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <button onClick={(e) => { e.stopPropagation(); handleEditFabric(f, setActiveTab); }} className="p-1.5 hover:bg-blue-100 text-blue-500 rounded transition-colors"><Edit2 className="w-4 h-4" /></button>
            <button onClick={(e) => { e.stopPropagation(); handleDeleteFabric(f.id); }} className="p-1.5 hover:bg-red-100 text-red-500 rounded transition-colors"><Trash2 className="w-4 h-4" /></button>
          </div>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-slate-50/80 border-b-2 border-blue-200 shadow-inner">
          <td colSpan="13" className="p-3 sm:p-4 cursor-default relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <CostWarningBox warnings={c.costWarnings} className="max-w-[900px] mb-3 relative z-10" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4 max-w-[900px] w-full relative z-10">

              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col">
                <h4 className="text-xs font-bold text-slate-800 mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="flex items-center gap-1"><Factory className="w-4 h-4 text-slate-400" /> 세부 원가 분석 (1YD 기준)</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${viewMode === 'domestic' ? 'bg-slate-100 text-slate-500' : 'bg-green-100 text-green-600'}`}>{viewMode === 'domestic' ? '내수(￦)' : '수출($)'}</span>
                </h4>
                <div className="space-y-2 text-xs text-slate-600 flex-1">
                  <div className="grid grid-cols-4 text-center font-bold text-[10px] text-slate-400 border-b pb-1">
                    <div className="text-left pl-1">항목</div><div>1k</div><div className="text-blue-500 bg-blue-50/50 rounded">3k (기준)</div><div>5k</div>
                  </div>
                  <div className="grid grid-cols-4 text-center font-mono py-1.5 items-center border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <div className="text-left text-slate-500 text-[10px] font-bold">재료비</div>
                    <div>{num(c.tier1k[viewMode]?.yarnCostYd, viewMode)}</div>
                    <div className="text-blue-600 font-bold bg-blue-50/30 rounded">{num(c.tier3k[viewMode]?.yarnCostYd, viewMode)}</div>
                    <div>{num(c.tier5k[viewMode]?.yarnCostYd, viewMode)}</div>
                  </div>
                  <div className="grid grid-cols-4 text-center font-mono py-1.5 items-center border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <div className="text-left text-slate-500 text-[10px] font-bold">편직비</div>
                    <div>{num(c.tier1k[viewMode]?.knitCostYd, viewMode)}</div>
                    <div className="text-blue-600 font-bold bg-blue-50/30 rounded">{num(c.tier3k[viewMode]?.knitCostYd, viewMode)}</div>
                    <div>{num(c.tier5k[viewMode]?.knitCostYd, viewMode)}</div>
                  </div>
                  <div className="grid grid-cols-4 text-center font-mono py-1.5 items-center border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <div className="text-left text-slate-500 text-[10px] font-bold">가공비</div>
                    <div>{num(c.tier1k[viewMode]?.dyeCostYd, viewMode)}</div>
                    <div className="text-blue-600 font-bold bg-blue-50/30 rounded">{num(c.tier3k[viewMode]?.dyeCostYd, viewMode)}</div>
                    <div>{num(c.tier5k[viewMode]?.dyeCostYd, viewMode)}</div>
                  </div>
                  <div className="grid grid-cols-4 text-center font-mono py-1.5 items-center border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <div className="text-left text-slate-500 text-[10px] font-bold">검사·운임 등</div>
                    <div>{num(c.tier1k[viewMode]?.extraFeeYd, viewMode)}</div>
                    <div className="text-blue-600 font-bold bg-blue-50/30 rounded">{num(c.tier3k[viewMode]?.extraFeeYd, viewMode)}</div>
                    <div>{num(c.tier5k[viewMode]?.extraFeeYd, viewMode)}</div>
                  </div>
                  <div className="grid grid-cols-4 text-center font-mono py-2 items-center bg-slate-50 rounded mt-1">
                    <div className="text-left text-slate-700 text-[11px] font-bold pl-1">순원가/YD</div>
                    <div className="text-slate-600 font-bold">{num(c.tier1k[viewMode]?.totalCostYd, viewMode)}</div>
                    <div className="text-blue-700 font-extrabold text-[13px]">{num(c.tier3k[viewMode]?.totalCostYd, viewMode)}</div>
                    <div className="text-slate-600 font-bold">{num(c.tier5k[viewMode]?.totalCostYd, viewMode)}</div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex flex-col">
                <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1 border-b border-slate-100 pb-2"><TrendingUp className="w-4 h-4 text-indigo-500" /> 생산 조건 및 특이사항</h4>
                <div className="space-y-3 text-xs text-slate-600 flex-1">

                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 mb-1.5 border-b border-slate-200 pb-1">구간별 생지 kg · LOSS · 편직비 기준 (자동 계산)</div>
                    {[
                      { l: '생지 kg', v: (t) => num(t.kg?.greige) },
                      { l: '편직 LOSS', v: (t) => `${t.kg?.knitLossPct ?? 0}%` },
                      { l: '편직비', v: (t) => `${KNIT_FEE_MODE_LABEL[t.knit?.mode] || ''} ${fmtMan(t.knit?.total)}` },
                    ].map(row => (
                      <div key={row.l} className="grid grid-cols-4 text-center font-mono py-0.5">
                        <div className="text-left text-[10px] text-slate-400 font-medium font-sans">{row.l}</div>
                        <div className="text-[10px]">{row.v(c.tier1k)}</div>
                        <div className="text-[11px] text-blue-600 font-bold bg-blue-50/50 rounded">{row.v(c.tier3k)}</div>
                        <div className="text-[10px]">{row.v(c.tier5k)}</div>
                      </div>
                    ))}
                    <div className="text-[9px] text-slate-400 mt-1">가공 LOSS {c.processLossPct}% ({c.processType?.name}){c.finishingLossPct > 0 ? ` + 후가공 LOSS ${c.finishingLossPct}%` : ''} 포함 · 기준값은 ⚙ 원가 설정</div>
                  </div>

                  <div className="bg-rose-50/30 rounded-lg p-2.5 border border-rose-100/50">
                    <div className="flex justify-between items-center mb-1"><span className="text-[10px] font-bold text-slate-500">위험 마진</span><span className="font-bold text-rose-600">{Number(f.riskMarginPct || 0)}%</span></div>
                    <div className="text-[9px] text-slate-400 leading-tight">메인 전·위험 원단 추가 마진. 순원가에 가산되어 '영업 기준원가'가 됩니다. (판매마진은 견적에서)</div>
                  </div>

                </div>
                {f.remarks && (
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="text-xs text-slate-700 bg-yellow-50 border border-yellow-200 p-2.5 rounded-lg leading-relaxed shadow-sm">
                      <span className="font-bold flex items-center gap-1 mb-1 text-[10px] text-yellow-700"><span className="w-1.5 h-1.5 rounded-full bg-yellow-500"></span>특이사항 (Remarks)</span>
                      {f.remarks}
                    </div>
                  </div>
                )}
              </div>

            </div>
          </td>
        </tr>
      )}
    </React.Fragment>
  );
}, (prevProps, nextProps) => {
  return prevProps.f === nextProps.f &&
         prevProps.viewMode === nextProps.viewMode &&
         prevProps.isExpanded === nextProps.isExpanded &&
         prevProps.yarnLibrary === nextProps.yarnLibrary &&
         prevProps.designSheets === nextProps.designSheets &&
         // 공통 환율(내수·수출)이 바뀌면 원가가 달라지므로 반드시 재렌더 (calculateCost가 환율을 내포)
         prevProps.exchangeRates === nextProps.exchangeRates &&
         // 원가 설정(편직 정액·LOSS 구간·가공 유형 등)이 바뀌면 모든 품목 원가가 달라지므로 재렌더
         prevProps.costSettings === nextProps.costSettings;
});
