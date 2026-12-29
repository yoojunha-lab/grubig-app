import React, { useRef, useState } from 'react';
import { X, Settings2, Trash2, Plus } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { activeCounselKinds, addCounselKind, cleanKindName, removeCounselKind } from '../../utils/counselModel';

// ============================================================
// 고객 상담 — 구분 설정 (대표님 요청 2026-12-29 '구분을 설정에서 추가할 수 있도록')
//  · 회사 공통 (settings/general.counselKinds) — [추가] · 🗑 를 누르면 바로 저장 (TAG 목록 설정과 같은 방식)
//  · 지워도 그 구분으로 적은 상담에는 이름이 그대로 보임 (고르는 칸에서만 빠짐). 같은 이름을 다시 추가하면 예전 상담과 다시 이어짐
//  · 마지막 하나는 못 지움 · 추가 칸에 글자가 남은 채 닫으면 '저장할까요?' (팝업 창 규약)
//  counts: Map(구분 key → 상담 수) · onSave(다음 목록) → 저장했으면 true
// ============================================================

export const CounselKindSettingsModal = ({ kinds, counts, onSave, onClose }) => {
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [pendingClose, setPendingClose] = useState(false);
  const busyRef = useRef(false);
  const list = activeCounselKinds(kinds);

  const save = async (next) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    try { return (await onSave(next)) !== false; } finally { busyRef.current = false; }
  };
  const add = async () => {
    if (!cleanKindName(draft)) return true;
    const { kinds: next, error } = addCounselKind(kinds, draft);
    if (error) { setNote(error); return false; }
    const ok = await save(next);
    if (ok) { setDraft(''); setNote(''); }
    return ok;
  };
  const remove = async (k) => {
    if (list.length <= 1) { setNote('마지막 하나는 지울 수 없어요.'); return; }
    const used = counts.get(k.key) || 0;
    if (!window.confirm(`구분 '${k.label}'을(를) 목록에서 지울까요?${used ? `\n이 구분으로 적은 상담 ${used}건에는 이름이 그대로 보여요.` : ''}`)) return;
    if (await save(removeCounselKind(kinds, k.key))) setNote('');
  };
  const requestClose = () => { if (cleanKindName(draft)) setPendingClose(true); else onClose(); };

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[130] bg-black/50 flex items-center justify-center p-4" onClose={requestClose}>
        <div className="bg-white rounded-xl w-full max-w-sm max-h-[90vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-slate-200 shrink-0">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5"><Settings2 className="w-4 h-4 text-indigo-600" /> 상담 구분 설정</h3>
            <button type="button" onClick={requestClose} className="p-1 rounded text-slate-500 hover:bg-slate-100" aria-label="닫기"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            <p className="text-[11px] text-slate-500 leading-relaxed">회사 공통 목록이에요. [추가] · 휴지통을 누르면 바로 저장돼요.</p>
            <ul className="border border-slate-200 rounded divide-y divide-slate-100">
              {list.map(k => (
                <li key={k.key} className="flex items-center gap-2 pl-2.5 pr-1 py-0.5">
                  <span className="flex-1 min-w-0 truncate text-xs font-bold text-slate-800">{k.label}</span>
                  <span className="text-[11px] text-slate-500 shrink-0">{counts.get(k.key) ? <><span className="font-mono">{counts.get(k.key)}</span>건</> : '사용 안 함'}</span>
                  <button type="button" onClick={() => remove(k)} title="목록에서 지우기" aria-label={`${k.label} 지우기`} className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
            <div className="flex gap-1.5">
              <input value={draft} onChange={e => { setDraft(e.target.value); setNote(''); }} placeholder="예: 샘플요청" aria-label="추가할 구분" maxLength={12} autoFocus
                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add(); }}
                className="flex-1 min-w-0 h-8 border border-slate-300 rounded px-2 text-xs font-bold outline-none focus:ring-1 ring-indigo-500 placeholder:font-normal placeholder-slate-400" />
              <button type="button" onClick={add} className="h-8 px-3 rounded bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 flex items-center gap-1 shrink-0"><Plus className="w-3.5 h-3.5" /> 추가</button>
            </div>
            {note && <p role="alert" className="text-[11px] font-bold text-red-600">{note}</p>}
          </div>
        </div>
      </ModalBackdrop>
      <UnsavedChangesDialog
        open={pendingClose}
        message="추가 칸에 [추가]하지 않은 구분이 있어요. 목록에 추가할까요?"
        onSave={async () => { setPendingClose(false); if (await add()) onClose(); }}
        onDiscard={() => { setPendingClose(false); onClose(); }}
        onKeepEditing={() => setPendingClose(false)}
      />
    </>
  );
};
