import React, { useMemo, useState } from 'react';
import { X, Save, Printer, FileText, Plus, Minus, ArrowUp, ArrowDown, RotateCcw, Wand2, Send, Trash2, Settings2, AlertTriangle, Lock } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { todayLocalISO } from '../../utils/helpers';
import {
  FDS_COLOR_GROUPS, FDS_GENERAL_FIELDS, FDS_ORDER_FIELDS, FDS_CAUTION_RULES, fdsDiffs, applyFdsSource, fdsResultsOf, fdsRowsFromResults,
  fdsTestedByText, fdsStaleInfo, retestSkipsOf, cautionRuleHits, recommendedCautions, resolveFdsSettings, makeFdsSend, fdsChangedSince, fdsDocOfSend,
} from '../../utils/fdsModel';

// ============================================================
// FDS 만들기 · 고치기 (그루빅 DATASHEET — 처음 2026-11-29 · 넓힘 2026-12-13 설계서 '성적서 · FDS' 칸)
//  1. GENERAL (ARTICLE SPEC) · 2. ORDER INFORMATION — 설계서 · 원단 · 원가 엔진 값이 원본: 다르면 '다름' + [맞추기] (§8 기준 하나)
//  3. TECHNICAL DATA — 성적서 결과 (넣을 성적서 고르기 · 재투입 합격 반영) · 5. CAUTIONS (설정 목록 + 추천)
//  4. CARE — 위 칸 🔒 아이템 'TAG · 부가 정보' CARE (헹거 스티커 · SWATCH TAG 와 같은 값 — 설계서 TAG 칸에서 고침, 다르면 '다름' + [맞추기])
//           아래 'FDS 에만 더 적는 줄' (바이어용 자세한 세탁 설명 — 2026-12-13 CARE 합침)
//  + 바이어 전달 기록 (인쇄 안 됨) — 그때 화면 내용을 묶어 둠 · 저장해야 남음
//  props: initial(FDS) · isNew · source(원본 값 — fdsSourceOf) · records(이 Article 시험 기록) · settings(fdsSettings 저장 값)
//         buyers(바이어 이름) · user · onSave(doc, { print }) · onClose · onPrintDoc(doc) · onOpenSettings
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
const SMALL_BTN = 'text-[11px] font-bold rounded px-2 py-0.5 flex items-center gap-1 border';
const str = (v) => String(v ?? '');

const verdictText = (rec) => {
  const vs = (rec.samples || []).map(x => x.verdict);
  if (vs.includes('fail') || rec.report?.overall === 'fail') return { label: '불합격', cls: 'text-red-700 bg-red-50 border-red-200' };
  if ((vs.length && vs.every(v => v === 'pass')) || rec.report?.overall === 'pass') return { label: '합격', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  return { label: '받음', cls: 'text-slate-600 bg-slate-50 border-slate-200' };
};

export const FdsEditorModal = ({
  initial, isNew = false, source = null, records = [], settings = null, buyers = [], user = null,
  onSave, onClose, onPrintDoc, onOpenSettings,
}) => {
  const [doc, setDoc] = useState(() => JSON.parse(JSON.stringify(initial)));
  const { doSave, requestClose, dialogProps } = useGuardedModal(doc, {
    initial: isNew ? { ...initial, rows: [], general: {}, order: {} } : null,
    onSave: (print = false) => onSave(doc, { print }),
    onClose,
  });
  const st = useMemo(() => resolveFdsSettings(settings), [settings]);
  const received = useMemo(() => records.filter(r => r.status === 'received' && r.report), [records]);
  const skips = useMemo(() => retestSkipsOf(records), [records]);
  const excluded = new Set(doc.excludeRecordIds || []);
  const diffs = fdsDiffs(doc, source);
  const diffOf = (key) => diffs.find(d => d.key === key);
  const careDiff = diffOf('care');
  const stale = fdsStaleInfo(doc, records);
  const results = useMemo(() => fdsResultsOf(records, doc), [records, doc]);
  const hits = cautionRuleHits({ fiberContent: doc.general?.fiberContent, description: doc.general?.description, results });
  const usedCount = received.filter(r => !excluded.has(r.id)).length;

  const setSec = (sec, k, v) => setDoc(prev => ({ ...prev, [sec]: { ...(prev[sec] || {}), [k]: v } }));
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
    if ((doc.rows || []).length && !window.confirm('TECHNICAL DATA 줄과 TESTED BY 줄을 지금 고른 성적서 결과(가장 낮은 등급)로 다시 채울까요?\n손으로 고친 줄은 바뀌어요.')) return;
    setDoc(prev => ({ ...prev, rows: fdsRowsFromResults(fdsResultsOf(records, prev)), testedBy: fdsTestedByText(records, prev) }));
  };
  const toggleRecord = (id) => setDoc(prev => {
    const set = new Set(prev.excludeRecordIds || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    return { ...prev, excludeRecordIds: [...set] };
  });
  const syncAll = () => setDoc(prev => applyFdsSource(prev, source));
  const syncOne = (key) => setDoc(prev => applyFdsSource(prev, source, [key]));

  // 주의사항 — 설정 목록 체크 + 목록에 없는 글자(직접 적은 줄)
  const listTexts = new Set(st.cautions.map(c => c.text));
  const checked = new Set(doc.cautions || []);
  const extraLines = (doc.cautions || []).filter(c => !listTexts.has(c));
  const toggleCaution = (text) => setDoc(prev => {
    const cur = prev.cautions || [];
    if (cur.includes(text)) return { ...prev, cautions: cur.filter(c => c !== text) };
    // 설정 목록 순서대로 · 직접 적은 줄은 뒤에
    const next = new Set([...cur, text]);
    return { ...prev, cautions: [...st.cautions.map(c => c.text).filter(t => next.has(t)), ...cur.filter(c => !listTexts.has(c))] };
  });
  const setExtra = (text) => setDoc(prev => ({ ...prev, cautions: [...(prev.cautions || []).filter(c => listTexts.has(c)), ...text.split('\n')] }));
  const pickRecommended = () => setDoc(prev => ({ ...prev, cautions: [...recommendedCautions(settings, hits), ...(prev.cautions || []).filter(c => !listTexts.has(c))] }));

  // 바이어 전달 기록
  const [sendForm, setSendForm] = useState(null); // { buyer, date, memo }
  const addSend = () => {
    if (!str(sendForm?.buyer).trim()) { window.alert('바이어를 적어 주세요.'); return; }
    const rec = makeFdsSend({ doc, ...sendForm, user });
    setDoc(prev => ({ ...prev, sends: [rec, ...(prev.sends || [])] }));
    setSendForm(null);
  };
  const removeSend = (id) => {
    if (!window.confirm('이 전달 기록을 지울까요? (저장해야 지워져요)')) return;
    setDoc(prev => ({ ...prev, sends: (prev.sends || []).filter(x => x.id !== id) }));
  };

  // 칸 한 줄 (GENERAL · ORDER 공용) — 함수로 부름 (컴포넌트로 쓰면 글자 칠 때마다 칸이 새로 생겨 커서가 빠짐)
  const fieldRow = (sec, f) => {
    const value = doc[sec]?.[f.key] || '';
    const diff = f.src ? diffOf(f.key) : null;
    //  [넣기] — 저절로 안 넣는 칸(게이지)의 원본 값 · 비어 있는 LEAD TIME 에 [⚙ FDS 설정] 기본 문구 (설정 전에 만든 FDS)
    const addValue = value ? '' : (f.src && f.optional) ? (source?.[f.key] || '') : f.key === 'leadTime' ? (st.leadTime || '') : '';
    const add = () => (f.src ? syncOne(f.key) : setSec(sec, f.key, addValue));
    return (
      <div key={f.key} className="grid grid-cols-12 gap-x-2 gap-y-0.5 items-center">
        <span className="col-span-12 sm:col-span-3 text-[11px] font-extrabold text-slate-600 flex items-center gap-1 flex-wrap">
          {f.label}
          {diff && <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1" title={`원단 · 설계서 값: ${diff.src}`}>다름</span>}
        </span>
        <div className="col-span-8 sm:col-span-6 flex gap-1 items-center">
          <input value={value} onChange={e => setSec(sec, f.key, e.target.value)} placeholder={f.ph || ''} className={`${INPUT} ${diff ? 'border-amber-400 bg-amber-50/40' : ''}`} />
          {diff && <button type="button" onClick={() => syncOne(f.key)} title={`'${diff.src}'(으)로`} className={`${SMALL_BTN} shrink-0 text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100`}><Wand2 className="w-3 h-3" /> 맞추기</button>}
          {addValue && <button type="button" onClick={add} title={f.src ? `'${addValue}' 넣기 — 바이어에게 보여도 되면` : `[⚙ FDS 설정] 기본 문구 '${addValue}' 넣기`} className={`${SMALL_BTN} shrink-0 text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100`}><Plus className="w-3 h-3" /> 넣기</button>}
        </div>
        <input value={doc.generalRemarks?.[f.key] || ''} onChange={e => setRemark(f.key, e.target.value)} placeholder="Remark" aria-label={`${f.label} Remark`} className={`${INPUT} col-span-4 sm:col-span-3 text-xs`} />
      </div>
    );
  };

  return (
    <ModalBackdrop className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 overflow-y-auto" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-5xl shadow-2xl my-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white rounded-t-2xl sticky top-0 z-10 flex-wrap">
          <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
          <h3 className="text-base font-extrabold text-slate-800">FDS <span className="font-mono">{doc.articleNo}</span></h3>
          <span className="text-[11px] text-slate-500">성적서 {usedCount}장 사용 — 결과는 가장 낮은 등급</span>
          <div className="ml-auto flex gap-2 whitespace-nowrap">
            <button onClick={requestClose} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"><X className="w-3.5 h-3.5" /> 닫기</button>
            <button onClick={() => doSave(false)} className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg flex items-center gap-1"><Save className="w-3.5 h-3.5" /> 저장</button>
            <button onClick={() => doSave(true)} className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1 shadow"><Printer className="w-3.5 h-3.5" /> 저장하고 인쇄</button>
          </div>
        </div>

        <div className="p-3 sm:p-4 space-y-3">
          {diffs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 text-[12px] text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>설계서 · 원단 스펙과 다른 칸 {diffs.length}개 — <b>{diffs.map(d => d.label).join(', ')}</b></span>
              <button type="button" onClick={syncAll} className={`${SMALL_BTN} ml-auto text-amber-800 bg-white border-amber-300 hover:bg-amber-100`}><Wand2 className="w-3 h-3" /> 모두 맞추기</button>
            </div>
          )}
          {!source?.width && !source?.weight && (
            <p className="text-[11px] text-amber-700 px-1">원단 관리 · 설계서에서 이 Article 스펙을 못 찾아서, 스펙을 직접 적어 주세요.</p>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <h4 className="text-xs font-extrabold text-slate-700 mb-2">1. GENERAL SPECIFICATIONS <span className="font-normal text-slate-500">— ARTICLE SPEC · 설계서 · 원단 값을 따라와요</span></h4>
            <div className="space-y-1.5">
              {FDS_GENERAL_FIELDS.map(f => fieldRow('general', f))}
              {source && !source.fiberContent && <p className="text-[11px] text-amber-700">원사 섬유 조성을 몰라서 FIBER CONTENT를 자동으로 못 채웠어요 — 원사 라이브러리에서 넣어 주세요</p>}
              <div><label className="block text-[11px] font-bold text-slate-500 mb-0.5">안내 문구 (표 아래)</label><textarea value={doc.note || ''} onChange={e => setDoc(prev => ({ ...prev, note: e.target.value }))} rows={2} className={`${INPUT} resize-none text-xs`} /></div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <h4 className="text-xs font-extrabold text-slate-700 mb-2">2. ORDER INFORMATION <span className="font-normal text-slate-500">— MOQ · MCQ 는 설계서 '단가' 탭 값 (견적서와 같아요)</span></h4>
            <div className="space-y-1.5">
              {FDS_ORDER_FIELDS.filter(f => !f.legacy || doc.order?.[f.key]).map(f => fieldRow('order', f))}
              {!st.leadTime && !doc.order?.leadTime && <p className="text-[11px] text-slate-500">LEAD TIME 기본 문구는 [⚙ FDS 설정]에서 한 번 적어 두면 새 FDS에 들어가요.</p>}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h4 className="text-xs font-extrabold text-slate-700">3. TECHNICAL DATA</h4>
              <input list="fds-color-groups" value={doc.colorGroup || ''} onChange={e => setDoc(prev => ({ ...prev, colorGroup: e.target.value }))} className="w-40 border border-slate-300 rounded px-2 py-0.5 text-xs font-bold" placeholder="컬러 그룹" />
              <datalist id="fds-color-groups">{FDS_COLOR_GROUPS.map(g => <option key={g} value={g} />)}</datalist>
              <div className="ml-auto flex gap-1.5">
                <button type="button" onClick={refillRows} disabled={!usedCount} className={`${SMALL_BTN} ${stale.stale && usedCount ? 'text-white bg-teal-600 border-teal-600 hover:bg-teal-700' : 'text-teal-700 bg-teal-50 border-teal-200 hover:bg-teal-100'} disabled:opacity-40`}><RotateCcw className="w-3 h-3" /> 성적서 결과로 다시 채우기</button>
                <button type="button" onClick={() => setDoc(prev => ({ ...prev, rows: [...(prev.rows || []), { id: `fr_${Date.now()}`, key: '', method: '', detail: '', result: '', remark: '' }] }))} className={`${SMALL_BTN} text-slate-700 bg-slate-50 border-slate-200 hover:bg-slate-100`}><Plus className="w-3 h-3" /> 줄</button>
              </div>
            </div>
            {received.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5 items-center">
                <span className="text-[11px] font-bold text-slate-500">넣을 성적서</span>
                {received.map(r => {
                  const on = !excluded.has(r.id);
                  const v = verdictText(r);
                  const partly = skips.has(r.id);
                  return (
                    <label key={r.id} className={`text-[11px] flex items-center gap-1 px-1.5 py-0.5 rounded border cursor-pointer ${on ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-50 border-slate-200 text-slate-400 line-through'}`}
                      title={partly ? '재투입으로 다시 시험한 컬러의 불합격 값은 빼고 써요' : ''}>
                      <input type="checkbox" checked={on} onChange={() => toggleRecord(r.id)} className="accent-teal-600" />
                      <span className="font-mono">{r.report?.reportNo || '번호 없음'}</span>
                      <span className="text-slate-500">{r.report?.issuedDate || ''}</span>
                      <span className={`text-[10px] font-bold px-1 rounded border ${v.cls}`}>{v.label}</span>
                      {partly && <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1">재투입 반영</span>}
                    </label>
                  );
                })}
              </div>
            )}
            {stale.stale && usedCount > 0 && (doc.rows || []).length > 0 && (
              <p className="mb-2 text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1">
                지금 고른 성적서 결과와 달라요{stale.rows.length ? ` — ${stale.rows.slice(0, 4).join(', ')}${stale.rows.length > 4 ? ` 외 ${stale.rows.length - 4}개` : ''}` : ' — TESTED BY 줄'} · [성적서 결과로 다시 채우기]
              </p>
            )}
            {(doc.rows || []).length === 0 && <p className="text-[12px] text-slate-500 text-center py-3">{usedCount ? '[성적서 결과로 다시 채우기]를 눌러 주세요.' : '이 아이템 성적서가 아직 없어요 — [줄]로 직접 넣거나 성적서를 먼저 올려 주세요.'}</p>}
            <div className="space-y-1">
              {(doc.rows || []).map((r, i) => (
                <div key={r.id || i} className="grid grid-cols-12 gap-1.5 items-start border-b border-slate-100 pb-1">
                  <textarea value={r.method || ''} onChange={e => setRow(i, { method: e.target.value })} rows={2} placeholder={'방법 (첫 줄 굵게)\n(AATCC 61:2013)'} className="col-span-12 sm:col-span-5 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] resize-none" />
                  <input value={r.detail || ''} onChange={e => setRow(i, { detail: e.target.value })} placeholder="Detail" className="col-span-3 sm:col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]" />
                  <input value={r.result || ''} onChange={e => setRow(i, { result: e.target.value })} placeholder="결과" className="col-span-3 sm:col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold" />
                  <input value={r.remark || ''} onChange={e => setRow(i, { remark: e.target.value })} placeholder="Remark" className="col-span-3 sm:col-span-2 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]" />
                  <div className="col-span-3 sm:col-span-1 flex gap-0.5 justify-end">
                    <button type="button" onClick={() => moveRow(i, -1)} title="위로" aria-label="위로" className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" onClick={() => moveRow(i, 1)} title="아래로" aria-label="아래로" className="p-0.5 text-slate-400 hover:text-slate-700"><ArrowDown className="w-3 h-3" /></button>
                    <button type="button" onClick={() => setDoc(prev => ({ ...prev, rows: prev.rows.filter((_, j) => j !== i) }))} title="이 줄 빼기" aria-label="이 줄 빼기" className="p-0.5 text-slate-400 hover:text-red-500"><Minus className="w-3 h-3" /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 shrink-0">TESTED BY</span>
              <input value={doc.testedBy || ''} onChange={e => setDoc(prev => ({ ...prev, testedBy: e.target.value }))} placeholder="TESTED BY KOTITI · REPORT NO. … · ISSUED …" className={`${INPUT} text-xs font-mono`} />
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <h4 className="text-xs font-extrabold text-slate-700 mb-2">4. CARE INSTRUCTIONS <span className="font-normal text-slate-500">— 위: 아이템 CARE (헹거 스티커 · SWATCH TAG와 같은 값) · 아래: FDS에만 더 적는 줄</span></h4>
            <div className="grid grid-cols-12 gap-x-2 gap-y-1 items-center">
              <span className="col-span-12 sm:col-span-3 text-[11px] font-extrabold text-slate-600 flex items-center gap-1 flex-wrap">
                <Lock className="w-3 h-3 text-slate-400" /> 아이템 CARE
                {careDiff && <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1" title={`아이템 CARE: ${careDiff.src || '(없음)'}`}>다름</span>}
              </span>
              <div className="col-span-12 sm:col-span-9 flex gap-1 items-center flex-wrap">
                {(doc.care || []).length > 0
                  ? (doc.care || []).map(c => <span key={c} className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded border ${careDiff ? 'border-amber-400 bg-amber-50/60 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>{c}</span>)
                  : <span className="text-[11px] text-slate-500">없음</span>}
                {careDiff && (
                  <button type="button" onClick={() => syncOne('care')} title={`아이템 CARE '${careDiff.src || '(없음)'}'(으)로`} className={`${SMALL_BTN} shrink-0 text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100`}><Wand2 className="w-3 h-3" /> 맞추기</button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {(source?.care || []).length === 0
                ? "아이템에 CARE가 없어요 — 설계서 '정보' 탭 'TAG · 부가 정보'에서 CARE를 체크하면 여기 들어가요."
                : "아이템 CARE는 설계서 'TAG · 부가 정보'에서 고쳐요 (헹거 스티커 · SWATCH TAG도 같이 바뀌어요)."}
            </p>
            <label className="block text-[11px] font-bold text-slate-500 mt-2 mb-0.5">FDS에만 더 적는 줄 <span className="font-normal">(한 줄에 하나 — 예: DO NOT BLEACH · IRON ON LOW TEMPERATURE)</span></label>
            <textarea value={(doc.careExtra || []).join('\n')} onChange={e => setDoc(prev => ({ ...prev, careExtra: e.target.value.split('\n') }))} rows={4} className={`${INPUT} resize-none font-mono text-xs`} />
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h4 className="text-xs font-extrabold text-slate-700">5. CAUTIONS <span className="font-normal text-slate-500">— 주의사항 · '추천' = 섬유 · 시험 결과로 맞는 것</span></h4>
              <div className="ml-auto flex gap-1.5">
                <button type="button" onClick={pickRecommended} className={`${SMALL_BTN} text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100`}><Wand2 className="w-3 h-3" /> 추천대로 고르기</button>
                {onOpenSettings && <button type="button" onClick={onOpenSettings} className={`${SMALL_BTN} text-slate-600 bg-slate-50 border-slate-200 hover:bg-slate-100`}><Settings2 className="w-3 h-3" /> 목록 고치기</button>}
              </div>
            </div>
            <div className="space-y-1">
              {st.cautions.map(c => {
                const rec = c.rule !== 'none' && hits.has(c.rule);
                return (
                  <label key={c.id} className="flex items-start gap-2 text-[12px] cursor-pointer">
                    <input type="checkbox" checked={checked.has(c.text)} onChange={() => toggleCaution(c.text)} className="mt-0.5 accent-indigo-600" />
                    <span className="flex-1 text-slate-700">{c.text}</span>
                    {rec && <span className="text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1 shrink-0" title={FDS_CAUTION_RULES.find(r => r.key === c.rule)?.label}>추천</span>}
                  </label>
                );
              })}
            </div>
            <label className="block text-[11px] font-bold text-slate-500 mt-2 mb-0.5">목록에 없는 주의사항 (한 줄에 하나)</label>
            <textarea value={extraLines.join('\n')} onChange={e => setExtra(e.target.value)} rows={2} className={`${INPUT} resize-none text-xs`} />
          </section>

          <section className="bg-white border border-indigo-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h4 className="text-xs font-extrabold text-indigo-800"><Send className="inline w-3.5 h-3.5 mr-1 align-[-2px]" />바이어 전달 기록 <span className="font-normal text-slate-500">— 인쇄 안 됨 · 보낸 때 FDS 내용을 그대로 묶어 둬요</span></h4>
              {!sendForm && <button type="button" onClick={() => setSendForm({ buyer: '', date: todayLocalISO(), memo: '' })} className={`${SMALL_BTN} ml-auto whitespace-nowrap text-white bg-indigo-600 border-indigo-600 hover:bg-indigo-700`}><Plus className="w-3 h-3" /> 보낸 기록</button>}
            </div>
            {sendForm && (
              <div className="mb-2 grid grid-cols-12 gap-1.5 items-center bg-indigo-50/50 border border-indigo-100 rounded-lg p-2">
                <input list="fds-buyers" value={sendForm.buyer} onChange={e => setSendForm(p => ({ ...p, buyer: e.target.value }))} placeholder="바이어" className={`${INPUT} col-span-6 sm:col-span-3`} autoFocus />
                <datalist id="fds-buyers">{(buyers || []).map(b => <option key={b} value={b} />)}</datalist>
                <input type="date" value={sendForm.date} onChange={e => setSendForm(p => ({ ...p, date: e.target.value }))} className={`${INPUT} col-span-6 sm:col-span-3 font-mono`} />
                <input value={sendForm.memo} onChange={e => setSendForm(p => ({ ...p, memo: e.target.value }))} placeholder="메모 (예: 메일 · 담당자)" className={`${INPUT} col-span-12 sm:col-span-4`} />
                <div className="col-span-12 sm:col-span-2 flex gap-1 justify-end whitespace-nowrap">
                  <button type="button" onClick={() => setSendForm(null)} className={`${SMALL_BTN} text-slate-600 bg-white border-slate-200`}>취소</button>
                  <button type="button" onClick={addSend} className={`${SMALL_BTN} text-white bg-indigo-600 border-indigo-600`}>기록</button>
                </div>
                <p className="col-span-12 text-[11px] text-indigo-700">지금 화면 내용 그대로 묶어 둬요 — [저장]을 눌러야 남아요.</p>
              </div>
            )}
            {(doc.sends || []).length === 0 && !sendForm && <p className="text-[12px] text-slate-500">아직 보낸 기록이 없어요.</p>}
            <div className="divide-y divide-slate-100">
              {(doc.sends || []).map(x => {
                const changed = fdsChangedSince(x, doc);
                return (
                  <div key={x.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 text-[12px]">
                    <span className="font-mono text-slate-600">{x.date}</span>
                    <span className="font-bold text-slate-800">{x.buyer}</span>
                    {x.memo && <span className="text-slate-500 truncate">{x.memo}</span>}
                    {changed && <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1" title="보낸 뒤 FDS 내용을 고쳤어요 — 바이어에게 다시 보낼지 확인">보낸 뒤 바뀜</span>}
                    <div className="ml-auto flex gap-1">
                      {onPrintDoc && <button type="button" onClick={() => onPrintDoc(fdsDocOfSend(x))} title="그때 보낸 FDS 인쇄" className={`${SMALL_BTN} text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100`}><Printer className="w-3 h-3" /> 그때 FDS</button>}
                      <button type="button" onClick={() => removeSend(x.id)} title="기록 지우기" className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      <UnsavedChangesDialog {...dialogProps} message="FDS에 저장하지 않은 내용이 있어요." />
    </ModalBackdrop>
  );
};
