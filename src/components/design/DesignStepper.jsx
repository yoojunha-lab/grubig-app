import React from 'react';
import { Edit2, Check, Factory, Award, ChevronRight } from 'lucide-react';
import { DESIGN_STAGES, STAGE_COLORS } from '../../constants/common';

// ============================================================
// 설계서 단계 표시 — 설계서 작성 → 샘플 진행 → 아이템화 (설계서 창 머리판 안)
//  2026-12-18 대표님 "ui ux 좀 예쁘게" → 예전 큰 동그라미 3개(화면 폭 전체)를 한 줄 알약으로 줄임 (PC · 휴대폰 같은 모양)
//  onStageClick 이 있으면 누르면 그 단계로 (설계서 화면이 저장부터 물어봄) — 하는 일은 예전 그대로
// ============================================================

const ICON_MAP = { Edit2, Check, Factory, Award };

export const DesignStepper = ({ currentStage, onStageClick }) => {
  const currentIdx = DESIGN_STAGES.findIndex(s => s.key === currentStage);
  const clickable = typeof onStageClick === 'function';

  return (
    <div className="flex items-center gap-1 overflow-x-auto" aria-label="설계서 단계">
      {DESIGN_STAGES.map((stage, idx) => {
        const IconComp = ICON_MAP[stage.icon] || Edit2;
        const isCompleted = idx < currentIdx;
        const isCurrent = idx === currentIdx;
        const colors = STAGE_COLORS[stage.key] || STAGE_COLORS.draft;
        const pill = `shrink-0 inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-xs font-bold transition-colors ${
          isCurrent
            ? `${colors.bg} ${colors.text} ${colors.border}`
            : isCompleted
              ? 'bg-white text-emerald-700 border-emerald-200'
              : 'bg-white text-slate-500 border-slate-200'
        } ${clickable && !isCurrent ? 'hover:bg-slate-50 hover:border-slate-300' : ''}`;
        const dot = `w-5 h-5 rounded-full flex items-center justify-center ${
          isCompleted ? 'bg-emerald-500 text-white' : isCurrent ? 'bg-white/80' : 'bg-slate-100 text-slate-400'
        }`;
        const inner = (
          <>
            <span className={dot}>{isCompleted ? <Check className="w-3 h-3" strokeWidth={3} /> : <IconComp className="w-3 h-3" />}</span>
            {stage.label}
          </>
        );
        return (
          <React.Fragment key={stage.key}>
            {idx > 0 && <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${idx <= currentIdx ? 'text-emerald-400' : 'text-slate-300'}`} />}
            {clickable ? (
              <button type="button" onClick={() => onStageClick(stage.key)} className={pill}
                aria-current={isCurrent ? 'step' : undefined}
                title={isCurrent ? `지금 단계: ${stage.label}` : `'${stage.label}' 단계로 옮기기`}>
                {inner}
              </button>
            ) : (
              <span className={pill} aria-current={isCurrent ? 'step' : undefined}>{inner}</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
