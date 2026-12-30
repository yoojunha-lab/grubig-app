import React, { useState } from 'react';
import { Save, Settings2, Plus, ArrowUp, ArrowDown, Trash2, RotateCcw } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_SAVE } from '../common/modalStyle';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { FDS_CAUTION_RULES, DEFAULT_FDS_CAUTIONS, resolveFdsSettings } from '../../utils/fdsModel';

// ============================================================
// [⚙ FDS 설정] — 주의사항 목록 · LEAD TIME 기본 문구 (회사 공통 — settings/general.fdsSettings, 2026-12-13)
//  주의사항마다 '언제 추천할지'(늘 · 울 · 스판 · 필링 3급 이하 · 마찰 3급 이하 · 사행도 ±5%)를 고르면
//  새 FDS 에 저절로 체크되고, FDS 창에 '추천' 표시 (헹거 스티커 [⚙ 설정] CARE 목록과 같은 방식)
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';

export const FdsSettingsModal = ({ initial, onSave, onClose }) => {
  const [v, setV] = useState(() => resolveFdsSettings(initial));
  const { doSave, requestClose, dialogProps } = useGuardedModal(v, { onSave: () => onSave(resolveFdsSettings(v)), onClose });
  const setItem = (i, patch) => setV(prev => ({ ...prev, cautions: prev.cautions.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const move = (i, d) => setV(prev => {
    const list = [...prev.cautions];
    const j = i + d;
    if (j < 0 || j >= list.length) return prev;
    [list[i], list[j]] = [list[j], list[i]];
    return { ...prev, cautions: list };
  });
  const resetList = () => {
    if (!window.confirm('주의사항 목록을 처음 기본 목록으로 되돌릴까요? (지금 목록은 바뀌어요 · 이미 만든 FDS 글자는 그대로)')) return;
    setV(prev => ({ ...prev, cautions: DEFAULT_FDS_CAUTIONS.map(c => ({ ...c })) }));
  };

  return (
    <>
      <ModalFrame title="FDS 설정" sub="모든 FDS에 같이 써요 (회사 공통)" icon={Settings2} z="z-[160]" width="max-w-3xl" onClose={requestClose}
        footer={(
          <>
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>취소</button>
            <button type="button" onClick={async () => { if (await doSave()) onClose(); }} className={MODAL_SAVE}><Save className="w-4 h-4" /> 저장</button>
          </>
        )}>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1">LEAD TIME 기본 문구 <span className="font-normal text-slate-500">— 새 FDS 'ORDER INFORMATION'에 들어가요 (원단마다 FDS에서 고칠 수 있어요)</span></label>
            <input value={v.leadTime} onChange={e => setV(prev => ({ ...prev, leadTime: e.target.value }))} placeholder="예: LAB-DIP 7 DAYS / BULK 6-8 WEEKS AFTER L/D APPROVAL" className={INPUT} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <h4 className="text-xs font-extrabold text-slate-700">주의사항 목록 (CAUTIONS) <span className="font-normal text-slate-500">— 바이어에게 가는 글이라 영문으로</span></h4>
              <button type="button" onClick={resetList} className="ml-auto text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap"><RotateCcw className="w-3 h-3" /> 기본 목록으로</button>
            </div>
            <div className="space-y-3 sm:space-y-1.5">
              {v.cautions.map((c, i) => (
                <div key={c.id} className="flex flex-wrap sm:flex-nowrap items-center sm:items-start gap-1.5">
                  <textarea value={c.text} onChange={e => setItem(i, { text: e.target.value.replace(/\n/g, ' ') })} rows={2} className={`${INPUT} resize-none text-xs`} />
                  <select value={c.rule} onChange={e => setItem(i, { rule: e.target.value })} className="flex-1 sm:flex-none sm:w-40 border border-slate-300 rounded-lg px-1.5 py-1 text-[11px] bg-white" title="언제 새 FDS에 저절로 체크할지" aria-label="언제 저절로 체크할지">
                    {FDS_CAUTION_RULES.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                  </select>
                  <div className="flex sm:flex-col shrink-0">
                    <button type="button" onClick={() => move(i, -1)} title="위로" aria-label="위로" className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => move(i, 1)} title="아래로" aria-label="아래로" className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowDown className="w-3.5 h-3.5" /></button>
                  </div>
                  <button type="button" onClick={() => setV(prev => ({ ...prev, cautions: prev.cautions.filter((_, j) => j !== i) }))} title="빼기" className="p-1 text-slate-400 hover:text-red-600 shrink-0"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setV(prev => ({ ...prev, cautions: [...prev.cautions, { id: `c_${Date.now().toString(36)}`, text: '', rule: 'none' }] }))}
              className="mt-2 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2 py-1 hover:bg-indigo-100 flex items-center gap-1"><Plus className="w-3 h-3" /> 주의사항 추가</button>
            <p className="mt-1 text-[11px] text-slate-500">빈 줄은 저장할 때 빠져요. 목록을 고쳐도 이미 저장한 FDS의 글자는 그대로예요.</p>
          </div>
      </ModalFrame>
      <UnsavedChangesDialog {...dialogProps} message="FDS 설정에 저장하지 않은 내용이 있어요." />
    </>
  );
};
