import React, { useState } from 'react';
import { Check, Layers, ListPlus } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_INPUT } from '../common/modalStyle';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';

// ============================================================
// 조직 고르기 창 (설계서 '편직 사양' 조직 칸) — 등록한 조직을 누르면 바로 들어가고 닫힘 (공용 창 틀로 2026-12-30)
//  · 목록에 없는 조직은 아래 칸에 직접 적고 [넣기] (Enter) — 적고 안 넣은 채 닫으면 물어봄 (예전엔 적는 글자마다 설계서에 바로 들어갔음)
//  · [목록 고치기]는 이 창 위에 떠서, 추가하고 닫으면 바로 여기서 고를 수 있음
//  props: value(지금 값) · options(등록한 조직) · onPick(값 — 비우면 '') · onManage · onClose
// ============================================================

export const StructurePickerModal = ({ value = '', options = [], onPick, onManage, onClose }) => {
  const [text, setText] = useState(value && !options.includes(value) ? value : '');
  const pick = (v) => { onPick(v); onClose(); };
  const { requestClose, dialogProps } = useGuardedModal(text.trim(), { onSave: () => { onPick(text.trim()); return true; }, onClose });

  return (
    <>
      <ModalFrame title="조직 고르기" icon={Layers} z="z-[140]" width="max-w-md" onClose={requestClose}
        footer={(
          <>
            <button type="button" onClick={onManage} className={`${MODAL_CANCEL} mr-auto`}><ListPlus className="w-4 h-4" /> 목록 고치기</button>
            {value && <button type="button" onClick={() => pick('')} className={MODAL_CANCEL}>비우기</button>}
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>닫기</button>
          </>
        )}>
        {options.length > 0
          ? (
            <div className="flex flex-wrap gap-2">
              {options.map(opt => {
                const on = value === opt;
                return (
                  <button key={opt} type="button" onClick={() => pick(opt)} aria-pressed={on}
                    className={`h-8 px-3 text-xs font-bold rounded-lg border inline-flex items-center gap-1 transition-colors ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400 hover:bg-indigo-50'}`}>
                    {on && <Check className="w-3.5 h-3.5" />} {opt}
                  </button>
                );
              })}
            </div>
          )
          : <p className="text-xs text-slate-500">등록한 조직이 없어요 — [목록 고치기]로 넣어 두면 다음부터 여기서 눌러서 골라요.</p>}
        <form className="border-t border-slate-200 pt-3" onSubmit={e => { e.preventDefault(); if (text.trim()) pick(text.trim()); }}>
          <label className="block">
            <span className="block mb-1 text-[11px] font-bold text-slate-600">목록에 없으면 직접 적어요</span>
            <span className="flex gap-1.5">
              <input type="text" value={text} onChange={e => setText(e.target.value)} placeholder="예: 변형 인터록" className={MODAL_INPUT} />
              <button type="submit" disabled={!text.trim()} className="shrink-0 h-8 px-3 rounded-md text-xs font-bold bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed">넣기</button>
            </span>
          </label>
        </form>
      </ModalFrame>
      <UnsavedChangesDialog {...dialogProps} message={text.trim() ? `적은 조직 '${text.trim()}'을(를) 아직 안 넣었어요. 넣을까요?` : '직접 적은 조직을 지웠어요. 비운 채로 저장할까요?'} />
    </>
  );
};
