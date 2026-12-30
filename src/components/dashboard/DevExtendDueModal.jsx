import React, { useMemo, useRef, useState } from 'react';
import { X, CalendarClock, Lock } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { todayLocalISO } from '../../utils/helpers';
import {
  EXTEND_REASON_PRESETS, DUE_KIND_LABEL, dueKindOfRow, extendTargetsOf, extendDueError,
  extensionsOfRow, extensionLine, rowOdNo, rowTitle,
} from '../../utils/devFlowModel';

// ============================================================
// 납기 연장 창 (대표님 요청 2026-11-28 '지연됐을 경우 연장 — 간단한 사유를 적고 납기를 지연시켜서 관리')
//  · 새 납기 (오늘 +3 · +7 · +14일 빠른 버튼) · 사유(꼭 — 빠른 입력 칩) · 같이 미룰 곳 체크 (devFlowModel.extendTargetsOf)
//  · 새 납기는 지금 납기보다 늦고 오늘 이후 (extendDueError) — 연장했는데 여전히 '지연'으로 남지 않게
//  · '같이 미뤄요'에서 새 납기보다 늦거나 같은 날짜인 곳은 고를 수 없음 — 연장이 납기를 앞당기지 않게 (리팩토링 2026-11-29)
//  · 지난 연장 기록을 아래에 보여 줌 (처음 납기 → …)
//  · 적은 채 닫으면 '연장할까요?' (팝업 규약 — useUnsavedGuard + UnsavedChangesDialog)
//
// @param {Object}   row       개발/설계 현황 줄 (utils/devRowModel 맨 위 설명)
// @param {string}   shown     줄에 보이는 납기 (지금 납기)
// @param {Function} onConfirm async ({ kind, from, to, reason, main, targets: ['dev'|'sheet'|'order'] }) => 저장됐으면 true (부르는 쪽이 창을 닫음)
//                   main = 줄에 보이는 납기를 가진 곳 (먼저 저장하고, 되면 기록을 남김 — App.extendDevDeadline)
// ============================================================

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return todayLocalISO(d);
};
const daysFromToday = (iso, today) => (iso ? Math.round((new Date(`${iso}T00:00:00`) - new Date(`${today}T00:00:00`)) / 864e5) : null);

export const DevExtendDueModal = ({ row, shown, onClose, onConfirm }) => {
  const today = todayLocalISO();
  const kind = dueKindOfRow(row);
  const targets = useMemo(() => extendTargetsOf(row), [row]);
  const history = useMemo(() => extensionsOfRow(row, kind), [row, kind]);
  const blank = useMemo(() => ({
    to: '',
    reason: '',
    picked: Object.fromEntries(targets.map(t => [t.key, t.checked])),
  }), [targets]);
  const [draft, setDraft] = useState(blank);
  const [error, setError] = useState('');
  const [leavePending, setLeavePending] = useState(false);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);   // 빠르게 두 번 눌러도 한 번만
  const guard = useUnsavedGuard(draft, true, { initial: blank });

  const late = daysFromToday(shown, today);
  const newDays = daysFromToday(draft.to, today);
  const mainTarget = targets.find(t => t.main) || null;
  // 같이 미룰 수 있는 곳 — 새 납기를 고른 뒤엔 새 납기보다 앞선 날짜만 (앞당기는 '연장' 막기)
  const canPick = (t) => !draft.to || !t.from || t.from < draft.to;
  const isPicked = (t) => t.main || (!!draft.picked[t.key] && canPick(t));

  const submit = async () => {
    const err = extendDueError({ from: shown, to: draft.to, reason: draft.reason, today });
    if (err) { setError(err); return; }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    try {
      await onConfirm({
        kind,
        from: shown,
        to: draft.to,
        reason: draft.reason.trim(),
        main: mainTarget?.key || '',
        targets: targets.filter(isPicked).map(t => t.key),
      });
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const requestClose = () => { if (guard.isDirty()) setLeavePending(true); else onClose(); };
  const set = (patch) => { setError(''); setDraft(prev => ({ ...prev, ...patch })); };

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={requestClose}>
        <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-600" /> 납기 연장
                <span className="font-mono text-violet-700">{rowOdNo(row) || (row?.order?.orderNumber || '자체개발')}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">{rowTitle(row)}</p>
            </div>
            <button aria-label="닫기" title="닫기" type="button" onClick={requestClose} className="p-1.5 hover:bg-slate-100 rounded-lg shrink-0"><X className="w-5 h-5 text-slate-400" /></button>
          </div>

          <div className="p-4 space-y-3 overflow-y-auto">
            {/* 지금 납기 */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-bold text-slate-500">지금 {DUE_KIND_LABEL[kind]}</span>
              <span className="font-mono font-extrabold text-slate-800">{shown || '-'}</span>
              {late != null && (late < 0
                ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500 text-white">D+{-late} 지연</span>
                : <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 border border-orange-300">{late === 0 ? '오늘' : `D-${late} 임박`}</span>)}
            </div>

            {/* 새 납기 */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">새 납기 <span className="text-red-500">*</span></label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <input type="date" value={draft.to} min={today} onChange={e => set({ to: e.target.value })}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono outline-none focus:ring-2 ring-sky-200" />
                {[3, 7, 14].map(n => (
                  <button key={n} type="button" onClick={() => set({ to: addDays(today, n) })}
                    className={`px-2 py-1 text-[11px] font-bold rounded border ${draft.to === addDays(today, n) ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                    오늘+{n}일
                  </button>
                ))}
                {newDays != null && newDays >= 0 && <span className="text-[11px] text-slate-500">D-{newDays}</span>}
              </div>
            </div>

            {/* 사유 */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">연장 사유 <span className="text-red-500">*</span></label>
              <input type="text" value={draft.reason} onChange={e => set({ reason: e.target.value })} maxLength={80}
                placeholder="예: 원사 입고 지연 — 12/5 입고 예정"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 ring-sky-200" />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {EXTEND_REASON_PRESETS.map(p => (
                  <button key={p} type="button" onClick={() => set({ reason: p })}
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${draft.reason === p ? 'bg-sky-50 text-sky-700 border-sky-300' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* 같이 미룰 곳 */}
            {targets.length > 0 && (
              <div>
                <div className="text-[11px] font-bold text-slate-600 mb-1">같이 미뤄요</div>
                <div className="space-y-1">
                  {targets.map(t => {
                    const blocked = !t.main && !canPick(t);
                    return (
                    <label key={t.key} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] ${t.main ? 'border-sky-200 bg-sky-50/60' : 'border-slate-200 bg-white'} ${t.main || blocked ? '' : 'cursor-pointer'} ${blocked ? 'opacity-60' : ''}`}>
                      {t.main
                        ? <Lock className="w-3 h-3 text-sky-600 shrink-0" />
                        : <input type="checkbox" checked={isPicked(t)} disabled={blocked} onChange={e => set({ picked: { ...draft.picked, [t.key]: e.target.checked } })} />}
                      <span className="font-bold text-slate-700">{t.label}</span>
                      <span className="font-mono text-slate-500">{t.from}</span>
                      {t.main && <span className="ml-auto text-[10px] text-sky-700 font-bold">이 줄 납기 — 늘 바뀜</span>}
                      {blocked && <span className="ml-auto text-[10px] text-slate-500 font-bold" title="새 납기보다 늦거나 같은 날짜예요 — 바꾸면 납기가 앞당겨져서 그대로 둬요">새 납기보다 늦어서 그대로</span>}
                      {!t.main && !blocked && t.from !== shown && <span className="ml-auto text-[10px] text-amber-700 font-bold" title="지금 납기와 다른 날짜예요 — 따로 정한 날짜일 수 있어서 기본으로 안 바꿔요">따로 정한 날짜</span>}
                    </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 지난 연장 */}
            {history.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                <div className="text-[11px] font-bold text-slate-500 mb-0.5">지난 연장 {history.length}회 (처음 {DUE_KIND_LABEL[kind]} {history[0].from || '-'})</div>
                <ul className="space-y-0.5">
                  {history.map((e, i) => <li key={`${e.at}_${i}`} className="text-[10px] text-slate-600">· {extensionLine(e)}</li>)}
                </ul>
              </div>
            )}

            {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              연장하면 기록(언제 · 누가 · 옛 납기 → 새 납기 · 사유)이 남고, 줄에 '연장 N회'가 보여요. 설계서 · 샘플 오더 변경 이력에도 사유가 남아요.
            </p>
          </div>

          <div className="p-3 border-t border-slate-200 flex justify-end gap-2 shrink-0">
            <button type="button" onClick={requestClose} className="px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200">취소</button>
            <button type="button" onClick={submit} disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed">
              <CalendarClock className="w-3.5 h-3.5" /> 연장
            </button>
          </div>
        </div>
      </ModalBackdrop>

      <UnsavedChangesDialog
        open={leavePending}
        message="적은 새 납기 · 사유가 있어요. 이대로 연장할까요? ('저장 안 함'을 누르면 연장하지 않고 닫아요)"
        onSave={() => { setLeavePending(false); submit(); }}
        onDiscard={onClose}
        onKeepEditing={() => setLeavePending(false)}
      />
    </>
  );
};
