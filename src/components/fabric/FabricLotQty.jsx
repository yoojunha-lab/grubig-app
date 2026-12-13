// ============================================================
// 원단 목록 — 원단 MOQ · MCQ 표시 (PC 행 칸 · 모바일 카드 한 줄 공용, 2026-12-13)
//  값은 원가 엔진(fabricRowModel.fabricLotQty) — 견적서·가견적서와 같음. 직접 넣은 값에는 '직접'
//  [생지 러닝] 체크 (2026-12-13 7차): 켜면 MOQ 없음 · 견적서는 수량 상관없이 2,000YD 단가부터 (useFabric.handleToggleGreigeRunning
//   — 확인 뒤 바로 저장). 체크하는 곳은 여기 한 곳 (원가 계산기 · 설계서 MOQ 칸에는 표시만)
// ============================================================
import React from 'react';
import { num, todayLocalISO } from '../../utils/helpers';

const ManualTag = ({ autoYd }) => (
  <span className="text-[10px] font-bold text-indigo-600 ml-0.5" title={`원가 계산기 · 설계서에 직접 넣은 값 (자동 ${num(autoYd)} YD)`}>직접</span>
);

const valueText = (v) => (v > 0 ? num(v) : '—');

/** 생지 러닝 켜고 끈 기록 — '켬 — 하유준 · 2026-12-13' (날짜는 이 컴퓨터 날짜로, 없으면 '') */
const runningLogText = (log) => {
  if (!log?.at) return '';
  const d = new Date(log.at);
  const day = Number.isNaN(d.getTime()) ? String(log.at).slice(0, 10) : todayLocalISO(d);
  return `${log.on ? '켬' : '끔'} — ${[log.by, day].filter(Boolean).join(' · ')}`;
};

/** [생지 러닝] 체크 — 줄을 펼치지 않게 (줄 누르면 펼침) */
const GreigeRunningCheck = ({ on, log, onToggle, className = '' }) => (
  <label
    onClick={(e) => e.stopPropagation()}
    className={`inline-flex items-center gap-1 cursor-pointer select-none font-sans text-[10px] font-bold rounded px-1 py-px border ${on ? 'text-teal-800 bg-teal-100 border-teal-300' : 'text-slate-500 bg-white border-slate-200 hover:border-teal-300'} ${className}`}
    title={`생지 러닝 아이템 — 생지를 크게 짜 두고 파는 원단. 켜면 견적서는 MOQ 없음 · 수량 상관없이 2,000YD 단가부터 (컬러당 MCQ보다 적을 때만 MCQ 서차지), 1,000YD 이하 오더는 시험성적서 비용 별도. 누르면 확인 뒤 바로 저장${runningLogText(log) ? `\n마지막: ${runningLogText(log)}` : ''}`}
  >
    <input type="checkbox" className="w-3 h-3 accent-teal-600" checked={on} onChange={(e) => onToggle?.(e.target.checked)} />
    생지 러닝
  </label>
);

/** PC 표 칸 — 두 줄 (MOQ / MCQ) + [생지 러닝] 체크 */
export const FabricLotQtyCell = ({ q, log, onToggleGreigeRunning }) => (
  <div className="flex flex-col items-end gap-0.5 font-mono text-[12px] whitespace-nowrap" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지. 원가 계산기 · 설계서에서 고침 (비우면 자동)">
    <div>
      <span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MOQ</span>
      {q.greigeRunning
        ? <b className="font-sans text-teal-700">없음</b>
        : <><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</>}
    </div>
    <div><span className="font-sans text-[10px] font-bold text-slate-500 mr-1">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}</div>
    {onToggleGreigeRunning && <GreigeRunningCheck on={q.greigeRunning} log={log} onToggle={onToggleGreigeRunning} className="mt-0.5" />}
  </div>
);

/** 모바일 카드 한 줄 — 'MOQ 1,000 · MCQ 300 YD' + [생지 러닝] 체크 */
export const FabricLotQtyLine = ({ q, log, onToggleGreigeRunning }) => (
  <div className="flex items-center justify-center flex-wrap gap-1 text-[11px] font-mono text-slate-600" title="원단 MOQ(원단 총수량) · MCQ(컬러당) — 이보다 적으면 견적서 서차지">
    <span className="font-sans font-bold text-slate-500">MOQ</span>
    {q.greigeRunning
      ? <b className="font-sans text-teal-700">없음</b>
      : <><b className="text-teal-700">{valueText(q.moqYd)}</b>{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</>}
    <span className="text-slate-300 mx-0.5">·</span>
    <span className="font-sans font-bold text-slate-500">MCQ</span><b className="text-orange-600">{valueText(q.mcqYd)}</b>{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}
    <span className="font-sans text-slate-500">YD</span>
    {onToggleGreigeRunning && <GreigeRunningCheck on={q.greigeRunning} log={log} onToggle={onToggleGreigeRunning} className="ml-1" />}
  </div>
);
