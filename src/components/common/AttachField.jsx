import React, { useEffect, useRef, useState } from 'react';
import { Download, File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { ModalBackdrop } from './ModalBackdrop';
import { saveBlobFile } from '../../utils/templateFile';
import { ATTACH_ACCEPT, ATTACH_MAX_BYTES, ATTACH_TOTAL_BYTES, ATTACH_TYPE_TEXT, attachKind, attachProblem, canShrink, fileSizeText, shrinkPhoto } from '../../utils/attachFiles';

// ============================================================
// 첨부파일 칸 (작은 파일만 — 한 개 3MB까지) — 대표님 요청 2026-12-29, 고객 상담 기본 정보에서 씀 (다른 화면에도 쓸 수 있게 공용)
//  - [파일 추가] 여러 개 · 칸에 끌어 놓기. 3MB가 넘는 사진은 줄여서 넣고, 그 밖의 큰 파일 · 못 넣는 종류는 칸 아래에 이유를 보여 줌
//  - 넣은 파일은 '저장 전' — 화면의 [저장]을 눌러야 올라감. ✕도 저장해야 지워짐
//  - 이름을 누르면: 사진은 화면에서 크게 · 나머지는 내려받기 (브라우저에서 바로 열지 않음)
//  items: [{ id, name, size, parts, blob? }] · loadFile(item) → Blob · totalBytes: 이미 저장된 첨부 크기 합
// ============================================================

const ICONS = { image: FileImage, photo: FileImage, pdf: FileText, sheet: FileSpreadsheet, doc: FileText, zip: FileArchive };
const ICON_TONE = { image: 'text-sky-600', photo: 'text-sky-600', pdf: 'text-red-600', sheet: 'text-emerald-600' };
const roundMb = (bytes) => fileSizeText(bytes).replace('.0', '');
const makeFileId = () => `cf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;

const PhotoPreview = ({ name, blob, url, onClose }) => (
  <ModalBackdrop className="fixed inset-0 z-[9999] bg-black/60 flex items-center justify-center p-2 sm:p-4" onClose={onClose}>
    <div role="dialog" aria-label={name} className="bg-white rounded-xl shadow-2xl max-w-[94vw] max-h-[94vh] flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200">
        <span className="text-sm font-bold text-slate-800 truncate min-w-0 flex-1" title={name}>{name}</span>
        <button type="button" onClick={() => saveBlobFile(blob, name)} className="h-7 px-2.5 rounded-md text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap"><Download className="w-3.5 h-3.5" /> 내려받기</button>
        <button type="button" onClick={onClose} aria-label="닫기" className="p-1 rounded text-slate-500 hover:bg-slate-100"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-2 bg-slate-50 overflow-auto flex items-center justify-center min-h-[120px]">
        <img src={url} alt={name} className="max-w-full max-h-[80vh] object-contain" />
      </div>
    </div>
  </ModalBackdrop>
);

export const AttachField = ({ items = [], onAdd, onRemove, loadFile, totalBytes = 0, busy = false, showToast = () => {} }) => {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [loadingId, setLoadingId] = useState('');
  const [problems, setProblems] = useState([]);   // [{ name, why }]
  const [preview, setPreview] = useState(null);    // { name, blob, url }
  // 사진을 줄이는 동안 다른 상담으로 넘어가면 그 상담에 잘못 들어가지 않게
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);

  const addFiles = async (files) => {
    const list = [...(files || [])];
    if (!list.length || busy || reading) return;
    setReading(true);
    const added = [];
    const failed = [];
    let shrunk = 0;
    try {
      for (const file of list) {
        let next = { name: file.name, blob: file };
        if (canShrink(file)) {
          const small = await shrinkPhoto(file);
          if (small) { next = small; shrunk += 1; }
        }
        const current = [...items, ...added];
        const waiting = current.filter(a => a.blob).reduce((n, a) => n + a.size, 0);
        const why = attachProblem({ name: next.name, size: next.blob.size }, { current, totalBytes: totalBytes + waiting });
        if (why) { failed.push({ name: file.name, why }); continue; }
        added.push({ id: makeFileId(), name: next.name, size: next.blob.size, parts: 0, addedAt: '', addedBy: '', blob: next.blob });
      }
    } finally {
      if (aliveRef.current) setReading(false);
    }
    if (!aliveRef.current) return;
    setProblems(failed);
    if (added.length) onAdd(added);
    if (shrunk && added.length) showToast(`큰 사진 ${shrunk}장은 크기를 줄여서 넣었어요. [저장]을 누르면 올라가요.`, 'success');
  };

  // 사진은 화면에서 · 나머지는 내려받기
  const open = async (a) => {
    if (loadingId) return;
    setLoadingId(a.id);
    try {
      const blob = await loadFile(a);
      if (!aliveRef.current) return;
      if (attachKind(a.name) === 'image') setPreview({ name: a.name, blob, url: URL.createObjectURL(blob) });
      else saveBlobFile(blob, a.name);
    } catch (e) {
      showToast(`'${a.name}'을(를) 받지 못했어요: ${e?.message || '네트워크 오류'}`, 'error');
    } finally {
      if (aliveRef.current) setLoadingId('');
    }
  };

  const closePreview = () => { URL.revokeObjectURL(preview.url); setPreview(null); };

  return (
    <div
      onDragOver={e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); if (!busy) setOver(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
      className={`min-h-full px-1.5 py-1 ${over ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-400' : ''}`}>
      <div className="flex flex-wrap items-center gap-1">
        {items.map(a => {
          const kind = attachKind(a.name);
          const Icon = ICONS[kind] || FileIcon;
          const waiting = !!a.blob;
          return (
            <span key={a.id} className={`h-6 max-w-full inline-flex items-center gap-1 rounded border pl-1.5 pr-0.5 text-[11px] ${waiting ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
              <button type="button" onClick={() => open(a)} disabled={!!loadingId} title={`${a.name} — ${kind === 'image' ? '크게 보기' : '내려받기'}${a.addedBy ? ` (${a.addedBy} · ${a.addedAt.slice(0, 10)})` : ''}`}
                className="min-w-0 flex items-center gap-1 hover:underline disabled:opacity-60">
                {loadingId === a.id ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-slate-500" /> : <Icon className={`w-3.5 h-3.5 shrink-0 ${ICON_TONE[kind] || 'text-slate-500'}`} />}
                <span className="font-bold text-slate-700 truncate max-w-[200px]">{a.name}</span>
                <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap">{fileSizeText(a.size)}</span>
              </button>
              {waiting && <span className="text-[10px] font-bold text-amber-700 whitespace-nowrap">{busy ? '올리는 중' : '저장 전'}</span>}
              <button type="button" onClick={() => onRemove(a)} disabled={busy} aria-label={`${a.name} 빼기`} title={waiting ? '빼기' : '빼기 — [저장]을 누르면 파일이 지워져요'}
                className="p-0.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"><X className="w-3 h-3" /></button>
            </span>
          );
        })}
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy || reading}
          title={`${ATTACH_TYPE_TEXT} · 한 개 ${roundMb(ATTACH_MAX_BYTES)}까지 · 지금까지 모두 ${fileSizeText(totalBytes)} / ${roundMb(ATTACH_TOTAL_BYTES)} 씀`}
          className="h-6 px-2 rounded text-[11px] font-bold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap disabled:opacity-40">
          {reading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Paperclip className="w-3 h-3" />} 파일 추가
        </button>
        <span className="text-[11px] text-slate-500">{over ? '여기에 놓으세요' : `한 개 ${roundMb(ATTACH_MAX_BYTES)}까지 · 끌어 놓아도 돼요`}</span>
        <input ref={inputRef} type="file" multiple accept={ATTACH_ACCEPT} className="hidden" aria-label="첨부파일 고르기"
          onChange={e => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); }} />
      </div>
      {problems.length > 0 && (
        <p className="mt-1 text-[11px] text-red-600 leading-snug break-words">
          <b>못 넣은 파일</b> {problems.map(p => `${p.name} (${p.why})`).join(' · ')}
          <button type="button" onClick={() => setProblems([])} className="ml-1.5 font-bold text-slate-500 underline hover:text-slate-700">지우기</button>
        </p>
      )}
      {preview && <PhotoPreview {...preview} onClose={closePreview} />}
    </div>
  );
};
