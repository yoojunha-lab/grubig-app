import React, { useMemo, useRef, useState } from 'react';
import { X, CalendarClock, Lock } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { todayLocalISO } from '../../utils/helpers';
import { extensionLine } from '../../utils/devFlowModel';
import { PROD_EXTEND_REASONS, extendDateError } from '../../utils/dueExtension';

// ============================================================
// 연장 창 — 대시보드 · 비축사 [연장] 공용 (대표님 요청 2026-12-20 '늦었으면 사유를 쓰고 연장')
//  개발/설계 현황 납기 연장 창(dashboard/DevExtendDueModal)과 같은 모양 · 같은 규칙:
//  · 새 날짜 (오늘 +3 · +7 · +14일 빠른 버튼) · 사유(꼭 — 빠른 입력 칩) · 같이 미룰 곳 체크
//  · 새 날짜는 지금 날짜보다 늦고 오늘 이후 (dueExtension.extendDateError)
//  · '같이 미뤄요'에서 새 날짜보다 늦거나 같은 곳은 고를 수 없음 (연장이 날짜를 앞당기지 않게)
//  · 지난 연장 기록을 아래에 · 적은 채 닫으면 '연장할까요?' (팝업 규약)
//
// @param {string}   no         머리 번호 (order# · L/D NO. — font-mono)
// @param {string}   title      머리 아래 한 줄 (무엇을 미루는지)
// @param {string}   word       날짜 칸 이름 ('예상 종료일' · '입고 예정일' · '공장 납기' …)
// @param {string}   from       지금 날짜
// @param {Array}    targets    같이 미룰 곳 [{ key, label, from, main?, checked? }] — main(이 줄)은 늘 바뀜
// @param {Array}    history    지난 연장 [{ label?, from, to, reason, by, at }]
// @param {Function} onConfirm  async ({ to, reason, keys }) => 저장됐으면 true (부르는 쪽이 창을 닫음)
// ============================================================

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return todayLocalISO(d);
};
const daysFromToday = (iso, today) => (iso ? Math.round((new Date(`${iso}T00:00:00`) - new Date(`${today}T00:00:00`)) / 864e5) : null);

export const ExtendDateDialog = ({
  no = '', title = '', word = '날짜', from = '', targets = [], history = [], presets = PROD_EXTEND_REASONS, onClose, onConfirm,
}) => {
  const today = todayLocalISO();
  const blank = useMemo(() => ({
    to: '',
    reason: '',
    picked: Object.fromEntries(targets.map(t => [t.key, !!(t.main || t.checked)])),
  }), [targets]);
  const [draft, setDraft] = useState(blank);
  const [error, setError] = useState('');
  const [leavePending, setLeavePending] = useState(false);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const guard = useUnsavedGuard(draft, true, { initial: blank });

  const late = daysFromToday(from, today);
  const newDays = daysFromToday(draft.to, today);
  const canPick = (t) => !draft.to || !t.from || t.from < draft.to;
  const isPicked = (t) => t.main || (!!draft.picked[t.key] && canPick(t));

  const submit = async () => {
    const err = extendDateError({ from, to: draft.to, reason: draft.reason, today, word });
    if (err) { setError(err); return; }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    try {
      await onConfirm?.({ to: draft.to, reason: draft.reason.trim(), keys: targets.filter(isPicked).map(t => t.key) });
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const requestClose = () => { if (guard.isDirty()) setLeavePending(true); else onClose?.(); };
  const set = (patch) => { setError(''); setDraft(prev => ({ ...prev, ...patch })); };

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={requestClose}>
        <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-600" /> 연장
                {no && <span className="font-mono text-violet-700">{no}</span>}
              </h3>
              {title && <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={title}>{title}</p>}
            </div>
            <button aria-label="닫기" title="닫기" type="button" onClick={requestClose} className="p-1.5 hover:bg-slate-100 rounded-lg shrink-0"><X className="w-5 h-5 text-slate-400" /></button>
          </div>

          <div className="p-4 space-y-3 overflow-y-auto">
            {/* 지금 날짜 */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-bold text-slate-500">지금 {word}</span>
              <span className="font-mono font-extrabold text-slate-800">{from || '-'}</span>
              {late != null && (late < 0
                ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500 text-white">{-late}일 지남</span>
                : <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 border border-orange-300">{late === 0 ? '오늘' : `D-${late}`}</span>)}
            </div>

            {/* 새 날짜 */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">새 {word} <span className="text-red-500">*</span></label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <input type="date" value={draft.to} min={today} onChange={e => set({ to: e.target.value })}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono outline-none focus:ring-2 ring-sky-200" />
                {[3, 7, 14].map(n => (
                  <button key={n} type="button" onClick={() => set({ to: addDays(today, n) })}
                    className={`px-2 py-1 text-[11px] font-bold rounded border ${draft.to === addDays(today, n) ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                    오늘+{n}일
                  </button>
                ))}
                {newDays != null && newDays >= 0 && <span className="text-[10px] text-slate-400">D-{newDays}</span>}
              </div>
            </div>

            {/* 사유 */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">연장 사유 <span className="text-red-500">*</span></label>
              <input type="text" value={draft.reason} onChange={e => set({ reason: e.target.value })} maxLength={80}
                placeholder="예: 원사 입고 지연 — 12/24 입고 예정"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 ring-sky-200" />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {presets.map(p => (
                  <button key={p} type="button" onClick={() => set({ reason: p })}
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${draft.reason === p ? 'bg-sky-50 text-sky-700 border-sky-300' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* 같이 미룰 곳 */}
            {targets.length > 1 && (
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
                        <span className="font-bold text-slate-700 truncate">{t.label}</span>
                        <span className="font-mono text-slate-500 shrink-0">{t.from || '(빈 칸)'}</span>
                        {t.main && <span className="ml-auto text-[10px] text-sky-700 font-bold shrink-0">이 줄 — 늘 바뀜</span>}
                        {blocked && <span className="ml-auto text-[10px] text-slate-500 font-bold shrink-0" title="새 날짜보다 늦거나 같은 날짜예요 — 바꾸면 앞당겨져서 그대로 둬요">새 날짜보다 늦어서 그대로</span>}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 지난 연장 */}
            {history.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                <div className="text-[10px] font-bold text-slate-500 mb-0.5">지난 연장 {history.length}회</div>
                <ul className="space-y-0.5">
                  {history.map((e, i) => (
                    <li key={`${e.at}_${i}`} className="text-[10px] text-slate-600">· {e.label ? `${e.label}: ` : ''}{extensionLine(e)}</li>
                  ))}
                </ul>
              </div>
            )}

            {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
            <p className="text-[10px] text-slate-400 leading-relaxed">
              연장하면 기록(언제 · 누가 · 옛 날짜 → 새 날짜 · 사유)이 남고, 줄에 '연장 N회'가 보여요. 생산 현황 변경 이력에도 사유가 남아요.
            </p>
          </div>

          <div className="p-3 border-t border-slate-200 flex justify-end gap-2 shrink-0">
            <button type="button" onClick={requestClose} className="px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200">취소</button>
            <button type="button" onClick={submit} disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed">
              <CalendarClock className="w-3.5 h-3.5" /> {busy ? '저장 중…' : '연장'}
            </button>
          </div>
        </div>
      </ModalBackdrop>

      <UnsavedChangesDialog
        open={leavePending}
        message="적은 새 날짜 · 사유가 있어요. 이대로 연장할까요? ('저장 안 함'을 누르면 연장하지 않고 닫아요)"
        onSave={() => { setLeavePending(false); submit(); }}
        onDiscard={onClose}
        onKeepEditing={() => setLeavePending(false)}
      />
    </>
  );
};

export default ExtendDateDialog;
