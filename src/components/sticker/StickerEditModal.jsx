import React, { useMemo, useRef, useState } from 'react';
import { X, Save, Trash2, Download, AlertTriangle, ExternalLink, Tag, Lock } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { StickerPreview } from './StickerPreview';
import {
  makeBlankSticker, normalizeSticker, stickerFieldsFromFabric, stickerSpecOf, stickerArtDiffers, stickerCellValues,
  stickerTagOf, eztexQrNumber, STICKER_CARE_MAX_LINES,
} from '../../utils/hangerSticker';
import { todayLocalISO } from '../../utils/helpers';

// 마지막 저장 날짜 — 이 PC 날짜로 (ISO 글자를 그냥 자르면 UTC라 오전 9시 전 저장은 전날로 보임)
const localDateOf = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? todayLocalISO(d) : '';
};

// ============================================================
// 헹거 스티커 입력 창 (기타 ▾ 헹거 스티커 — 대표님 요청 2026-10-14)
//  · 아이템(원단 관리) 필수 — 고르면 ART(고칠 수 있음) · WIDTH · WEIGHT(고칠 수 없음, 지금 아이템 값)
//  · CATEGORY · CONTENT · TYPE · CARE · QR = 아이템 'TAG · 부가 정보' (2026-12-13 — 설계서 · 원가 계산기에서 고침, 여기선 잠금)
//    아이템에 TAG 정보가 하나도 없으면 이 스티커에 저장돼 있던 예전 값 (EZ-TEX TAG 가져오기를 하면 아이템으로 옮겨짐 — 2026-12-14 칸마다 → 아이템 통째로)
//  · 직접 넣는 칸: ART · 아래 설명 — 오른쪽에 스티커 미리보기
//  · 저장 안 한 변경이 있으면 닫기 전에 '저장할까요?' (팝업 창 규약 — 새 스티커는 빈 양식 기준)
// ============================================================

const inputCls = 'w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:ring-2 ring-amber-200';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-0.5';
const ItemBadge = () => <span className="ml-1 text-[9px] font-extrabold px-1 py-px rounded bg-blue-50 text-blue-600 border border-blue-200">아이템</span>;

// 아이템 값만 보이는 잠긴 칸 (WIDTH · WEIGHT · TAG 정보) — old: 아이템 칸이 비어서 스티커에 저장된 예전 값을 보여 줄 때
const LockedField = ({ label, sub, value, placeholder, old = false, className = '' }) => (
  <div className={className}>
    <label className={labelCls}>{label}<ItemBadge /> {sub && <span className="font-medium text-slate-400">{sub}</span>}</label>
    <div className={`w-full rounded-lg px-2.5 py-1.5 text-sm border flex items-center gap-1.5 ${value ? (old ? 'bg-amber-50 border-amber-200 text-slate-800 font-bold' : 'bg-slate-100 border-slate-200 text-slate-800 font-bold') : 'bg-slate-50 border-dashed border-slate-300 text-slate-400'}`}
      title={old ? '아이템에 TAG 정보가 하나도 없어서 이 스티커에 저장돼 있던 예전 값을 써요' : '아이템(원단 관리) 값 그대로 — 여기서는 고칠 수 없어요'}>
      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      <span className="truncate">{value || placeholder}</span>
      {value && old && <span className="ml-auto shrink-0 text-[10px] font-bold text-amber-700">스티커 예전 값</span>}
    </div>
  </div>
);

export const StickerEditModal = ({
  stickerId = null,      // 고치는 스티커 id (새 스티커면 null)
  stickers = [],         // 저장된 스티커 전체 (같은 아이템 알림 · 입력 추천)
  savedFabrics = [],
  options,               // TAG 목록 설정 (resolveStickerOptions) — 새 스티커 빈 양식
  onSave,                // (form, id) => 저장한 문서 | null
  onDelete,              // (id) => 지웠으면 true
  onDownload,            // (sticker) => 받았으면 true
  onOpenSticker,         // (id) => 다른 스티커 열기 (같은 아이템 스티커)
  onClose,
}) => {
  const savedDoc = stickerId ? stickers.find(s => s.id === stickerId) || null : null;
  const [baseline] = useState(() => (savedDoc ? normalizeSticker(savedDoc, options) : makeBlankSticker(options)));
  const [form, setForm] = useState(baseline);
  const [pending, setPending] = useState(null);   // '저장할까요?' 뒤에 할 일
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const { isDirty } = useUnsavedGuard(form, true, { initial: baseline });

  const patch = (fields) => setForm(prev => ({ ...prev, ...fields }));

  // ── 아이템 (원단 관리 — App에서 이미 Article 순서로 정렬해 둔 목록) ──
  const fabricOptions = useMemo(() => (savedFabrics || [])
    .filter(f => String(f?.article || '').trim())
    .map(f => ({ id: String(f.id), name: `${f.article}${f.itemName ? ` · ${f.itemName}` : ''}` })), [savedFabrics]);
  const fabric = form.fabricId ? (savedFabrics || []).find(f => String(f.id) === String(form.fabricId)) || null : null;
  const spec = stickerSpecOf(form, fabric);
  // CATEGORY · CONTENT · TYPE · CARE · QR — 아이템 TAG 정보 (아이템에 TAG 정보가 하나도 없으면 스티커 예전 값)
  const tag = stickerTagOf(form, fabric);
  const tagOld = (key) => !!fabric && !tag.fromItem[key];
  const tagEmpty = !!fabric && !Object.values(tag.fromItem).some(Boolean);
  const sameItem = form.fabricId
    ? stickers.filter(s => s.id !== stickerId && String(s.fabricId || '') === String(form.fabricId))
    : [];

  // 아이템을 고르면 ART · WIDTH · WEIGHT를 그 아이템 값으로 / 칸을 비우면 연결과 WIDTH·WEIGHT를 비움 (ART는 그대로)
  // 아이템을 바꾸면 스티커에 남아 있던 예전 TAG 값(앞 아이템 것)은 비움 — 새 아이템 TAG 정보만 씀
  const OLD_TAG_CLEAR = { title: '', content: '', type: '', care: [], qr: '' };
  const applyFabric = (fabricId) => {
    const f = (savedFabrics || []).find(x => String(x.id) === String(fabricId)) || null;
    if (!f) { patch({ fabricId: '', width: '', weight: '', ...OLD_TAG_CLEAR }); return; }
    patch({ ...stickerFieldsFromFabric(f), ...(String(f.id) !== String(form.fabricId) ? OLD_TAG_CLEAR : {}) });
  };

  // ── 저장 · 닫기 ──
  const doSave = async () => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    try {
      return await onSave(form, stickerId);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const guard = (action) => { if (isDirty()) setPending(() => action); else action(); };
  const requestClose = () => guard(onClose);
  const handleSave = async () => { if (await doSave()) onClose(); };
  // 저장하고 엑셀 받기 — 고친 게 없으면 저장된 스티커 그대로 받음
  //  받기를 그만뒀거나(예: 'QR 없음' 확인에서 취소) 못 받았으면 창을 닫지 않음
  //  → 방금 저장했으면 저장된 스티커로 다시 열어서 이어서 고치게 (새 스티커가 두 번 저장되지 않게)
  const handleSaveAndDownload = async () => {
    const needSave = isDirty() || !savedDoc;
    const target = needSave ? await doSave() : savedDoc;
    if (!target) return;
    if (await onDownload(target)) { onClose(); return; }
    if (needSave) onOpenSticker(target.id);
  };
  const handleDelete = async () => { if (await onDelete(stickerId)) onClose(); };
  const keepEditing = () => setPending(null);
  const leaveWithoutSave = () => { const act = pending; setPending(null); if (act) act(); };
  const saveAndLeave = async () => {
    const saved = await doSave();
    if (!saved) return; // 저장 못 하면 그대로 (입력값 보존)
    const act = pending;
    setPending(null);
    if (act) act();
  };

  // 화면 표시용 (머리 '● 저장 안 한 변경' · 엑셀 버튼 이름) — 닫을 때 묻는 건 useUnsavedGuard(isDirty)
  const dirtyNow = JSON.stringify(form) !== JSON.stringify(baseline);
  const specNote = !form.fabricId
    ? '아이템을 고르면 채워져요.'
    : !fabric
      ? '연결된 아이템을 원단 관리에서 찾을 수 없어서 마지막으로 저장한 값을 써요.'
      : (!spec.width || !spec.weight)
        ? `이 아이템에는 ${[!spec.width && '폭', !spec.weight && '중량(gsm)'].filter(Boolean).join('·')} 정보가 없어요 — 원단 관리에서 넣어 주세요.`
        : tagEmpty
          ? '이 아이템에 TAG · 부가 정보가 없어요 — 원단 관리에서 그 원단을 열어(설계서 · 원가 계산기) TAG · 부가 정보 칸에 넣거나, [EZ-TEX TAG 가져오기]를 해 주세요.'
          : '아이템 값 그대로예요. 바꾸려면 원단 관리에서 그 원단을 열어(설계서 · 원가 계산기) 고쳐 주세요 (스티커도 따라 바뀌어요).';

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-2 sm:p-4" onClose={requestClose}>
        <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[94vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
          {/* 머리 */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 shrink-0">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Tag className="w-5 h-5 text-amber-600 shrink-0" />
                <span className="truncate">{savedDoc ? `헹거 스티커 — ${savedDoc.art || '이름 없음'}` : '헹거 스티커 만들기'}</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                {savedDoc
                  ? `마지막 저장 ${localDateOf(savedDoc.updatedAt)}${savedDoc.updatedBy ? ` · ${savedDoc.updatedBy}` : ''}`
                  : '아이템을 고르면 ART · WIDTH · WEIGHT · TAG 정보가 채워져요.'}
                {dirtyNow && <span className="ml-2 font-bold text-amber-600">● 저장 안 한 변경 있음</span>}
              </p>
            </div>
            <button type="button" onClick={requestClose} className="text-slate-400 hover:text-slate-600 shrink-0" title="닫기"><X className="w-6 h-6" /></button>
          </div>

          {/* 본문 — 왼쪽 입력 · 오른쪽 미리보기 */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row gap-5 items-start">
              <div className="flex-1 min-w-0 w-full space-y-3">
                {/* 아이템 */}
                <section className={`border rounded-xl p-3 ${form.fabricId ? 'bg-slate-50 border-slate-200' : 'bg-amber-50/60 border-amber-200'}`}>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    아이템 <span className="text-red-500">*</span> <span className="font-medium text-slate-400">(원단 관리 — 꼭 골라 주세요. 고르면 ART · WIDTH · WEIGHT · TAG 정보)</span>
                  </label>
                  <SearchableSelect value={form.fabricId} options={fabricOptions} onChange={applyFabric} placeholder="Article·원단명으로 검색" />
                  {sameItem.length > 0 && (
                    <div className="mt-2 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5 text-[11px] text-blue-800 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>이 아이템 스티커가 이미 있어요:</span>
                      {sameItem.map(s => (
                        <button key={s.id} type="button" onClick={() => guard(() => onOpenSticker(s.id))}
                          className="font-bold underline underline-offset-2 hover:text-blue-950 flex items-center gap-0.5">
                          {s.art || '이름 없음'} 열기 <ExternalLink className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* 스티커 칸 — ART만 고침, 나머지는 아이템 값 (TAG 정보는 설계서 · 원가 계산기 'TAG · 부가 정보' 칸 — 2026-12-13) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>ART.<ItemBadge /> <span className="font-medium text-slate-400">(고칠 수 있음)</span></label>
                    <input type="text" value={form.art} onChange={e => patch({ art: e.target.value.toUpperCase() })} placeholder="예: PW1001" className={`${inputCls} font-bold uppercase`} />
                    {stickerArtDiffers(form, fabric) && (
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        아이템 Article은 <b>{String(fabric.article || '').toUpperCase()}</b>
                        <button type="button" onClick={() => patch({ art: String(fabric.article || '').trim().toUpperCase() })}
                          className="ml-1.5 font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2">아이템 Article로</button>
                      </p>
                    )}
                  </div>
                  <LockedField label="CATEGORY" sub="(가운데 큰 글자)" value={tag.title} old={tagOld('title')} placeholder={form.fabricId ? '아이템에 CATEGORY가 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField className="sm:col-span-2" label="CONTENT" sub="(혼용률)" value={tag.content} old={tagOld('content')} placeholder={form.fabricId ? '아이템에 CONTENT가 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField className="sm:col-span-2" label="TYPE" sub="(아이템 FABRICATION)" value={tag.type} old={tagOld('type')} placeholder={form.fabricId ? '아이템에 FABRICATION이 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField label="WIDTH" sub="(내폭/외폭)" value={spec.width} placeholder={form.fabricId ? '아이템에 폭이 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField label="WEIGHT" sub="(gsm · 실제 G/YD)" value={spec.weight} placeholder={form.fabricId ? '아이템에 gsm이 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField label="CARE" sub={`(한 줄에 하나씩 · ${STICKER_CARE_MAX_LINES}개까지)`} value={tag.care.join(' · ')} old={tagOld('care')} placeholder={form.fabricId ? '아이템에 CARE가 없어요' : '아이템을 고르면 채워져요'} />
                  <LockedField label="QR" sub="(EZ-TEX)" value={tag.qr ? (eztexQrNumber(tag.qr) ? `EZ-TEX ${eztexQrNumber(tag.qr)}번` : tag.qr) : ''} old={tagOld('qr')} placeholder={form.fabricId ? 'QR 없음 — 엑셀에서 QR 자리를 비워요' : '아이템을 고르면 채워져요'} />
                  <p className={`sm:col-span-2 -mt-1.5 text-[10px] ${form.fabricId && fabric && spec.width && spec.weight && !tagEmpty ? 'text-slate-400' : 'text-amber-700 font-bold'}`}>{specNote}</p>
                  {tag.care.length > STICKER_CARE_MAX_LINES && (
                    <p className="sm:col-span-2 -mt-1.5 text-[11px] font-bold text-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> CARE 칸은 {STICKER_CARE_MAX_LINES}줄이라 {tag.care.length}개면 엑셀에서 잘릴 수 있어요.
                    </p>
                  )}
                </div>

                {/* 아래 설명 */}
                <div>
                  <label className={labelCls}>아래 설명 <span className="font-medium text-slate-400">(맨 아래 칸 — 작은 글씨, Enter로 줄 바꿈)</span></label>
                  <textarea value={form.note} onChange={e => patch({ note: e.target.value })} rows={4}
                    placeholder="예: Nylon filament wrap with advanced tech delivers top durability and pilling resistance."
                    className={`${inputCls} resize-y`} />
                </div>
              </div>

              {/* 미리보기 */}
              <div className="w-full lg:w-auto lg:sticky lg:top-0 flex justify-center shrink-0">
                <StickerPreview values={stickerCellValues(form, fabric)} />
              </div>
            </div>
          </div>

          {/* 아래 버튼 */}
          <div className="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 shrink-0">
            {savedDoc && (
              <button type="button" onClick={handleDelete} disabled={busy} title="삭제"
                className="bg-white border border-slate-300 text-slate-500 px-2.5 sm:px-3 py-2 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-200 flex items-center gap-1.5 text-sm font-bold disabled:opacity-50">
                <Trash2 className="w-4 h-4" /> <span className="hidden sm:inline">삭제</span>
              </button>
            )}
            <div className="flex-1" />
            <button type="button" onClick={requestClose}
              className="bg-white border border-slate-300 text-slate-600 px-3 py-2 rounded-lg hover:bg-slate-50 text-sm font-bold">
              닫기
            </button>
            <button type="button" onClick={handleSaveAndDownload} disabled={busy}
              className="bg-white border border-emerald-300 text-emerald-700 px-3 py-2 rounded-lg hover:bg-emerald-50 flex items-center gap-1.5 text-sm font-bold disabled:opacity-50">
              <Download className="w-4 h-4" /> {dirtyNow || !savedDoc ? '저장하고 엑셀 받기' : '엑셀 받기'}
            </button>
            <button type="button" onClick={handleSave} disabled={busy}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800 flex items-center gap-1.5 text-sm font-bold disabled:opacity-50">
              <Save className="w-4 h-4" /> 저장
            </button>
          </div>
        </div>
      </ModalBackdrop>

      {/* 팝업은 창 밖에 (팝업 규약) */}
      <UnsavedChangesDialog
        open={!!pending}
        message="헹거 스티커에 저장하지 않은 변경사항이 있어요. 저장할까요?"
        onSave={saveAndLeave}
        onDiscard={leaveWithoutSave}
        onKeepEditing={keepEditing}
      />
    </>
  );
};
