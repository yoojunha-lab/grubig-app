import React, { useRef, useState } from 'react';
import { X, Save, Settings2 } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';

// ============================================================
// 시험 의뢰서 [⚙ 의뢰자 정보] — 신청자 · 세금계산서 칸 (회사 공통 — settings/general.testRequestSettings, 2026-11-29)
//  한 번 적어 두면 모든 의뢰서에 자동으로 찍힘
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
const COMPANY = [['name', '회사명'], ['ceo', '대표자'], ['manager', '담당자'], ['hp', 'H.P.'], ['tel', 'TEL'], ['fax', 'FAX'], ['email', 'E-mail']];
const INVOICE = [['name', '회사명'], ['bizNo', '사업자번호'], ['manager', '담당자'], ['email', 'E-mail'], ['hp', 'H.P']];

export const TestSettingsModal = ({ initial, onSave, onClose }) => {
  const [v, setV] = useState(() => JSON.parse(JSON.stringify(initial)));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const savingRef = useRef(false);
  const guard = useUnsavedGuard(v, true);
  const set = (sec, k, val) => setV(prev => ({ ...prev, [sec]: { ...prev[sec], [k]: val } }));
  const doSave = async () => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try { const ok = await onSave(v); if (ok) guard.rebase(); return ok; } finally { savingRef.current = false; }
  };
  const requestClose = () => { if (guard.isDirty()) setConfirmOpen(true); else onClose(); };
  const Fields = ({ sec, list }) => (
    <div className="grid grid-cols-2 gap-2">
      {list.map(([k, l]) => (
        <div key={k} className={k === 'email' || k === 'name' ? 'col-span-2' : ''}>
          <label className="block text-[11px] font-bold text-slate-500 mb-0.5">{l}</label>
          <input value={v[sec]?.[k] || ''} onChange={e => set(sec, k, e.target.value)} className={INPUT} />
        </div>
      ))}
    </div>
  );
  return (
    <ModalBackdrop className="fixed inset-0 z-[160] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={requestClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-200">
          <Settings2 className="w-5 h-5 text-teal-600" />
          <h3 className="text-base font-extrabold text-slate-800">의뢰자 정보 <span className="text-xs font-normal text-slate-400">— 모든 시험 의뢰서에 찍혀요 (회사 공통)</span></h3>
          <button onClick={requestClose} className="ml-auto p-1.5 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div><h4 className="text-xs font-extrabold text-slate-700 mb-2">신청자</h4>{Fields({ sec: 'company', list: COMPANY })}</div>
          <div><h4 className="text-xs font-extrabold text-slate-700 mb-2">세금계산서</h4>{Fields({ sec: 'invoice', list: INVOICE })}</div>
        </div>
        <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
          <button onClick={requestClose} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg">닫기</button>
          <button onClick={async () => { if (await doSave()) onClose(); }} className="px-5 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 저장</button>
        </div>
      </div>
      <UnsavedChangesDialog
        open={confirmOpen}
        message="의뢰자 정보에 저장하지 않은 내용이 있어요."
        onSave={async () => { setConfirmOpen(false); if (await doSave()) onClose(); }}
        onDiscard={() => { setConfirmOpen(false); onClose(); }}
        onKeepEditing={() => setConfirmOpen(false)}
      />
    </ModalBackdrop>
  );
};
