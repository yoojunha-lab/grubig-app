import React, { useMemo, useRef, useState } from 'react';
import { X, Upload, FileJson, FileSpreadsheet, Loader2, Download, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import {
  parseEztexTagFile, planTagImport, applyTagImport, tagValuesMissingFromOptions, tagFieldLabel, tagFieldText,
} from '../../utils/tagInfo';
import { readEztexTagXlsx } from '../../utils/eztexTagXlsx';
import { readQrFromImage } from '../../utils/hangerStickerQr';
import { eztexQrNumber, normalizeQrInput } from '../../utils/hangerSticker';
import { linkedSheetLookup } from '../fabric/fabricRowModel';

// ============================================================
// EZ-TEX TAG 가져오기 창 (원단 관리 머리줄 — 대표님 요청 2026-12-13)
//  · ① 정리본(.json) — Claude가 EZ-TEX '원단 정보 관리'의 TAG 정보 · 부가 정보를 그대로 옮긴 것
//    ② EZ-TEX TAG 엑셀(여러 개) — 엑셀 안의 QR 그림에서 QR 주소를 읽음 (QR 번호는 EZ-TEX 원단 정보에 없음)
//  · GRP에 있는 원단만 (Article 같은 것). 빈 칸만 채우고, GRP 값과 EZ-TEX 값이 다른 칸은 골라서 덮어씀 (대표님 결정)
//  · 헹거 스티커에만 있던 값(CATEGORY · CONTENT · TYPE · CARE · QR)도 이때 원단으로 옮김
//  · 저장 = 원단 tagInfo + 연결된 설계서 tagInfo (useTagInfo.saveFabricTagInfos). 설정 목록에 없는 값은 [설정 목록에 더하기]
//  · 'GRP 값' = 연결된 설계서 TAG 정보 (설계서에 아직 없으면 원단 값) — 설계서 창과 같은 기준 (2026-12-14)
//  · 고른 게 있는데 그냥 닫으면 '가져올까요?' (팝업 창 규약)
// ============================================================

const VIEWS = [
  { key: 'all', label: '전체' },
  { key: 'diff', label: '다른 칸 있음' },
  { key: 'fill', label: '빈 칸 채움만' },
];
const OPTION_LABELS = { categories: 'CATEGORY', weightClasses: 'WEIGHT 구분', careItems: 'CARE', functions: 'FUNCTION' };

const SourceChip = ({ source }) => (source === 'sticker'
  ? <span className="text-[10px] font-bold px-1 rounded bg-amber-50 text-amber-700 border border-amber-200">스티커</span>
  : <span className="text-[10px] font-bold px-1 rounded bg-teal-50 text-teal-700 border border-teal-200">EZ-TEX</span>);

const shortText = (t, key) => {
  const v = tagFieldText(t, key);
  if (key === 'qr') return eztexQrNumber(v) ? `QR ${eztexQrNumber(v)}번` : v;
  return v.length > 60 ? `${v.slice(0, 60)}…` : v;
};

export const TagImportModal = ({ fabrics = [], designSheets = [], stickers = [], options, onSaveOptions, onSave, onClose, showToast }) => {
  const [ez, setEz] = useState(null);            // { fileName, source, fetchedAt, total, rows }
  const [qrReads, setQrReads] = useState([]);    // [{ fileName, art, qr, error }]
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState({});      // { fabricId: [key…] } — EZ-TEX 값으로 덮을 다른 칸
  const [view, setView] = useState('all');
  const [addOptions, setAddOptions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total }
  const [askClose, setAskClose] = useState(false);
  const jsonRef = useRef(null);
  const xlsxRef = useRef(null);

  const qrByArt = useMemo(() => new Map(qrReads.filter(r => r.art && r.qr).map(r => [String(r.art).replace(/\s+/g, '').toUpperCase(), r.qr])), [qrReads]);
  const sheetOf = useMemo(() => linkedSheetLookup(designSheets), [designSheets]);
  const plan = useMemo(() => planTagImport({ fabrics, stickers, ezRows: ez?.rows || [], qrByArt, sheetOf }), [fabrics, stickers, ez, qrByArt, sheetOf]);
  const pickedSet = (id) => new Set(picked[String(id)] || []);
  const changes = useMemo(() => plan.items
    .map(item => ({ item, next: applyTagImport(item, new Set(picked[String(item.fabric.id)] || [])) }))
    .filter(c => c.next), [plan, picked]);
  const diffCount = plan.items.reduce((n, i) => n + i.diffs.length, 0);
  const fillCount = plan.items.reduce((n, i) => n + i.fills.length, 0);
  // 고른 다른 칸 — 지금 계획에 있는 칸만 셈 (가져오기 일부가 된 뒤 · 파일을 바꾼 뒤 남은 체크는 안 셈 — 디버깅 2026-12-14)
  const pickedCount = plan.items.reduce((n, i) => {
    const set = pickedSet(i.fabric.id);
    return n + i.diffs.filter(d => set.has(d.key)).length;
  }, 0);
  const missingOptions = useMemo(() => tagValuesMissingFromOptions(changes.map(c => c.next), options), [changes, options]);
  const missingCount = Object.values(missingOptions).reduce((n, l) => n + l.length, 0);
  const shown = plan.items.filter(i => (view === 'diff' ? i.diffs.length > 0 : view === 'fill' ? i.diffs.length === 0 && i.fills.length > 0 : true));

  // ── 파일 ──
  const readJson = async (file) => {
    if (!file) return;
    setError('');
    try {
      const parsed = parseEztexTagFile(await file.text());
      setEz({ fileName: file.name, ...parsed });
      setPicked({});
    } catch (e) {
      setError(e?.message || '정리본을 읽지 못했어요.');
    }
  };
  const readXlsxFiles = async (fileList) => {
    const list = [...(fileList || [])].filter(f => /\.xlsx$/i.test(f.name));
    if (!list.length) return;
    setReading(true);
    // (정리본 오류 글은 그대로 둠 — 엑셀은 칸 아래 '못 읽은 파일'에 따로 보임. 디버깅 2026-12-14)
    const out = [];
    for (const file of list) {
      try {
        const { art, images } = readEztexTagXlsx(new Uint8Array(await file.arrayBuffer()), file.name);
        let qr = '';
        for (const img of images) {
          const text = await readQrFromImage(new Blob([img], { type: 'image/png' }));
          if (text) { qr = normalizeQrInput(text); break; }
        }
        out.push({ fileName: file.name, art, qr, error: !art ? 'ART를 못 찾음' : !qr ? 'QR을 못 읽음' : '' });
      } catch (e) {
        out.push({ fileName: file.name, art: '', qr: '', error: e?.message || '못 읽음' });
      }
    }
    setQrReads(prev => [...prev.filter(p => !out.some(o => o.fileName === p.fileName)), ...out]);
    // QR 값이 바뀔 수 있어서 QR 칸 체크는 다시 고르게 (예전 값을 보고 고른 체크가 새 값에 남지 않게)
    setPicked(prev => Object.fromEntries(Object.entries(prev).map(([id, keys]) => [id, keys.filter(k => k !== 'qr')])));
    setReading(false);
  };

  // ── 고르기 ──
  const toggleDiff = (fabricId, key) => setPicked(prev => {
    const id = String(fabricId);
    const set = new Set(prev[id] || []);
    if (set.has(key)) set.delete(key); else set.add(key);
    return { ...prev, [id]: [...set] };
  });
  const pickAll = (on) => setPicked(on
    ? Object.fromEntries(plan.items.filter(i => i.diffs.length).map(i => [String(i.fabric.id), i.diffs.map(d => d.key)]))
    : {});

  // ── 가져오기 ──
  const doImport = async () => {
    if (busy || changes.length === 0) return false;
    if (!window.confirm(`원단 ${changes.length}개의 TAG · 부가 정보를 가져올까요?\n연결된 설계서에도 같이 들어가요.${pickedCount ? `\n(다른 칸 ${pickedCount}개는 EZ-TEX 값으로 덮어써요)` : ''}`)) return false;
    setBusy(true);
    try {
      if (addOptions && missingCount > 0) {
        for (const [key, add] of Object.entries(missingOptions)) {
          if (add.length && (await onSaveOptions(key, [...(options[key] || []), ...add])) === false) {
            showToast?.('TAG 목록 설정을 저장하지 못해서 가져오기를 멈췄어요.', 'error');
            return false;
          }
        }
      }
      setProgress({ done: 0, total: changes.length });
      const { saved, failed } = await onSave(
        changes.map(c => ({ fabricId: c.item.fabric.id, tagInfo: c.next })),
        (done, total) => setProgress({ done, total }),
      );
      if (failed.length) {
        showToast?.(`${saved}개를 가져왔어요. 못 한 것 ${failed.length}개: ${failed.slice(0, 5).join(', ')}${failed.length > 5 ? ' …' : ''}`, 'error');
        return false;
      }
      showToast?.(`원단 ${saved}개의 TAG · 부가 정보를 가져왔어요.`, 'success');
      onClose();
      return true;
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const requestClose = () => {
    if (busy) return;
    if (pickedCount > 0) setAskClose(true); else onClose();
  };

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-2 sm:p-4" onClose={requestClose}>
        <div className="bg-white rounded-2xl w-full max-w-6xl max-h-[94vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 shrink-0">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2"><Download className="w-5 h-5 text-teal-600" /> EZ-TEX TAG 가져오기</h3>
              <p className="text-[11px] text-slate-500">GRP에 있는 원단만 가져와요. 빈 칸은 채우고, GRP 값과 다른 칸은 골라서 EZ-TEX 값으로 바꿔요. 연결된 설계서에도 같이 들어가요.</p>
            </div>
            <button type="button" onClick={requestClose} className="text-slate-400 hover:text-slate-600 shrink-0" title="닫기"><X className="w-6 h-6" /></button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* 파일 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <section className="border border-slate-200 rounded-xl p-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h4 className="text-sm font-extrabold text-slate-700 flex items-center gap-1.5"><FileJson className="w-4 h-4 text-teal-600" /> ① EZ-TEX TAG 정리본 (.json)</h4>
                  <button type="button" onClick={() => jsonRef.current?.click()} className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1 hover:bg-teal-100 flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" /> 올리기
                  </button>
                  <input ref={jsonRef} type="file" accept=".json,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; readJson(f); }} />
                </div>
                <p className="text-[11px] text-slate-500">
                  {ez ? <>📄 <b>{ez.fileName}</b> — EZ-TEX 원단 {ez.rows.length}개{ez.fetchedAt ? ` · ${ez.fetchedAt} 기준` : ''}</>
                    : 'Claude가 EZ-TEX 원단 정보 관리에서 옮겨 둔 파일 (data-import 폴더 · EZ-TEX_TAG_정리본_날짜.json)'}
                </p>
              </section>
              <section className="border border-slate-200 rounded-xl p-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h4 className="text-sm font-extrabold text-slate-700 flex items-center gap-1.5"><FileSpreadsheet className="w-4 h-4 text-emerald-600" /> ② EZ-TEX TAG 엑셀 — QR (여러 개)</h4>
                  <button type="button" onClick={() => xlsxRef.current?.click()} disabled={reading} className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 hover:bg-emerald-100 flex items-center gap-1 disabled:opacity-50">
                    {reading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} 올리기
                  </button>
                  <input ref={xlsxRef} type="file" accept=".xlsx" multiple className="hidden" onChange={e => { const fl = e.target.files; readXlsxFiles(fl).finally(() => { e.target.value = ''; }); }} />
                </div>
                <p className="text-[11px] text-slate-500">
                  {qrReads.length
                    ? <>QR 읽음 {qrReads.filter(r => r.qr && r.art).length}개{qrReads.some(r => r.error) && <span className="text-amber-700 font-bold"> · 못 읽은 파일 {qrReads.filter(r => r.error).length}개 ({qrReads.filter(r => r.error).slice(0, 3).map(r => `${r.fileName} — ${r.error}`).join(', ')})</span>}</>
                    : 'EZ-TEX에서 받은 TAG 엑셀(AT2001_TAG.xlsx 같은 것)을 올리면 ART와 QR을 읽어요. QR은 EZ-TEX 원단 정보에 없어서 이렇게 가져와요.'}
                </p>
              </section>
            </div>
            {error && <p className="text-sm font-bold text-red-600 flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> {error}</p>}

            {/* 요약 */}
            {(ez || qrReads.length > 0 || plan.items.length > 0) && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                {ez && <span>EZ-TEX에 있는 GRP 원단 <b className="text-slate-800">{plan.matched}개</b></span>}
                <span>가져올 원단 <b className="text-teal-700">{changes.length}개</b></span>
                <span>빈 칸 채움 <b className="text-slate-800">{fillCount}칸</b></span>
                <span>다른 칸 <b className="text-amber-700">{diffCount}칸</b>{pickedCount > 0 && ` (EZ-TEX로 ${pickedCount}칸)`}</span>
                {ez && <span className="text-slate-500">EZ-TEX에 없는 GRP 원단 {plan.grpOnly}개 · GRP에 없는 EZ-TEX 원단 {plan.ezOnly.length}개 (안 가져와요)</span>}
              </div>
            )}

            {/* 목록 */}
            {plan.items.length > 0 && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex gap-1">
                    {VIEWS.map(v => (
                      <button key={v.key} type="button" onClick={() => setView(v.key)}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${view === v.key ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}>{v.label}</button>
                    ))}
                  </div>
                  {diffCount > 0 && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => pickAll(true)} className="text-xs font-bold px-2.5 py-1 rounded-lg border border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100">다른 칸 모두 EZ-TEX로</button>
                      <button type="button" onClick={() => pickAll(false)} className="text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-300 text-slate-600 bg-white hover:bg-slate-50">모두 GRP 그대로</button>
                    </div>
                  )}
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {shown.map(item => {
                    const sel = pickedSet(item.fabric.id);
                    return (
                      <div key={item.fabric.id} className="px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-slate-800">{item.fabric.article}</span>
                          <span className="text-slate-500 truncate max-w-[280px]">{item.fabric.itemName || item.ezName}</span>
                          {ez && !item.inEz && <span className="text-[10px] font-bold px-1 rounded bg-slate-100 text-slate-500 border border-slate-200">EZ-TEX 정리본에 없음</span>}
                          {item.notes.map(n => <span key={n} className="text-[10px] font-bold text-amber-700">{n}</span>)}
                        </div>
                        {item.fills.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <span className="text-[11px] font-bold text-slate-400">채움</span>
                            {item.fills.map(f => (
                              <span key={`${f.key}-${f.source}`} className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5" title={tagFieldText({ [f.key]: f.value }, f.key)}>
                                <b className="text-slate-600">{tagFieldLabel(f.key)}</b> <SourceChip source={f.source} />
                                <span className="text-slate-700">{shortText({ [f.key]: f.value }, f.key)}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {item.diffs.map(d => (
                          <label key={d.key} className={`mt-1 flex items-start gap-2 rounded px-1.5 py-1 cursor-pointer ${sel.has(d.key) ? 'bg-teal-50' : 'bg-amber-50/60'}`}>
                            <input type="checkbox" checked={sel.has(d.key)} onChange={() => toggleDiff(item.fabric.id, d.key)} className="mt-0.5 w-3.5 h-3.5 accent-teal-600" />
                            <span className="font-bold text-slate-600 w-24 shrink-0">{tagFieldLabel(d.key)} 다름</span>
                            <span className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-3">
                              <span className={sel.has(d.key) ? 'text-slate-400 line-through' : 'text-slate-800'} title={tagFieldText({ [d.key]: d.grp }, d.key)}>
                                GRP{d.grpSource === 'sticker' ? '(스티커)' : ''}: {shortText({ [d.key]: d.grp }, d.key)}
                              </span>
                              <span className={sel.has(d.key) ? 'text-teal-800 font-bold' : 'text-slate-500'} title={tagFieldText({ [d.key]: d.ez }, d.key)}>
                                EZ-TEX: {shortText({ [d.key]: d.ez }, d.key)}
                              </span>
                            </span>
                          </label>
                        ))}
                        {item.fills.length === 0 && item.diffs.length === 0 && (
                          <p className="mt-1 text-[11px] text-slate-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> GRP 값과 같아요 — 바뀌는 것 없음</p>
                        )}
                      </div>
                    );
                  })}
                  {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-400">이 거르기에 맞는 원단이 없어요.</p>}
                </div>
              </section>
            )}
            {ez && plan.items.length === 0 && (
              <p className="text-sm text-slate-500 text-center py-6">EZ-TEX 정리본에 GRP 원단과 Article이 같은 원단이 없어요.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-slate-200 shrink-0">
            {missingCount > 0 && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer" title={Object.entries(missingOptions).filter(([, l]) => l.length).map(([k, l]) => `${OPTION_LABELS[k]}: ${l.join(', ')}`).join('\n')}>
                <input type="checkbox" checked={addOptions} onChange={e => setAddOptions(e.target.checked)} className="w-4 h-4 accent-teal-600" />
                TAG 목록 설정에 없는 값 {missingCount}개 더하기
                <span className="text-slate-400">({Object.entries(missingOptions).filter(([, l]) => l.length).map(([k, l]) => `${OPTION_LABELS[k]} ${l.length}`).join(' · ')})</span>
              </label>
            )}
            <div className="flex-1" />
            {progress && <span className="text-xs font-bold text-teal-700">{progress.done} / {progress.total} 저장 중…</span>}
            <button type="button" onClick={requestClose} disabled={busy} className="bg-white border border-slate-300 text-slate-600 px-3 py-2 rounded-lg hover:bg-slate-50 text-sm font-bold disabled:opacity-50">닫기</button>
            <button type="button" onClick={doImport} disabled={busy || changes.length === 0}
              className="bg-teal-600 text-white px-4 py-2 rounded-lg hover:bg-teal-700 text-sm font-bold flex items-center gap-1.5 disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} 가져오기 (원단 {changes.length}개)
            </button>
          </div>
        </div>
      </ModalBackdrop>
      <UnsavedChangesDialog
        open={askClose}
        message={`EZ-TEX 값으로 바꾸기로 고른 칸 ${pickedCount}개가 있어요. 가져올까요?`}
        onSave={async () => { setAskClose(false); await doImport(); }}
        onDiscard={() => { setAskClose(false); onClose(); }}
        onKeepEditing={() => setAskClose(false)}
      />
    </>
  );
};
