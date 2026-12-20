import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Target, ArrowRight, Info } from 'lucide-react';
import { YarnPickField } from '../yarn/YarnPickerModal';
import {
  planResult, solveTargetCount, makeBlankPlan, MAX_PLANS, PLAN_ASSUMPTION, rowCountOf, yarnRowFilled, fmt,
} from '../../utils/swatchAnalysisModel';
import { unitAutoLabel } from '../../utils/yarnCount';
import { CountInput, CountMeaning, CountLabel, NumCell } from './AnalysisParts';

// ============================================================
// 번수 바꿔보기 — 설계안 (안 1 · 2 · 3) · 분석표 작성 창 · 설계서 옆 분석표 칸 공용 (2026-12-20)
//  대표님 요청: 분석한 원사 옆에 칸을 만들어 내가 쓸 원사의 번수를 넣어 보면서 설계 — 바뀌는 혼용률 %와 무게
//  계산은 swatchAnalysisModel.planResult (번수 · 루프장 · 드래프트 비율) · solveTargetCount (목표 g/yd → 번수)
//  compact = 설계서 옆 칸(좁은 폭) — 원사마다 카드 / 아니면 표
// ============================================================

const pctText = (n) => (n == null ? '' : `${fmt(n, 1)}%`);
const gText = (n) => (n == null ? '' : `${fmt(n, 1)}g`);
const deltaText = (oldV, newV) => {
  if (!oldV || newV == null) return '';
  const d = (newV / oldV - 1) * 100;
  if (Math.abs(d) < 0.05) return '그대로';
  return `${d > 0 ? '+' : ''}${fmt(d, 1)}%`;
};
const deltaTone = (oldV, newV) => (!oldV || newV == null || Math.abs(newV / oldV - 1) < 0.0005 ? 'text-slate-500'
  : newV > oldV ? 'text-rose-600' : 'text-blue-600');

// 설계 번수 단위 칸 빈 칸 글자 — 적은 글자에서 읽은 단위 · 비었으면 고른 · 적은 원사 이름에서 읽은 단위 · 아니면 분석 번수 단위 (2026-12-20 3차)
const planUnitLabel = (r, p) => {
  if (String(p.count || '').trim()) return unitAutoLabel(p.count, r.inheritUnit, '분석');
  // 원사 이름에 단위가 있으면 '(이름)', 이름에 단위가 없어서 분석 번수 단위로 읽었으면 '(분석)'
  if (r.newCount?.ok && r.newName) return `${r.newCount.unit} (${r.newCount.source === 'unit' ? '이름' : '분석'})`;
  return unitAutoLabel('', r.inheritUnit, '분석');
};
// 설계 번수 칸이 비었을 때 — 고른 · 적은 원사 이름에서 읽은 번수를 쓰면 자동 계산 칸 (하늘색 '= 60Nm' — common/autoCellStyle, 2026-12-20)
const planCountAuto = (r, p) => !String(p.count || '').trim() && !!r.newCount?.ok && !!(r.lib || r.typedName);
const nameCountText = (c) => `${c.ply > 1 ? `${c.ply}/` : ''}${fmt(c.count, 1)}${c.unit}`;
const planCountPh = (r, p, short = false) => (planCountAuto(r, p) ? `= ${nameCountText(r.newCount)}`
  : r.lib ? '고른 원사 이름에서' : r.typedName ? '적은 이름에서' : short ? '설계 번수' : '예: 150D · 1/60');
// 원사 고르는 창에서 비교할 분석 원사 (굵기 · 같은 섬유)
const basisOf = (r) => ({ label: [r.key, r.type, r.oldCountLabel].filter(Boolean).join(' '), denier: r.oldDenier, type: r.type });

//  pick · onPick: 보이는 설계안 번호를 밖에서 쥘 때 (설계서 옆 칸 — [분석표 값으로 채우기]가 지금 보이는 설계안을 씀). 안 주면 안에서
export const AnalysisPlanPanel = ({ analysis, plans = [], onChange, yarnLibrary = [], compact = false, pick: pickProp, onPick }) => {
  const [pickIn, setPickIn] = useState(0);
  const pick = pickProp ?? pickIn;
  const setPick = (i) => { setPickIn(i); onPick?.(i); };
  const [showExtraIn, setShowExtra] = useState(false);
  const idx = Math.min(pick, Math.max(0, plans.length - 1));
  const plan = plans[idx] || null;
  const res = useMemo(() => (plan ? planResult(analysis, plan, yarnLibrary) : null), [analysis, plan, yarnLibrary]);
  const hasExtra = !!plan && Object.values(plan.rows || {}).some(r => r?.loopCm || r?.draftFrom || r?.draftTo);
  const showExtra = showExtraIn || hasExtra;

  // 원사 줄 판단은 원사 표와 같은 규칙 (swatchAnalysisModel.yarnRowFilled)
  const activeCount = (analysis?.yarns || []).filter(yarnRowFilled).length;
  const setPlan = (patch) => onChange(plans.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  const setRow = (key, patch) => setPlan({ rows: { ...(plan.rows || {}), [key]: { ...(plan.rows?.[key] || {}), ...patch } } });
  // 설계 원사 — 원사 라이브러리에서 고르기(yarnId) · 직접 적기(yarnName) 둘 중 하나
  const pickYarn = (key, yarn) => setRow(key, { yarnId: yarn ? String(yarn.id) : '', yarnName: '' });
  const typeYarn = (key, name) => setRow(key, { yarnName: name, yarnId: '' });
  const addPlan = () => {
    if (plans.length >= MAX_PLANS) return;
    // 안 쓰는 번호로 (안 1을 지우고 다시 만들면 '안 2 · 안 2'로 겹치던 것 — 2026-12-20 디버깅)
    const used = new Set(plans.map(p => String(p.name || '').trim()));
    let no = 1;
    while (used.has(`안 ${no}`)) no += 1;
    onChange([...plans, makeBlankPlan(no)]);
    setPick(plans.length);
  };
  const removePlan = () => {
    if (!plan) return;
    if (!window.confirm(`'${plan.name}'을(를) 지울까요? (저장하면 없어져요)`)) return;
    onChange(plans.filter((_, i) => i !== idx));
    setPick(Math.max(0, idx - 1));
  };

  if (!activeCount) {
    return <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3 py-4 text-center">원사 표에 원사(사종 · 번수 · 사비률)를 적으면 번수를 바꿔볼 수 있어요.</p>;
  }

  const target = plan?.target || { gyd: '', key: '' };
  // 고른 원사 줄이 원사 표에서 비워졌으면 첫 원사로 (고르는 칸에 보이는 원사 = 계산하는 원사)
  const targetKey = (res?.rows.some(r => r.key === target.key) ? target.key : res?.rows[0]?.key) || '';
  const solved = plan && target.gyd ? solveTargetCount(analysis, plan, targetKey, target.gyd, yarnLibrary) : null;
  const targetRow = res?.rows.find(r => r.key === targetKey);
  const targetUnit = plan?.rows?.[targetKey]?.countUnit || targetRow?.newCount?.unit || rowCountOf((analysis.yarns || []).find(y => y.key === targetKey)).unit || 'D';

  return (
    <div className="space-y-2">
      {/* 설계안 고르기 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {plans.map((p, i) => (
          <button key={p.id || i} type="button" onClick={() => setPick(i)}
            className={`h-8 px-3 text-xs font-bold rounded-lg border transition-colors ${i === idx ? 'bg-sky-600 text-white border-sky-600 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
            {p.name || `안 ${i + 1}`}
          </button>
        ))}
        {plans.length < MAX_PLANS && (
          <button type="button" onClick={addPlan}
            className="h-8 px-2.5 text-xs font-bold rounded-lg border border-dashed border-sky-300 text-sky-700 bg-sky-50/60 hover:bg-sky-50 flex items-center gap-1"
            title={`설계안은 ${MAX_PLANS}개까지 — 나란히 비교하고 분석표에 저장돼요`}>
            <Plus className="w-3.5 h-3.5" /> 설계안
          </button>
        )}
        {plan && (
          <label className="ml-auto flex items-center gap-1 text-[11px] font-bold text-slate-600 cursor-pointer select-none"
            title="원사 무게는 루프장에 비례 · 스판은 드래프트에 반비례 — 비워 두면 '그대로'로 계산해요">
            <input type="checkbox" checked={showExtra} disabled={hasExtra} onChange={e => setShowExtra(e.target.checked)} className="accent-sky-600" />
            루프장 · 드래프트도
          </label>
        )}
      </div>

      {!plan ? (
        <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3 py-4 text-center">
          [+ 설계안]을 누르고 원사마다 <b className="text-slate-700">설계 번수</b>를 넣어 보세요 — 무게 · 혼용률 %가 바로 바뀌어요.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <input value={plan.name || ''} onChange={e => setPlan({ name: e.target.value })} placeholder="설계안 이름"
              className="w-28 h-8 px-2 text-xs font-bold border border-slate-200 rounded-lg outline-none focus:ring-1 ring-sky-400" />
            <input value={plan.memo || ''} onChange={e => setPlan({ memo: e.target.value })} placeholder="메모 (예: 울을 1/60Nm로 가볍게)"
              className="flex-1 min-w-[160px] h-8 px-2 text-xs border border-slate-200 rounded-lg outline-none focus:ring-1 ring-sky-400 placeholder-slate-400" />
            <button type="button" onClick={removePlan} title="이 설계안 지우기"
              className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {!res.rows.length ? (
            // 사중량 · 사비률이 하나도 없으면 바꿔볼 기준(원사마다 몇 %)이 없음 — 빈 표 대신 안내 (설계안 이름 · 지우기는 그대로 — 2026-12-20 디버깅)
            <div className="text-xs text-amber-800 bg-amber-50 border border-dashed border-amber-300 rounded-lg px-3 py-4 text-center">
              원사 표에 <b>사중량</b>이나 <b>사비률</b>을 적어야 번수를 바꿔볼 수 있어요 — 원사마다 몇 %인지가 기준이에요.
            </div>
          ) : (<>
          {compact ? (
            <div className="space-y-1.5">
              {res.rows.map(r => {
                const p = plan.rows?.[r.key] || {};
                return (
                  <div key={r.key} className={`border rounded-lg p-2 ${r.changed ? 'border-sky-200 bg-sky-50/40' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-baseline gap-1.5 text-xs">
                      <span className="font-mono font-extrabold text-slate-800">{r.key}</span>
                      <span className="font-bold text-slate-700 truncate">{r.type || '-'}</span>
                      <CountLabel text={r.oldCountText} unit={r.oldUnit} showDenier={false} className="text-slate-600 truncate" emptyText="" />
                      <span className="ml-auto font-mono text-[11px] text-slate-500 whitespace-nowrap">{gText(r.oldGyd)} {pctText(r.oldPct)}</span>
                    </div>
                    <div className="mt-1 grid grid-cols-[1fr_auto] gap-1.5 items-start">
                      <div className="space-y-1 min-w-0">
                        <YarnPickField yarns={yarnLibrary} value={p.yarnId || ''} typed={p.yarnName || ''} basis={basisOf(r)}
                          onPick={y => pickYarn(r.key, y)} onTyped={name => typeYarn(r.key, name)} placeholder="설계 원사 (직접 · 고르기)" />
                        <CountInput value={p.count} unit={p.countUnit} onChange={v => setRow(r.key, { count: v })} onUnitChange={u => setRow(r.key, { countUnit: u })}
                          placeholder={planCountPh(r, p, true)} autoLabel={planUnitLabel(r, p)} auto={planCountAuto(r, p)} />
                        {showExtra && <ExtraInputs row={r} planRow={p} oldLoop={r.oldLoop ? fmt(r.oldLoop, 2) : ''} onChange={patch => setRow(r.key, patch)} />}
                        {r.newCount?.ok && <CountMeaning parsed={r.newCount} showTriple={false} />}
                        {r.error && <p className="text-[10px] font-bold text-amber-700">{r.error}</p>}
                      </div>
                      <div className="text-right whitespace-nowrap pt-1">
                        <p className={`font-mono text-sm font-black ${r.changed ? 'text-sky-700' : 'text-slate-700'}`}>{gText(r.newGyd) || pctText(r.newPct)}</p>
                        {r.newGyd != null && <p className="font-mono text-[11px] font-bold text-slate-600">{pctText(r.newPct)}</p>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[900px] table-fixed text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200">
                    <th className="px-2 py-1.5 text-left w-10">사번</th>
                    <th className="px-2 py-1.5 text-left">사종</th>
                    <th className="px-2 py-1.5 text-left w-[112px]">분석 번수</th>
                    <th className="px-2 py-1.5 text-right w-[60px]">분석 %</th>
                    <th className="px-2 py-1.5 text-right w-[70px] border-r border-slate-200">분석 g/yd</th>
                    <th className="px-2 py-1.5 text-left w-[200px] bg-sky-50/70" title="원사 라이브러리에서 [고르기] · 목록에 없으면 이름을 직접 적어요 (비워도 돼요 — 번수만 바꿔 보기)">설계 원사 <span className="font-semibold text-slate-500">— 고르기 · 직접</span></th>
                    <th className="px-2 py-1.5 text-left w-[184px] bg-sky-50/70">설계 번수</th>
                    {showExtra && <th className="px-2 py-1.5 text-left w-[156px] bg-sky-50/70">루프장 · 드래프트</th>}
                    <th className="px-2 py-1.5 text-right w-[76px] bg-sky-50/70">설계 g/yd</th>
                    <th className="px-2 py-1.5 text-right w-[64px] bg-sky-50/70">설계 %</th>
                  </tr>
                </thead>
                <tbody>
                  {res.rows.map(r => {
                    const p = plan.rows?.[r.key] || {};
                    return (
                      <tr key={r.key} className={`border-b border-slate-100 align-top ${r.changed ? 'bg-sky-50/30' : ''}`}>
                        <td className="px-2 py-1.5 font-mono font-extrabold text-slate-800">{r.key}</td>
                        <td className="px-2 py-1.5 font-bold text-slate-700">{r.type || '-'}{r.color && <span className="block text-[10px] font-normal text-slate-500">{r.color}</span>}</td>
                        <td className="px-2 py-1.5 font-semibold text-slate-700">
                          <CountLabel text={r.oldCountText} unit={r.oldUnit} />
                        </td>
                        <td className="px-2 py-1.5 font-mono text-right text-slate-600">{pctText(r.oldPct)}</td>
                        <td className="px-2 py-1.5 font-mono text-right text-slate-600 border-r border-slate-200">{gText(r.oldGyd)}</td>
                        <td className="px-2 py-1.5">
                          <YarnPickField yarns={yarnLibrary} value={p.yarnId || ''} typed={p.yarnName || ''} basis={basisOf(r)}
                            onPick={y => pickYarn(r.key, y)} onTyped={name => typeYarn(r.key, name)} />
                        </td>
                        <td className="px-2 py-1.5">
                          <CountInput value={p.count} unit={p.countUnit} onChange={v => setRow(r.key, { count: v })} onUnitChange={u => setRow(r.key, { countUnit: u })}
                            placeholder={planCountPh(r, p)} autoLabel={planUnitLabel(r, p)} auto={planCountAuto(r, p)} />
                          {r.newCount?.ok && <CountMeaning parsed={r.newCount} className="mt-0.5" />}
                          {r.error && <p className="mt-0.5 text-[10px] font-bold text-amber-700">{r.error}</p>}
                        </td>
                        {showExtra && (
                          <td className="px-2 py-1.5">
                            <ExtraInputs row={r} planRow={p} oldLoop={r.oldLoop ? fmt(r.oldLoop, 2) : ''} onChange={patch => setRow(r.key, patch)} />
                          </td>
                        )}
                        <td className={`px-2 py-1.5 font-mono text-right font-black ${r.changed ? 'text-sky-700' : 'text-slate-700'}`}>{gText(r.newGyd)}</td>
                        <td className={`px-2 py-1.5 font-mono text-right font-bold ${r.changed ? 'text-sky-700' : 'text-slate-600'}`}>{pctText(r.newPct)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* 결과 — 합계 · GSM · 혼용률 (위 → 아래 바뀐 것) */}
          <div className={`grid gap-1.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
            <ResultBox label="합계 중량 (g/yd)" from={res.oldTotal != null ? fmt(res.oldTotal, 1) : '—'} to={res.newTotal != null ? fmt(res.newTotal, 1) : '—'}
              delta={deltaText(res.oldTotal, res.newTotal)} tone={deltaTone(res.oldTotal, res.newTotal)} />
            <ResultBox label="GSM" from={res.oldGsm != null ? fmt(res.oldGsm, 1) : '—'} to={res.newGsm != null ? fmt(res.newGsm, 1) : '—'}
              delta={deltaText(res.oldGsm, res.newGsm)} tone={deltaTone(res.oldGsm, res.newGsm)} />
            <ResultBox label="혼용률" from={res.oldComposition || '—'} to={res.newComposition || '—'} small />
          </div>

          {/* 목표 중량으로 번수 찾기 */}
          <div className="border border-slate-200 rounded-lg p-2 bg-slate-50/60">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-700">
              <Target className="w-3.5 h-3.5 text-rose-500" /> 목표 중량
              <input type="number" step="any" value={target.gyd} onChange={e => setPlan({ target: { ...target, gyd: e.target.value } })} placeholder="g/yd"
                className="w-20 h-7 px-1.5 text-xs font-mono font-semibold text-right border border-slate-200 rounded bg-white outline-none focus:ring-1 ring-sky-400 placeholder-slate-400" />
              g/yd 로 맞추려면
              <select value={targetKey} onChange={e => setPlan({ target: { ...target, key: e.target.value } })}
                className="h-7 text-xs font-bold border border-slate-200 rounded bg-white px-1 outline-none cursor-pointer">
                {res.rows.map(r => <option key={r.key} value={r.key}>{r.key} {r.type}</option>)}
              </select>
              를
            </div>
            {solved && (solved.ok ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <b className="font-mono text-sm text-rose-700">{solved.text('D')}</b>
                <span className="font-mono text-slate-600">({solved.triple})</span>
                <span className="text-slate-500">— 이 원사 {fmt(solved.neededGyd, 1)}g/yd</span>
                <button type="button" onClick={() => setRow(targetKey, { count: solved.text(targetUnit), countUnit: '' })}
                  className="ml-auto h-7 px-2 text-[11px] font-bold rounded bg-sky-600 text-white hover:bg-sky-700"
                  title="이 원사의 설계 번수 칸에 넣어요">
                  설계 번수에 넣기 ({solved.text(targetUnit)})
                </button>
              </div>
            ) : <p className="mt-1.5 text-[11px] font-bold text-amber-700">{solved.error}</p>)}
            {!target.gyd && <p className="mt-1 text-[10px] text-slate-500">다른 원사는 이 설계안 그대로 두고, 고른 원사만 몇 번수로 바꾸면 되는지 알려 줘요.</p>}
          </div>

          {res.warnings.length > 0 && (
            <ul className="text-[11px] font-bold text-amber-700 space-y-0.5">{res.warnings.map(w => <li key={w}>· {w}</li>)}</ul>
          )}
          <p className="flex items-start gap-1 text-[10px] text-slate-500 leading-snug"><Info className="w-3 h-3 mt-px shrink-0" />{PLAN_ASSUMPTION}</p>
          </>)}
        </>
      )}
    </div>
  );
};

// 루프장 (분석 → 설계) · 스판 줄만 드래프트 (분석 → 설계)
const ExtraInputs = ({ row, planRow, oldLoop, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500" title="설계 루프장 ÷ 분석 루프장 만큼 이 원사 무게가 바뀌어요 (분석 루프장은 원사 표 '루프장' 칸 — 적은 값, 비우면 실 풀어 잰 값)">
      <span className="w-10 shrink-0">루프장</span>
      <span className="font-mono text-slate-600 w-10 text-right">{oldLoop || '—'}</span>
      <ArrowRight className="w-3 h-3 shrink-0" />
      <NumCell value={planRow.loopCm} onChange={v => onChange({ loopCm: v })} placeholder="cm" />
    </div>
    {row.spandex && (
      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500" title="스판은 드래프트(늘리는 배수)에 반비례 — 분석 드래프트 → 설계 드래프트 (분석 칸을 비우면 원사 표에서 추정한 값 · 설계 칸을 적어야 계산)">
        <span className="w-10 shrink-0">드래프트</span>
        <NumCell value={planRow.draftFrom} onChange={v => onChange({ draftFrom: v })} placeholder={row.draftEst ? `= ${fmt(row.draftEst, 2)}` : '분석'} auto={!!row.draftEst} />
        <ArrowRight className="w-3 h-3 shrink-0" />
        <NumCell value={planRow.draftTo} onChange={v => onChange({ draftTo: v })} placeholder="설계" />
      </div>
    )}
  </div>
);

const ResultBox = ({ label, from, to, delta, tone = 'text-slate-500', small }) => (
  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 min-w-0">
    <p className="text-[10px] font-bold text-slate-500">{label}</p>
    <div className={`flex flex-wrap items-baseline gap-x-1.5 ${small ? 'text-[11px]' : 'text-sm'} font-mono`}>
      <span className="text-slate-500 break-all">{from}</span>
      <ArrowRight className="w-3 h-3 text-slate-400 self-center shrink-0" />
      <span className="font-black text-sky-700 break-all">{to}</span>
      {delta && <span className={`text-[11px] font-bold ${tone}`}>{delta}</span>}
    </div>
  </div>
);

