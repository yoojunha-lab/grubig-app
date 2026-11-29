import React, { useMemo, useRef, useState } from 'react';
import { X, Save, Printer, FileText, Plus, Minus, ArrowUp, ArrowDown, RotateCcw, Wand2 } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { FDS_COLOR_GROUPS, fdsGeneralOf, fdsRowsFromResults, worstResultsOf } from '../../utils/testReportModel';

// ============================================================
// FDS 만들기 · 고치기 (그루빅 DATASHEET — B3, 2026-11-29)
//  · 일반 스펙은 원단(아이템)에서 — 섬유 혼용률 · 폭 · 중량(g/m² · g/yd)
//  · TECHNICAL DATA 는 이 아이템 성적서들 중 가장 낮은 등급 (대표님 결정) — [성적서 결과로 다시 채우기]
//  · 인쇄 전에 모든 칸을 고칠 수 있고, 저장하면 다음에 열 때 그대로 (Firestore fabricDataSheets — Article 마다 하나)
//  props: initial(FDS) · isNew · fabric · yarnLibrary · records(이 아이템 성적서) · onSave(doc, { print }) · onClose
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
const LABEL = 'block text-[11px] font-bold text-slate-500 mb-0.5';
const GENERAL = [
  ['fiberContent', 'FIBER CONTENT', '예: 59%Merino Wool 37%Nylon 4%PU'],
  ['description', 'DESCRIPTION', '예: Wool French Terry'],
  ['width', 'WIDTH', '예: 52/54"'],
  ['weight', 'WEIGHT', '예: 245 g/m² (305 g/yd)'],
  ['certifications', 'CERTIFICATIONS', '예: Woolmark Blend, RWS(SPECIAL ORDER)'],
  ['origin', 'COUNTRY OF ORIGIN', 'KOREA'],
  ['minQty', 'MINIMUM QUANTITY', '예: 1,000YD Total / 400 yd per colour'],
];

export const FdsEditorModal = ({ initial, isNew = false, fabric = null, yarnLibrary = [], records = [], onSave, onClose }) => {
  const [doc, setDoc] = useState(() => JSON.parse(JSON.stringify(initial)));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const savingRef = useRef(false);
  const guard = useUnsavedGuard(doc, true, { initial: isNew ? { ...initial, rows: [], general: {} } : null });
  const fromFabric = useMemo(() => (fabric ? fdsGeneralOf(fabric, yarnLibrary) : null), [fabric, yarnLibrary]);
  const received = records.filter(r => r.status === 'received' && r.report);

  const setGeneral = (k, v) => setDoc(prev => ({ ...prev, general: { ...prev.general, [k]: v } }));
  const setRemark = (k, v) => setDoc(prev => ({ ...prev, generalRemarks: { ...(prev.generalRemarks || {}), [k]: v } }));
  const setRow = (i, patch) => setDoc(prev => ({ ...prev, rows: prev.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const moveRow = (i, d) => setDoc(prev => {
    const rows = [...prev.rows];
    const j = i + d;
    if (j < 0 || j >= rows.length) return prev;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    return { ...prev, rows };
  });
  const refillRows = () => {
    if ((doc.rows || []).length && !window.confirm('TECHNICAL DATA 줄을 성적서 결과(가장 낮은 등급)로 다시 채울까요?\n지금 고친 줄은 바뀌어요.')) return;
    setDoc(prev => ({ ...prev, rows: fdsRowsFromResults(worstResultsOf(records)) }));
  };
  const refillGeneral = () => {
    if (!fromFabric) return;
    setDoc(prev => ({ ...prev, general: { ...prev.general, fiberContent: fromFabric.fiberContent || prev.general.fiberContent, width: fromFabric.width || prev.general.width, weight: fromFabric.weight || prev.general.weight } }));
  };

  const doSave = async (print = false) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      const saved = await onSave(doc, { print });
      if (saved) guard.rebase();
      return !!saved;
    } finally {
      savingRef.current = false;
    }
  };
  const requestClose = () => { if (guard.isDirty()) setConfirmOpen(true); else onClose(); };

  return (
    <ModalBackdrop className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 overflow-y-auto" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-5xl shadow-2xl my-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-200 bg-white rounded-t-2xl sticky top-0 z-10">
          <FileText className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-extrabold text-slate-800">FDS <span className="font-mono">{doc.articleNo}</span></h3>
          <span className="text-[11px] text-slate-500">성적서 {received.length}장 — 결과는 가장 낮은 등급</span>
          <div className="ml-auto flex gap-2">
            <button onClick={requestClose} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"><X className="w-3.5 h-3.5" /> 닫기</button>
            <button onClick={() => doSave(false)} className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 저장</button>
            <button onClick={() => doSave(true)} className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1 shadow"><Printer className="w-3.5 h-3.5" /> 저장하고 인쇄</button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2">
              <h4 className="text-xs font-extrabold text-slate-700">1. GENERAL SPECIFICATIONS</h4>
              {fromFabric && <button type="button" onClick={refillGeneral} className="ml-auto text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-2 py-0.5 hover:bg-violet-100 flex items-center gap-1"><Wand2 className="w-3 h-3" /> 원단 스펙으로 다시 채우기</button>}
              {!fabric && <span className="ml-auto text-[10px] text-amber-700">원단 관리에 이 Article이 없어서 스펙을 직접 적어 주세요</span>}
            </div>
            <div className="space-y-1.5">
              {GENERAL.map(([k, label, ph]) => (
                <div key={k} className="grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-3 text-[11px] font-extrabold text-slate-600">{label}</span>
                  <input value={doc.general?.[k] || ''} onChange={e => setGeneral(k, e.target.value)} placeholder={ph} className={`${INPUT} col-span-6`} />
                  <input value={doc.generalRemarks?.[k] || ''} onChange={e => setRemark(k, e.target.value)} placeholder="Remark (예: 20.5mic)" className={`${INPUT} col-span-3 text-xs`} />
                </div>
              ))}
              {fromFabric && !fromFabric.fiberContent && <p className="text-[10px] text-amber-700">원사 섬유 조성을 몰라서 FIBER CONTENT를 자동으로 못 채웠어요 — 원사 라이브러리에서 넣어 주세요</p>}
              <div><label className={LABEL}>안내 문구 (표 아래)</label><textarea value={doc.note || ''} onChange={e => setDoc(prev => ({ ...prev, note: e.target.value }))} rows={2} className={`${INPUT} resize-none text-xs`} /></div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h4 className="text-xs font-extrabold text-slate-700">2. TECHNICAL DATA</h4>
              <input list="fds-color-groups" value={doc.colorGroup || ''} onChange={e => setDoc(prev => ({ ...prev, colorGroup: e.target.value }))} className="w-40 border border-slate-300 rounded px-2 py-0.5 text-xs font-bold" placeholder="컬러 그룹" />
              <datalist id="fds-color-groups">{FDS_COLOR_GROUPS.map(g => <option key={g} value={g} />)}</datalist>
              <div className="ml-auto flex gap-1.5">
                <button type="button" onClick={refillRows} disabled={!received.length} className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 hover:bg-teal-100 disabled:opacity-40 flex items-center gap-1"><RotateCcw className="w-3 h-3" /> 성적서 결과로 다시 채우기</button>
                <button type="button" onClick={() => setDoc(prev => ({ ...prev, rows: [...(prev.rows || []), { id: `fr_${Date.now()}`, key: '', method: '', detail: '', result: '', remark: '' }] }))} className="text-[10px] font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 hover:bg-slate-100 flex items-center gap-1"><Plus className="w-3 h-3" /> 줄</button>
              </div>
            </div>
            {(doc.rows || []).length === 0 && <p className="text-[12px] text-slate-400 text-center py-3">{received.length ? '[성적서 결과로 다시 채우기]를 눌러 주세요.' : '이 아이템 성적서가 아직 없어요 — [줄]로 직접 넣거나 성적서를 먼저 올려 주세요.'}</p>}
            <div className="space-y-1">
              {(doc.rows || []).map((r, i) => (
                <div key={r.id || i} className="grid grid-cols-12 gap-1.5 items-start border-b border-slate-100 pb-1">
                  <textarea value={r.method || ''} onChange={e => setRow(i, { method: e.target.value })} rows={2} placeholder={'방법 (첫 줄 굵게)\n(AATCC 61:2013)'} className="col-span-5 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] resize-none" />
                  <input value={r.detail || ''} onChange={e => setRow(i, { detail: e.target.value })} placeholder="Detail" className="col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]" />
                  <input value={r.result || ''} onChange={e => setRow(i, { result: e.target.value })} placeholder="결과" className="col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold" />
                  <input value={r.remark || ''} onChange={e => setRow(i, { remark: e.target.value })} placeholder="Remark" className="col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]" />
                  <div className="col-span-1 flex gap-0.5 justify-end">
                    <button type="button" onClick={() => moveRow(i, -1)} className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" onClick={() => moveRow(i, 1)} className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowDown className="w-3 h-3" /></button>
                    <button type="button" onClick={() => setDoc(prev => ({ ...prev, rows: prev.rows.filter((_, j) => j !== i) }))} className="p-0.5 text-slate-400 hover:text-red-500"><Minus className="w-3 h-3" /></button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <h4 className="text-xs font-extrabold text-slate-700 mb-2">3. CARE INSTRUCTIONS <span className="font-normal text-slate-400">— 한 줄에 하나</span></h4>
            <textarea value={(doc.care || []).join('\n')} onChange={e => setDoc(prev => ({ ...prev, care: e.target.value.split('\n') }))} rows={5} className={`${INPUT} resize-none font-mono text-xs`} />
          </section>
        </div>
      </div>
      <UnsavedChangesDialog
        open={confirmOpen}
        message="FDS에 저장하지 않은 내용이 있어요."
        onSave={async () => { setConfirmOpen(false); if (await doSave(false)) onClose(); }}
        onDiscard={() => { setConfirmOpen(false); onClose(); }}
        onKeepEditing={() => setConfirmOpen(false)}
      />
    </ModalBackdrop>
  );
};
