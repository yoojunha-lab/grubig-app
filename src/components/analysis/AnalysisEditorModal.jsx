import React, { useMemo, useState } from 'react';
import { X, Save, Printer, ChevronDown, Microscope, Trash2, Plus, Loader2, Check, Calculator } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { FoldHead } from '../common/FoldHead';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { useFoldPref } from '../../hooks/useFoldPref';
import { useSheetPrint, printSafeName } from '../../hooks/useSheetPrint';
import { Th, Td, GroupRow, NoteCell, TInput, TTextarea, TSelect, SectionBar, SectionEn, AutoLegend } from '../design-sheet/SheetCells';
import { SECTION_TITLE, HEAD_BTN, HEAD_BTN_PLAIN, HEAD_BTN_DANGER } from '../design-sheet/sheetCellStyle';
import {
  makeBlankAnalysis, normalizeAnalysis, makeBlankYarnRow, yarnTable, analysisComposition, analysisGlance, analysisWorkLines,
  courseCheckSummary, needleEstimate, printablePlans, yarnRowFilled, ANALYSIS_SOURCES, YARN_KEYS, LOOP_STITCHES, fmt, fabricWeightAutoOf,
} from '../../utils/swatchAnalysisModel';
import { autoGapText, AUTO_GAP_TEXT, AUTO_CALC_BG, AUTO_LABEL } from '../common/autoCellStyle';
import { formatCount, unitAutoLabel } from '../../utils/yarnCount';
import { AnalysisPlanPanel } from './AnalysisPlanPanel';
import { AnalysisPrintSheet } from './AnalysisPrintSheet';
import { AnalysisPrintMenu, AnalysisDevChip, CountInput, CountMeaning, NumCell, TextCell } from './AnalysisParts';

// ============================================================
// 분석표 작성 창 — 바이어 · 참고 스와치를 풀어 본 결과 (대표님 분석표.xls → GRP, 2026-12-20)
//  분석하는 차례대로 ① 스와치 정보(+ 특기사항) ② 원단 보고 적기 ③ 시료 무게 → 중량 ④ 실 풀기 기준(폭 · 코 수)
//  ⑤ 원사 — 보고 적기 · 무게 → 비율 · 실 풀어 재기 → 실측 번수 · 루프장(원사마다) + 계산 풀이 ⑥ 번수 바꿔보기
//  2차 (대표님 2026-12-20 '실 길이 무게 계산이 이상해 · 직관적으로 · 한 줄에 네모 두 개'): 넓은 화면은 한 줄에 네모 두 개 ·
//   머리에 '한눈에' 줄 · 계산한 값은 하늘색 · 숫자 넣은 식(계산 풀이) · 빈 원사 줄은 숨김
//  저장 = useSwatchAnalysis.saveAnalysis (새로 저장하면 분석 번호 · '의뢰 접수' 의뢰 → '분석 중')
//  닫을 때 '저장할까요?' (팝업 창 규약 — useGuardedModal) · 인쇄 'GRUBIG 분석표' (useSheetPrint)
//  initial: 열 분석표 (id 있으면 고치기) / 없으면 새 분석표 (dev: 붙일 개발 의뢰)
// ============================================================

const DEV_STATUS_LABEL = { pending: '의뢰 접수', analyzing: '분석 중', hold: '대기 중', confirmed: '개발 확정', articled: '아이템화 완료', rejected: 'Drop' };
const signed = (n, d = 1) => `${n > 0 ? '+' : ''}${fmt(n, d)}`;

// 네모 칸 하나 (칸 묶음) — 제목 · 영어 · 안내 한 줄
const Card = ({ title, en, note, children, tone = 'slate' }) => (
  <section className={`bg-white border ${tone === 'sky' ? 'border-sky-200' : 'border-slate-200'} rounded-xl p-3 md:p-4 shadow-sm min-w-0 flex flex-col`}>
    <h3 className={SECTION_TITLE}>
      <SectionBar /> {title} <SectionEn>{en}</SectionEn>
      {note && <span className="text-[11px] font-semibold text-slate-500">— {note}</span>}
    </h3>
    {children}
  </section>
);

// 계산한 값 칸 (하늘색 — 적는 칸과 구분 · 자동 계산 칸 규칙 common/autoCellStyle)
const CalcCell = ({ children, span = 1, sm }) => (
  <Td span={span} sm={sm} className={AUTO_CALC_BG}>
    <div className="h-full min-h-[32px] px-2 py-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">{children}</div>
  </Td>
);

export const AnalysisEditorModal = ({ initial = null, dev = null, bag, onClose, onSaved }) => {
  const { devRequests = [], yarnLibrary = [], saveAnalysis, deleteAnalysis, analystName } = bag || {};
  const [blank] = useState(() => (initial?.id ? normalizeAnalysis(initial) : makeBlankAnalysis({ analyst: analystName?.() || '', dev })));
  const [v, setV] = useState(blank);
  const isNew = !v?.id;
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const work = useFoldPref('grubig.analysis.work.open', false);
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
  const glance = useMemo(() => analysisGlance(v, t, comp), [v, t, comp]);
  const lines = useMemo(() => analysisWorkLines(v, t), [v, t]);
  const checks = courseCheckSummary(t);
  const sample = t.sample;
  const basis = t.basis;
  const needles = needleEstimate(v.fabric.wale, v.fabric.widthInch);
  const linkedDev = v.devRequestId ? devRequests.find(d => String(d.id) === String(v.devRequestId)) : null;

  // 자동 계산 칸 (2026-12-20 대표님 '입력한 값으로 자동 계산할 수 있는 칸은 파랑' — common/autoCellStyle)
  //  칸이 비면 하늘색 + 계산한 값('= 240') · 직접 적으면 흰 칸 · 적은 값이 계산과 3% 넘게 다르면 오른쪽 아래 '자동 240'
  //  중량: '이 칸을 비우면 얼마' (swatchAnalysisModel.fabricWeightAutoOf — g/yd ↔ GSM은 서로 · 둘 다 비면 ③ 시료)
  const wAuto = fabricWeightAutoOf(v);
  const gydAuto = wAuto.gyd;
  const gsmAuto = wAuto.gsm;
  const gydPh = gydAuto ? `= ${fmt(gydAuto, 1)}${wAuto.gydFrom === 'sample' ? ' (시료)' : ''}` : 'g/yd';
  const gsmPh = gsmAuto ? `= ${fmt(gsmAuto, 1)}${wAuto.gsmFrom === 'sample' ? ' (시료)' : ''}` : 'g/㎡';
  const sampleWidth = Number(v.sample.lengthCm) > 0 ? Number(v.sample.lengthCm) : null;
  // 시료 값과 원단 칸 비교 (원단 칸을 적었을 때)
  const sampleGap = sample && t.weightFrom === 'fabric' && t.gsm ? (sample.gsm / t.gsm - 1) * 100 : null;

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
  const sampleToFabric = () => {
    if (!sample) return;
    setV(prev => ({ ...prev, fabric: { ...prev.fabric, gsm: String(Math.round(sample.gsm * 10) / 10), ...(sample.gyd ? { weightGyd: String(Math.round(sample.gyd * 10) / 10) } : {}) } }));
  };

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

  const doPrint = ({ withPlans }) => {
    startPrint('analysis', { analysis: v, withPlans }, printSafeName(`GRUBIG 분석표 ${v.analysisNo || ''} ${v.devOrderNo || v.artNo || ''}`));
  };

  const doDelete = async () => {
    if (!v.id || !deleteAnalysis) return;
    if (!window.confirm(`분석표 ${v.analysisNo}을(를) 지울까요?\n지우면 되돌릴 수 없어요 (설계안도 같이 없어져요).`)) return;
    if (await deleteAnalysis(v.id)) onClose();
  };

  // 원사 줄 — 적은 줄 + 빈 줄 하나 (최소 2줄). 빈 줄에 적으면 다음 줄이 나와요 (예전엔 늘 5줄 — 2026-12-20 2차 칸 줄이기)
  const lastFilled = v.yarns.reduce((m, r, i) => (yarnRowFilled(r) ? i : m), -1);
  const shownCount = Math.min(v.yarns.length, Math.max(2, lastFilled + 2));
  const rowsShown = v.yarns.slice(0, shownCount);
  const canAddRow = shownCount === v.yarns.length && v.yarns.length < YARN_KEYS.length;

  return (
    <ModalBackdrop className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-2 md:p-6" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-[1200px] shadow-2xl my-auto" onClick={e => e.stopPropagation()}>
        {/* 머리판 + 한눈에 줄 */}
        <div className="sticky top-0 z-20 bg-white rounded-t-2xl border-b border-slate-200 px-4 md:px-5 py-3 flex flex-wrap items-center gap-2">
          <Microscope className="w-5 h-5 text-sky-600" />
          <h2 className="text-lg font-black text-slate-800">분석표</h2>
          <span className="font-mono text-sm font-bold text-slate-600">{v.analysisNo || '새로 쓰기'}</span>
          <AnalysisDevChip analysis={v} devRequests={devRequests} />
          <div className="ml-auto flex items-center gap-1.5 whitespace-nowrap">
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
          {/* 한눈에 (결과 한 줄) + 오른쪽 안내 '파랑 이름 칸 = 비워 두면 자동으로 계산돼요' (2026-12-20 대표님 '뭐가 자동으로 나올 수 있는지 알 수 있게') */}
          <div className="basis-full flex flex-wrap items-center gap-1 text-[11px]">
            {glance.length > 0 && (
              <span className="flex flex-wrap items-center gap-1" title="이 분석표 결과 한 줄 (계산한 값 포함)">
                <span className="font-bold text-slate-500 mr-0.5">한눈에</span>
                {glance.map(g => <span key={g} className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-100 font-semibold text-sky-800">{g}</span>)}
              </span>
            )}
            <AutoLegend className="ml-auto" />
          </div>
        </div>

        <div className="p-3 md:p-5 space-y-3">
          {/* ① 스와치 정보 · 특기사항 | ② 원단 */}
          <div className="grid lg:grid-cols-2 gap-3">
            <Card title="① 스와치 정보" en="SWATCH" note={isNew ? '분석 번호는 저장할 때 붙어요' : ''}>
              <div className="flex-1 border-t border-l border-slate-200 grid grid-cols-4" style={{ gridTemplateRows: 'repeat(5, auto) 1fr' }}>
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
                      <button type="button" onClick={() => pickDev('')} className="shrink-0 text-[11px] font-bold text-slate-500 hover:text-red-600 px-1" title="의뢰에서 떼기">떼기</button>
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
                <GroupRow span={4}>특기사항 — 조직 특징 · 가공(기모 · 워싱 등) · 바이어 요청 · 확인할 것</GroupRow>
                <Td span={4} sm={4}>
                  <TTextarea rows={3} value={v.notes} onChange={e => set({ notes: e.target.value })} placeholder="예: 앞뒤 같은 조직 · 텐셀 쪽 광택 · 바이어 요청 중량 조금 가볍게" />
                </Td>
              </div>
            </Card>

            <Card title="② 원단 — 보고 적기" en="FABRIC">
              <div className="border-t border-l border-slate-200 grid grid-cols-4">
                <Th auto title="비우면 원사 표(사종 · 사비률)로 자동">혼용률</Th>
                <Td span={3} sm={3}><TInput value={v.fabric.composition} onChange={e => setFabric('composition', e.target.value)} placeholder={comp.auto ? `= ${comp.auto}` : '비우면 원사 표로 자동'}
                  auto={!!comp.auto} autoGap={autoGapText(v.fabric.composition, comp.auto)} /></Td>
                <Th auto title="비우면 GSM × 폭 → 그것도 비면 ③ 시료 무게로">중량 g/yd</Th>
                <Td><TInput type="number" step="any" value={v.fabric.weightGyd} onChange={e => setFabric('weightGyd', e.target.value)} placeholder={gydPh} className="font-mono"
                  auto={!!gydAuto} autoGap={gydAuto ? autoGapText(v.fabric.weightGyd, gydAuto, fmt(gydAuto, 1)) : ''} /></Td>
                <Th auto title="비우면 g/yd ÷ 폭 → 그것도 비면 ③ 시료 무게로">GSM</Th>
                <Td><TInput type="number" step="any" value={v.fabric.gsm} onChange={e => setFabric('gsm', e.target.value)} placeholder={gsmPh} className="font-mono"
                  auto={!!gsmAuto} autoGap={gsmAuto ? autoGapText(v.fabric.gsm, gsmAuto, fmt(gsmAuto, 1)) : ''} /></Td>
                <Th title='원단 전체 폭 (인치) — g/yd ↔ GSM 계산 · 침수 추정에 써요'>폭 "</Th>
                <Td><TInput type="number" step="any" value={v.fabric.widthInch} onChange={e => setFabric('widthInch', e.target.value)} placeholder="인치" className="font-mono" /></Td>
                <Th>조직</Th>
                <Td><TInput value={v.fabric.structure} onChange={e => setFabric('structure', e.target.value)} placeholder="예: 싱글 저지" /></Td>
                <Th title='1인치 안 웨일(세로 줄) 수 — 코 수 · 루프장 · 침수 계산에 써요'>웨일 /1"</Th>
                <Td><TInput type="number" step="any" value={v.fabric.wale} onChange={e => setFabric('wale', e.target.value)} className="font-mono" /></Td>
                <Th title='1인치 안 코스(가로 줄) 수 — 검산에 써요'>코스 /1"</Th>
                <Td><TInput type="number" step="any" value={v.fabric.course} onChange={e => setFabric('course', e.target.value)} className="font-mono" /></Td>
                {/* 기계 (짐작) — 예상 침수는 머리 줄에 (칸 한 줄 줄임 — 2026-12-20 2차) */}
                <GroupRow span={4}>
                  기계 (짐작)
                  {needles
                    ? <span className="font-semibold text-slate-500"> — 예상 침수 ≈ <b className="font-mono text-slate-700">{fmt(needles.needles, 0)}</b> (웨일 × 폭) → {needles.gauges.map(g => `${g.inch}" ${fmt(g.gauge, 1)}G`).join(' · ')}</span>
                    : <span className="font-semibold text-slate-500"> — 웨일과 폭을 적으면 예상 침수 · 게이지</span>}
                </GroupRow>
                <Th>편직처</Th>
                <Td><TInput value={v.fabric.knitFactory} onChange={e => setFabric('knitFactory', e.target.value)} /></Td>
                <Th title="스와치를 보고 짐작한 기계 — 설계서 기계는 우리 편직처 '기계 현황에서 고르기'로 정해요">기종</Th>
                <Td><TInput value={v.fabric.machineType} onChange={e => setFabric('machineType', e.target.value)} placeholder="싱글 · 더블 …" /></Td>
                <Th>게이지 · 인치</Th>
                <Td>
                  <div className="flex items-center h-full">
                    <TInput type="number" step="any" value={v.fabric.gauge} onChange={e => setFabric('gauge', e.target.value)} placeholder="G" className="font-mono !px-1.5" />
                    <span className="text-[11px] font-bold text-slate-400">G</span>
                    <TInput type="number" step="any" value={v.fabric.machineInch} onChange={e => setFabric('machineInch', e.target.value)} placeholder='"' className="font-mono !px-1.5" />
                    <span className="pr-1.5 text-[11px] font-bold text-slate-400">"</span>
                  </div>
                </Td>
                <Th auto title="비우면 웨일 × 폭으로 짐작한 침수 (≈)">침수</Th>
                <Td><TInput type="number" step="any" value={v.fabric.needleCount} onChange={e => setFabric('needleCount', e.target.value)} placeholder={needles ? `≈ ${fmt(needles.needles, 0)}` : ''} className="font-mono"
                  auto={!!needles} autoGap={needles ? autoGapText(v.fabric.needleCount, needles.needles, fmt(needles.needles, 0)) : ''} /></Td>
              </div>
            </Card>
          </div>

          {/* ③ 시료 무게 | ④ 실 풀기 기준 */}
          <div className="grid lg:grid-cols-2 gap-3">
            <Card title="③ 시료 무게 → 중량" en="SAMPLE">
              <div className="border-t border-l border-slate-200 grid grid-cols-4">
                <Th title="폭 방향 — 실이 가는 방향 (④ 실 풀기 폭으로도 써요)">가로 cm</Th>
                <Td><TInput type="number" step="any" value={v.sample.lengthCm} onChange={e => setSample('lengthCm', e.target.value)} placeholder="폭 방향" className="font-mono" /></Td>
                <Th title="길이 방향 (검산 — 시료 코스 수에 써요)">세로 cm</Th>
                <Td><TInput type="number" step="any" value={v.sample.widthCm} onChange={e => setSample('widthCm', e.target.value)} placeholder="길이 방향" className="font-mono" /></Td>
                <Th>무게 g</Th>
                <Td><TInput type="number" step="any" value={v.sample.weightG} onChange={e => setSample('weightG', e.target.value)} className="font-mono" /></Td>
                <Th auto title="③ 시료 가로 · 세로 · 무게로 계산 — 원단 중량 칸이 비면 이 값을 써요">→ 중량</Th>
                <CalcCell>
                  {sample
                    ? <><b className="font-mono text-sky-800">{fmt(sample.gsm, 1)} GSM</b>{sample.gyd && <span className="font-mono text-sky-700">{fmt(sample.gyd, 1)} g/yd</span>}</>
                    : <span className="text-[11px] text-slate-500">세 칸을 적으면</span>}
                </CalcCell>
                <NoteCell span={4} sm={4}>
                  {!sample ? '가로 × 세로로 자른 시료 무게 → GSM · g/yd (g/yd는 폭도). 가로는 폭 방향(실이 가는 방향)이에요'
                    : t.weightFrom === 'sample' ? <span>원단 중량 칸이 비어서 <b className="text-sky-700">이 값으로 계산해요</b> (1yd당 g · 번수 바꿔보기)</span>
                      : sampleGap != null && Math.abs(sampleGap) >= 1 ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          원단 칸 {fmt(t.gsm, 1)} GSM과 <b className="text-amber-700">{signed(sampleGap, 0)}%</b> 달라요 (계산은 원단 칸 값)
                          <button type="button" onClick={sampleToFabric} className="h-6 px-2 text-[11px] font-bold rounded bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100">원단 칸을 이 값으로</button>
                        </span>
                      ) : <span className="text-emerald-700 font-bold"><Check className="inline w-3 h-3 -mt-0.5" /> 원단 칸 중량과 같아요</span>}
                </NoteCell>
              </div>
            </Card>

            <Card title="④ 실 풀기 기준 — 루프장" en="LOOP" note={`${LOOP_STITCHES}코 기준`}>
              <div className="border-t border-l border-slate-200 grid grid-cols-4">
                <Th auto title="실을 풀어낸 원단 폭 — 비우면 ③ 시료 가로 (하늘색 칸)">풀어낸 폭 cm</Th>
                <Td><TInput type="number" step="any" value={v.loop.sampleWidthCm} onChange={e => setLoop('sampleWidthCm', e.target.value)} placeholder={sampleWidth ? `= ${fmt(sampleWidth, 1)}` : 'cm'} className="font-mono"
                  auto={!!sampleWidth} autoGap={sampleWidth ? autoGapText(v.loop.sampleWidthCm, sampleWidth, fmt(sampleWidth, 1)) : ''} /></Td>
                <Th auto title="한 코스 한 가닥에 든 코 수 — 비우면 웨일/1&quot; ÷ 2.54 × 폭. 리브처럼 양면에서 다 짜는 조직은 겉 웨일의 2배라 직접 적어 주세요">그 폭 코 수</Th>
                <Td><TInput type="number" step="any" value={v.loop.stitches} onChange={e => setLoop('stitches', e.target.value)} placeholder={basis.autoStitches ? `= ${fmt(basis.autoStitches, 1)}` : '코'} className="font-mono"
                  auto={!!basis.autoStitches} autoGap={basis.autoStitches ? autoGapText(v.loop.stitches, basis.autoStitches, fmt(basis.autoStitches, 1)) : ''} /></Td>
                <Th auto title="풀어낸 폭 · 코 수로 정한 루프장 기준 (51코)">→ 기준</Th>
                <CalcCell span={3} sm={3}>
                  {basis.stitches
                    ? <span className="font-mono text-sky-800">폭 <b>{fmt(basis.width, 1)}cm</b> 안 <b>{fmt(basis.stitches, 1)}코</b>{basis.stitchesFrom === 'typed' ? ' (직접)' : ''}</span>
                    : <span className="text-[11px] text-slate-500">웨일/1"와 폭(또는 시료 가로)을 적으면</span>}
                </CalcCell>
                <NoteCell span={4} sm={4}>
                  <span>
                    <b className="text-slate-700">루프장 = 한 가닥 길이 ÷ 코 수 × {LOOP_STITCHES}</b> — 원사마다 ⑤ '실 풀어 재기'에서 나와요.
                    한 가닥 = 한 코스를 풀어 펴서 잰 길이 · 리브처럼 양면에서 다 짜는 조직은 코 수를 직접 · 스판은 루프장 대신 드래프트 추정
                  </span>
                </NoteCell>
              </div>
            </Card>
          </div>

          {/* ⑤ 원사 */}
          <Card title="⑤ 원사 — 풀어 본 실" en="YARN"
            note={`${t.mode === 'weight' ? '사비률 = 사중량 ÷ 사중량 합계 (자동)' : '사중량을 적으면 사비률이 자동 · 아니면 사비률을 직접'} · 번수는 75D · 2/48Nm · 30수 모두 돼요`}>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[1090px] table-fixed text-xs border-collapse">
                <colgroup>
                  <col className="w-9" /><col className="w-[96px]" /><col className="w-[64px]" /><col className="w-[160px]" /><col className="w-[64px]" />
                  <col className="w-[64px]" /><col className="w-[60px]" /><col className="w-[56px]" />
                  <col className="w-[46px]" /><col className="w-[64px]" /><col className="w-[72px]" /><col className="w-[132px]" /><col className="w-[84px]" />
                  <col /><col className="w-7" />
                </colgroup>
                <thead>
                  <tr className="text-[11px] font-extrabold border-b border-slate-200">
                    <th rowSpan={2} className="px-1 py-1 text-center bg-slate-100/70 text-slate-500 align-bottom whitespace-nowrap">사번</th>
                    <th colSpan={4} className="px-2 py-1 text-left bg-slate-100 text-slate-600 border-l border-slate-200">보고 적기</th>
                    <th colSpan={3} className="px-2 py-1 text-left bg-slate-100 text-slate-600 border-l border-slate-200" title="시료에서 원사마다 골라 모은 무게 → 사비률 · 원단 1야드에 든 무게">무게 → 비율</th>
                    <th colSpan={5} className="px-2 py-1 text-left bg-amber-50 text-amber-800 border-l border-amber-200">
                      실 풀어 재기 → 번수 · 루프장 <span className="font-semibold text-amber-700">— 한 코스를 풀어 편 실 · 무게는 가닥 전부</span>
                    </th>
                    <th rowSpan={2} colSpan={2} className="px-2 py-1 text-left bg-slate-100/70 text-slate-500 border-l border-slate-200 align-bottom">비고</th>
                  </tr>
                  <tr className="bg-slate-100/70 text-[11px] font-extrabold text-slate-500 border-b border-slate-200">
                    <th className="px-2 py-1.5 text-left border-l border-slate-200">사종</th>
                    <th className="px-2 py-1.5 text-left">색상</th>
                    <th className="px-2 py-1.5 text-left">번수</th>
                    <th className="px-2 py-1.5 text-left">연수</th>
                    <th className="px-2 py-1.5 text-right border-l border-slate-200" title="시료에서 이 원사만 모은 무게">사중량 g</th>
                    <th className={`px-2 py-1.5 text-right ${t.mode === 'ratio' ? '' : AUTO_LABEL}`} title={t.mode === 'ratio' ? '사비률을 직접 적었어요 — 사중량을 적으면 자동' : '사중량 ÷ 사중량 합계 (자동)'}>사비률 %</th>
                    <th className={`px-2 py-1.5 text-right ${AUTO_LABEL}`} title="원단 1야드(폭 전체)에 든 이 원사 무게 = 중량 × 사비률 (자동)">1yd당 g</th>
                    <th className="px-2 py-1.5 text-right bg-amber-50/60 border-l border-amber-200" title="같이 잰 가닥 수 (비우면 1)">가닥</th>
                    <th className="px-2 py-1.5 text-right bg-amber-50/60" title="한 코스를 풀어 편 실 한 가닥 길이 (여러 가닥이면 평균)">한 가닥 cm</th>
                    <th className="px-2 py-1.5 text-right bg-amber-50/60" title="잰 가닥 전부 무게">무게 g</th>
                    <th className={`px-2 py-1.5 text-left ${AUTO_LABEL}`} title="가닥 수 × 한 가닥 길이 ÷ 무게 → 가까운 시판 번수 (자동)">실측 번수</th>
                    <th className={`px-2 py-1.5 text-right ${AUTO_LABEL}`} title={`${LOOP_STITCHES}코 기준 (cm) — 비우면 한 가닥 길이로 자동 · 적으면 적은 값`}>루프장</th>
                  </tr>
                </thead>
                <tbody>
                  {rowsShown.map((row, i) => {
                    const calc = t.rows[i];
                    const m = calc?.measured;
                    const typedLoop = String(row.loopCm || '').trim();
                    return (
                      <tr key={row.key} className="border-b border-slate-100 align-top">
                        <td className="px-2 py-1.5 font-mono font-extrabold text-slate-800">{row.key}</td>
                        <td className="px-1 py-1 border-l border-slate-100"><TextCell value={row.type} onChange={val => setRow(row.key, { type: val.toUpperCase() })} placeholder="NYLON · PU …" className="uppercase" /></td>
                        <td className="px-1 py-1"><TextCell value={row.color} onChange={val => setRow(row.key, { color: val })} /></td>
                        <td className="px-1 py-1">
                          <CountInput value={row.count} unit={row.countUnit} onChange={val => setRow(row.key, { count: val })} onUnitChange={u => setRow(row.key, { countUnit: u })}
                            autoLabel={unitAutoLabel(row.count)} />
                          <CountMeaning parsed={String(row.count || '').trim() ? calc?.count : null} className="mt-0.5" />
                        </td>
                        <td className="px-1 py-1"><TextCell value={row.twist} onChange={val => setRow(row.key, { twist: val })} placeholder="S · Z" className="font-mono" /></td>
                        <td className="px-1 py-1 border-l border-slate-100"><NumCell value={row.weightG} onChange={val => setRow(row.key, { weightG: val })} placeholder="g" /></td>
                        <td className="px-1 py-1">
                          {t.mode === 'weight'
                            ? <p className={`h-7 px-1 flex items-center justify-end font-mono font-bold text-sky-800 rounded ${calc?.pct != null && calc.active ? 'bg-sky-50/70' : ''}`} title="사중량으로 계산">{calc?.pct != null && calc.active ? `${fmt(calc.pct, 1)}%` : ''}</p>
                            : <NumCell value={row.ratio} onChange={val => setRow(row.key, { ratio: val })} placeholder="%" />}
                        </td>
                        <td className="px-1 py-1"><p className={`h-7 px-1 flex items-center justify-end font-mono text-sky-800 rounded ${calc?.gyd != null ? 'bg-sky-50/70' : ''}`}>{calc?.gyd != null ? fmt(calc.gyd, 1) : ''}</p></td>
                        <td className="px-1 py-1 bg-amber-50/30 border-l border-amber-100"><NumCell value={row.measureStrands} onChange={val => setRow(row.key, { measureStrands: val })} placeholder="1" step="1" /></td>
                        <td className="px-1 py-1 bg-amber-50/30"><NumCell value={row.measureLengthCm} onChange={val => setRow(row.key, { measureLengthCm: val })} placeholder="cm" /></td>
                        <td className="px-1 py-1 bg-amber-50/30"><NumCell value={row.measureWeightG} onChange={val => setRow(row.key, { measureWeightG: val })} placeholder="g" /></td>
                        <td className="px-1.5 py-1 bg-amber-50/30">
                          {m ? (
                            <div className="leading-tight" title={`${m.triple} — 가닥 ${m.strands} × ${fmt(m.lengthCm, 2)}cm ÷ ${row.measureWeightG}g`}>
                              <p className="font-mono font-bold text-sky-800">{m.text}{m.unit !== 'D' && <span className="font-semibold text-[10px] text-slate-500"> · {formatCount(m.denier, 'D')}</span>}</p>
                              {calc.spandex
                                ? <p className="text-[10px] font-bold text-amber-700">스판 — 참고만 (투입 번수로)</p>
                                : m.sameAsTyped
                                  ? <p className="text-[10px] font-bold text-emerald-700"><Check className="inline w-3 h-3 -mt-0.5" /> 적은 번수와 같음</p>
                                  : (
                                    <button type="button" onClick={() => setRow(row.key, { count: m.insertText, countUnit: '' })}
                                      className="mt-0.5 h-6 px-1.5 text-[11px] font-bold rounded bg-amber-500 text-white hover:bg-amber-600"
                                      title={m.standard ? `가까운 시판 번수 (잰 값 ${signed(m.standard.diffPct)}%) — 번수 칸에 넣어요` : '가까운 시판 번수가 없어 잰 값 그대로 넣어요'}>
                                      {m.insertText} 넣기
                                    </button>
                                  )}
                              {m.diffPct != null && !m.sameAsTyped && !calc.spandex && <p className="text-[10px] text-slate-500">적은 번수와 {signed(m.diffPct, 0)}%</p>}
                            </div>
                          ) : <p className="h-7 flex items-center text-[10px] text-slate-400">세 칸을 적으면</p>}
                        </td>
                        <td className="px-1 py-1 bg-amber-50/30">
                          <NumCell value={row.loopCm} onChange={val => setRow(row.key, { loopCm: val })}
                            placeholder={calc?.loopAuto ? `= ${fmt(calc.loopAuto, 2)}` : 'cm'} auto={!!calc?.loopAuto}
                            title={calc?.loopAuto ? `한 가닥 길이로 계산한 값 — 비워 두면 이 값을 써요` : '루프장 (cm) — 한 가닥 길이를 적으면 자동'} />
                          {calc?.draftEst && <p className="mt-0.5 text-[10px] font-bold text-sky-700" title={`${calc.draftBase}(같이 짠 실) 한 가닥 ÷ 스판 한 가닥 — 번수 바꿔보기 드래프트 '분석' 칸에 써요`}>드래프트 ≈ {fmt(calc.draftEst, 2)}</p>}
                          {calc?.loopAuto && typedLoop && Math.abs(calc.loopAuto / Number(typedLoop) - 1) > 0.01 && <p className={`mt-0.5 ${AUTO_GAP_TEXT}`} title="한 가닥 길이로 계산한 값 — 칸을 비우면 이 값을 써요">실측 {fmt(calc.loopAuto, 2)}</p>}
                        </td>
                        <td className="px-1 py-1 border-l border-slate-100"><TextCell value={row.memo} onChange={val => setRow(row.key, { memo: val })} /></td>
                        <td className="px-0.5 py-1">
                          <button type="button" onClick={() => clearRow(row.key)} className="h-7 w-6 flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50" title="이 줄 비우기">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold">
                    <td className="px-2 py-1.5 text-slate-600" colSpan={5}>
                      합계
                      {canAddRow && (
                        <button type="button" onClick={addRow} className="ml-3 h-6 px-2 text-[11px] font-bold rounded border border-dashed border-slate-300 text-slate-600 hover:bg-white">
                          <Plus className="w-3 h-3 inline -mt-0.5" /> 원사 줄
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-right text-slate-800">{t.weightTotal > 0 ? fmt(t.weightTotal, 3) : ''}</td>
                    <td className={`px-2 py-1.5 font-mono text-right ${t.mode === 'ratio' && Math.abs(t.pctTotal - 100) > 0.05 ? 'text-rose-600' : 'text-slate-800'}`}>{t.pctTotal > 0 ? `${fmt(t.pctTotal, 1)}%` : ''}</td>
                    <td className="px-2 py-1.5 font-mono text-right text-slate-800">{t.totalGyd && t.pctTotal > 0 ? fmt(t.totalGyd * t.pctTotal / 100, 1) : ''}</td>
                    <td colSpan={7} className="px-2 py-1.5 text-[11px] font-semibold text-slate-600">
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
              <p className="mt-1 text-[11px] text-slate-500">
                참고: 사중량 합계 {fmt(t.weightTotal, 3)}g · 잰 시료 무게 {v.sample.weightG}g
                {Number(v.sample.weightG) > 0 && ` (${fmt(t.weightTotal / Number(v.sample.weightG) * 100, 0)}%)`} — 같은 시료를 풀었으면 거의 같아야 해요
              </p>
            )}

            {/* 계산 풀이 — 넣은 숫자로 식 그대로 (접는 칸 — 이 컴퓨터에 기억) */}
            <div className="mt-2 border border-slate-200 rounded-lg px-3 py-2 bg-slate-50/60">
              <FoldHead open={work.open} onToggle={work.toggle}
                title={<span className="inline-flex items-center gap-1"><Calculator className="w-3.5 h-3.5 text-slate-500" /> 계산 풀이</span>}
                titleCls="text-xs font-extrabold text-slate-700"
                summary={<span className="text-[11px] text-slate-500">넣은 숫자로 식 {lines.length}줄{checks.total ? <> · 검산 <b className={checks.ok === checks.total ? 'text-emerald-700' : 'text-amber-700'}>{checks.ok}/{checks.total} 맞음</b></> : ''}</span>}
                right={<span className="text-[11px] text-slate-500">계산이 맞는지 숫자로 확인해요</span>} />
              {work.open && (lines.length ? (
                <ul className="mt-1.5 md:columns-2 gap-6 text-[11px]">
                  {lines.map(l => (
                    <li key={l.key} className="flex gap-2 py-0.5 break-inside-avoid">
                      <span className="w-24 shrink-0 font-bold text-slate-600">{l.label}</span>
                      <span className="min-w-0 font-mono text-slate-700 break-words">
                        {l.text}
                        {l.warn && <b className="block font-sans text-amber-700">⚠ {l.warn}</b>}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-[11px] text-slate-500">칸을 적으면 여기에 식이 숫자와 같이 보여요</p>)}
            </div>
          </Card>

          {/* ⑥ 번수 바꿔보기 */}
          <Card title="⑥ 번수 바꿔보기" en="DESIGN PLAN" tone="sky" note="내가 쓸 번수를 넣으면 무게 · 혼용률이 바로 바뀌어요 (설계안은 분석표와 같이 저장)">
            <AnalysisPlanPanel analysis={v} plans={v.plans} onChange={plans => set({ plans })} yarnLibrary={yarnLibrary} />
          </Card>
        </div>
      </div>

      {printJob?.kind === 'analysis' && (
        <AnalysisPrintSheet analysis={printJob.data.analysis} withPlans={printJob.data.withPlans} devRequests={devRequests} yarnLibrary={yarnLibrary} />
      )}
      <UnsavedChangesDialog {...dialogProps} message="분석표에 저장하지 않은 내용이 있어요." />
    </ModalBackdrop>
  );
};
