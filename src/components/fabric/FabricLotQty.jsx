// ============================================================
// 원단 목록 — 원단 MOQ · MCQ 표시 (PC 행 칸 · 모바일 카드 한 줄 공용, 2026-12-13)
//  값은 원가 엔진(fabricRowModel.fabricLotQty) — 견적서·가견적서와 같음. 직접 넣은 값에는 '직접'
//  생지 러닝 아이템이면 MOQ '없음' (마우스를 올리면 누가 · 언제 켰는지)
//   켜고 끄는 곳은 설계서 '단가' 탭 한 곳 (2026-12-18 — 예전엔 여기 [생지 러닝] 체크로 바로 저장했음)
// ============================================================
import React from 'react';
import { num } from '../../utils/helpers';
import { GREIGE_RUNNING_HELP } from '../../constants/quote';
import { greigeRunningLogText } from './fabricRowModel';

const ManualTag = ({ autoYd }) => (
  <span className="text-[10px] font-bold text-indigo-600 ml-0.5" title={`설계서 '단가' 탭에 직접 넣은 값 (자동 ${num(autoYd)} YD)`}>직접</span>
);

const valueText = (v) => (v > 0 ? num(v) : '—');

/** 생지 러닝 MOQ '없음' — 설명 + 마지막 기록 */
const RunningMoq = ({ log }) => {
  const last = greigeRunningLogText(log);
  return (
    <b className="font-sans text-teal-700" title={`${GREIGE_RUNNING_HELP}. 설계서 '단가' 탭에서 바꿔요${last ? `\n마지막: ${last}` : ''}`}>없음</b>
  );
};

/** PC 표 칸 — 두 줄 (MOQ / MCQ) */
export const FabricLotQtyCell = ({ q, log }) => (
  <div className="flex flex-col items-end gap-0.5 font-mono text-[12px] whitespace-nowrap" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지. 설계서 '단가' 탭에서 고침 (비우면 자동)">
    <div>
      <span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MOQ</span>
      {q.greigeRunning
        ? <RunningMoq log={log} />
        : <><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</>}
    </div>
    <div><span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}</div>
  </div>
);

/** 모바일 카드 한 줄 — 'MOQ 1,000 · MCQ 300 YD' */
export const FabricLotQtyLine = ({ q, log }) => (
  <div className="flex items-center justify-center flex-wrap gap-1 text-[11px] font-mono text-slate-600" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지">
    <span className="font-sans font-bold text-slate-500">MOQ</span>
    {q.greigeRunning
      ? <RunningMoq log={log} />
      : <><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</>}
    <span className="text-slate-300 mx-0.5">·</span>
    <span className="font-sans font-bold text-slate-500">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}
    <span className="font-sans text-slate-500">YD</span>
  </div>
);
