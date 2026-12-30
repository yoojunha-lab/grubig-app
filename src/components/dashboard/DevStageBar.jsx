import React from 'react';
import { DEV_STAGE_SECTIONS } from '../../utils/devFlowModel';

// ============================================================
// 개발/설계 현황 — 단계 줄 (대표님 요청 2026-11-28 '한 페이지에서 각 단계를 나눠서 다 볼 수 있게')
//  의뢰 [의뢰 접수] [분석 중] [대기 중] [개발 확정] │ 설계서 [설계서 작성] │ 생산 현황 [샘플 진행] …… [지연] [임박] [오늘 신규]
//  왼쪽: 단계마다 건수 (찾기 · 담당자 · 지연/임박 거르기를 같이 셈) + 지연이 있으면 빨간 '지연 N' — 누르면 아래 그 칸으로 내려감
//        (접혀 있으면 펼침 — DevStatusPage.jumpToStage). 0건인 칸은 안 눌림 (2026-11-29)
//  오른쪽 alerts: 급한 것만 보기 — 누르면 그것만, 다시 누르면 전체 (예전 위쪽 큰 숫자 칸 5개를 이 줄로 — 2026-12-30)
//  휴대폰: 한 줄에 셋씩
// ============================================================

const GROUP_LABEL = { dev: '의뢰', sheet: '설계서', prod: '생산 현황' };
const DOT_CLS = { dev: 'bg-purple-500', sheet: 'bg-indigo-500', prod: 'bg-amber-500' };
const ALERT_CLS = {
  red: { on: 'bg-red-500 border-red-500 text-white', off: 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100' },
  orange: { on: 'bg-orange-500 border-orange-500 text-white', off: 'bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100' },
  blue: { on: 'bg-blue-600 border-blue-600 text-white', off: 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100' },
};

// 묶음별로 (의뢰 · 설계서 · 생산 현황) — 좁은 화면에서 묶음 이름이 줄 끝에 혼자 남지 않게 묶음째 줄바꿈
const GROUPS = DEV_STAGE_SECTIONS.reduce((list, t) => {
  const last = list[list.length - 1];
  if (last && last.group === t.group) last.sections.push(t);
  else list.push({ group: t.group, sections: [t] });
  return list;
}, []);

/**
 * @param {Object}   counts   devStageCounts 결과 { 단계: { count, overdue } }
 * @param {number}   awaiting 샘플 진행 가운데 '아이템화 대기' 수
 * @param {Function} onJump   (단계 key) => 그 칸으로 내려가기
 * @param {Array}    alerts   [{ key, label, n, on, tone: 'red'|'orange'|'blue', title, onClick }]
 */
export const DevStageBar = ({ counts = {}, awaiting = 0, onJump, alerts = [] }) => (
  <div className="mb-2 bg-white border border-slate-200 rounded-lg p-1 md:px-2 grid grid-cols-3 gap-1 md:flex md:flex-wrap md:items-center">
    {GROUPS.map((g, gi) => (
      <div key={g.group} className={`contents md:flex md:items-center md:gap-0.5 ${gi > 0 ? 'md:border-l md:border-slate-200 md:pl-2' : ''}`}>
        <span className="hidden xl:inline text-[11px] font-extrabold text-slate-400 mr-0.5 whitespace-nowrap">{GROUP_LABEL[g.group]}</span>
        {g.sections.map(t => {
          const c = counts[t.key] || { count: 0, overdue: 0 };
          const empty = !c.count;
          return (
            <button key={t.key} type="button" disabled={empty} onClick={() => onJump?.(t.key)}
              title={empty ? `${t.label} — 지금 이 단계에 있는 개발 건이 없어요` : `${t.label} 칸으로 내려가기 — ${t.hint}`}
              className={`h-7 px-1.5 rounded-md text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${empty ? 'text-slate-400 cursor-default' : 'text-slate-700 hover:bg-slate-100'}`}>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${empty ? 'bg-slate-200' : DOT_CLS[t.group]}`} aria-hidden="true" />
              {t.label}
              <span className={`text-[11px] font-extrabold px-1.5 rounded-full ${empty ? 'bg-slate-50 text-slate-400' : 'bg-slate-100 text-slate-700'}`}>{c.count}</span>
              {c.overdue > 0 && <span className="hidden md:inline text-[10px] font-extrabold px-1 rounded bg-red-500 text-white" title={`납기가 지난 개발 건 ${c.overdue}건`}>지연 {c.overdue}</span>}
              {t.key === 'sample' && awaiting > 0 && (
                <span className="hidden md:inline text-[10px] font-extrabold px-1 rounded border bg-amber-50 text-amber-800 border-amber-300" title="샘플은 끝났는데 아직 아이템화 · Drop 을 안 정한 것">아이템화 대기 {awaiting}</span>
              )}
            </button>
          );
        })}
      </div>
    ))}
    {alerts.length > 0 && (
      <div className="contents md:flex md:items-center md:gap-1 md:ml-auto">
        {alerts.map(a => (
          <button key={a.key} type="button" aria-pressed={a.on} disabled={!a.n && !a.on} onClick={a.onClick} title={a.on ? `${a.label}만 보는 중 — 다시 누르면 전체` : a.title}
            className={`h-7 px-2 rounded-md border text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${a.on ? ALERT_CLS[a.tone].on : a.n ? ALERT_CLS[a.tone].off : 'bg-white border-slate-200 text-slate-400 cursor-default'}`}>
            {a.label} <span className="font-extrabold">{a.n}</span>
          </button>
        ))}
      </div>
    )}
  </div>
);
