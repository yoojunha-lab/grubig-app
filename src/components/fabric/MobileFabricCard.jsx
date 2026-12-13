import React, { useMemo } from 'react';
import { ChevronUp, ChevronDown, Edit2, Trash2, Factory, TrendingUp, DollarSign, Info } from 'lucide-react';
import { num, fmtMan } from '../../utils/helpers';
import { KNIT_FEE_MODE_LABEL, COST_TABLE_TIERS } from '../../constants/costing';
import { CostWarningBadge, CostWarningBox } from '../cost/CostWarnings';
import { fabricFiberLabel, fabricYarnMix, fabricLotQty, sheetKnitText } from './fabricRowModel';
import { FabricLotQtyLine } from './FabricLotQty';
import { FabricSheetCell, FabricSheetStrip } from './FabricSheetParts';

// 원단 관리 목록 모바일 카드 (2026-12-13 원단 관리 · 설계서 보관함 합침 — PC 한 줄 DesktopFabricRow 와 같은 값 · 같은 버튼)
export const MobileFabricCard = React.memo(({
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
  // exchangeRates — 화면에서 직접 쓰지 않지만 아래 memo 비교에 써서 환율이 바뀌면 다시 그림
}) => {
  const { f, sheet } = row;
  const risk = Number(f.riskMarginPct || 0);
  const knitSpec = sheetKnitText(sheet);
  const c = useMemo(() => calculateCost(f), [f, calculateCost]);
  const fiberLabel = useMemo(() => fabricFiberLabel(f, yarnLibrary), [f, yarnLibrary]);
  const sym = viewMode === 'domestic' ? '￦' : '$';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden transition-shadow hover:shadow-md">
      <div className="p-4 border-b border-slate-100 flex justify-between items-start cursor-pointer bg-slate-50/50" onClick={onToggleExpand}>
        <div>
          <div className="font-extrabold text-slate-800 text-lg uppercase tracking-tight flex items-center gap-1.5">
            {f.article}
            {Number(f.widthCut) > Number(f.widthFull) && (
              <span title="오류: 내폭이 외폭보다 큽니다" className="text-sm cursor-help text-red-500">🚨</span>
            )}
            {risk > 0 && <span className="text-[10px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1 py-px normal-case">위험 +{risk}%</span>}
          </div>
          <div className="text-xs text-slate-500 font-medium">{f.itemName}</div>
          {/* 원가 확인 필요 — 터치 화면은 마우스 올리기가 없어 카드를 펼치면 사유 목록이 보임 */}
          {c.costWarnings?.length > 0 && <div className="mt-1"><CostWarningBadge warnings={c.costWarnings} /></div>}
          <div className="text-[11px] font-mono text-slate-400 mt-1.5 flex items-center gap-1.5">
            <span className="bg-slate-200/50 px-1.5 py-0.5 rounded">{f.widthCut}/{f.widthFull}"</span>
            <span className="bg-slate-200/50 px-1.5 py-0.5 rounded">{f.gsm}g</span>
          </div>
          {/* 설계서 (개발번호 · 바이어) / 설계서 없음 + [설계서 만들기] — PC 와 같은 부품 */}
          <div className="mt-1.5"><FabricSheetCell row={row} onOpenSheet={onOpenSheet} onMakeSheet={onMakeSheet} inline /></div>
          {sheet && (sheet.knitting?.factory || sheet.dyeing?.factory) && (
            <div className="text-[11px] mt-1 text-slate-600">
              {sheet.knitting?.factory && <span className="font-bold text-indigo-800">편직 {sheet.knitting.factory}{knitAlarm ? ' ⚠' : ''}</span>}
              {knitSpec && <span className="font-mono text-slate-500"> · {knitSpec}</span>}
              {sheet.dyeing?.factory && <span className="font-bold text-violet-800 ml-2">염색 {sheet.dyeing.factory}</span>}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-1.5">
            <button onClick={(e) => { e.stopPropagation(); onEdit(row); }} title={sheet ? '고치기 — 설계서 창' : '고치기 — 원가 계산기'} className="p-1.5 text-blue-600 bg-blue-50 border border-blue-100 rounded-lg shadow-sm active:scale-95 transition-all"><Edit2 className="w-4 h-4" /></button>
            <button onClick={(e) => { e.stopPropagation(); handleDeleteFabric(f.id); }} className="p-1.5 text-red-600 bg-red-50 border border-red-100 rounded-lg shadow-sm active:scale-95 transition-all"><Trash2 className="w-4 h-4" /></button>
          </div>
          {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400 mr-2 mt-1" /> : <ChevronDown className="w-4 h-4 text-slate-400 mr-2 mt-1" />}
        </div>
      </div>

      <div className="p-3 bg-white border-b border-slate-50 cursor-pointer" onClick={onToggleExpand}>
        <div className="flex flex-col gap-1.5 mb-3">
          <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold self-start mb-0.5">사용 원사 (Yarn Mix)</span>
          {fabricYarnMix(f, yarnLibrary).map((y, idx) => (
            <div key={idx} className="flex justify-between items-center bg-blue-50/50 text-blue-900 text-[11px] px-2 py-1 rounded border border-blue-100/50">
              <span className="truncate pr-2 font-medium tracking-tight h-full">{y.name}</span>
              <span className="font-extrabold shrink-0 text-blue-700">{y.ratio}%</span>
            </div>
          ))}
          {fiberLabel && <div className="text-[10px] font-bold text-slate-600 px-0.5" title="섬유 혼용률 (원사 섬유 조성 × 비율)">{fiberLabel}</div>}
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="bg-slate-50/50 rounded border border-slate-100 p-2">
            <div className="text-[10px] text-slate-400 text-center border-b border-slate-100 pb-0.5 mb-1 font-bold">편직 (난이도 · kg단가)</div>
            <div className="text-center font-mono text-[11px] font-bold text-indigo-700">{c.knitGrade?.name} <span className="font-normal text-indigo-400">정액 {fmtMan(c.knitGrade?.fixedFee)}</span></div>
            <div className="text-center font-mono text-[11px] font-bold text-slate-800 border-t border-slate-100 pt-1 mt-1">￦{num(c.knitKgRate)}/kg</div>
          </div>

          <div className="bg-slate-50/50 rounded border border-slate-100 p-2">
            <div className="text-[10px] text-slate-400 text-center border-b border-slate-100 pb-0.5 mb-1 font-bold">가공 (유형 · 염가공료 · 외관검사)</div>
            <div className="text-center text-[11px] font-bold text-orange-600">{c.processType?.name} <span className="font-normal">LOSS {c.processLossPct}%</span></div>
            <div className="text-center font-mono text-[11px] font-bold text-slate-800 border-t border-slate-100 pt-1 mt-1">￦{num(f.dyeingFee)}/kg</div>
            {/* 외관검사 검사소 (원가 설정의 검사소별 YD당 단가 — 2026-12-09) */}
            <div className="text-center text-[11px] font-bold text-slate-700 border-t border-slate-100 pt-1 mt-1 truncate" title="외관검사 검사소 · YD당 단가">외관 {c.visualInspector?.name} <span className="font-normal font-mono text-slate-500">￦{num(c.visualInspector?.perYd)}/yd</span></div>
          </div>
        </div>

        {/* 영업 기준원가 — 견적서 단가 구간 4칸 (기본 · 2K · 3K · 5K), 3K 강조 (위험마진은 머리에 작게 — 2026-12-13) */}
        <div className="grid grid-cols-4 gap-1 text-center bg-emerald-50/30 rounded-lg border border-emerald-100/50 p-1.5">
          {COST_TABLE_TIERS.map(t => (
            <div key={t.key} title={t.sub} className={t.main ? 'bg-white rounded border border-emerald-200 py-1' : 'py-1'}>
              <div className={`text-[10px] font-bold ${t.main ? 'text-emerald-700' : 'text-slate-500'}`}>{t.short}</div>
              <div className={`font-mono ${t.main ? 'text-sm font-extrabold text-emerald-700' : 'text-[11px] font-bold text-emerald-600'}`}>{sym}{num(c[t.key]?.[viewMode]?.finalCostYd, viewMode)}</div>
            </div>
          ))}
        </div>
        {/* 원단 MOQ · MCQ (2026-12-13 — 견적서 서차지 기준) */}
        <div className="mt-2"><FabricLotQtyLine q={fabricLotQty(c)} /></div>
      </div>

      {isExpanded && (
        <div className="p-4 bg-slate-50/80 space-y-3">
          <FabricSheetStrip row={row} knitAlarm={knitAlarm} onOpenSheet={onOpenSheet} onMakeSheet={onMakeSheet} />
          <CostWarningBox warnings={c.costWarnings} />
          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-sm">
            <h4 className="text-[11px] font-bold text-slate-700 mb-2.5 flex items-center gap-1.5"><Factory className="w-3.5 h-3.5 text-slate-400" /> 3,000YD 기준 생산 조건 (자동 계산)</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center"><span className="text-slate-500">생지 kg</span><span className="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">{num(c.tier3k.kg?.greige)} kg</span></div>
              <div className="flex justify-between items-center"><span className="text-slate-500">편직비</span><span className="font-mono font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{KNIT_FEE_MODE_LABEL[c.tier3k.knit?.mode]} {fmtMan(c.tier3k.knit?.total)}</span></div>
              <div className="flex justify-between items-center"><span className="text-slate-500">{c.finishingLossPct > 0 ? 'LOSS (가공 + 후가공 + 편직)' : 'LOSS (가공 + 편직)'}</span><span className="font-mono font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded">{c.processLossPct}%{c.finishingLossPct > 0 ? ` + ${c.finishingLossPct}%` : ''} + {c.tier3k.kg?.knitLossPct ?? 0}%</span></div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-sm">
            <h4 className="text-[11px] font-bold text-slate-700 mb-2.5 flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-rose-500" /> 위험 마진</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center"><span className="text-slate-500">위험 마진</span><span className="font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">{risk}%</span></div>
              <div className="text-[10px] text-slate-400 leading-tight">순원가에 가산 → 영업 기준원가. 판매마진은 견적에서 적용.</div>
            </div>
          </div>

          <div className="bg-slate-800 rounded-lg border border-slate-700 p-3 shadow-lg">
            <h4 className="text-[11px] font-bold text-slate-200 mb-2 flex justify-between items-center border-b border-slate-700/50 pb-2">
              <span className="flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5 text-blue-400" /> 구간별 단가표</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold ${viewMode === 'domestic' ? 'bg-blue-500/20 text-blue-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{viewMode === 'domestic' ? '내수' : '수출'}</span>
            </h4>
            <div className="grid grid-cols-4 text-center font-bold text-[10px] text-slate-400 pb-1.5 pt-1"><div>구간</div><div>순원가</div><div className="text-rose-400">위험마진</div><div className="text-emerald-400">영업원가</div></div>
            {/* 견적서 단가 구간과 같은 4줄 (기본 단가 = 1,000YD 원가 · 2,000 · 3,000 · 5,000YD — 2026-12-13) */}
            {COST_TABLE_TIERS.map(t => {
              const d = c[t.key]?.[viewMode] || {};
              const main = t.main;
              return (
                <div key={t.key} title={t.sub} className={`grid grid-cols-4 text-center font-mono py-1.5 items-center text-[10px] rounded ${main ? 'bg-slate-700 font-bold text-white shadow-inner' : 'text-slate-300'}`}>
                  <div className={`font-sans ${main ? 'text-blue-300' : 'text-slate-400'}`}>{t.short}</div>
                  <div>{sym}{num(d.totalCostYd, viewMode)}</div>
                  <div className={main ? 'text-rose-300' : 'text-rose-400'}>{sym}{num(d.riskAmtYd, viewMode)}</div>
                  <div className={main ? 'text-emerald-300' : 'text-emerald-400'}>{sym}{num(d.finalCostYd, viewMode)}</div>
                </div>
              );
            })}
          </div>
          {f.remarks && (
            <div className="text-xs text-yellow-800 bg-yellow-50 border border-yellow-200 p-2.5 rounded-lg leading-relaxed shadow-sm">
              <span className="font-bold flex items-center gap-1 mb-1 text-[10px] text-yellow-600 uppercase tracking-wider"><Info className="w-3 h-3" /> Note</span>
              {f.remarks}
            </div>
          )}
        </div>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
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
