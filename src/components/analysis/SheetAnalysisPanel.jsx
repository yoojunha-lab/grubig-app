import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Microscope, Search, Maximize2, Save, Wand2, Plus, List, Check, Loader2 } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import {
  normalizeAnalysis, analysesForSheet, filterAnalyses, sortAnalyses, yarnTable, analysisComposition, analysisHeadline,
  sheetFillItems, sheetYarnFillNote, cleanAnalysisForSave, sourceLabel, LOOP_STITCHES, fmt, PLAN_DRAFT_LEAVE_TEXT,
} from '../../utils/swatchAnalysisModel';
import { countTriple } from '../../utils/yarnCount';
import { AnalysisPlanPanel } from './AnalysisPlanPanel';
import { AnalysisHub } from './AnalysisHub';
import { AnalysisDevChip, CountLabel } from './AnalysisParts';

// ============================================================
// 설계서 옆 분석표 칸 (대표님 2026-12-20 — 분석표를 토대로 설계하니 설계할 때 옆에 띄워 보기)
//  넓은 화면(1280px~): 설계서 오른쪽에 붙어서 같이 스크롤 (sticky) / 좁은 화면: 오른쪽에서 나오는 칸 (body 포털 — 설계서 창 안 fixed 는 위치가 틀어져서)
//  먼저 이 설계서의 개발 의뢰 분석표 · 다른 분석표는 찾기로
//  번수 바꿔보기 설계안 — 여기서 고쳐서 [설계안 저장] (분석표의 다른 칸은 그대로 — useSwatchAnalysis.saveAnalysisPlans)
//  [분석표 값으로 채우기] — 새 설계서의 빈 칸만 (GSM · 외폭 · 코스 · 웨일 · 조직 · 원사 배합). 기계 칸은 안 채움 (기계 현황에서 고르기)
// ============================================================

const WIDE_QUERY = '(min-width: 1280px)';
const useWide = () => {
  const [wide, setWide] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(WIDE_QUERY).matches : true));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
};

const plansKey = (plans) => JSON.stringify(cleanAnalysisForSave({ plans }).plans);

//  onDraftDirty(bool) — 설계안 고친 것이 저장 안 됐는지 설계서 창에 알림 (설계서 [닫기] · [설계서 저장] · 머리 [분석표]도 묻게 — 2026-12-20 디버깅)
export const SheetAnalysisPanel = ({ bag, sheet, canFill = false, onApply, onClose, onDraftDirty }) => {
  const wide = useWide();
  const { analyses = [], devRequests = [], yarnLibrary = [], saveAnalysisPlans } = bag || {};
  // 설계서 칸을 칠 때마다 다시 찾지 않게 — 개발 의뢰가 바뀔 때만
  const sheetDevId = sheet?.devRequestId || null;
  const mine = useMemo(() => analysesForSheet(analyses, { devRequestId: sheetDevId }), [analyses, sheetDevId]);
  const [pickedId, setPickedId] = useState(null);
  const [term, setTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [draft, setDraft] = useState(null);        // { id, plans } — 설계안 고친 것 (저장 전)
  const [planPick, setPlanPick] = useState(0);
  const [fillOpen, setFillOpen] = useState(false);
  const [hub, setHub] = useState(null);
  const [savingPlans, setSavingPlans] = useState(false);
  const [notice, setNotice] = useState('');

  const currentRaw = (pickedId && analyses.find(a => String(a.id) === String(pickedId))) || mine[0] || null;
  // 분석표가 바뀔 때만 다시 계산 (설계서 칸을 칠 때마다 원사 표 · 혼용률을 다시 셈하지 않게)
  const current = useMemo(() => (currentRaw ? normalizeAnalysis(currentRaw) : null), [currentRaw]);
  const plans = draft && current && draft.id === current.id ? draft.plans : (current?.plans || []);
  const dirty = !!(draft && current && draft.id === current.id && plansKey(draft.plans) !== plansKey(current.plans));
  const t = useMemo(() => (current ? yarnTable(current) : null), [current]);
  const comp = useMemo(() => (current ? analysisComposition(current, t) : null), [current, t]);
  // 루프장 — 원사마다 (원사 표 루프장: 적은 값 → 실 풀어 잰 값 · 스판은 드래프트 추정 — 2026-12-20 2차)
  const loopText = t ? t.rows.filter(r => r.active && (r.loop || r.draftEst))
    .map(r => (r.loop ? `${r.key} ${fmt(r.loop, 2)}` : `${r.key} 드래프트 ${fmt(r.draftEst, 2)}`)).join(' · ') : '';
  // 보이는 설계안 번호 (설계안이 줄었으면 마지막 것) — 채우기 창도 화면에 보이는 설계안으로
  const planIdx = Math.min(planPick, Math.max(0, plans.length - 1));

  // 설계서 창에 '설계안 저장 안 됨' 알리기 — 칸이 닫히면 '없음'
  useEffect(() => { onDraftDirty?.(dirty); }, [dirty, onDraftDirty]);
  useEffect(() => () => onDraftDirty?.(false), [onDraftDirty]);

  const found = useMemo(() => (searchOpen ? filterAnalyses(sortAnalyses(analyses), term).slice(0, 30) : []), [analyses, term, searchOpen]);

  const leaveDraftOk = () => !dirty || window.confirm(PLAN_DRAFT_LEAVE_TEXT);
  const pickAnalysis = (id) => {
    if (current && String(id) === String(current.id)) { setSearchOpen(false); return; }
    if (!leaveDraftOk()) return;
    setDraft(null); setPlanPick(0); setPickedId(id); setSearchOpen(false); setTerm(''); setNotice('');
  };
  const close = () => { if (leaveDraftOk()) onClose(); };
  const savePlans = async () => {
    if (!current || !dirty || savingPlans) return;
    setSavingPlans(true);
    try {
      if (await saveAnalysisPlans(current.id, draft.plans)) setDraft(null);
    } finally {
      setSavingPlans(false);
    }
  };
  const openHub = (state) => {
    if (!leaveDraftOk()) return;
    setDraft(null);
    setHub(state);
  };

  const body = (
    <div className="flex flex-col h-full min-h-0">
      {/* 머리 */}
      <div className="shrink-0 px-3 py-2.5 border-b border-slate-200 flex items-center gap-1.5 bg-white">
        <Microscope className="w-4 h-4 text-sky-600" />
        <h3 className="text-sm font-black text-slate-800">분석표</h3>
        <span className="text-[11px] font-semibold text-slate-500">설계 참고</span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => setSearchOpen(o => !o)} title="다른 분석표 찾기"
            className={`h-7 px-2 text-[11px] font-bold rounded-lg border flex items-center gap-1 ${searchOpen ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
            <Search className="w-3 h-3" /> 찾기
          </button>
          <button type="button" onClick={close} className="p-1 hover:bg-slate-100 rounded-lg" aria-label="분석표 칸 닫기"><X className="w-4 h-4 text-slate-400" /></button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 bg-slate-50/60">
        {/* 이 의뢰의 분석표 고르기 */}
        {mine.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {mine.map(a => (
              <button key={a.id} type="button" onClick={() => pickAnalysis(a.id)}
                className={`h-7 px-2 text-[11px] font-bold font-mono rounded-lg border ${current?.id === a.id ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                {a.analysisNo}
              </button>
            ))}
            {sheet?.devRequestId && (
              <button type="button" onClick={() => openHub({ list: false, analysis: null, dev: devRequests.find(d => String(d.id) === String(sheet.devRequestId)) || null })}
                className="h-7 px-2 text-[11px] font-bold rounded-lg border border-dashed border-sky-300 text-sky-700 bg-white hover:bg-sky-50 flex items-center gap-0.5"
                title="이 설계서의 개발 의뢰에 분석표를 하나 더 써요">
                <Plus className="w-3 h-3" /> 분석표
              </button>
            )}
          </div>
        )}

        {searchOpen && (
          <div className="bg-white border border-sky-200 rounded-lg p-2 space-y-1.5">
            <input autoFocus value={term} onChange={e => setTerm(e.target.value)} placeholder="번호 · 의뢰 · 바이어 · 사종 · 번수 · 혼용률"
              className="w-full h-8 px-2 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 ring-sky-300 placeholder-slate-400" />
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {found.length === 0 ? <p className="text-[11px] text-slate-500 py-2 text-center">찾는 분석표가 없어요.</p> : found.map(a => (
                <button key={a.id} type="button" onClick={() => pickAnalysis(a.id)} className="w-full text-left px-1.5 py-1.5 hover:bg-sky-50 rounded">
                  <span className="flex items-center gap-1.5"><b className="font-mono text-xs text-slate-800">{a.analysisNo}</b><AnalysisDevChip analysis={a} devRequests={devRequests} /></span>
                  <span className="block text-[11px] text-slate-600 truncate">{[a.buyerName, analysisHeadline(a).split(' · ').slice(1).join(' · ')].filter(Boolean).join(' · ')}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => openHub({ list: true, dev: null })} className="w-full h-7 text-[11px] font-bold rounded-lg bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 flex items-center justify-center gap-1">
              <List className="w-3 h-3" /> 분석표 보관함 열기
            </button>
          </div>
        )}

        {!current ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-lg px-3 py-6 text-center space-y-2">
            <p className="text-xs text-slate-600">{sheet?.devRequestId ? '이 설계서의 개발 의뢰에 분석표가 아직 없어요.' : '자체개발 설계서예요 — [찾기]로 참고할 분석표를 골라 보세요.'}</p>
            {sheet?.devRequestId && (
              <button type="button" onClick={() => openHub({ list: false, analysis: null, dev: devRequests.find(d => String(d.id) === String(sheet.devRequestId)) || null })}
                className="h-8 px-3 text-xs font-bold rounded-lg bg-sky-600 text-white hover:bg-sky-700 inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> 분석표 쓰기
              </button>
            )}
          </div>
        ) : (
          <>
            {/* 분석표 요약 */}
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <b className="font-mono text-sm text-slate-800">{current.analysisNo}</b>
                <AnalysisDevChip analysis={current} devRequests={devRequests} />
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">{sourceLabel(current.source)}</span>
                <button type="button" onClick={() => openHub({ list: false, analysis: currentRaw })} title="분석표 작성 창으로 크게 열기 (고치기 · 인쇄)"
                  className="ml-auto h-7 px-2 text-[11px] font-bold rounded-lg bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 flex items-center gap-1">
                  <Maximize2 className="w-3 h-3" /> 크게 열기
                </button>
              </div>
              <p className="text-[11px] text-slate-600">
                <span className="font-mono">{current.analysisDate}</span>
                {current.buyerName && <> · <b className="text-slate-700">{current.buyerName}</b></>}
                {current.artNo && <> · <span className="font-mono">{current.artNo}</span></>}
              </p>
              <dl className="grid grid-cols-[64px_1fr] gap-x-2 gap-y-0.5 text-[11px]">
                <dt className="font-bold text-slate-500">중량</dt>
                <dd className="font-mono text-slate-800">{[t.totalGyd ? `${fmt(t.totalGyd, 1)} g/yd` : '', t.gsm ? `${fmt(t.gsm, 0)} GSM` : '', current.fabric.widthInch ? `폭 ${current.fabric.widthInch}"` : '', t.weightFrom === 'sample' ? '(시료)' : ''].filter(Boolean).join(' · ') || '—'}</dd>
                <dt className="font-bold text-slate-500">밀도</dt>
                <dd className="font-mono text-slate-800">{current.fabric.wale || current.fabric.course ? `W ${current.fabric.wale || '—'} × C ${current.fabric.course || '—'} /인치` : '—'}</dd>
                <dt className="font-bold text-slate-500">조직</dt>
                <dd className="text-slate-800">{[current.fabric.structure, [current.fabric.machineType, current.fabric.gauge ? `${current.fabric.gauge}G` : '', current.fabric.machineInch ? `${current.fabric.machineInch}"` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || '—'}</dd>
                <dt className="font-bold text-slate-500">혼용률</dt>
                <dd className="text-slate-800 font-semibold">{comp.text || '—'}</dd>
                {loopText && <><dt className="font-bold text-slate-500">루프장</dt><dd className="font-mono text-slate-800">{loopText} cm <span className="font-sans text-slate-500">({LOOP_STITCHES}코 기준)</span></dd></>}
              </dl>
              <table className="w-full text-[11px] border-t border-slate-100">
                <tbody>
                  {t.rows.filter(r => r.active).map(r => (
                    <tr key={r.key} className="border-b border-slate-100 align-top">
                      <td className="py-1 pr-1 font-mono font-extrabold text-slate-800 w-4">{r.key}</td>
                      <td className="py-1 pr-1 font-bold text-slate-700">{r.row.type}{r.row.color && <span className="block text-[10px] font-normal text-slate-500">{r.row.color}</span>}</td>
                      <td className="py-1 pr-1 font-mono text-slate-700"><CountLabel text={r.row.count} unit={r.row.countUnit} showDenier={false} emptyText="" />{r.denier && <span className="block text-[10px] text-slate-500">{countTriple(r.denier)}</span>}</td>
                      <td className="py-1 text-right font-mono whitespace-nowrap"><b className="text-slate-800">{r.pct != null ? `${fmt(r.pct, 1)}%` : ''}</b>{r.gyd != null && <span className="block text-[10px] text-slate-500">{fmt(r.gyd, 1)}g</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {current.notes && <p className="text-[11px] text-slate-600 whitespace-pre-wrap bg-amber-50/60 border border-amber-100 rounded px-2 py-1">{current.notes}</p>}
            </div>

            {/* 번수 바꿔보기 */}
            <div className="bg-white border border-sky-200 rounded-lg p-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <h4 className="text-xs font-extrabold text-slate-800">번수 바꿔보기</h4>
                <button type="button" disabled={!dirty || savingPlans} onClick={savePlans}
                  title={dirty ? '설계안을 이 분석표에 저장해요 (다른 칸은 그대로)' : '바꾼 설계안이 없어요'}
                  className="ml-auto h-7 px-2.5 text-[11px] font-bold rounded-lg bg-sky-600 text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 flex items-center gap-1">
                  {savingPlans ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} 설계안 저장
                </button>
              </div>
              <AnalysisPlanPanel compact analysis={current} plans={plans} yarnLibrary={yarnLibrary}
                pick={planIdx} onPick={setPlanPick}
                onChange={(next) => setDraft({ id: current.id, plans: next })} />
            </div>

            {/* 분석표 값으로 채우기 */}
            {canFill ? (
              <button type="button" onClick={() => { setNotice(''); setFillOpen(true); }}
                className="w-full h-9 text-xs font-bold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 flex items-center justify-center gap-1.5 shadow-sm"
                title="이 새 설계서의 빈 칸에 분석표 값을 넣어요 — 고르는 창이 먼저 떠요">
                <Wand2 className="w-3.5 h-3.5" /> 분석표 값으로 채우기
              </button>
            ) : (
              <p className="text-[10px] text-slate-500 text-center">[분석표 값으로 채우기]는 새 설계서에서만 돼요 — 저장된 설계서는 보고 직접 고쳐 주세요.</p>
            )}
            {notice && <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1"><Check className="w-3.5 h-3.5" />{notice}</p>}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {wide ? (
        <aside className="w-[440px] shrink-0 sticky top-0 self-start max-h-[calc(100vh-2rem)] bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden flex flex-col print:hidden">
          {body}
        </aside>
      ) : createPortal(
        <ModalBackdrop className="fixed inset-0 z-[115] bg-black/30 print:hidden" onClose={close}>
          <aside className="absolute right-0 top-0 h-full w-full sm:w-[440px] bg-white shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            {body}
          </aside>
        </ModalBackdrop>,
        document.body,
      )}
      {fillOpen && current && (
        <FillDialog sheet={sheet} analysis={current} plans={plans} defaultPick={plans[planIdx] ? planIdx : -1} yarnLibrary={yarnLibrary}
          onClose={() => setFillOpen(false)}
          onApply={(items) => { onApply?.(items); setFillOpen(false); setNotice(`설계서에 넣었어요: ${items.map(i => i.label).join(' · ')} — 저장해야 남아요`); }} />
      )}
      {hub && <AnalysisHub state={hub} bag={bag} onClose={() => setHub(null)} onSaved={(saved) => { if (saved?.id) setPickedId(saved.id); }} />}
    </>
  );
};

// [분석표 값으로 채우기] 확인 창 — 넣을 칸 고르기 (빈 칸만 나와요)
const FillDialog = ({ sheet, analysis, plans, defaultPick, yarnLibrary, onClose, onApply }) => {
  const [pick, setPick] = useState(defaultPick);
  const plan = pick >= 0 ? plans[pick] : null;
  const items = useMemo(() => sheetFillItems(sheet, analysis, plan, yarnLibrary), [sheet, analysis, plan, yarnLibrary]);
  const [off, setOff] = useState({});
  const note = sheetYarnFillNote(sheet, analysis, plan, yarnLibrary);
  const chosen = items.filter(i => !off[i.key]);
  return createPortal(
    <ModalBackdrop className="fixed inset-0 z-[140] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClose={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-indigo-600" />
          <h3 className="text-base font-black text-slate-800">분석표 값으로 채우기</h3>
          <button type="button" onClick={onClose} className="ml-auto p-1 hover:bg-slate-100 rounded-lg" aria-label="닫기"><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="p-5 space-y-3">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
            어느 값으로
            <select value={pick} onChange={e => { setPick(Number(e.target.value)); setOff({}); }}
              className="flex-1 h-8 text-xs font-bold border border-slate-200 rounded-lg px-2 outline-none cursor-pointer">
              <option value={-1}>분석한 값 그대로</option>
              {plans.map((p, i) => <option key={p.id || i} value={i}>{p.name || `안 ${i + 1}`}{p.memo ? ` — ${p.memo}` : ''}</option>)}
            </select>
          </label>
          {items.length === 0 ? (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-3">넣을 빈 칸이 없어요 — 설계서 칸이 이미 다 적혀 있거나, 분석표에 그 값이 없어요.</p>
          ) : (
            <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {items.map(i => (
                <li key={i.key}>
                  <label className="flex items-start gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50">
                    <input type="checkbox" checked={!off[i.key]} onChange={e => setOff(o => ({ ...o, [i.key]: !e.target.checked }))} className="mt-0.5 accent-indigo-600" />
                    <span className="text-xs font-bold text-slate-700 w-28 shrink-0">{i.label}</span>
                    <span className="text-xs font-mono text-slate-800 break-all">{i.value}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {note && <p className="text-[11px] text-slate-500">· {note}</p>}
          <p className="text-[11px] text-slate-500">· 빈 칸만 채워요 (적혀 있는 칸은 안 바꿔요). 기계(편직처 · 게이지 · 인치 · 침수)는 '기계 현황에서 고르기'로 정해 주세요.</p>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg">닫기</button>
          <button type="button" disabled={!chosen.length} onClick={() => onApply(chosen)}
            className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg flex items-center gap-1">
            <Wand2 className="w-3.5 h-3.5" /> {chosen.length}칸 넣기
          </button>
        </div>
      </div>
    </ModalBackdrop>,
    document.body,
  );
};
