// ============================================================
// 원단 목록 — 원단 MOQ · MCQ 표시 (PC 칸 · 휴대폰 카드 · 펼친 칸 공용, 2026-12-13)
//  값은 원가 엔진(fabricRowModel.fabricLotQty) — 견적서·가견적서와 같음. 직접 넣은 값에는 '직접'
//  생지 러닝 아이템이면 MOQ '없음' (마우스를 올리면 누가 · 언제 켰는지)
//   켜고 끄는 곳은 설계서 '단가' 탭 한 곳 (2026-12-18 — 예전엔 여기 [생지 러닝] 체크로 바로 저장했음)
// ============================================================
import React from 'react';
import { num } from '../../utils/helpers';
import { GREIGE_RUNNING_HELP } from '../../constants/quote';
import { greigeRunningLogText } from './fabricRowModel';

const ManualTag = ({ autoYd }) => (
  <span className="text-[10px] font-sans font-bold text-indigo-600 ml-0.5" title={`설계서 '단가' 탭에 직접 넣은 값 (자동 ${num(autoYd)} YD)`}>직접</span>
);

const valueText = (v) => (v > 0 ? num(v) : '—');

/** 원단 MOQ (원단 총수량 YD) — 생지 러닝이면 '없음' + 설명 · 마지막 기록 */
export const MoqValue = ({ q, log }) => {
  if (!q.greigeRunning) return <>{valueText(q.moqYd)}{q.moqManual && <ManualTag autoYd={q.moqAutoYd} />}</>;
  const last = greigeRunningLogText(log);
  return (
    <b className="font-sans text-teal-700" title={`${GREIGE_RUNNING_HELP}. 설계서 '단가' 탭에서 바꿔요${last ? `\n마지막: ${last}` : ''}`}>없음</b>
  );
};

/** 원단 MCQ (컬러당 YD) */
export const McqValue = ({ q }) => <>{valueText(q.mcqYd)}{q.mcqManual && <ManualTag autoYd={q.mcqAutoYd} />}</>;
