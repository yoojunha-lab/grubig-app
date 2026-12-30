import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Building2, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { MODAL_CANCEL, MODAL_INPUT, MODAL_SAVE } from './modalStyle';
import { PickNone, PickTableModal } from './PickTableModal';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';

// ============================================================
// 거래처 고르기 창 — 견적서 · PI · 개발 의뢰 · 생산 오더 · L/D · 고객 상담이 같이 씀
//  - 목록(회사명 · 담당자 · 전화 · 휴대폰 · 주소)에서 줄을 누르면 고름 (common/PickTableModal — 다른 고르는 창과 같은 표, 2026-12-30)
//  - 창 안에서 바로 새 거래처 등록 · 수정 · 삭제 — 줄 끝 연필 · 휴지통은 늘 보임 (예전엔 마우스를 올려야만 보여서 휴대폰에서는 못 고쳤음)
//  - onSelect(partner) 로 고른 거래처 전달
//  - 등록 · 수정 칸에 적다가 X · 바깥 · Esc · [목록]을 누르면 '저장할까요?' (2026-12-30 — 예전엔 적은 값이 그냥 사라졌음)
// ============================================================

const ICON_BTN = 'p-1 rounded text-slate-400';
const COLUMNS = [
  {
    label: '회사명',
    cell: p => (
      <>
        <div className="font-bold text-slate-800 truncate" title={p.name}>{p.name}</div>
        <div className="sm:hidden text-[11px] text-slate-500 truncate">{[p.contact, p.mobile || p.tel].filter(Boolean).join(' · ')}</div>
      </>
    ),
  },
  { label: '담당자', width: 'w-[92px]', phone: false, className: 'truncate', cell: p => p.contact || <PickNone /> },
  { label: '전화', width: 'w-[112px]', phone: false, className: 'whitespace-nowrap', cell: p => p.tel || <PickNone /> },
  { label: '휴대폰', width: 'w-[112px]', phone: false, className: 'whitespace-nowrap', cell: p => p.mobile || <PickNone /> },
  { label: '주소', phone: false, cell: p => (p.address ? <div className="truncate" title={p.address}>{p.address}</div> : <PickNone />) },
];
const textOf = p => [p.name, p.address, p.tel, p.contact, p.mobile, p.bizNo, p.email].filter(Boolean).join(' ');

// 항상 "열린 상태"로만 마운트됨(PartnerSelectField가 open일 때만 조건부 렌더).
// → 열 때마다 새로 마운트되어 view/draft/search가 자동 초기화되므로 별도 리셋 effect가 필요 없음.
export const PartnerPickerModal = ({
  onClose, partners = [], onSelect,
  savePartner, deletePartner, makeEmptyPartner,
  initialDraft = null,   // 주면 그 값이 채워진 새 거래처 칸으로 바로 열림 (고객 상담 [거래처로 등록])
}) => {
  const [term, setTerm] = useState('');   // 찾던 글자 — 고치고 돌아와도 그대로
  const [view, setView] = useState(initialDraft ? 'form' : 'list');   // 'list' | 'form'
  const [draft, setDraft] = useState(() => (initialDraft ? { ...makeEmptyPartner(), ...initialDraft } : null));

  const rows = useMemo(() => [...(partners || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))), [partners]);

  const openCreate = () => { setDraft(makeEmptyPartner()); setView('form'); };
  const openEdit = (p) => { setDraft({ ...p }); setView('form'); };
  const backToList = () => { setView('list'); setDraft(null); };

  // 적던 것이 있으면 먼저 묻기 — asking: 묻는 중이면 { go } (저장 · 저장 안 함 뒤에 할 일 = 창 닫기 · 목록으로)
  const guard = useUnsavedGuard(draft, view === 'form');
  const [asking, setAsking] = useState(null);
  const leaveForm = (go) => { if (guard.isDirty()) setAsking({ go }); else go(); };
  const requestClose = () => leaveForm(() => onClose && onClose());

  const handleField = (e) => {
    const { name, value } = e.target;
    setDraft(prev => ({ ...prev, [name]: value }));
  };

  // 저장하는 중에는 잠금 — 빠른 두 번 누름에 거래처가 두 개 되지 않게
  const savingRef = useRef(false);
  const saveDraft = async () => {
    if (savingRef.current) return null;
    savingRef.current = true;
    try {
      return await savePartner(draft);
    } finally {
      savingRef.current = false;
    }
  };
  const handleSave = async (selectAfter) => {
    const saved = await saveDraft();
    if (!saved) return;               // 실패(중복/빈 상호) → 폼 유지
    if (selectAfter) { onSelect && onSelect(saved); onClose && onClose(); }
    else backToList();
  };

  const handlePick = (p) => { onSelect && onSelect(p); onClose && onClose(); };

  // 입력 필드 렌더 (컴포넌트가 아닌 함수 호출 → 매 렌더 remount/포커스 손실 방지)
  const field = (label, name, { placeholder = '', required = false, className = '' } = {}) => (
    <label className={`block min-w-0 ${className}`}>
      <span className="block mb-1 text-[11px] font-bold text-slate-600">{label}{required && <span className="text-red-500 ml-0.5" title="꼭 적어요">*</span>}</span>
      <input name={name} value={draft?.[name] ?? ''} onChange={handleField} placeholder={placeholder} autoFocus={required} className={MODAL_INPUT} />
    </label>
  );

  if (view === 'list') {
    return (
      <PickTableModal title="거래처 고르기" icon={Building2} onClose={onClose} rows={rows} textOf={textOf} columns={COLUMNS} onPick={handlePick}
        unit="거래처" searchHint="회사명 · 담당자 · 전화" defaultTerm={term} onTerm={setTerm} lastWidth="w-[132px]"
        emptyText="등록한 거래처가 없어요 — [새 거래처]로 등록해 주세요."
        headExtra={(
          <button type="button" onClick={openCreate} className="h-8 px-3 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 flex items-center gap-1 whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" /> 새 거래처
          </button>
        )}
        actions={p => (
          <>
            <button type="button" onClick={() => openEdit(p)} aria-label={`${p.name} 고치기`} title="고치기" className={`${ICON_BTN} hover:text-indigo-600 hover:bg-indigo-50`}><Pencil className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => deletePartner(p.id)} aria-label={`${p.name} 지우기`} title="지우기" className={`${ICON_BTN} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
          </>
        )} />
    );
  }

  return (
    <>
      <ModalFrame title={draft?.id ? '거래처 고치기' : '새 거래처'} icon={Building2} width="max-w-2xl" onClose={requestClose}
        footer={(
          <>
            <button type="button" onClick={() => leaveForm(backToList)} className={`${MODAL_CANCEL} mr-auto`}><ArrowLeft className="w-4 h-4" /> 목록</button>
            <button type="button" onClick={() => handleSave(false)} className={MODAL_CANCEL}>저장만</button>
            <button type="button" onClick={() => handleSave(true)} className={MODAL_SAVE}><Check className="w-4 h-4" /> 저장하고 고르기</button>
          </>
        )}>
        <div className="grid grid-cols-2 gap-3">
          {field('회사명(상호)', 'name', { required: true, placeholder: '예: (주)그루빅통상', className: 'col-span-2' })}
          {field('담당자', 'contact', { placeholder: '예: 홍길동 대표님' })}
          {field('휴대폰', 'mobile', { placeholder: '010-0000-0000' })}
          {field('전화', 'tel', { placeholder: '02-000-0000' })}
          {field('이메일', 'email', { placeholder: 'name@company.com' })}
          {field('주소', 'address', { placeholder: '주소', className: 'col-span-2' })}
          {field('사업자등록번호', 'bizNo', { placeholder: '000-00-00000' })}
          {field('메모', 'memo', { placeholder: '비고' })}
        </div>
      </ModalFrame>
      <UnsavedChangesDialog
        open={!!asking}
        message="거래처에 저장하지 않은 내용이 있어요. 저장할까요?"
        onSave={async () => { const { go } = asking; setAsking(null); if (await saveDraft()) go(); }}
        onDiscard={() => { const { go } = asking; setAsking(null); go(); }}
        onKeepEditing={() => setAsking(null)}
      />
    </>
  );
};
