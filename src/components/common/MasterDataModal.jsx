import React, { useRef, useState } from 'react';
import { Droplets, Factory, Layers, Plus, Trash2 } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { MODAL_CANCEL, MODAL_INPUT, MODAL_SAVE } from './modalStyle';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

// ============================================================
// 고르는 목록 고치기 창 — 염가공처 · 편직 조직 · 원사 업체 (회사 공통 — settings/general)
//  · 이름을 적고 [추가] (Enter) · 휴지통 — 누르면 바로 저장 (상담 구분 설정 · TAG 목록 설정과 같은 방식)
//  · 목록에서 지워도 이미 넣은 값은 그대로 · 적고 [추가]를 안 누른 채 닫으면 물어봄 (2026-12-30 — 예전엔 적은 글자가 그냥 사라졌음)
//  · 여는 곳은 이름표(kind)만 넘김 — 제목 · 안내는 여기 한 곳에서 (예전엔 여는 곳마다 따로 적어서 서로 달랐음)
//  props: kind(LISTS 의 이름) · items · onAdd(이름) → 저장했으면 true · onDelete(이름) · onClose
// ============================================================

const LISTS = {
  dyeingFactories: { title: '염가공처 목록', icon: Droplets, hint: '설계서 · LAB-DIP에서 골라 쓰는 염색소 · 후가공 업체예요.', placeholder: '예: OO염공' },
  structures: { title: '편직 조직 목록', icon: Layers, hint: '설계서 [조직] 칸에서 골라 쓰는 조직이에요.', placeholder: '예: 싱글' },
  yarnSuppliers: { title: '원사 업체 목록', icon: Factory, hint: '원사를 등록할 때 골라 쓰는 공급처예요. 견적서 · 상담의 거래처와는 따로예요.', placeholder: '예: OO방적' },
};

export const MasterDataModal = ({ kind, items = [], onAdd, onDelete, onClose }) => {
  const { title, icon, hint, placeholder } = LISTS[kind];
  const [text, setText] = useState('');
  const [added, setAdded] = useState('');   // 방금 추가한 이름 — 그 줄로 내려가고 색으로 알려 줌
  const [asking, setAsking] = useState(false);
  const busyRef = useRef(false);
  const inputRef = useRef(null);
  const name = text.trim();

  const add = async () => {
    if (!name) return true;
    if (busyRef.current) return false;   // 빠른 두 번 누름
    busyRef.current = true;
    try {
      const ok = (await onAdd(name)) !== false;
      if (ok) { setText(''); setAdded(name); }
      return ok;
    } finally {
      busyRef.current = false;
    }
  };
  const remove = (item) => {
    if (window.confirm(`'${item}'을(를) 목록에서 지울까요?\n이미 넣은 값은 그대로 남아요.`)) onDelete(item);
  };
  const requestClose = () => { if (name) setAsking(true); else onClose(); };

  return (
    <>
      <ModalFrame title={title} icon={icon} sub={`${hint} [추가] · 휴지통을 누르면 바로 저장돼요.`} width="max-w-md" onClose={requestClose} bodyClass="p-0"
        bar={(
          <form className="flex-1 flex gap-1.5" onSubmit={async e => { e.preventDefault(); await add(); inputRef.current?.focus(); }}>
            <input ref={inputRef} type="text" value={text} onChange={e => setText(e.target.value.toUpperCase())} autoFocus placeholder={placeholder} aria-label="추가할 이름"
              className={`${MODAL_INPUT} !h-9 font-bold`} />
            <button type="submit" disabled={!name} className={`${MODAL_SAVE} !px-4 disabled:!cursor-not-allowed`}><Plus className="w-4 h-4" /> 추가</button>
          </form>
        )}
        footer={(
          <>
            <span className="mr-auto text-xs text-slate-500"><b className="font-mono text-slate-700">{items.length}</b>개</span>
            <button type="button" onClick={requestClose} className={MODAL_CANCEL}>닫기</button>
          </>
        )}>
        {items.length === 0
          ? <p className="py-12 text-center text-sm text-slate-500">아직 없어요 — 위 칸에 적고 [추가]를 누르세요.</p>
          : (
            <ul className="divide-y divide-slate-100">
              {items.map(item => (
                <li key={item} ref={item === added ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                  className={`flex items-center gap-2 pl-4 sm:pl-5 pr-3 py-1 ${item === added ? 'bg-emerald-50' : ''}`}>
                  <span className="flex-1 min-w-0 truncate text-sm font-bold text-slate-800" title={item}>{item}</span>
                  {item === added && <span className="shrink-0 text-[11px] font-bold text-emerald-700">방금 추가</span>}
                  <button type="button" onClick={() => remove(item)} aria-label={`${item} 지우기`} title="목록에서 지우기"
                    className="shrink-0 p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
      </ModalFrame>
      <UnsavedChangesDialog
        open={asking}
        message={`적은 '${name}'을(를) 아직 [추가]하지 않았어요. 목록에 추가할까요?`}
        onSave={async () => { setAsking(false); if (await add()) onClose(); }}
        onDiscard={() => { setAsking(false); onClose(); }}
        onKeepEditing={() => setAsking(false)}
      />
    </>
  );
};
