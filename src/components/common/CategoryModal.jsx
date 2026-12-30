import React, { useState } from 'react';
import { Tags, Edit2, Trash2 } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

// ============================================================
// 원사 분류 관리 — 추가 · 이름 바꾸기 · 삭제 · 합치기 (원사 라이브러리 [더보기 ▾] → 분류 관리)
//  처리 · 확인 글자는 App (handleSaveCategoryEdit · handleDeleteCategory · handleMergeCategories)
//  2026-12-30: 화면 말을 '카테고리' → '분류'로 (원사 목록 칸 이름과 같게) · 이름을 적은 채 닫으면 물어봄 (업체 목록 창과 같게)
//  열려 있을 때만 그림 (부르는 쪽에서 {열림 && <CategoryModal />})
// ============================================================

const inputCls = 'h-9 border border-slate-300 rounded-md px-2.5 text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 ring-indigo-100 uppercase';
const Title = ({ children }) => <h4 className="text-sm font-extrabold text-slate-800">{children}</h4>;

export const CategoryModal = ({
  onClose,
  categories,
  editingCategoryOld,
  setEditingCategoryOld,
  editingCategoryNew,
  setEditingCategoryNew,
  handleSaveCategoryEdit,
  handleDeleteCategory,
  handleMergeCategories,
  yarnLibrary = []
}) => {
  const [mergeTarget, setMergeTarget] = useState('');
  const [mergeSources, setMergeSources] = useState([]);
  const [asking, setAsking] = useState(false);

  const countOf = (cat) => (yarnLibrary || []).filter(y => String(y.category || '').toUpperCase() === String(cat).toUpperCase()).length;
  const resetMerge = () => { setMergeTarget(''); setMergeSources([]); };
  const stopEdit = () => { setEditingCategoryOld(null); setEditingCategoryNew(''); };
  const closeAll = () => { onClose(); stopEdit(); };
  // 적어 놓고 아직 [추가] · [저장]을 안 누른 이름 (없으면 '')
  const typedName = editingCategoryNew.trim() === (editingCategoryOld ?? '') ? '' : editingCategoryNew.trim();
  const requestClose = () => { if (typedName) setAsking(true); else closeAll(); };
  const toggleSource = (cat) => setMergeSources(prev => prev.includes(cat) ? prev.filter(s => s !== cat) : [...prev, cat]);
  const runMerge = () => {
    if (!mergeTarget || mergeSources.length === 0) return;
    handleMergeCategories && handleMergeCategories(mergeSources, mergeTarget);
    resetMerge();
  };
  const mergeableSources = categories.filter(c => c !== mergeTarget);

  return (
    <>
      <ModalFrame title="원사 분류 관리" icon={Tags} width="max-w-md" onClose={requestClose} bodyClass="p-4 sm:p-5 space-y-5">
        <section>
          <Title>분류 목록</Title>
          <p className="mt-0.5 text-[11px] text-slate-500">이름을 바꾸면 그 분류를 쓰는 <b className="text-orange-700">모든 원사의 분류가 같이 바뀌어요</b>. 숫자는 그 분류의 원사 수예요.</p>
          <div className="mt-1.5 border border-slate-200 rounded-md divide-y divide-slate-200 max-h-60 overflow-y-auto">
            {categories.map(cat => (
              <div key={cat} className="flex items-center gap-1.5 px-2 min-h-[36px]">
                {editingCategoryOld === cat ? (
                  <>
                    <input type="text" value={editingCategoryNew} onChange={e => setEditingCategoryNew(String(e.target.value).toUpperCase())} aria-label={`${cat} 새 이름`} autoFocus className={`${inputCls} !h-7 flex-1 min-w-0`} />
                    <button type="button" onClick={() => handleSaveCategoryEdit(cat, editingCategoryNew)} className="h-7 px-2.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0">저장</button>
                    <button type="button" onClick={stopEdit} className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold shrink-0">취소</button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 truncate font-bold text-sm text-slate-700 uppercase">{cat}</span>
                    <span className="text-xs font-mono text-slate-500">{countOf(cat)}</span>
                    <button type="button" onClick={() => { setEditingCategoryOld(cat); setEditingCategoryNew(cat); }} aria-label={`${cat} 이름 바꾸기`} title="이름 바꾸기" className="ml-auto p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleDeleteCategory(cat)} aria-label={`${cat} 삭제`} title="삭제 (쓰는 원사가 없을 때만)" className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <input type="text" value={editingCategoryOld === null ? editingCategoryNew : ''} aria-label="새 분류 이름" placeholder="새 분류 이름"
              onChange={e => { if (editingCategoryOld === null) setEditingCategoryNew(String(e.target.value).toUpperCase()); }}
              onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSaveCategoryEdit(null, editingCategoryNew)}
              className={`${inputCls} flex-1 min-w-0`} />
            <button type="button" onClick={() => handleSaveCategoryEdit(null, editingCategoryNew)} className="h-9 px-4 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold whitespace-nowrap">추가</button>
          </div>
        </section>

        {/* 분류 합치기 */}
        <section className="border-t border-slate-200 pt-4">
          <Title>분류 합치기</Title>
          <p className="mt-0.5 text-[11px] text-slate-500">고른 분류의 <b className="text-slate-700">원사가 모두 남길 분류로 옮겨지고</b>, 합쳐진 분류는 목록에서 없어져요.</p>
          <label className="mt-2 block text-[11px] font-bold text-slate-500">① 남길 분류
            <select value={mergeTarget} onChange={e => { setMergeTarget(e.target.value); setMergeSources(prev => prev.filter(s => s !== e.target.value)); }}
              className={`${inputCls} mt-0.5 w-full font-bold text-slate-700 cursor-pointer`}>
              <option value="">남길 분류 고르기</option>
              {categories.map(cat => <option key={cat} value={cat}>{cat} ({countOf(cat)}개)</option>)}
            </select>
          </label>
          <div className="mt-2 text-[11px] font-bold text-slate-500">② 합칠 분류 (여러 개)</div>
          <div className="mt-0.5 grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
            {mergeableSources.map(cat => {
              const checked = mergeSources.includes(cat);
              return (
                <label key={cat} className={`flex items-center gap-2 min-w-0 px-2 py-1.5 rounded-md cursor-pointer border ${checked ? 'bg-indigo-50 border-indigo-200 text-indigo-900' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleSource(cat)} className="w-4 h-4 shrink-0 accent-indigo-600" />
                  <span className="text-xs font-bold truncate uppercase">{cat} <span className="font-mono font-normal text-slate-500">{countOf(cat)}</span></span>
                </label>
              );
            })}
            {mergeableSources.length === 0 && <div className="col-span-2 text-center text-slate-500 text-xs py-3">합칠 분류가 없어요</div>}
          </div>
          <button type="button" onClick={runMerge} disabled={!mergeTarget || mergeSources.length === 0}
            className="w-full mt-2 h-9 rounded-md text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed">
            {mergeTarget && mergeSources.length > 0 ? `${mergeSources.length}개 → '${mergeTarget}'(으)로 합치기` : '합치기'}
          </button>
        </section>
      </ModalFrame>
      <UnsavedChangesDialog
        open={asking}
        message={editingCategoryOld === null ? `적은 '${typedName}'을(를) 아직 [추가]하지 않았어요. 분류에 추가할까요?` : `'${editingCategoryOld}' 이름을 '${typedName}'(으)로 바꾸던 중이에요. 저장할까요?`}
        onSave={() => { setAsking(false); handleSaveCategoryEdit(editingCategoryOld, typedName); }}
        onDiscard={() => { setAsking(false); closeAll(); }}
        onKeepEditing={() => setAsking(false)}
      />
    </>
  );
};
