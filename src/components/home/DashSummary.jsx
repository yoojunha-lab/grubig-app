import React from 'react';
import { LayoutGrid, Bell, ClipboardList, Filter } from 'lucide-react';
import { DASH_LANES, DASH_CHIPS, DASH_STATE_ROWS } from '../../utils/dashboardModel';
import { PRODUCTION_SCREENS } from '../../constants/production';

// ============================================================
// 홈 대시보드 위 두 칸 (대표님 요청 2026-12-20 'EZ-TEX 의뢰서 현황처럼 — 두 칸 · 한 번에')
//  · 공정 현황 (DashMatrix): 칸(원사 · 편직 · L/D · 염가공 · 컨펌·성적서 · 외관검사 · 출고) × 진행중 · 대기 · 늦음 숫자
//      숫자를 누르면 아래에 그 칸 · 그 줄만 (한 번 더 누르면 풀기) · 칸 이름 = 그 칸 전체 · 합계 = 모든 칸
//  · 확인할 것 (DashAlertCards): 늦음 · 멈춤·주의 · 불량·리젝 · 7일 안 예정 · 납기 D-7 · 마무리 안 됨 — 큰 숫자 카드
//  · 색: 진행중 파랑 · 대기 회색 · 늦음 빨강 (아래 줄 · 칩과 같은 색)
// ============================================================

const STATE_TONE = {
  blue: { num: 'text-blue-700', label: 'text-blue-700' },
  slate: { num: 'text-slate-600', label: 'text-slate-600' },
  red: { num: 'text-red-600', label: 'text-red-600' },
};
const CARD_TONE = {
  red: { text: 'text-red-700', on: 'bg-red-600 border-red-600 text-white', off: 'bg-white border-red-200 hover:bg-red-50' },
  amber: { text: 'text-amber-800', on: 'bg-amber-500 border-amber-500 text-white', off: 'bg-white border-amber-200 hover:bg-amber-50' },
  rose: { text: 'text-rose-700', on: 'bg-rose-600 border-rose-600 text-white', off: 'bg-white border-rose-200 hover:bg-rose-50' },
  blue: { text: 'text-blue-700', on: 'bg-blue-600 border-blue-600 text-white', off: 'bg-white border-blue-200 hover:bg-blue-50' },
  violet: { text: 'text-violet-700', on: 'bg-violet-600 border-violet-600 text-white', off: 'bg-white border-violet-200 hover:bg-violet-50' },
  emerald: { text: 'text-emerald-700', on: 'bg-emerald-600 border-emerald-600 text-white', off: 'bg-white border-emerald-200 hover:bg-emerald-50' },
};

const PanelHead = ({ icon: Icon, title, hint }) => (
  <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
    <Icon className="w-4 h-4 text-teal-600 shrink-0" />
    <h3 className="text-sm font-extrabold text-slate-800 shrink-0">{title}</h3>
    {hint && <span className="text-[11px] text-slate-500 truncate">{hint}</span>}
  </div>
);

/** 공정 현황 — 칸 × 진행중 · 대기 · 늦음 (숫자를 누르면 그 칸 · 그 줄만) */
export const DashMatrix = ({ matrix, laneKey = '', chipKey = '', onPick }) => {
  const cols = [...DASH_LANES.map(l => ({ key: l.key, label: l.label, dot: l.dot })), { key: 'all', label: '합계', dot: '' }];
  const pick = (lane, chip) => {
    const same = laneKey === lane && chipKey === chip;
    onPick(same ? { lane: '', chip: '' } : { lane, chip });
  };
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <PanelHead icon={LayoutGrid} title="공정 현황" hint="숫자를 누르면 아래에 그 칸 · 그 줄만 (한 번 더 누르면 풀기)" />
      <div className="p-2 overflow-x-auto">
        <table className="w-full table-fixed border-collapse min-w-[560px]">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="w-[54px]" />
              {cols.map(c => {
                const lane = c.key === 'all' ? '' : c.key;
                const on = c.key !== 'all' && laneKey === lane && !chipKey;
                return (
                  <th key={c.key} className={`px-0.5 py-1 ${c.key === 'all' ? 'border-l border-slate-200' : ''}`}>
                    <button
                      type="button"
                      onClick={() => pick(lane, '')}
                      title={c.key === 'all' ? '모든 칸 보기' : `${c.label} 칸만 보기`}
                      className={`w-full flex items-center justify-center gap-1 px-1 py-0.5 rounded text-[11px] font-extrabold truncate ${on ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      {c.dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${c.dot}`} />}
                      <span className="truncate">{c.label}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {DASH_STATE_ROWS.map(s => {
              const tone = STATE_TONE[s.tone] || STATE_TONE.slate;
              return (
                <tr key={s.key} className="border-b border-slate-100 last:border-b-0">
                  <th className="px-1 py-0.5 text-left">
                    <button type="button" onClick={() => pick('', s.key)} title={s.help}
                      className={`w-full text-left px-1 py-0.5 rounded text-xs font-extrabold ${!laneKey && chipKey === s.key ? 'bg-slate-800 text-white' : `${tone.label} hover:bg-slate-100`}`}>
                      {s.label}
                    </button>
                  </th>
                  {cols.map(c => {
                    const lane = c.key === 'all' ? '' : c.key;
                    const n = matrix?.[c.key]?.[s.key] || 0;
                    const on = laneKey === lane && chipKey === s.key;
                    return (
                      <td key={c.key} className={`px-0.5 py-0.5 ${c.key === 'all' ? 'border-l border-slate-200 bg-slate-50/60' : ''}`}>
                        <button
                          type="button"
                          onClick={() => pick(lane, s.key)}
                          disabled={!n && !on}
                          title={`${c.label} · ${s.label} ${n}건`}
                          className={`w-full h-8 rounded-md font-mono tabular-nums ${on
                            ? 'bg-teal-600 text-white text-lg font-extrabold shadow-sm'
                            : n ? `${tone.num} text-lg font-extrabold hover:bg-slate-100` : 'text-slate-400 text-sm cursor-default'}`}
                        >
                          {n}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

/**
 * 지금 거르는 중 — '염가공 · 늦음만 — 7줄 [풀기]' (PC · 휴대폰 공용)
 *  labels: ['염가공', '늦음'] · count: 보이는 줄 수 · onClear: [풀기] · compact: 휴대폰(한 줄 꽉 · 조금 큰 글자)
 */
export const DashFilterBadge = ({ labels = [], count = 0, onClear, compact = false }) => {
  const text = labels.filter(Boolean).join(' · ');
  if (!text) return null;
  return (
    <span className={`flex items-center gap-1.5 rounded-lg bg-teal-50 border border-teal-200 font-bold text-teal-800 ${compact ? 'w-full px-3 py-1.5 text-[13px]' : 'pl-2 pr-1 py-0.5 text-xs'}`}>
      <Filter className={`shrink-0 ${compact ? 'w-4 h-4' : 'w-3.5 h-3.5'}`} />
      <span className="truncate">{text}만 — <span className="font-mono">{count}</span>줄</span>
      <button type="button" onClick={onClear}
        className={`shrink-0 rounded bg-white border border-teal-200 text-teal-700 hover:bg-teal-100 ${compact ? 'ml-auto px-2 py-0.5 text-xs' : 'ml-1 px-1.5 py-0.5 text-[11px]'}`}>
        풀기
      </button>
    </span>
  );
};

/**
 * 확인할 것 — 늦음 · 멈춤·주의 · 불량·리젝 · 7일 안 예정 · 납기 D-7 · 마무리 안 됨 (큰 숫자 카드 — 누르면 그 줄만)
 *  compact: 휴대폰 — 두 칸 · 설명 줄 없음 (설명은 길게 누르면)
 */
export const DashAlertCards = ({ counts = {}, chipKey = '', closing = {}, onHold = 0, onPick, onOpenClosing, compact = false }) => {
  // 마무리 안 됨 — 생산 현황이 메인 / 샘플 화면으로 나뉘어서(2026-12-30), 둘 다 있으면 카드 안에서 [메인 N] [샘플 N]을 고름
  const closingScreens = PRODUCTION_SCREENS.filter(s => closing[s.key] > 0);
  const cards = [
    ...DASH_CHIPS.map(c => ({ ...c, n: counts[c.key] || 0, on: chipKey === c.key, onClick: () => onPick(chipKey === c.key ? '' : c.key) })),
    {
      key: 'closing', label: '마무리 안 됨', tone: 'emerald', on: false,
      n: closingScreens.reduce((sum, s) => sum + closing[s.key], 0),
      onClick: () => onOpenClosing?.((closingScreens[0] || PRODUCTION_SCREENS[0]).key),
      split: closingScreens.length > 1 ? closingScreens : null,
      help: '출고는 끝났는데 원사재고정리 · EZTEX 재고정리 · EZTEX 종결이 남은 오더 — 생산 현황 [마무리 안 됨]으로',
      icon: ClipboardList,
    },
  ];
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <PanelHead icon={Bell} title="확인할 것" hint={compact ? '누르면 그 줄만' : `카드를 누르면 아래에 그 줄만${onHold > 0 ? ` · 보류 오더 ${onHold}개는 빼고 봐요` : ''}`} />
      <div className={`p-2 grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {cards.map(c => {
          const tone = CARD_TONE[c.tone] || CARD_TONE.blue;
          if (c.split) {
            return (
              <div key={c.key} title={c.help} className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${tone.off}`}>
                <span className={`min-w-0 flex items-center gap-1 ${compact ? 'text-[13px]' : 'text-xs'} font-extrabold ${tone.text}`}>
                  <c.icon className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{c.label}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {c.split.map(s => (
                    <button key={s.key} type="button" onClick={() => onOpenClosing?.(s.key)} title={`${s.title} [마무리 안 됨] 열기`}
                      className={`flex items-baseline gap-1 px-1.5 py-1 rounded-md border border-emerald-300 bg-white hover:bg-emerald-100 text-[11px] font-extrabold ${tone.text}`}>
                      {s.label} <span className="font-mono tabular-nums text-base leading-none">{closing[s.key]}</span>
                    </button>
                  ))}
                </span>
              </div>
            );
          }
          return (
            <button
              key={c.key}
              type="button"
              onClick={c.onClick}
              aria-pressed={c.on}
              title={c.help}
              className={`flex ${compact ? 'items-center' : 'items-end'} justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left ${c.on ? tone.on : tone.off} ${!c.n && !c.on ? 'opacity-60' : ''}`}
            >
              <span className="min-w-0">
                <span className={`flex items-center gap-1 ${compact ? 'text-[13px]' : 'text-xs'} font-extrabold ${c.on ? 'text-white' : tone.text}`}>
                  {c.icon && <c.icon className="w-3.5 h-3.5" />}{c.label}
                </span>
                {!compact && <span className={`block text-[10px] truncate ${c.on ? 'text-white/80' : 'text-slate-500'}`}>{c.help}</span>}
              </span>
              <span className={`font-mono tabular-nums text-2xl font-extrabold leading-none ${c.on ? 'text-white' : c.n ? tone.text : 'text-slate-400'}`}>{c.n}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
