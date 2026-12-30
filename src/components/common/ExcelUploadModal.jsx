import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Info, Loader2, Upload } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { MODAL_CANCEL, MODAL_SAVE } from './modalStyle';

// ============================================================
// 엑셀로 한꺼번에 등록 창 (원단 · 원사 공용 — 2026-12-30) — ① 양식 내려받기 → ② 채운 파일 올리기 → 결과
//  예전엔 두 창이 따로였고 안내에 엑셀 칸 이름이 영어(WidthFull …)로 나왔음. 결과도 긴 알림창이라 닫으면 다시 못 봤음
//  · 결과를 이 창 안에 보여 줌 — 등록하지 않은 줄(빨강) · 확인할 것(노랑) · 알아 둘 것(회색). 확인할 것이 하나도 없으면 알림만 뜨고 닫힘
//  · 칸 이름 · 안내 말은 utils/excelColumns, 읽고 저장하는 일은 hooks/domains/useExcelIO
// props: sheet: FABRIC_EXCEL | YARN_EXCEL · ready: 엑셀 기능을 불러왔는지 · onDownload() · onUpload(파일) → { saved, failed, text, notes } | null · showToast · onClose
// ============================================================
const STEP = 'rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3';
const STEP_NO = 'w-5 h-5 shrink-0 rounded-full bg-indigo-600 text-white text-[11px] font-bold inline-flex items-center justify-center';
const WIDE_BTN = 'w-full h-10 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-wait';
const NOTE_TONE = {
  stop: { box: 'border-red-200 bg-red-50', head: 'text-red-700', Icon: AlertTriangle },
  warn: { box: 'border-amber-200 bg-amber-50', head: 'text-amber-800', Icon: AlertTriangle },
  info: { box: 'border-slate-200 bg-slate-50', head: 'text-slate-700', Icon: Info },
};

const Note = ({ note }) => {
  const { box, head, Icon } = NOTE_TONE[note.tone] || NOTE_TONE.info;
  return (
    <section className={`rounded-xl border p-3 ${box}`}>
      <h4 className={`text-sm font-bold flex items-start gap-1.5 ${head}`}><Icon className="w-4 h-4 mt-0.5 shrink-0" /> <span>{note.title}</span></h4>
      <ul className="mt-1.5 max-h-40 overflow-y-auto text-xs text-slate-700 leading-relaxed">
        {note.lines.map((line, i) => <li key={i} className="break-words">· {line}</li>)}
      </ul>
      {note.hint && <p className="mt-1.5 text-xs font-bold text-slate-600">{note.hint}</p>}
    </section>
  );
};

export const ExcelUploadModal = ({ sheet, ready = true, onDownload, onUpload, showToast, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [result, setResult] = useState(null); // { saved, failed, text, notes }
  const fileRef = useRef(null);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);

  const upload = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    const res = await onUpload(file);
    //  올리는 동안 창을 닫았으면 (물어보고 닫음 — requestClose) 결과는 알림 한 줄로
    if (!aliveRef.current) {
      if (res) showToast(`${res.text}${res.notes.length ? ` (확인할 것 ${res.notes.length}가지)` : ''}`, res.saved ? 'success' : 'error');
      return;
    }
    setBusy(false);
    if (!res) return;
    if (res.saved && res.notes.length === 0) { showToast(res.text, 'success'); onClose(); return; }
    setResult(res);
  };
  const pick = () => fileRef.current?.click();
  //  등록하는 중에 닫으면 결과를 볼 곳이 없어져서 먼저 물어봄 (아예 막지는 않음 — 인터넷이 끊기면 끝나지 않을 수 있어서)
  const requestClose = () => {
    if (busy && !window.confirm('아직 등록하는 중이에요.\n지금 닫으면 등록하지 못한 줄이나 확인할 것을 볼 수 없어요. 그래도 닫을까요?')) return;
    onClose();
  };

  return (
    <ModalFrame title={`${sheet.name} — 엑셀로 한꺼번에 등록`} icon={FileSpreadsheet} onClose={requestClose}
      footer={!result ? <button type="button" onClick={requestClose} className={MODAL_CANCEL}>닫기</button>
        : result.saved ? <button type="button" onClick={onClose} className={MODAL_SAVE}>확인</button> : (
          <>
            <button type="button" onClick={onClose} className={MODAL_CANCEL}>닫기</button>
            <button type="button" onClick={() => setResult(null)} className={MODAL_SAVE}><Upload className="w-4 h-4" /> 다시 올리기</button>
          </>
        )}>
      {result ? (
        <div className="space-y-3" role="status">
          <p className={`flex items-start gap-2 text-base font-bold ${result.saved ? 'text-emerald-700' : result.failed ? 'text-red-700' : 'text-slate-800'}`}>
            {result.saved ? <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" />
              : result.failed ? <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" /> : <Info className="w-5 h-5 mt-0.5 shrink-0 text-slate-500" />}
            <span>{result.text}</span>
          </p>
          {result.notes.map(n => <Note key={n.title} note={n} />)}
        </div>
      ) : (
        <>
          <section className={STEP}>
            <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2"><span className={STEP_NO}>1</span> 양식을 내려받아 채워요</h4>
            <button type="button" onClick={onDownload} disabled={!ready} className={WIDE_BTN}>
              {ready ? <Download className="w-4 h-4" /> : <Loader2 className="w-4 h-4 animate-spin" />} {ready ? '양식 내려받기' : '엑셀 기능을 불러오는 중…'}
            </button>
            <ul className="space-y-1 text-xs text-slate-600 leading-relaxed">
              {sheet.tips.map(t => <li key={t} className="flex gap-1.5"><span className="text-slate-400">·</span><span>{t}</span></li>)}
            </ul>
          </section>
          <section className={STEP}>
            <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2"><span className={STEP_NO}>2</span> 채운 파일을 올려요</h4>
            <button type="button" onClick={pick} disabled={!ready || busy}
              onDragOver={e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setOver(false); if (ready) upload(e.dataTransfer.files[0]); }}
              className={`w-full h-28 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1.5 transition-colors disabled:cursor-wait ${over ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 bg-white hover:bg-slate-50'}`}>
              {busy ? <Loader2 className="w-7 h-7 animate-spin text-indigo-600" /> : <Upload className="w-7 h-7 text-slate-400" />}
              <span className="text-sm font-bold text-slate-700">{busy ? '읽고 등록하는 중…' : '눌러서 엑셀 파일 고르기'}</span>
              {!busy && <span className="hidden sm:block text-xs text-slate-500">파일을 여기에 끌어다 놓아도 돼요</span>}
            </button>
            <input ref={fileRef} type="file" className="hidden" accept=".xlsx, .xls" aria-label="엑셀 파일" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
          </section>
        </>
      )}
    </ModalFrame>
  );
};
