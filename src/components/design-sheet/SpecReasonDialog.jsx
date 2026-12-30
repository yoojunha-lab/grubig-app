import React, { useEffect, useRef, useState } from 'react';
import { PenLine, Save, X } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { specFieldLabel, fieldLabel } from './constants';
import { historyValueText } from '../../utils/sheetHistory';
import { SPEC_REASON_PRESETS, specReasonOk, COST_REASON_KEY } from '../../utils/sheetFieldLog';

// ============================================================
// 저장할 때 '바꾼 칸 사유' 창 (대표님 요청 2026-11-30 — 사유는 저장할 때 한 번에)
//  · 저장돼 있던 값이 바뀐 스펙 칸마다: 칸 이름 · 옛 값 → 새 값 · 사유 (2글자 이상)
//  · 위 '모두 같은 사유' 칸 + 빠른 사유 — 따로 안 적은 칸은 이 사유로
//  · 빈 칸에 처음 쓴 칸은 아래에 이름만 (사유 없이 '처음 씀')
//  · 원가 칸 (염가공료 · 위험 마진 · MOQ · 생지 러닝 …)은 칸마다가 아니라 '원가 칸' 한 줄 (2026-12-18 — 예전엔 '단가' 탭 맨 아래 사유 칸)
//  · [취소] = 저장하지 않고 설계서로 (적던 사유는 다음 저장 때 다시 채워 둠). 배경을 눌러도 닫히지 않음 — 적던 사유가 날아가지 않게
//  ask: { changes: [{ key, from, to }], firsts: [{ key, to }], cost: [{ key, from, to }], drafts: { 칸: 사유 } }
//  onAnswer(reasons | null, typed) — reasons: { 칸: 사유, [COST_REASON_KEY]: 원가 칸 사유 } (저장), null (취소). typed: 창에 적혀 있던 칸별 사유
// ============================================================

const ALL = '__all';

// 앞서 적다가 취소한 사유 → 처음 칸 값 (칸마다 같은 사유였으면 '모두 같은 사유'로)
const reasonKeysOf = (ask) => [...ask.changes.map(c => c.key), ...(ask.cost?.length ? [COST_REASON_KEY] : [])];
const initialTyped = (ask) => {
  const drafts = ask.drafts || {};
  const keys = reasonKeysOf(ask);
  const vals = keys.map(k => String(drafts[k] || '').trim());
  const same = vals.length > 1 && vals[0] && vals.every(v => v === vals[0]);
  return same ? { [ALL]: vals[0] } : Object.fromEntries(keys.filter(k => drafts[k]).map(k => [k, drafts[k]]));
};

// 창이 뜰 때마다 새로 (ask.id) — 칸 값은 처음 한 번만 채움
export const SpecReasonDialog = ({ ask, onAnswer }) => (ask ? <ReasonBox key={ask.id} ask={ask} onAnswer={onAnswer} /> : null);

const ReasonBox = ({ ask, onAnswer }) => {
  const [typed, setTyped] = useState(() => initialTyped(ask));
  const answeredRef = useRef(false);
  const allRef = useRef(null);
  useEffect(() => { allRef.current?.focus(); }, []);

  const all = String(typed[ALL] || '').trim();
  const reasonOf = (key) => String(typed[key] || '').trim() || all;
  const keys = reasonKeysOf(ask);
  const missing = keys.filter(k => !specReasonOk(reasonOf(k)));
  const set = (key, value) => setTyped(prev => ({ ...prev, [key]: value }));
  // 창에 적힌 칸별 사유 ('모두 같은 사유' 포함 — 취소해도 남겨 둠)
  const typedByKey = () => Object.fromEntries(keys.map(k => [k, reasonOf(k)]).filter(([, v]) => v));
  const cost = ask.cost || [];

  const save = () => {
    if (answeredRef.current || missing.length) return;
    answeredRef.current = true;
    const reasons = typedByKey();
    onAnswer(reasons, reasons);
  };
  const cancel = () => {
    if (answeredRef.current) return;
    answeredRef.current = true;
    onAnswer(null, typedByKey());
  };
  // Enter = 저장 — 한글을 치는 중(글자 조합 중)의 Enter 는 글자 확정이라 저장하지 않음
  const onEnter = (e) => { if (e.key === 'Enter' && !e.nativeEvent?.isComposing && e.keyCode !== 229) save(); };

  return (
    <ModalBackdrop className="fixed inset-0 z-[10020] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-3 border-b border-slate-100">
          <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2"><PenLine className="w-4 h-4 text-amber-600" /> 바꾼 칸의 사유를 적어 주세요</h3>
          <p className="text-xs text-slate-500 mt-1">
            이미 적혀 있던 칸 <b className="text-amber-700">{ask.changes.length + cost.length}개</b>가 바뀌었어요. 줄마다 사유가 있어야 저장돼요 — 스펙 칸은 칸 옆 🕘, 원가 칸은 '정보' 탭 변경 이력에서 누가 · 왜 바꿨는지 볼 수 있어요.
          </p>
        </div>

        <div className="px-5 py-3 overflow-y-auto">
          {/* 모두 같은 사유 */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 mb-3">
            <label className="text-[11px] font-extrabold text-amber-800">모두 같은 사유 <span className="font-normal text-amber-700">(따로 안 적은 칸은 이 사유로)</span></label>
            <input ref={allRef} value={typed[ALL] || ''} onChange={e => set(ALL, e.target.value)}
              onKeyDown={onEnter}
              placeholder="예: 바이어 요청으로 폭 변경"
              className="mt-1 w-full border border-amber-300 bg-white rounded px-2 py-1.5 text-xs outline-none focus:ring-2 ring-amber-200" />
            <div className="flex flex-wrap gap-1 mt-1.5">
              {SPEC_REASON_PRESETS.map(p => (
                <button key={p} type="button" onClick={() => set(ALL, p)}
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${all === p ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-100'}`}>
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* 바뀐 칸 */}
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-left text-[11px] text-slate-500">
                <th className="font-bold pb-1 w-[22%]">칸</th>
                <th className="font-bold pb-1 w-[38%]">옛 값 → 새 값</th>
                <th className="font-bold pb-1">사유</th>
              </tr>
            </thead>
            <tbody>
              {ask.changes.map(c => {
                const bad = !specReasonOk(reasonOf(c.key));
                return (
                  <tr key={c.key} className="border-t border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-bold text-slate-700">{specFieldLabel(c.key)}</td>
                    <td className="py-1.5 pr-2 break-all">
                      <span className="text-red-400 line-through">{historyValueText(c.key, c.from)}</span>
                      <span className="text-slate-400 mx-1">→</span>
                      <span className="text-emerald-700 font-bold">{historyValueText(c.key, c.to)}</span>
                    </td>
                    <td className="py-1">
                      <input value={typed[c.key] || ''} onChange={e => set(c.key, e.target.value)}
                        onKeyDown={onEnter}
                        placeholder={all ? `모두: ${all}` : '사유 (2글자 이상)'}
                        className={`w-full border rounded px-2 py-1 text-[11px] outline-none focus:ring-2 ring-blue-200 ${bad ? 'border-red-300 bg-red-50/40 placeholder:text-red-300' : 'border-slate-300 placeholder:text-slate-400'}`} />
                    </td>
                  </tr>
                );
              })}
              {cost.length > 0 && (() => {
                const bad = !specReasonOk(reasonOf(COST_REASON_KEY));
                return (
                  <tr className="border-t border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-bold text-slate-700">원가 칸 <span className="font-normal text-slate-500">({cost.length})</span></td>
                    <td className="py-1.5 pr-2 break-all space-y-0.5">
                      {cost.map(c => (
                        <div key={c.key}>
                          <span className="text-slate-600">{fieldLabel(c.key)}</span>{' '}
                          <span className="text-red-400 line-through">{historyValueText(c.key, c.from)}</span>
                          <span className="text-slate-400 mx-1">→</span>
                          <span className="text-emerald-700 font-bold">{historyValueText(c.key, c.to)}</span>
                        </div>
                      ))}
                    </td>
                    <td className="py-1">
                      <input value={typed[COST_REASON_KEY] || ''} onChange={e => set(COST_REASON_KEY, e.target.value)}
                        onKeyDown={onEnter}
                        placeholder={all ? `모두: ${all}` : '원가 칸 사유 (2글자 이상)'}
                        className={`w-full border rounded px-2 py-1 text-[11px] outline-none focus:ring-2 ring-blue-200 ${bad ? 'border-red-300 bg-red-50/40 placeholder:text-red-300' : 'border-slate-300 placeholder:text-slate-400'}`} />
                    </td>
                  </tr>
                );
              })()}
            </tbody>
          </table>

          {ask.firsts?.length > 0 && (
            <p className="mt-3 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
              <b className="text-slate-600">처음 쓰는 칸</b> (사유 없이 '처음 씀'으로 남아요): {ask.firsts.map(f => specFieldLabel(f.key)).join(' · ')}
            </p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span className={`text-[11px] font-bold ${missing.length ? 'text-red-500' : 'text-emerald-600'}`}>
            {missing.length ? `사유가 없는 칸 ${missing.length}개` : '사유를 다 적었어요'}
          </span>
          <div className="ml-auto flex gap-2 whitespace-nowrap">
            <button type="button" onClick={cancel} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-1">
              <X className="w-3.5 h-3.5" /> 취소 (저장 안 함)
            </button>
            <button type="button" onClick={save} disabled={missing.length > 0}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
              <Save className="w-3.5 h-3.5" /> 사유 넣고 저장
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
};
