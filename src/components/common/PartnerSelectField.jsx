import React, { useRef, useState } from 'react';
import { Building2, ChevronDown, List } from 'lucide-react';
import { PartnerPickerModal } from './PartnerPickerModal';

// ============================================================
// 거래처 선택 필드 — 클릭하면 PartnerPickerModal 오픈, 선택 시 onSelect(partner)
//  value: 현재 선택된 상호명(문자열)
//  onSelect(partner): 선택 결과 (partner 객체 전체 전달 → 호출부에서 필요한 필드 채움)
//  견적/PI/개발/오더 등에서 공통 사용
//  onTyped(이름): 주면 직접 적기도 — [적는 칸] + [고르기] (원사 칸 YarnPickField 와 같은 모양. 고객 상담 일회성 고객사 — 2026-12-29)
//    onTypedDone(적기 전 이름): 다 적고 칸을 나갈 때 한 번 · suggestions: 적을 때 추천할 이름들
//    거래처에 없는 이름은 '직접 적음' 표시 — 거래처에 등록하지 않고 그 문서에만 남음
//    registerDraft: 주면 그 옆에 [거래처로 등록] — 적어 둔 값(상호 · 담당자 · 연락처)이 채워진 등록 창이 열림
// ============================================================
export const PartnerSelectField = ({
  value, onSelect,
  partners = [], savePartner, deletePartner, makeEmptyPartner,
  placeholder = '거래처 고르기', className = '', disabled = false,
  onTyped, onTypedDone, suggestions = [], ariaLabel, registerDraft,
}) => {
  const [open, setOpen] = useState(false);   // false | 'list' | 'register'
  const beforeRef = useRef('');
  const allowTyped = typeof onTyped === 'function';
  const typedKey = String(value || '').trim().toUpperCase();
  // 거래처 목록을 아직 못 받았으면(빈 목록) 표시하지 않음
  const oneOff = allowTyped && !!typedKey && partners.length > 0 && !partners.some(p => String(p?.name || '').trim().toUpperCase() === typedKey);

  return (
    <>
      {allowTyped ? (
        <div className={`w-full flex items-center gap-1 ${className}`}>
          <input value={value || ''} disabled={disabled} placeholder={placeholder} aria-label={ariaLabel} list="partner-name-suggestions"
            onFocus={() => { beforeRef.current = value || ''; }}
            onChange={e => onTyped(e.target.value)}
            onBlur={() => { if ((value || '') !== beforeRef.current) { onTypedDone?.(beforeRef.current); beforeRef.current = value || ''; } }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
            title="거래처에 있는 이름이면 담당자가 자동으로 들어와요. 없는 이름은 이 문서에만 적혀요 (거래처에 등록 안 함)"
            className="min-w-0 flex-1 h-full min-h-[32px] px-2 text-xs font-bold uppercase text-slate-800 bg-transparent outline-none focus:bg-blue-50 focus:ring-1 ring-inset ring-blue-500 placeholder-slate-400 placeholder:font-normal" />
          <datalist id="partner-name-suggestions">{suggestions.map(n => <option key={n} value={n} />)}</datalist>
          {oneOff && <span className={`shrink-0 text-[10px] font-bold text-slate-500 bg-slate-100 rounded px-1 py-px whitespace-nowrap ${registerDraft ? 'hidden 2xl:inline' : ''}`} title="거래처에 없는 이름이에요 — 이 문서에만 적혀요">직접 적음</span>}
          {oneOff && registerDraft && !disabled && (
            <button type="button" onClick={() => setOpen('register')} aria-label="거래처로 등록" title="거래처에 없는 이름이에요 (직접 적음 — 이 문서에만). 누르면 적어 둔 담당자 · 연락처 그대로 거래처에 등록해요"
              className="shrink-0 h-6 px-1.5 text-[11px] font-bold rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 whitespace-nowrap"><span className="hidden xl:inline">거래처로 </span>등록</button>
          )}
          {!disabled && (
            <button type="button" onClick={() => setOpen('list')} title="거래처에서 고르기 · 새 거래처 등록"
              className="shrink-0 h-6 px-1.5 mr-1 flex items-center gap-0.5 text-[11px] font-bold rounded border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 whitespace-nowrap">
              <List className="w-3 h-3" /> 고르기
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen('list')}
          className={`w-full flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white hover:border-indigo-300 hover:bg-slate-50 focus:ring-2 focus:ring-indigo-500 outline-none transition-colors ${className}`}
        >
          <span className={`flex items-center gap-1.5 truncate ${value ? 'text-slate-800 font-bold uppercase' : 'text-slate-400 font-medium'}`}>
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            {value || placeholder}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {/* open일 때만 마운트 → 열 때마다 초기 상태(목록/검색초기화)로 시작 */}
      {open && (
        <PartnerPickerModal
          initialDraft={open === 'register' ? registerDraft : null}
          onClose={() => setOpen(false)}
          partners={partners}
          onSelect={onSelect}
          savePartner={savePartner}
          deletePartner={deletePartner}
          makeEmptyPartner={makeEmptyPartner}
        />
      )}
    </>
  );
};
