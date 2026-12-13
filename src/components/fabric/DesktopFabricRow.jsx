import React, { useMemo } from 'react';
import { ChevronUp, ChevronDown, Edit2, Trash2, Factory, TrendingUp } from 'lucide-react';
import { num, fmtMan } from '../../utils/helpers';
import { KNIT_FEE_MODE_LABEL, COST_TABLE_TIERS } from '../../constants/costing';
import { CostWarningBadge, CostWarningBox } from '../cost/CostWarnings';
import { fabricFiberLabel, fabricYarnMix, fabricLotQty, sheetKnitText } from './fabricRowModel';
import { FabricLotQtyCell } from './FabricLotQty';
import { FabricSheetCell, FabricSheetStrip } from './FabricSheetParts';

// 펼친 칸 구간 표 — 항목 칸 + 4구간 (견적서 단가 구간 · COST_TABLE_TIERS)
const TIER_GRID = { gridTemplateColumns: `1.25fr repeat(${COST_TABLE_TIERS.length}, minmax(0, 1fr))` };
const COST_PART_ROWS = [
  { l: '재료비', k: 'yarnCostYd' },
  { l: '편직비', k: 'knitCostYd' },
  { l: '가공비', k: 'dyeCostYd' },
  { l: '검사·운임 등', k: 'extraFeeYd' },
];

// 원단 관리 목록 PC 한 줄 (2026-12-13 원단 관리 · 설계서 보관함 합침 — 원단 하나에 한 줄)
//  row: fabricRowModel.buildFabricRows 한 줄 (원단 + 연결된 설계서 · 개발번호 · 바이어)
//  onEdit(row): 설계서 있으면 설계서 창, 없으면 원가 계산기 · onOpenSheet(sheet) · onMakeSheet(f): [설계서 만들기]
export const DesktopFabricRow = React.memo(({
  row,
  knitAlarm = '',
  viewMode,
  isExpanded,
  onToggleExpand,
  onEdit,
  onOpenSheet,
  onMakeSheet,
  handleDeleteFabric,
  calculateCost,
  yarnLibrary,
}) => {
  const { f, sheet } = row;
  // calculateCost를 f와 calculateCost 의존성으로만 재계산 (렌더 최적화)
  //  (원가 설정·환율이 바뀌면 calculateCost가 새로 만들어져 다시 계산됨 — 아래 memo 비교에도 포함)
  const c = useMemo(() => calculateCost(f), [f, calculateCost]);
  const fiberLabel = useMemo(() => fabricFiberLabel(f, yarnLibrary), [f, yarnLibrary]);
  const sym = viewMode === 'domestic' ? '￦' : '$';
  const tierCount = (Array.isArray(f.knitKgRateTiers) ? f.knitKgRateTiers : []).filter(t => Number(t?.fromKg) > 0).length;
  const risk = Number(f.riskMarginPct || 0);
  const knitSpec = sheetKnitText(sheet);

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
            {/* 위험마진 — 있을 때만 작은 표시 (예전엔 칸 하나를 다 씀 — 2026-12-13) */}
            {risk > 0 && <span title="위험마진 — 순원가에 더해서 영업 기준원가 (메인 전 · 위험 원단)" className="text-[10px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1 py-px whitespace-nowrap">위험 +{risk}%</span>}
          </div>
          <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{f.itemName}</div>
        </td>
        {/* 설계서 (개발번호 · 바이어) — 누르면 설계서 창 / 설계서 없음 + [설계서 만들기] */}
        <td className="p-2 border-r border-slate-50 align-middle">
          <FabricSheetCell row={row} onOpenSheet={onOpenSheet} onMakeSheet={onMakeSheet} />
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
            {/* 편직처 · 기종 · 게이지 — 설계서에 적힌 값 (예전 설계서 보관함 칸 — 2026-12-13 합침) */}
            {sheet && (sheet.knitting?.factory || knitSpec) && (
              <div className="font-sans border-b border-slate-100 pb-1 leading-tight" title={knitAlarm || undefined}>
                <span className="font-extrabold text-indigo-800">{sheet.knitting?.factory || '편직처 미정'}</span>
                {knitAlarm && <span className="ml-1 text-[10px] font-extrabold text-red-600">⚠</span>}
                {knitSpec && <span className="block text-[10px] font-mono text-slate-500">{knitSpec}</span>}
              </div>
            )}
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
            {/* 염색처 — 설계서에 적힌 값 */}
            {sheet?.dyeing?.factory && (
              <div className="font-sans font-extrabold text-violet-800 border-b border-slate-100 pb-1 leading-tight">{sheet.dyeing.factory}</div>
            )}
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

        {/* 원단 MOQ · MCQ (2026-12-13 — 견적서 서차지 기준, 원가 엔진 값) */}
        <td className="p-2 border-r border-slate-50 text-right align-middle">
          <FabricLotQtyCell q={fabricLotQty(c)} />
        </td>

        {/* 영업 기준원가 — 견적서 단가 구간과 같은 4칸 (기본 단가 = 1,000YD 원가 · 2,000 · 3,000 · 5,000YD — 2026-12-13) */}
        {COST_TABLE_TIERS.map(t => (
          <td key={t.key} title={t.sub ? `${t.label} — ${t.sub} (견적서 MOQ~1,999YD)` : undefined}
            className={t.main
              ? 'p-4 text-right font-mono text-emerald-700 font-extrabold text-[14px] border-r border-emerald-100 bg-emerald-50/50 shadow-inner'
              : 'p-3 text-right font-mono text-emerald-600 text-[11px] border-r border-emerald-50 bg-emerald-50/10'}>
            {sym}{num(c[t.key]?.[viewMode]?.priceConverter, viewMode)}
          </td>
        ))}

        <td className="p-3 text-center border-l border-slate-50 relative">
          <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <button onClick={(e) => { e.stopPropagation(); onEdit(row); }} title={sheet ? '고치기 — 설계서 창 (저장하면 원단에도 같이)' : '고치기 — 원가 계산기'} className="p-1.5 hover:bg-blue-100 text-blue-500 rounded transition-colors"><Edit2 className="w-4 h-4" /></button>
            <button onClick={(e) => { e.stopPropagation(); handleDeleteFabric(f.id); }} title="원단 삭제" className="p-1.5 hover:bg-red-100 text-red-500 rounded transition-colors"><Trash2 className="w-4 h-4" /></button>
          </div>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-slate-50/80 border-b-2 border-blue-200 shadow-inner">
          <td colSpan="13" className="p-3 sm:p-4 cursor-default relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* 설계서 띠 — 개발번호 · 바이어 · 편직 · 염색 · 변경 이력 / 설계서 없음 + [설계서 만들기] */}
            <div className="max-w-[1100px] mb-3 relative z-10">
              <FabricSheetStrip row={row} knitAlarm={knitAlarm} onOpenSheet={onOpenSheet} onMakeSheet={onMakeSheet} />
            </div>
            <CostWarningBox warnings={c.costWarnings} className="max-w-[900px] mb-3 relative z-10" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4 max-w-[900px] w-full relative z-10">

              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col">
                <h4 className="text-xs font-bold text-slate-800 mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="flex items-center gap-1"><Factory className="w-4 h-4 text-slate-400" /> 세부 원가 분석 (1YD 기준)</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${viewMode === 'domestic' ? 'bg-slate-100 text-slate-500' : 'bg-green-100 text-green-600'}`}>{viewMode === 'domestic' ? '내수(￦)' : '수출($)'}</span>
                </h4>
                {/* 견적서 단가 구간과 같은 4칸 — 3,000YD 강조 (2026-12-13) */}
                <div className="space-y-1 text-xs text-slate-600 flex-1">
                  <div className="grid text-center font-bold text-[10px] text-slate-400 border-b pb-1" style={TIER_GRID}>
                    <div className="text-left pl-1">항목</div>
                    {COST_TABLE_TIERS.map(t => (
                      <div key={t.key} title={t.sub} className={t.main ? 'text-blue-600 bg-blue-50/50 rounded' : ''}>{t.short}{t.main ? ' (기준)' : ''}</div>
                    ))}
                  </div>
                  {COST_PART_ROWS.map(row => (
                    <div key={row.k} className="grid text-center font-mono py-1.5 items-center border-b border-slate-50 hover:bg-slate-50 transition-colors" style={TIER_GRID}>
                      <div className="text-left text-slate-500 text-[10px] font-bold font-sans">{row.l}</div>
                      {COST_TABLE_TIERS.map(t => (
                        <div key={t.key} className={t.main ? 'text-blue-600 font-bold bg-blue-50/30 rounded' : ''}>{num(c[t.key]?.[viewMode]?.[row.k], viewMode)}</div>
                      ))}
                    </div>
                  ))}
                  <div className="grid text-center font-mono py-2 items-center bg-slate-50 rounded mt-1" style={TIER_GRID}>
                    <div className="text-left text-slate-700 text-[11px] font-bold font-sans pl-1">순원가/YD</div>
                    {COST_TABLE_TIERS.map(t => (
                      <div key={t.key} className={t.main ? 'text-blue-700 font-extrabold text-[13px]' : 'text-slate-600 font-bold'}>{num(c[t.key]?.[viewMode]?.totalCostYd, viewMode)}</div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex flex-col">
                <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1 border-b border-slate-100 pb-2"><TrendingUp className="w-4 h-4 text-indigo-500" /> 생산 조건 및 특이사항</h4>
                <div className="space-y-3 text-xs text-slate-600 flex-1">

                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 mb-1.5 border-b border-slate-200 pb-1">구간별 생지 kg · LOSS · 편직비 (기본 · 2K · 3K · 5K — 자동 계산)</div>
                    {[
                      { l: '생지 kg', v: (t) => num(t.kg?.greige) },
                      { l: '편직 LOSS', v: (t) => `${t.kg?.knitLossPct ?? 0}%` },
                      // 편직비 — 금액 아래 작게 방식(kg계산·정액) — 4칸이라 한 줄이면 넘침 (2026-12-13)
                      { l: '편직비', v: (t) => <>{fmtMan(t.knit?.total)}<span className="block text-[10px] font-normal font-sans text-slate-400">{KNIT_FEE_MODE_LABEL[t.knit?.mode] || ''}</span></> },
                    ].map(row => (
                      <div key={row.l} className="grid text-center font-mono py-0.5" style={TIER_GRID}>
                        <div className="text-left text-[10px] text-slate-400 font-medium font-sans">{row.l}</div>
                        {COST_TABLE_TIERS.map(t => (
                          <div key={t.key} className={t.main ? 'text-[11px] text-blue-600 font-bold bg-blue-50/50 rounded' : 'text-[10px]'}>{row.v(c[t.key] || {})}</div>
                        ))}
                      </div>
                    ))}
                    <div className="text-[10px] text-slate-400 mt-1">가공 LOSS {c.processLossPct}% ({c.processType?.name}){c.finishingLossPct > 0 ? ` + 후가공 LOSS ${c.finishingLossPct}%` : ''} 포함 · 기준값은 ⚙ 원가 설정</div>
                  </div>

                  <div className="bg-rose-50/30 rounded-lg p-2.5 border border-rose-100/50">
                    <div className="flex justify-between items-center mb-1"><span className="text-[10px] font-bold text-slate-500">위험 마진</span><span className="font-bold text-rose-600">{risk}%</span></div>
                    <div className="text-[10px] text-slate-400 leading-tight">메인 전·위험 원단 추가 마진. 순원가에 가산되어 '영업 기준원가'가 됩니다. (판매마진은 견적에서)</div>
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
  //  row 는 원단 · 설계서 · 의뢰가 바뀔 때만 새로 만들어짐 (FabricListPage useMemo) — 고치기 버튼도 그때 최신 함수로
  return prevProps.row === nextProps.row &&
         prevProps.knitAlarm === nextProps.knitAlarm &&
         prevProps.viewMode === nextProps.viewMode &&
         prevProps.isExpanded === nextProps.isExpanded &&
         prevProps.yarnLibrary === nextProps.yarnLibrary &&
         // 공통 환율(내수·수출)이 바뀌면 원가가 달라지므로 반드시 재렌더 (calculateCost가 환율을 내포)
         prevProps.exchangeRates === nextProps.exchangeRates &&
         // 원가 설정(편직 정액·LOSS 구간·가공 유형 등)이 바뀌면 모든 품목 원가가 달라지므로 재렌더
         prevProps.costSettings === nextProps.costSettings;
});
