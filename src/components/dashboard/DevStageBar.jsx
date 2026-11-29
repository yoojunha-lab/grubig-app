import React from 'react';
import { DEV_STAGE_SECTIONS } from '../../utils/devFlowModel';

// ============================================================
// 개발/설계 현황 — 단계 바로 가기 줄 (대표님 요청 2026-11-28 '한 페이지에서 각 단계를 나눠서 다 볼 수 있게')
//  의뢰 [의뢰 접수] [분석 중] [대기 중] [개발 확정] │ 설계서 [설계서 작성] │ 생산 현황 [샘플 진행]
//  칸마다 건수 (검색 · 담당자 · 지연/임박 거르기를 같이 셈) + 지연이 있으면 빨간 '지연 N'
//  누르면 아래 그 단계 칸으로 내려감 (접혀 있으면 펼침 — DevStatusPage.jumpToStage). 0건인 칸은 눌리지 않음 (2026-11-29)
//  right: 오른쪽 끝에 둘 것 (담당자 거르기 — 두 표에 같이 걸려서 여기)
//  (같은 날 처음 만든 '단계 탭'을 한 페이지 칸으로 바꾸면서 탭 → 바로 가기로)
// ============================================================

const GROUP_LABEL = { dev: '의뢰', sheet: '설계서', prod: '생산 현황' };
const DOT_CLS = { dev: 'bg-purple-500', sheet: 'bg-indigo-500', prod: 'bg-amber-500' };

// 묶음별로 (의뢰 · 설계서 · 생산 현황) — 좁은 화면에서 묶음 이름이 줄 끝에 혼자 남지 않게 묶음째 줄바꿈
const GROUPS = DEV_STAGE_SECTIONS.reduce((list, t) => {
  const last = list[list.length - 1];
  if (last && last.group === t.group) last.sections.push(t);
  else list.push({ group: t.group, sections: [t] });
  return list;
}, []);

export const DevStageBar = ({ counts = {}, onJump, right = null }) => (
  <div className="bg-white border border-slate-200 rounded-xl shadow-sm px-3 py-2.5">
    <div className="flex items-center gap-x-2 gap-y-1.5 flex-wrap">
      <span className="text-[11px] font-extrabold text-slate-600 mr-1">
        단계별 <span className="text-slate-400 font-bold">{counts.total?.count ?? 0}건</span>
      </span>
      {GROUPS.map((g, gi) => (
        <div key={g.group} className={`flex items-center gap-x-1 gap-y-1.5 flex-wrap ${gi > 0 ? 'sm:border-l sm:border-slate-200 sm:pl-2' : ''}`}>
          <span className="text-[10px] font-extrabold text-slate-400 mr-0.5">{GROUP_LABEL[g.group]}</span>
          {g.sections.map(t => {
            const c = counts[t.key] || { count: 0, overdue: 0 };
            const empty = !c.count;
            return (
              <button
                key={t.key}
                type="button"
                disabled={empty}
                onClick={() => onJump?.(t.key)}
                title={empty ? `${t.label} — 지금 이 단계에 있는 개발 건이 없어요` : `${t.label} 칸으로 내려가기 — ${t.hint}`}
                className={`px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${empty ? 'text-slate-400 cursor-default' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${empty ? 'bg-slate-200' : DOT_CLS[t.group]}`} aria-hidden="true" />
                {t.label}
                <span className={`text-[11px] font-extrabold px-1.5 rounded-full ${empty ? 'bg-slate-50 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{c.count}</span>
                {c.overdue > 0 && (
                  <span className="text-[10px] font-extrabold px-1 rounded bg-red-500 text-white" title={`납기가 지난 개발 건 ${c.overdue}건`}>지연 {c.overdue}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
      {right && <div className="ml-auto flex items-center gap-1.5 pl-2">{right}</div>}
    </div>
  </div>
);
