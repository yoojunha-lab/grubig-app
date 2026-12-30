import React, { useState, useMemo, useRef } from 'react';
import { X, Search, Plus, Pencil, Trash2, Check, ArrowLeft, Building2 } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';

// ============================================================
// 거래처 선택 모달 (ezTex '고객사 선택' 스타일)
//  - 검색 + 목록(회사명·주소·전화·담당자·휴대폰) + 행 클릭 선택
//  - 모달 안에서 바로 신규 등록 / 수정 / 삭제
//  - onSelect(partner) 로 선택 결과 전달
//  - 등록 · 수정 칸에 적다가 X · 바깥 · [목록]을 누르면 '저장할까요?' (2026-12-30 — 예전엔 적은 값이 그냥 사라졌음)
//  견적/PI/개발/오더 등 모든 거래처 선택에서 공통 사용
// ============================================================
// 항상 "열린 상태"로만 마운트됨(PartnerSelectField가 open일 때만 조건부 렌더).
// → 열 때마다 새로 마운트되어 view/draft/search가 자동 초기화되므로 별도 리셋 effect가 필요 없음.
export const PartnerPickerModal = ({
  onClose, partners = [], onSelect,
  savePartner, deletePartner, makeEmptyPartner,
  initialDraft = null,   // 주면 그 값이 채워진 신규 등록 칸으로 바로 열림 (고객 상담 [거래처로 등록])
}) => {
  const [search, setSearch] = useState('');
  const [view, setView] = useState(initialDraft ? 'form' : 'list');   // 'list' | 'form'
  const [draft, setDraft] = useState(() => (initialDraft ? { ...makeEmptyPartner(), ...initialDraft } : null));

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase();
    const list = [...(partners || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    if (!t) return list;
    return list.filter(p =>
      [p.name, p.address, p.tel, p.contact, p.mobile, p.bizNo, p.email]
        .some(v => String(v || '').toLowerCase().includes(t))
    );
  }, [partners, search]);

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
    <div className={className}>
      <label className="block text-[11px] font-bold text-slate-500 mb-1">{label}{required && ' *'}</label>
      <input
        name={name}
        value={draft?.[name] ?? ''}
        onChange={handleField}
        placeholder={placeholder}
        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
      />
    </div>
  );

  return (
    <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 md:p-6 overflow-y-auto" onClose={requestClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl my-2 md:my-6" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" />
            {view === 'list' ? '거래처 선택' : (draft?.id ? '거래처 수정' : '신규 거래처 등록')}
          </h3>
          <button type="button" onClick={requestClose} aria-label="닫기" title="닫기" className="text-slate-400 hover:text-slate-600 p-1"><X className="w-5 h-5" /></button>
        </div>

        {view === 'list' ? (
          <div className="p-4">
            {/* 검색 + 신규 */}
            <div className="flex items-center gap-2 mb-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  autoFocus
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="회사명·담당자·주소·전화 검색"
                  className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <button onClick={openCreate} className="shrink-0 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> 신규 등록
              </button>
            </div>

            {/* 목록 */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="max-h-[52vh] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase tracking-wide sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-bold">회사명</th>
                      <th className="py-2 px-3 font-bold">주소</th>
                      <th className="py-2 px-3 font-bold w-28">전화</th>
                      <th className="py-2 px-3 font-bold w-24">담당자</th>
                      <th className="py-2 px-3 font-bold w-28">휴대폰</th>
                      <th className="py-2 px-2 w-16"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-400">
                        {search ? '검색 결과가 없습니다.' : '등록된 거래처가 없습니다. [신규 등록]으로 추가하세요.'}
                      </td></tr>
                    ) : filtered.map(p => (
                      <tr key={p.id} onClick={() => handlePick(p)} className="hover:bg-indigo-50/60 cursor-pointer group">
                        <td className="py-2 px-3 font-bold text-slate-800">{p.name}</td>
                        <td className="py-2 px-3 text-slate-500 truncate max-w-[200px]" title={p.address}>{p.address || '-'}</td>
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{p.tel || '-'}</td>
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{p.contact || '-'}</td>
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{p.mobile || '-'}</td>
                        <td className="py-2 px-2" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center gap-0.5 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => openEdit(p)} title="수정" className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={() => deletePartner(p.id)} title="삭제" className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">행을 클릭하면 선택됩니다. 총 {filtered.length}개</p>
          </div>
        ) : (
          /* 등록/수정 폼 */
          <div className="p-5">
            <div className="grid grid-cols-2 gap-3">
              {field('회사명(상호)', 'name', { required: true, placeholder: '예: (주)그루빅통상', className: 'col-span-2' })}
              {field('사업자등록번호', 'bizNo', { placeholder: '000-00-00000' })}
              {field('담당자', 'contact', { placeholder: '예: 홍길동 대표님' })}
              {field('전화', 'tel', { placeholder: '02-000-0000' })}
              {field('휴대폰', 'mobile', { placeholder: '010-0000-0000' })}
              {field('이메일', 'email', { placeholder: 'name@company.com' })}
              {field('주소', 'address', { placeholder: '주소', className: 'col-span-2' })}
              {field('메모', 'memo', { placeholder: '비고', className: 'col-span-2' })}
            </div>
            <div className="flex items-center justify-between mt-5">
              <button type="button" onClick={() => leaveForm(backToList)} className="text-slate-500 hover:text-slate-700 text-sm font-bold flex items-center gap-1.5">
                <ArrowLeft className="w-4 h-4" /> 목록
              </button>
              <div className="flex gap-2">
                <button onClick={() => handleSave(false)} className="bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-50">
                  저장
                </button>
                <button onClick={() => handleSave(true)} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 flex items-center gap-1.5">
                  <Check className="w-4 h-4" /> 저장하고 선택
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <UnsavedChangesDialog
        open={!!asking}
        message="거래처에 저장하지 않은 내용이 있어요. 저장할까요?"
        onSave={async () => { const { go } = asking; setAsking(null); if (await saveDraft()) go(); }}
        onDiscard={() => { const { go } = asking; setAsking(null); go(); }}
        onKeepEditing={() => setAsking(null)}
      />
    </ModalBackdrop>
  );
};
