import React, { useMemo, useState } from 'react';
import { X, Save, Printer, ChevronDown, Microscope, Trash2, Plus, Ruler, Scale, ArrowRight, Loader2 } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { useSheetPrint, printSafeName } from '../../hooks/useSheetPrint';
import { Th, Td, GroupRow, NoteCell, TInput, TTextarea, TSelect, SectionBar, SectionEn } from '../design-sheet/SheetCells';
import { SECTION_TITLE, HEAD_BTN, HEAD_BTN_PLAIN, HEAD_BTN_DANGER } from '../design-sheet/sheetCellStyle';
import {
  makeBlankAnalysis, normalizeAnalysis, makeBlankYarnRow, yarnTable, analysisComposition, sampleWeightCalc,
  loopLengthCalc, needleEstimate, gydFromGsm, gsmFromGyd, printablePlans, ANALYSIS_SOURCES, YARN_KEYS, LOOP_STITCHES, fmt,
} from '../../utils/swatchAnalysisModel';
import { countTextOf } from '../../utils/yarnCount';
import { AnalysisPlanPanel } from './AnalysisPlanPanel';
import { AnalysisPrintSheet } from './AnalysisPrintSheet';
import { AnalysisPrintMenu, AnalysisDevChip, CountInput, CountMeaning, NumCell, TextCell } from './AnalysisParts';

// ============================================================
// 분석표 작성 창 — 바이어 · 참고 스와치를 풀어 본 결과 (대표님 분석표.xls → GRP, 2026-12-20)
//  기본 정보 · 원단 · 시료 재기 · 루프장(51코 기준) · 원사 표(A~) · 특기사항 · 번수 바꿔보기(설계안)
//  저장 = useSwatchAnalysis.saveAnalysis (새로 저장하면 분석 번호 · '의뢰 접수' 의뢰 → '분석 중')
//  닫을 때 '저장할까요?' (팝업 창 규약 — useGuardedModal) · 인쇄 'GRUBIG 분석표' (useSheetPrint)
//  initial: 열 분석표 (id 있으면 고치기) / 없으면 새 분석표 (dev: 붙일 개발 의뢰)
// ============================================================

const DEV_STATUS_LABEL = { pending: '의뢰 접수', analyzing: '분석 중', hold: '대기 중', confirmed: '개발 확정', articled: '아이템화 완료', rejected: 'Drop' };

export const AnalysisEditorModal = ({ initial = null, dev = null, bag, onClose, onSaved }) => {
  const { devRequests = [], yarnLibrary = [], saveAnalysis, deleteAnalysis, analystName } = bag || {};
  const [blank] = useState(() => (initial?.id ? normalizeAnalysis(initial) : makeBlankAnalysis({ analyst: analystName?.() || '', dev })));
  const [v, setV] = useState(blank);
  const isNew = !v?.id;
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [measureOpen, setMeasureOpen] = useState({});
  const { printJob, startPrint } = useSheetPrint();

  //  onSaved(saved, wasNew) — wasNew 는 '이번 저장 전에 새 분석표였는지' (창을 연 채 두 번째 저장은 고쳐 저장 — 2026-12-20 디버깅)
  const onSave = async () => {
    setSaving(true);
    try {
      const wasNew = !v.id;
      const saved = await saveAnalysis(v);
      if (saved) { setV(saved); onSaved?.(saved, wasNew); }
      return saved;
    } finally {
      setSaving(false);
    }
  };
  const { doSave, requestClose, dialogProps } = useGuardedModal(v, { initial: blank, onSave, onClose });

  const t = useMemo(() => yarnTable(v), [v]);
  const comp = useMemo(() => analysisComposition(v, t), [v, t]);
  const sample = sampleWeightCalc(v.sample, v.fabric.widthInch);
  const loop = loopLengthCalc(v.loop.totalLengthCm, v.loop.sampleWidthCm, v.fabric.wale);
  const needles = needleEstimate(v.fabric.wale, v.fabric.widthInch);
  const gydHint = !v.fabric.weightGyd ? gydFromGsm(v.fabric.gsm, v.fabric.widthInch) : null;
  const gsmHint = !v.fabric.gsm ? gsmFromGyd(v.fabric.weightGyd, v.fabric.widthInch) : null;
  const linkedDev = v.devRequestId ? devRequests.find(d => String(d.id) === String(v.devRequestId)) : null;

  const devOptions = useMemo(() => [...devRequests]
    .filter(d => d.devOrderNo && (d.status !== 'rejected' || String(d.id) === String(v.devRequestId)))
    .sort((a, b) => String(b.devOrderNo).localeCompare(String(a.devOrderNo)))
    .map(d => ({ id: d.id, name: `${d.devOrderNo} · ${d.buyerName || '바이어 없음'}${d.devItem ? ` · ${d.devItem}` : ''} (${DEV_STATUS_LABEL[d.status] || d.status || ''})` })),
  [devRequests, v.devRequestId]);

  const set = (patch) => setV(prev => ({ ...prev, ...patch }));
  const setFabric = (k, val) => setV(prev => ({ ...prev, fabric: { ...prev.fabric, [k]: val } }));
  const setSample = (k, val) => setV(prev => ({ ...prev, sample: { ...prev.sample, [k]: val } }));
  const setLoop = (k, val) => setV(prev => ({ ...prev, loop: { ...prev.loop, [k]: val } }));
  const setRow = (key, patch) => setV(prev => ({ ...prev, yarns: prev.yarns.map(r => (r.key === key ? { ...r, ...patch } : r)) }));
  const addRow = () => setV(prev => (prev.yarns.length >= YARN_KEYS.length ? prev : { ...prev, yarns: [...prev.yarns, makeBlankYarnRow(YARN_KEYS[prev.yarns.length])] }));
  const clearRow = (key) => setRow(key, { ...makeBlankYarnRow(key) });

  //  구분(바이어 · 참고 스와치)은 그대로 — 참고 스와치도 개발 의뢰에 붙을 수 있어서 (2026-12-20 디버깅: 예전엔 의뢰를 고르면 늘 '바이어 스와치')
  const pickDev = (id) => {
    const d = devRequests.find(x => String(x.id) === String(id)) || null;
    const oldDev = v.devRequestId ? devRequests.find(x => String(x.id) === String(v.devRequestId)) : null;
    const buyerFollows = !v.buyerName || (oldDev && v.buyerName === (oldDev.buyerName || ''));
    set({
      devRequestId: d?.id || null,
      devOrderNo: d?.devOrderNo || '',
      ...(buyerFollows ? { buyerName: d?.buyerName || '' } : {}),
    });
  };

  const fillLoopToRows = () => {
    if (!loop) return;
    const val = String(Math.round(loop * 100) / 100);
    setV(prev => ({ ...prev, yarns: prev.yarns.map(r => ((r.type || r.count) && !r.loopCm ? { ...r, loopCm: val } : r)) }));
  };

  const doPrint = ({ withPlans }) => {
    startPrint('analysis', { analysis: v, withPlans }, printSafeName(`GRUBIG 분석표 ${v.analysisNo || ''} ${v.devOrderNo || v.artNo || ''}`));
  };

  const doDelete = async () => {
    if (!v.id || !deleteAnalysis) return;
    if (!window.confirm(`분석표 ${v.analysisNo}을(를) 지울까요?\n지우면 되돌릴 수 없어요 (설계안도 같이 없어져요).`)) return;
    if (await deleteAnalysis(v.id)) onClose();
  };

  const rowsShown = v.yarns;

  return (
    <ModalBackdrop className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-2 md:p-6" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-[1200px] shadow-2xl my-auto" onClick={e => e.stopPropagation()}>
        {/* 머리판 */}
        <div className="sticky top-0 z-20 bg-white rounded-t-2xl border-b border-slate-200 px-4 md:px-5 py-3 flex flex-wrap items-center gap-2">
          <Microscope className="w-5 h-5 text-sky-600" />
          <h2 className="text-lg font-black text-slate-800">분석표</h2>
          <span className="font-mono text-sm font-bold text-slate-600">{v.analysisNo || '새로 쓰기'}</span>
          <AnalysisDevChip analysis={v} devRequests={devRequests} />
          <div className="ml-auto flex items-center gap-1.5">
            {!isNew && deleteAnalysis && (
              <button type="button" onClick={doDelete} className={`${HEAD_BTN} ${HEAD_BTN_DANGER}`} title="이 분석표 지우기"><Trash2 className="w-3.5 h-3.5" /> 삭제</button>
            )}
            <div className="relative">
              <button type="button" onClick={() => setPrintOpen(o => !o)} className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>
                <Printer className="w-3.5 h-3.5 text-slate-500" /> 인쇄 <ChevronDown className="w-3 h-3" />
              </button>
              {printOpen && <AnalysisPrintMenu hasPlans={printablePlans(v, yarnLibrary).length > 0} onSelect={doPrint} onClose={() => setPrintOpen(false)} />}
            </div>
            <button type="button" onClick={requestClose} className={`${HEAD_BTN} ${HEAD_BTN_PLAIN}`}>닫기</button>
            <button type="button" disabled={saving} onClick={() => doSave()}
              className={`${HEAD_BTN} bg-sky-600 border-sky-600 text-white hover:bg-sky-700 shadow-sm disabled:opacity-60`}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} 저장
            </button>
            <button type="button" onClick={requestClose} className="p-1.5 hover:bg-slate-100 rounded-lg" aria-label="닫기"><X className="w-5 h-5 text-slate-400" /></button>
          </div>
        </div>

        <div className="p-3 md:p-5 space-y-1">
          {/* 기본 정보 */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 기본 정보 <SectionEn>BASIC</SectionEn>
              {isNew && <span className="text-[11px] font-semibold text-slate-500">— 분석 번호는 저장할 때 붙어요 (분석일-순번)</span>}
            </h3>
            <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8">
              <Th>분석일</Th>
              <Td><TInput type="date" value={v.analysisDate} onChange={e => set({ analysisDate: e.target.value })} className="font-mono !px-1 tracking-tight" /></Td>
              <Th>구분</Th>
              <Td>
                <TSelect value={v.source} onChange={e => set({ source: e.target.value })}>
                  {ANALYSIS_SOURCES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </TSelect>
              </Td>
              <Th title="F-26D… 개발 의뢰 — 비워 두면 '의뢰 없는 참고 스와치'로 남아요">개발 의뢰</Th>
              <Td span={3} sm={3}>
                <div className="flex items-center gap-1 px-1 py-0.5 min-h-[32px]">
                  <SearchableSelect size="small" value={v.devRequestId || ''} options={devOptions} onChange={pickDev} placeholder="의뢰 번호 · 바이어로 찾기 (선택)" />
                  {v.devRequestId && (
                    <button type="button" onClick={() => pickDev('')} className="shrink-0 text-[10px] font-bold text-slate-500 hover:text-red-600 px-1" title="의뢰에서 떼기">떼기</button>
                  )}
                </div>
              </Td>
              <Th>바이어</Th>
              <Td><TInput value={v.buyerName} onChange={e => set({ buyerName: e.target.value })} placeholder={linkedDev?.buyerName || '바이어'} /></Td>
              <Th title="바이어 스와치의 품번 (있으면)">Art No.</Th>
              <Td><TInput value={v.artNo} onChange={e => set({ artNo: e.target.value.toUpperCase() })} placeholder="스와치 품번" className="font-mono uppercase" /></Td>
              <Th>분석자</Th>
              <Td><TInput value={v.analyst} onChange={e => set({ analyst: e.target.value })} /></Td>
              <Th>스와치</Th>
              <Td><TInput value={v.sampleNote} onChange={e => set({ sampleNote: e.target.value })} placeholder="크기 · 받은 곳 · 컬러" /></Td>
            </div>
          </div>

          {/* 원단 */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 원단 <SectionEn>FABRIC</SectionEn></h3>
            <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8">
              <Th title="비우면 원사 표(사종 · 사비률)로 자동">혼용률</Th>
              <Td span={3} sm={3}><TInput value={v.fabric.composition} onChange={e => setFabric('composition', e.target.value)} placeholder={comp.auto ? `자동: ${comp.auto}` : '비우면 원사 표로 자동'} /></Td>
              <Th>중량 g/yd</Th>
              <Td><TInput type="number" step="any" value={v.fabric.weightGyd} onChange={e => setFabric('weightGyd', e.target.value)} placeholder={gydHint ? `= ${fmt(gydHint, 1)}` : 'g/yd'} className="font-mono" /></Td>
              <Th>GSM</Th>
              <Td><TInput type="number" step="any" value={v.fabric.gsm} onChange={e => setFabric('gsm', e.target.value)} placeholder={gsmHint ? `= ${fmt(gsmHint, 1)}` : 'g/㎡'} className="font-mono" /></Td>
              <Th title='원단 전체 폭 (인치) — g/yd ↔ GSM 계산 · 침수 추정에 써요'>폭 "</Th>
              <Td><TInput type="number" step="any" value={v.fabric.widthInch} onChange={e => setFabric('widthInch', e.target.value)} placeholder="인치" className="font-mono" /></Td>
              <Th>Wale/1"</Th>
              <Td><TInput type="number" step="any" value={v.fabric.wale} onChange={e => setFabric('wale', e.target.value)} className="font-mono" /></Td>
              <Th>Course/1"</Th>
              <Td><TInput type="number" step="any" value={v.fabric.course} onChange={e => setFabric('course', e.target.value)} className="font-mono" /></Td>
              <Th>조직</Th>
              <Td><TInput value={v.fabric.structure} onChange={e => setFabric('structure', e.target.value)} placeholder="예: 싱글 저지" /></Td>
              <GroupRow>기계 (짐작) — 스와치를 보고 짐작한 기계 · 설계서 기계는 우리 편직처 '기계 현황에서 고르기'로 정해요</GroupRow>
              <Th>편직처</Th>
              <Td><TInput value={v.fabric.knitFactory} onChange={e => setFabric('knitFactory', e.target.value)} /></Td>
              <Th>기종</Th>
              <Td><TInput value={v.fabric.machineType} onChange={e => setFabric('machineType', e.target.value)} placeholder="싱글 · 더블 …" /></Td>
              <Th>게이지</Th>
              <Td><TInput type="number" step="any" value={v.fabric.gauge} onChange={e => setFabric('gauge', e.target.value)} placeholder="G" className="font-mono" /></Td>
              <Th>인치</Th>
              <Td><TInput type="number" step="any" value={v.fabric.machineInch} onChange={e => setFabric('machineInch', e.target.value)} placeholder='"' className="font-mono" /></Td>
              <Th>침수</Th>
              <Td><TInput type="number" step="any" value={v.fabric.needleCount} onChange={e => setFabric('needleCount', e.target.value)} className="font-mono" /></Td>
              <NoteCell span={6} sm={2}>
                {needles
                  ? <span>예상 침수 ≈ <b className="font-mono text-slate-700">{fmt(needles.needles, 0)}</b> (Wale × 폭) → {needles.gauges.map(g => `${g.inch}" ${fmt(g.gauge, 1)}G`).join(' · ')} <span className="text-slate-400">· 가공 폭이라 대략</span></span>
                  : 'Wale/1"와 폭을 적으면 예상 침수 · 게이지를 보여 줘요'}
              </NoteCell>
            </div>
          </div>

          {/* 시료 재기 · 루프장 */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 시료 재기 · 루프장 <SectionEn>MEASURE</SectionEn></h3>
            <div className="border-t border-l border-slate-200 grid grid-cols-4 md:grid-cols-8">
              <GroupRow><Scale className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />시료 재기 — 시료를 잘라 무게를 재면 GSM · g/yd</GroupRow>
              <Th>가로 cm</Th>
              <Td><TInput type="number" step="any" value={v.sample.lengthCm} onChange={e => setSample('lengthCm', e.target.value)} className="font-mono" /></Td>
              <Th>세로 cm</Th>
              <Td><TInput type="number" step="any" value={v.sample.widthCm} onChange={e => setSample('widthCm', e.target.value)} className="font-mono" /></Td>
              <Th>무게 g</Th>
              <Td><TInput type="number" step="any" value={v.sample.weightG} onChange={e => setSample('weightG', e.target.value)} className="font-mono" /></Td>
              <Td span={2} sm={4}>
                <div className="h-full min-h-[32px] px-2 py-1 flex flex-wrap items-center gap-1.5 text-xs">
                  {sample ? (
                    <>
                      <b className="font-mono text-slate-800">{fmt(sample.gsm, 1)} GSM</b>
                      {sample.gyd && <span className="font-mono text-slate-600">· {fmt(sample.gyd, 1)} g/yd</span>}
                      <button type="button" onClick={() => setV(prev => ({ ...prev, fabric: { ...prev.fabric, gsm: String(Math.round(sample.gsm * 10) / 10), ...(sample.gyd ? { weightGyd: String(Math.round(sample.gyd * 10) / 10) } : {}) } }))}
                        className="ml-auto h-6 px-2 text-[11px] font-bold rounded bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100" title="원단 칸의 GSM · 중량에 넣어요">
                        중량에 넣기
                      </button>
                    </>
                  ) : <span className="text-[10px] text-slate-500">세 칸을 다 적으면 계산돼요 (g/yd는 폭도)</span>}
                </div>
              </Td>
              <GroupRow><Ruler className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />루프장 — {LOOP_STITCHES}코 기준 (한 코스를 풀어낸 실 길이 ÷ 그 폭의 코 수 × {LOOP_STITCHES})</GroupRow>
              <Th title="샘플에서 한 코스를 풀어낸 실 길이">샘플 총 길이 cm</Th>
              <Td><TInput type="number" step="any" value={v.loop.totalLengthCm} onChange={e => setLoop('totalLengthCm', e.target.value)} className="font-mono" /></Td>
              <Th title="실을 풀어낸 샘플의 폭">샘플 폭 cm</Th>
              <Td><TInput type="number" step="any" value={v.loop.sampleWidthCm} onChange={e => setLoop('sampleWidthCm', e.target.value)} placeholder={v.sample.widthCm || ''} className="font-mono" /></Td>
              <Th>루프장 /{LOOP_STITCHES}코</Th>
              <Td span={3} sm={3}>
                <div className="h-full min-h-[32px] px-2 py-1 flex flex-wrap items-center gap-1.5 text-xs">
                  {loop ? (
                    <>
                      <b className="font-mono text-slate-800">{fmt(loop, 2)} cm</b>
                      <span className="text-[10px] text-slate-500">({LOOP_STITCHES}코 기준)</span>
                      <button type="button" onClick={fillLoopToRows} className="ml-auto h-6 px-2 text-[11px] font-bold rounded bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100" title="원사 표에서 루프장이 빈 원사 줄에 넣어요">
                        원사 줄에 넣기
                      </button>
                    </>
                  ) : <span className="text-[10px] text-slate-500">총 길이 · 샘플 폭 · Wale/1"를 적으면 계산돼요</span>}
                </div>
              </Td>
            </div>
          </div>

          {/* 원사 표 */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 원사 <SectionEn>YARN</SectionEn>
              <span className="text-[11px] font-semibold text-slate-500">
                — {t.mode === 'weight' ? '사비률 = 사중량 ÷ 사중량 합계 (자동)' : '사중량을 적으면 사비률이 자동 · 아니면 사비률을 직접'} · 번수는 75D · 2/48Nm · 30수 모두 돼요
              </span>
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[880px] table-fixed text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200">
                    <th className="px-2 py-1.5 text-left w-9">사번</th>
                    <th className="px-2 py-1.5 text-left w-[110px]">사종</th>
                    <th className="px-2 py-1.5 text-left w-[76px]">색상</th>
                    <th className="px-2 py-1.5 text-left w-[188px]">번수</th>
                    <th className="px-2 py-1.5 text-left w-[70px]">연수</th>
                    <th className="px-2 py-1.5 text-right w-[72px]">사중량 g</th>
                    <th className="px-2 py-1.5 text-right w-[68px]">사비률 %</th>
                    <th className="px-2 py-1.5 text-right w-[66px]" title="원단 1야드(폭 전체)에 든 이 원사 무게 = 중량 × 사비률">1yd당 g</th>
                    <th className="px-2 py-1.5 text-right w-[72px]" title={`${LOOP_STITCHES}코 기준 루프장 (cm)`}>루프장</th>
                    <th className="px-2 py-1.5 text-left">비고</th>
                    <th className="px-1 py-1.5 w-[80px]" />
                  </tr>
                </thead>
                <tbody>
                  {rowsShown.map((row, i) => {
                    const calc = t.rows[i];
                    const open = !!measureOpen[row.key];
                    const md = calc?.measured;
                    const unit = calc?.count?.ok ? calc.count.unit : (row.countUnit || 'D');
                    return (
                      <React.Fragment key={row.key}>
                        <tr className="border-b border-slate-100 align-top">
                          <td className="px-2 py-1.5 font-mono font-extrabold text-slate-800">{row.key}</td>
                          <td className="px-1.5 py-1"><TextCell value={row.type} onChange={val => setRow(row.key, { type: val.toUpperCase() })} placeholder="NYLON · PU …" className="uppercase" /></td>
                          <td className="px-1.5 py-1"><TextCell value={row.color} onChange={val => setRow(row.key, { color: val })} /></td>
                          <td className="px-1.5 py-1">
                            <CountInput value={row.count} unit={row.countUnit} onChange={val => setRow(row.key, { count: val })} onUnitChange={u => setRow(row.key, { countUnit: u })} />
                            <CountMeaning parsed={String(row.count || '').trim() ? calc?.count : null} className="mt-0.5" />
                          </td>
                          <td className="px-1.5 py-1"><TextCell value={row.twist} onChange={val => setRow(row.key, { twist: val })} placeholder="S · Z 연수" className="font-mono" /></td>
                          <td className="px-1.5 py-1"><NumCell value={row.weightG} onChange={val => setRow(row.key, { weightG: val })} placeholder="g" /></td>
                          <td className="px-1.5 py-1">
                            {t.mode === 'weight'
                              ? <p className="h-7 flex items-center justify-end font-mono font-bold text-slate-800" title="사중량으로 계산">{calc?.pct != null && calc.active ? `${fmt(calc.pct, 1)}%` : ''}</p>
                              : <NumCell value={row.ratio} onChange={val => setRow(row.key, { ratio: val })} placeholder="%" />}
                          </td>
                          <td className="px-2 py-1.5 font-mono text-right text-slate-700">{calc?.gyd != null ? fmt(calc.gyd, 1) : ''}</td>
                          <td className="px-1.5 py-1"><NumCell value={row.loopCm} onChange={val => setRow(row.key, { loopCm: val })} placeholder="cm" /></td>
                          <td className="px-1.5 py-1"><TextCell value={row.memo} onChange={val => setRow(row.key, { memo: val })} /></td>
                          <td className="px-1 py-1">
                            <div className="flex items-center gap-0.5 justify-end">
                              <button type="button" onClick={() => setMeasureOpen(o => ({ ...o, [row.key]: !o[row.key] }))}
                                className={`h-7 px-1.5 rounded text-[10px] font-bold border ${open || md ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}
                                title="실을 풀어 길이 · 무게를 재서 번수 알아내기">
                                <Scale className="w-3 h-3 inline" /> 재기
                              </button>
                              <button type="button" onClick={() => clearRow(row.key)} className="h-7 w-6 flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50" title="이 줄 비우기">
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr className="bg-amber-50/40 border-b border-slate-100">
                            <td />
                            <td colSpan={10} className="px-1.5 py-1.5">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-600">
                                실 풀어서 번수 재기 — 실 길이
                                <div className="w-20"><NumCell value={row.measureLengthCm} onChange={val => setRow(row.key, { measureLengthCm: val })} placeholder="cm" /></div>
                                cm · 무게
                                <div className="w-20"><NumCell value={row.measureWeightG} onChange={val => setRow(row.key, { measureWeightG: val })} placeholder="g" /></div>
                                g
                                {md && (
                                  <>
                                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                                    <b className="font-mono text-amber-800">{md.triple}</b>
                                    <button type="button" onClick={() => setRow(row.key, { count: countTextOf(md.denier, unit), countUnit: '' })}
                                      className="h-6 px-2 text-[11px] font-bold rounded bg-amber-500 text-white hover:bg-amber-600">
                                      번수에 넣기 ({countTextOf(md.denier, unit)})
                                    </button>
                                  </>
                                )}
                                <span className="basis-full text-[10px] font-normal text-slate-500">
                                  번수(Nm) = 길이(m) ÷ 무게(g). 염색 · 가공 · 수분 · 풀어낼 때 늘어남 때문에 원래 번수와 조금 달라요 — 가까운 시판 번수로 골라 적어 주세요. 스판은 늘어난 채라 실측이 안 맞아요 (투입 번수로).
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold">
                    <td className="px-2 py-1.5 text-slate-600" colSpan={5}>
                      합계
                      {rowsShown.length < YARN_KEYS.length && (
                        <button type="button" onClick={addRow} className="ml-3 h-6 px-2 text-[11px] font-bold rounded border border-dashed border-slate-300 text-slate-600 hover:bg-white">
                          <Plus className="w-3 h-3 inline -mt-0.5" /> 원사 줄
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-right text-slate-800">{t.weightTotal > 0 ? fmt(t.weightTotal, 3) : ''}</td>
                    <td className={`px-2 py-1.5 font-mono text-right ${t.mode === 'ratio' && Math.abs(t.pctTotal - 100) > 0.05 ? 'text-rose-600' : 'text-slate-800'}`}>{t.pctTotal > 0 ? `${fmt(t.pctTotal, 1)}%` : ''}</td>
                    <td className="px-2 py-1.5 font-mono text-right text-slate-800">{t.totalGyd && t.pctTotal > 0 ? fmt(t.totalGyd * t.pctTotal / 100, 1) : ''}</td>
                    <td colSpan={3} className="px-2 py-1.5 text-[11px] font-semibold text-slate-600">
                      {comp.text && <>혼용률 <b className="text-slate-800">{comp.text}</b>{comp.typed && comp.auto && comp.auto !== comp.text ? <span className="text-amber-700"> (원사 표로는 {comp.auto})</span> : ''}</>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {t.warnings.length > 0 && (
              <ul className="mt-1.5 text-[11px] font-bold text-amber-700 space-y-0.5">{t.warnings.map(w => <li key={w}>· {w}</li>)}</ul>
            )}
            {sample && t.weightTotal > 0 && (
              <p className="mt-1 text-[10px] text-slate-500">
                참고: 풀어낸 사중량 합계 {fmt(t.weightTotal, 3)}g · 잰 시료 무게 {v.sample.weightG}g
                {Number(v.sample.weightG) > 0 && ` (${fmt(t.weightTotal / Number(v.sample.weightG) * 100, 0)}%)`} — 같은 시료를 풀었으면 거의 같아야 해요
              </p>
            )}
          </div>

          {/* 특기사항 */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 특기사항 <SectionEn>NOTE</SectionEn></h3>
            <div className="border border-slate-200 rounded-lg">
              <TTextarea rows={3} value={v.notes} onChange={e => set({ notes: e.target.value })} placeholder="조직 특징 · 가공(기모 · 워싱 등) · 바이어 요청 · 확인할 것" />
            </div>
          </div>

          {/* 번수 바꿔보기 */}
          <div className="bg-white border border-sky-200 rounded-xl p-3 md:p-4 shadow-sm">
            <h3 className={SECTION_TITLE}><SectionBar /> 번수 바꿔보기 <SectionEn>DESIGN PLAN</SectionEn>
              <span className="text-[11px] font-semibold text-slate-500">— 내가 쓸 번수를 넣으면 무게 · 혼용률이 바로 바뀌어요 (설계안은 분석표와 같이 저장)</span>
            </h3>
            <AnalysisPlanPanel analysis={v} plans={v.plans} onChange={plans => set({ plans })} yarnLibrary={yarnLibrary} />
          </div>
        </div>
      </div>

      {printJob?.kind === 'analysis' && (
        <AnalysisPrintSheet analysis={printJob.data.analysis} withPlans={printJob.data.withPlans} devRequests={devRequests} yarnLibrary={yarnLibrary} />
      )}
      <UnsavedChangesDialog {...dialogProps} message="분석표에 저장하지 않은 내용이 있어요." />
    </ModalBackdrop>
  );
};
