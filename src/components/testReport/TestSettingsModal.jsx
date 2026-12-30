import React, { useState } from 'react';
import { Save, Settings2 } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_SAVE } from '../common/modalStyle';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';

// ============================================================
// 시험 의뢰서 [⚙ 의뢰자 정보] — 신청자 · 세금계산서 칸 (회사 공통 — settings/general.testRequestSettings, 2026-11-29)
//  한 번 적어 두면 모든 의뢰서에 자동으로 찍힘 (KOTITI 기본 양식 · 바이어 양식 신청자 칸)
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
//  주소 — 바이어 양식(코오롱스포츠 시험분석신청서) '주소' 칸 (2026-11-30)
const COMPANY = [['name', '회사명'], ['ceo', '대표자'], ['manager', '담당자'], ['hp', 'H.P.'], ['tel', 'TEL'], ['fax', 'FAX'], ['email', 'E-mail'], ['address', '주소']];
const INVOICE = [['name', '회사명'], ['bizNo', '사업자번호'], ['manager', '담당자'], ['email', 'E-mail'], ['hp', 'H.P']];

export const TestSettingsModal = ({ initial, onSave, onClose }) => {
  const [v, setV] = useState(() => JSON.parse(JSON.stringify(initial)));
  const { doSave, requestClose, dialogProps } = useGuardedModal(v, { onSave: () => onSave(v), onClose });
  const set = (sec, k, val) => setV(prev => ({ ...prev, [sec]: { ...prev[sec], [k]: val } }));
  const Fields = ({ sec, list }) => (
    <div className="grid grid-cols-2 gap-2">
      {list.map(([k, l]) => (
        <div key={k} className={k === 'email' || k === 'name' || k === 'address' ? 'col-span-2' : ''}>
          <label className="block text-[11px] font-bold text-slate-500 mb-0.5">{l}</label>
          <input value={v[sec]?.[k] || ''} onChange={e => set(sec, k, e.target.value)} aria-label={l} className={INPUT} />
        </div>
      ))}
    </div>
  );
  return (
    <>
      <ModalFrame title="의뢰자 정보" sub="모든 시험 의뢰서에 찍혀요 (회사 공통)" icon={Settings2} z="z-[160]" width="max-w-2xl" onClose={requestClose}
        bodyClass="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5"
        footer={(
          <>
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>취소</button>
            <button type="button" onClick={async () => { if (await doSave()) onClose(); }} className={MODAL_SAVE}><Save className="w-4 h-4" /> 저장</button>
          </>
        )}>
          <div><h4 className="text-xs font-extrabold text-slate-700 mb-2">신청자</h4>{Fields({ sec: 'company', list: COMPANY })}</div>
          <div><h4 className="text-xs font-extrabold text-slate-700 mb-2">세금계산서</h4>{Fields({ sec: 'invoice', list: INVOICE })}</div>
      </ModalFrame>
      <UnsavedChangesDialog {...dialogProps} message="의뢰자 정보에 저장하지 않은 내용이 있어요." />
    </>
  );
};
