// ============================================================
// 원단 목록 — 원단 MOQ · MCQ 표시 (PC 행 칸 · 모바일 카드 한 줄 공용, 2026-12-13)
//  값은 원가 엔진(fabricRowModel.fabricLotQty) — 견적서·가견적서와 같음. 직접 넣은 값에는 '직접'
// ============================================================
import React from 'react';
import { num } from '../../utils/helpers';

const ManualTag = ({ autoYd }) => (
  <span className="text-[10px] font-bold text-indigo-600 ml-0.5" title={`원가 계산기 · 설계서에 직접 넣은 값 (자동 ${num(autoYd)} YD)`}>직접</span>
);

const valueText = (v) => (v > 0 ? num(v) : '—');

/** PC 표 칸 — 두 줄 (MOQ / MCQ) */
export const FabricLotQtyCell = ({ q }) => (
  <div className="flex flex-col items-end gap-0.5 font-mono text-[12px] whitespace-nowrap" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지. 원가 계산기 · 설계서에서 고침 (비우면 자동)">
    <div><span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MOQ</span><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</div>
    <div><span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}</div>
  </div>
);

/** 모바일 카드 한 줄 — 'MOQ 1,000 · MCQ 300 YD' */
export const FabricLotQtyLine = ({ q }) => (
  <div className="flex items-center justify-center gap-1 text-[11px] font-mono text-slate-600" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지">
    <span className="font-sans font-bold text-slate-500">MOQ</span><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}
    <span className="text-slate-300 mx-0.5">·</span>
    <span className="font-sans font-bold text-slate-500">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}
    <span className="font-sans text-slate-500">YD</span>
  </div>
);
