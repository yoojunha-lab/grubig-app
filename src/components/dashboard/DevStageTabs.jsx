import React from 'react';
import { Info } from 'lucide-react';
import { DEV_STAGE_TABS, devStageTabMeta } from '../../utils/devFlowModel';

// ============================================================
// 개발/설계 현황 — 단계 탭 (대표님 요청 2026-11-28 '개발 의뢰 현황을 각 단계별로 나눠서 볼 수 있게')
//  [전체] │ 의뢰 [의뢰 접수] [분석 중] [대기 중] [개발 확정] │ 설계서 [설계서 작성] [EZ-TEX 등록] │ 생산 현황 [샘플 진행]
//  탭마다 숫자 (검색 · 담당자 · 지연/임박 거르기를 같이 셈) + 지연이 있으면 빨간 '지연 N'
//  아래 한 줄: 그 단계에서 할 일 · 다음 단계로 가는 버튼 (devFlowModel.DEV_STAGE_TABS hint)
//  right: 오른쪽 끝에 둘 것 (담당자 거르기 — 샘플 진행 탭에서도 보이게 표 머리에서 옮김)
//  탭 모양은 LAB-DIP [진행중 · 컨펌대기중 · 완료] 탭과 같음
// ============================================================

const GROUP_LABEL = { dev: '의뢰', sheet: '설계서', prod: '생산 현황' };
const ACTIVE_CLS = {
  all: 'bg-slate-800 text-white',
  dev: 'bg-purple-600 text-white',
  sheet: 'bg-indigo-600 text-white',
  prod: 'bg-amber-500 text-white',
};

// 탭을 묶음별로 (전체 · 의뢰 · 설계서 · 생산 현황) — 좁은 화면에서 묶음 이름이 줄 끝에 혼자 남지 않게 묶음째 줄바꿈
const GROUPS = DEV_STAGE_TABS.reduce((list, t) => {
  const last = list[list.length - 1];
  if (last && last.group === t.group) last.tabs.push(t);
  else list.push({ group: t.group, tabs: [t] });
  return list;
}, []);

export const DevStageTabs = ({ value = 'all', counts = {}, onChange, right = null }) => {
  const current = devStageTabMeta(value);
  const tabButton = (t) => {
    const c = counts[t.key] || { count: 0, overdue: 0 };
    const active = value === t.key;
    const empty = !c.count;
    return (
      <button
        key={t.key}
        type="button"
        onClick={() => onChange?.(t.key)}
        aria-pressed={active}
        title={t.hint}
        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${active ? ACTIVE_CLS[t.group] : empty ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-700 hover:bg-slate-100'}`}
      >
        {t.label}
        <span className={`text-[11px] font-extrabold px-1.5 rounded-full ${active ? 'bg-white/25' : empty ? 'bg-slate-50 text-slate-300' : 'bg-slate-100 text-slate-500'}`}>{c.count}</span>
        {c.overdue > 0 && (
          <span className="text-[10px] font-extrabold px-1 rounded bg-red-500 text-white" title={`납기가 지난 개발 건 ${c.overdue}건`}>지연 {c.overdue}</span>
        )}
      </button>
    );
  };
  return (
    <div id="dev-stage-tabs" className="bg-white border border-slate-200 rounded-xl shadow-sm px-3 py-2.5 scroll-mt-4">
      <div className="flex items-center gap-x-2 gap-y-1.5 flex-wrap">
        {GROUPS.map(g => (
          <div key={g.group} className={`flex items-center gap-x-1 gap-y-1.5 flex-wrap ${g.group !== 'all' ? 'sm:border-l sm:border-slate-200 sm:pl-2' : ''}`}>
            {GROUP_LABEL[g.group] && <span className="text-[10px] font-extrabold text-slate-400 mr-0.5">{GROUP_LABEL[g.group]}</span>}
            {g.tabs.map(tabButton)}
          </div>
        ))}
        {right && <div className="ml-auto flex items-center gap-1.5 pl-2">{right}</div>}
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500 flex items-start gap-1 leading-snug">
        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-px" />
        <span>{value !== 'all' && <b className="text-slate-700 mr-1.5">{current.label}</b>}{current.hint}</span>
      </p>
    </div>
  );
};
