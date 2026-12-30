import React, { useRef, useState } from 'react';
import { Settings2, Trash2, Plus } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL, MODAL_INPUT } from '../common/modalStyle';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { normalizeCare } from '../../utils/hangerSticker';

// ============================================================
// TAG 목록 설정 — CATEGORY · WEIGHT 구분 · CARE · FUNCTION (예전 '헹거 스티커 설정' — 대표님 요청 2026-10-14 '설정에서 추가 가능')
//  · 헹거 스티커 · 설계서/원가 계산기 'TAG · 부가 정보' 칸 · SWATCH TAG가 같이 씀 (2026-12-13 WEIGHT 구분 · FUNCTION 더함)
//  · 회사 공통 (settings/general.hangerStickerOptions) — [추가]·🗑 를 누르면 바로 저장 (원사 분류·바이어 목록과 같은 방식)
//  · CARE · FUNCTION은 이 순서대로 엑셀 칸에. WEIGHT 구분은 글자 그대로(대소문자 — EZ-TEX 'LIGHT-WEIGHT(250gsm↓)'), 나머지는 대문자
//  · 목록에서 지워도 이미 넣은 원단 · 스티커 값은 그대로 (입력 칸에 '설정에 없음'으로 보임). 마지막 하나는 못 지움
//  · 추가 칸에 글자를 넣고 [추가]를 안 누른 채 닫으면 '저장할까요?' (팝업 창 규약)
// ============================================================

const SECTIONS = [
  { key: 'categories', title: 'CATEGORY', hint: '헹거 스티커 가운데 큰 글자 · SWATCH TAG CATEGORY', placeholder: '예: MERINO BASIC', upper: true },
  { key: 'weightClasses', title: 'WEIGHT 구분', hint: '원단 무게 구분 — 사람이 골라요 (EZ-TEX 부가 정보 WEIGHT)', placeholder: '예: LIGHT-WEIGHT(250gsm↓)', upper: false },
  { key: 'careItems', title: 'CARE', hint: '세탁 — 이 순서대로 헹거 스티커 CARE 칸 · SWATCH TAG 오른쪽 위 칸에', placeholder: '예: DRY FLAT', upper: true },
  { key: 'functions', title: 'FUNCTION', hint: '기능 — 이 순서대로 SWATCH TAG 오른쪽 긴 칸에', placeholder: '예: ANTI-PILLING', upper: true },
];

const cleanItem = (v, upper = true) => {
  const t = String(v || '').replace(/\s+/g, ' ').trim();
  return upper ? t.toUpperCase() : t;
};
const sectionOf = (key) => SECTIONS.find(s => s.key === key);

export const StickerSettingsModal = ({ options, stickers = [], fabrics = [], onSave, onClose }) => {
  const [drafts, setDrafts] = useState({ categories: '', weightClasses: '', careItems: '', functions: '' }); // 추가 칸 글자
  const [notes, setNotes] = useState({});                                 // 칸마다 안내 (이미 있어요 등)
  const [pendingClose, setPendingClose] = useState(false);
  const busyRef = useRef(false);

  // 쓰는 곳 — 원단 TAG 정보 + 헹거 스티커에 저장된 예전 값
  const usedCount = (key, item) => {
    const inTag = (f) => {
      const t = f?.tagInfo || {};
      if (key === 'categories') return String(t.category || '').toUpperCase() === item;
      if (key === 'weightClasses') return String(t.weightClass || '') === item;
      if (key === 'careItems') return normalizeCare(t.care).includes(item);
      return (Array.isArray(t.functions) ? t.functions : []).map(v => String(v).toUpperCase()).includes(item);
    };
    const inSticker = (st) => (key === 'categories' ? String(st.title || '').toUpperCase() === item
      : key === 'careItems' ? normalizeCare(st.care).includes(item) : false);
    return { fabrics: fabrics.filter(inTag).length, stickers: stickers.filter(inSticker).length };
  };
  const usedText = (u) => [u.fabrics && `원단 ${u.fabrics}`, u.stickers && `스티커 ${u.stickers}`].filter(Boolean).join(' · ') || '사용 안 함';

  // 목록 하나만 바꿔서 저장 (App이 최신 설정에 얹음 — 두 목록을 이어서 추가해도 앞의 것이 덮이지 않게)
  const save = async (key, nextList) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    try {
      return (await onSave(key, nextList)) !== false;
    } finally {
      busyRef.current = false;
    }
  };

  const addItem = async (key) => {
    const item = cleanItem(drafts[key], sectionOf(key)?.upper);
    if (!item) return true;
    if ((options[key] || []).includes(item)) {
      setNotes(prev => ({ ...prev, [key]: `'${item}'은(는) 이미 있어요.` }));
      return false;
    }
    const ok = await save(key, [...(options[key] || []), item]);
    if (ok) {
      setDrafts(prev => ({ ...prev, [key]: '' }));
      setNotes(prev => ({ ...prev, [key]: '' }));
    }
    return ok;
  };

  const removeItem = async (key, item) => {
    const list = options[key] || [];
    if (list.length <= 1) {
      setNotes(prev => ({ ...prev, [key]: '마지막 하나는 지울 수 없어요.' }));
      return;
    }
    const used = usedCount(key, item);
    const usedNow = used.fabrics + used.stickers > 0;
    if (!window.confirm(`'${item}'을(를) 목록에서 지울까요?${usedNow ? `\n이미 넣은 값(${usedText(used)})은 그대로 남아요.` : ''}`)) return;
    if (await save(key, list.filter(x => x !== item))) setNotes(prev => ({ ...prev, [key]: '' }));
  };

  // 닫기 — 추가 칸에 글자가 남아 있으면 묻기
  const hasDraft = SECTIONS.some(s => cleanItem(drafts[s.key], s.upper));
  const requestClose = () => { if (hasDraft) setPendingClose(true); else onClose(); };
  const addDraftsAndClose = async () => {
    for (const s of SECTIONS) {
      if (cleanItem(drafts[s.key], s.upper) && !(await addItem(s.key))) { setPendingClose(false); return; }
    }
    setPendingClose(false);
    onClose();
  };

  return (
    <>
      <ModalFrame title="TAG 목록 설정" icon={Settings2} z="z-[10005]" onClose={requestClose} bodyClass="p-4 sm:p-5 space-y-5"
        sub="회사 공통 목록이에요 (헹거 스티커 · 설계서 'TAG · 부가 정보' · SWATCH TAG가 같이 써요). [추가] · 휴지통을 누르면 바로 저장돼요. 지워도 이미 넣은 값은 그대로예요."
        footer={<button type="button" onClick={requestClose} className={MODAL_CANCEL}>닫기</button>}>
            {SECTIONS.map(sec => {
              const list = options[sec.key] || [];
              return (
                <section key={sec.key}>
                  <div className="mb-1.5">
                    <h4 className="text-sm font-extrabold text-slate-700">{sec.title}</h4>
                    <p className="text-[11px] text-slate-500">{sec.hint}</p>
                  </div>
                  <ul className="space-y-1.5 mb-2">
                    {list.map((item) => {
                      const used = usedText(usedCount(sec.key, item));
                      return (
                        <li key={item} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-1.5 py-1.5">
                          <span className="flex-1 min-w-0 truncate text-sm font-extrabold text-slate-700">{item}</span>
                          <span className="text-[11px] text-slate-500 shrink-0">{used}</span>
                          <button type="button" onClick={() => removeItem(sec.key, item)} aria-label={`${item} 지우기`} title="목록에서 지우기"
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded shrink-0">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex gap-2">
                    <input type="text" value={drafts[sec.key]} placeholder={sec.placeholder}
                      onChange={e => { const v = sec.upper ? e.target.value.toUpperCase() : e.target.value; setDrafts(prev => ({ ...prev, [sec.key]: v })); setNotes(prev => ({ ...prev, [sec.key]: '' })); }}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addItem(sec.key); }}
                      aria-label={`${sec.title} 추가할 글자`} className={`${MODAL_INPUT} font-bold`} />
                    <button type="button" onClick={() => addItem(sec.key)}
                      className="h-8 px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1 shrink-0">
                      <Plus className="w-3.5 h-3.5" /> 추가
                    </button>
                  </div>
                  {notes[sec.key] && <p className="text-[11px] font-bold text-red-600 mt-1">{notes[sec.key]}</p>}
                </section>
              );
            })}
      </ModalFrame>

      <UnsavedChangesDialog
        open={pendingClose}
        message="추가 칸에 [추가]하지 않은 글자가 있어요. 목록에 추가할까요?"
        onSave={addDraftsAndClose}
        onDiscard={() => { setPendingClose(false); onClose(); }}
        onKeepEditing={() => setPendingClose(false)}
      />
    </>
  );
};
