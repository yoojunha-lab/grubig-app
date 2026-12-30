import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Upload, Plus, Settings2, Printer, FileText, Trash2, Search, Loader2, FilePen, FileCheck2, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { TestRequestModal } from '../components/testReport/TestRequestModal';
import { TestSettingsModal } from '../components/testReport/TestSettingsModal';
import { KotitiRequestPrint } from '../components/testReport/KotitiRequestPrint';
import { useReportFdsActions } from '../components/testReport/useReportFdsActions';
import {
  makeBlankTestRecord, worstResultsOf,
  groupRecordsByArticle, resolveTestSettings, articleKey, fabricOfArticle, byRecentRecord,
  requestLinkColors, requestTestCount, makeRetestRecord, retestSourcesForColors, fabricOfRecord,
  testTracksOfRecord, standardsForTestTrack,
} from '../utils/testReportModel';
import { fdsIdOf } from '../utils/fdsModel';
import { printSafeName } from '../hooks/useSheetPrint';
import { FORM_KOTITI, buyerFormOf, formIdOf, formLabelOf, labOfRecord } from '../utils/buyerForms';
import { downloadBuyerForm } from '../utils/buyerForms/download';
import { compareArticle } from '../utils/helpers';
import { getTrackStatus } from '../utils/orderModel';

// ============================================================
// 생산 ▾ 시험성적서 (대표님 요청 2026-11-29 — docs/test-report.md)
//  [+ 시험 의뢰서] KOTITI 기본 양식 인쇄 · 바이어 양식(코오롱스포츠) 엑셀 · 기타 바이어 양식(기록만)
//   → [성적서 PDF 올리기] 결과 자동으로 읽기 → 생산 현황 합격/불합격 → [FDS] 그루빅 DATASHEET 인쇄
//  불합격 성적서 줄 [재투입] → 불합격 컬러 · 불합격 항목만으로 새 의뢰 (생산 현황 '재투입')
//  탭: 결과 대기 · 성적서 받음 · 아이템별 결과(FDS) · 전체
//  생산 현황 컬러 '시험성적서' 창 [시험 의뢰서 만들기] → 이 화면이 열리면서 그 오더 · 컬러로 의뢰서 창 (pendingRequest)
//  성적서 올리기 · 성적서 보기 · FDS 창 · FDS 인쇄 · [⚙ FDS 설정]은 설계서 '성적서 · FDS' 칸과 같은 것 (useReportFdsActions — 2026-12-13)
// ============================================================

const TABS = [
  { key: 'pending', label: '결과 대기' },
  { key: 'received', label: '성적서 받음' },
  { key: 'articles', label: '아이템별 결과 · FDS' },
  { key: 'all', label: '전체' },
];
const str = (v) => String(v ?? '');
const daysSince = (ymd) => {
  const t = Date.parse(`${ymd}T00:00:00`);
  return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null;
};
// 기록 한 건의 상태 칩
const stateOf = (r) => {
  if (r.status !== 'received') return { label: '결과 대기', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  const vs = (r.samples || []).map(s => s.verdict);
  if (vs.includes('fail') || r.report?.overall === 'fail') return { label: '불합격', cls: 'bg-red-50 text-red-700 border-red-300' };
  if ((vs.length && vs.every(v => v === 'pass')) || r.report?.overall === 'pass') return { label: '합격', cls: 'bg-emerald-50 text-emerald-700 border-emerald-300' };
  return { label: '받음', cls: 'bg-slate-50 text-slate-600 border-slate-300' };
};
const verdictMark = (v) => (v === 'pass' ? '✓' : v === 'fail' ? '✗' : '');

// 아이템별 결과 표에 보여 줄 항목 (그루빅 기능성 원단 이화학 테스트 간단 비교 엑셀 + FDS 항목)
const RESULT_COLS = [
  ['dimWash', '수축(L/W)'], ['wash', '세탁 견뢰'], ['rub', '마찰(건/습)'], ['light', '일광'], ['persp', '땀'],
  ['pilling', '필링'], ['snag', '스낵(W/C)'], ['burst', '파열'], ['abrasion', '마모'], ['skew', '사행도'],
];

export const TestReportPage = ({
  records = [], fdsDocs = [], orders = [], fabrics = [], designSheets = [], yarnLibrary = [], user,
  testSettings, onSaveTestSettings, fdsSettings = null, onSaveFdsSettings = null, buyers = [], calculateCost = null,
  saveRecord, deleteRecord, saveFds, showToast,
  pendingRequest = null, onPendingHandled,
}) => {
  const settings = useMemo(() => resolveTestSettings(testSettings), [testSettings]);
  const [tab, setTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [requestModal, setRequestModal] = useState(null);
  // 생산 현황에서 [시험 의뢰서 만들기]로 들어온 경우 — 그 오더 · 컬러로 바로 여는 의뢰서 창 값
  const requestModalFor = () => {
    const order = orders.find(o => o.id === pendingRequest.orderId) || null;
    const ids = pendingRequest.colorIds || [];
    const colors = (order?.colors || []).filter(c => ids.includes(c.id));
    const fabric = fabricOfArticle(fabrics, order?.articleNo);
    //  고른 컬러가 모두 지금 '불합격'이고 그 불합격 성적서가 있으면 → 재투입 의뢰 (불합격 항목만 — 2026-11-30)
    //  컬러마다 다른 성적서에서 불합격했으면 그 성적서들을 모두 합침 (retestSourcesForColors — 리팩토링 · 디버깅 2026-11-30)
    //  줄(KC · GB)은 생산 현황에서 누른 줄 — 그 줄의 불합격 · 그 줄로 가는 성적서만, 새 의뢰는 그 줄 시험 기준으로 (2026-12-20 엑셀 정리표 2차)
    const track = pendingRequest.testTrack || 'testReport';
    const allFail = colors.length > 0 && colors.every(c => getTrackStatus(c, track) === 'fail');
    const sources = allFail ? retestSourcesForColors(records, order?.id, ids).filter(r => testTracksOfRecord(r).includes(track)) : [];
    if (sources.length) return { rec: makeRetestRecord({ sources, orders, fabrics, yarnLibrary, records, user, colorIds: ids }), isNew: true };
    const blank = makeBlankTestRecord({ order, colors, fabric, yarnLibrary, records, user });
    if (pendingRequest.testTrack && blank.request) {
      blank.request = { ...blank.request, standards: standardsForTestTrack(blank.request.standards, track) };
    }
    return { rec: blank, isNew: true };
  };
  //  이 화면이 이미 열려 있어도 받음 (화면 탭 2026-12-30 — nonce 가 새것일 때 한 번)
  const [pendingSeen, setPendingSeen] = useState(null);
  if (pendingRequest && pendingRequest.nonce !== pendingSeen) {
    setPendingSeen(pendingRequest.nonce);
    setRequestModal(requestModalFor());
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  //  성적서 올리기 · 보기 · FDS 창 · 인쇄 — 설계서 '성적서 · FDS' 칸과 같은 훅 (MOQ · MCQ 는 원단 원가 엔진 값)
  const fx = useReportFdsActions({
    records, fdsDocs, orders, fabrics, designSheets, yarnLibrary, user, saveRecord, saveFds, showToast,
    fdsSettings, onSaveFdsSettings, buyers, calcOf: calculateCost,
  });
  const { reading, pickPdf, openManualReport, openFds, startPrint, printJob } = fx;

  useEffect(() => {
    if (pendingRequest) onPendingHandled?.();
  }, [pendingRequest, onPendingHandled]);

  //  KOTITI 의뢰서 인쇄 — 파일 이름 'KOTITI의뢰서_Article_오더_의뢰일'
  const printRequest = (rec) => startPrint('request', rec,
    ['KOTITI의뢰서', printSafeName(rec.articleNo), printSafeName(rec.orderNo), printSafeName(rec.request?.requestDate)].filter(Boolean).join('_'));

  // ── 목록 ──
  const q = search.trim().toUpperCase();
  const matches = (r) => !q || [r.articleNo, r.orderNo, r.buyerName, r.report?.reportNo, r.request ? formLabelOf(r) : '', ...(r.samples || []).map(s => s.colorName)]
    .some(v => str(v).toUpperCase().includes(q));
  const counts = useMemo(() => ({
    pending: records.filter(r => r.status !== 'received').length,
    received: records.filter(r => r.status === 'received').length,
    all: records.length,
  }), [records]);
  //  이미 재투입 의뢰를 만든 성적서 (같은 불합격으로 두 번 만들지 않게 — 버튼을 흐리게)
  const retestedIds = useMemo(() => new Set(records.flatMap(r => [r.request?.retestOf?.id, ...(r.request?.retestOf?.ids || [])]).filter(Boolean)), [records]);
  const list = useMemo(() => records
    .filter(r => (tab === 'all' ? true : tab === 'pending' ? r.status !== 'received' : r.status === 'received'))
    .filter(matches)
    .sort(byRecentRecord),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [records, tab, q]);
  const articleGroups = useMemo(() => {
    const groups = groupRecordsByArticle(records.filter(r => r.status === 'received'));
    // FDS 만 저장된 Article 도 (성적서 없이 직접 만든 FDS) — 다 모은 뒤 Article 순서로 (PW1001 → PW1002 …)
    fdsDocs.forEach(d => { const k = articleKey(d.articleNo); if (k && !groups.some(g => g.articleNo === k)) groups.push({ articleNo: k, records: [] }); });
    return groups
      .sort((a, b) => compareArticle(a.articleNo, b.articleNo))
      .filter(g => !q || g.articleNo.includes(q) || g.records.some(matches))
      .map(g => ({ ...g, results: worstResultsOf(g.records) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, fdsDocs, q]);

  // ── 열기 ──
  const openNewRequest = () => setRequestModal({ rec: makeBlankTestRecord({ yarnLibrary, records, user }), isNew: true });
  const openRecord = (r) => {
    if (r.status === 'received') fx.openReport(r);
    else setRequestModal({ rec: r, isNew: false });
  };
  //  불합격 성적서 → 재투입 의뢰 (불합격 컬러 · 불합격 항목만, 양식은 그 의뢰 양식 그대로)
  const openRetest = (r) => setRequestModal({ rec: makeRetestRecord({ source: r, orders, fabrics, yarnLibrary, records, user }), isNew: true });
  //  바이어 양식 엑셀 받기 — 의뢰자 정보 · 원단(제시중량)
  const downloadForm = async (r) => {
    try {
      await downloadBuyerForm(r, { settings, fabric: fabricOfRecord(fabrics, r) }); // 창과 같은 원단 (고른 원단 → Article)
    } catch (err) {
      showToast(`양식 엑셀을 만들지 못했어요: ${err?.message || err}`, 'error');
    }
  };
  //  FDS 창 · 성적서 올리기는 useReportFdsActions (Article 은 띄어쓰기 · 대소문자 없이 — 아이템별 결과 표와 같은 키)

  // ── 저장 ──
  //  생산 현황에는 새 의뢰 · 새로 고른 컬러만 '발행중' / 새 성적서 · 판정이 바뀐 컬러만 합격 · 불합격 (testReportModel)
  //  (리팩토링 · 디버깅 2026-11-30 — 예전엔 다시 저장할 때마다 모든 컬러에 또 기록해서 새 차수가 열리거나 닫혔음)
  const onSaveRequest = async (rec, { print }) => {
    // 저장하면 창을 닫음 ([저장하고 인쇄]는 닫고 바로 인쇄 · 바이어 양식 [저장하고 엑셀 받기]는 닫고 엑셀)
    const saved = await saveRecord(rec, { linkRequest: requestLinkColors(requestModal?.rec, rec, !!requestModal?.isNew) });
    if (saved) {
      setRequestModal(null);
      if (print && formIdOf(saved) === FORM_KOTITI) printRequest(saved);
      else if (print && buyerFormOf(formIdOf(saved))) await downloadForm(saved);
    }
    return saved;
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 mr-auto">
          <FlaskConical className="w-6 h-6 text-teal-600" />
          <div>
            <h2 className="text-xl font-extrabold text-slate-800">시험성적서</h2>
            <p className="text-[11px] text-slate-500">시험 의뢰서(KOTITI 인쇄 · 바이어 양식 엑셀) → 성적서 PDF 올리기(결과 자동으로 읽기 · 생산 현황 합격/불합격) → FDS 인쇄</p>
          </div>
        </div>
        <button onClick={() => setSettingsOpen(true)} className="px-3 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1"><Settings2 className="w-3.5 h-3.5" /> 의뢰자 정보</button>
        {onSaveFdsSettings && <button onClick={fx.openFdsSettings} title="FDS 주의사항 목록 · LEAD TIME 기본 문구" className="px-3 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1"><Settings2 className="w-3.5 h-3.5" /> FDS 설정</button>}
        <button onClick={() => openManualReport()} className="px-3 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1" title="스캔본 · 다른 시험소 성적서"><FilePen className="w-3.5 h-3.5" /> 성적서 직접 입력</button>
        <button onClick={() => pickPdf(null)} disabled={reading} className="px-3 py-2 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg flex items-center gap-1 disabled:opacity-50">
          {reading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} 성적서 PDF 올리기
        </button>
        <button onClick={openNewRequest} className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1 shadow"><Plus className="w-3.5 h-3.5" /> 시험 의뢰서</button>
        {fx.fileInput}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex bg-white border border-slate-200 rounded-lg p-0.5">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md ${tab === t.key ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              {t.label}{counts[t.key] != null && <span className="ml-1 opacity-80">{counts[t.key]}</span>}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Article · 오더 · 바이어 · 성적서 번호 · 컬러" className="w-full pl-8 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
        </div>
      </div>

      {tab === 'articles' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-[11px] text-slate-500 bg-slate-50 border-b border-slate-200">
              <th className="text-left px-3 py-2">Article</th>
              <th className="text-center px-2 py-2">성적서</th>
              {RESULT_COLS.map(([, l]) => <th key={l} className="text-center px-2 py-2 whitespace-nowrap">{l}</th>)}
              <th className="px-3 py-2" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {articleGroups.length === 0 && <tr><td colSpan={RESULT_COLS.length + 3} className="text-center text-slate-400 py-8">아직 받은 성적서가 없어요.</td></tr>}
              {articleGroups.map(g => {
                const fabric = fabricOfArticle(fabrics, g.articleNo);
                const hasFds = fdsDocs.some(d => d.id === fdsIdOf(g.articleNo));
                return (
                  <tr key={g.articleNo} className="hover:bg-slate-50">
                    <td className="px-3 py-1.5">
                      <div className="font-mono font-extrabold text-slate-800">{g.articleNo}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[160px]">{fabric?.itemName || ''}</div>
                    </td>
                    <td className="text-center px-2 text-slate-600">{g.records.length}장<div className="text-[9px] text-slate-400">{g.records[0]?.report?.issuedDate || ''}</div></td>
                    {RESULT_COLS.map(([k]) => {
                      const r = g.results.find(x => x.key === k);
                      const text = r ? r.details.filter(d => d.key !== 'liquor').map(d => d.value).join('/') : '';
                      return <td key={k} className={`text-center px-2 font-mono whitespace-nowrap ${r?.verdict === 'fail' ? 'text-red-600 font-extrabold' : 'text-slate-700'}`} title={r ? `${r.ko} — ${r.details.map(d => `${d.label} ${d.value}`).join(' · ')}` : ''}>{text || <span className="text-slate-200">-</span>}</td>;
                    })}
                    <td className="px-3 text-right">
                      <button onClick={() => openFds(g.articleNo)} className={`px-2.5 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1 ml-auto ${hasFds ? 'text-indigo-700 bg-indigo-50 border border-indigo-200' : 'text-white bg-indigo-600 hover:bg-indigo-700'}`}>
                        <FileText className="w-3 h-3" /> {hasFds ? 'FDS 열기' : 'FDS 만들기'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-[10px] text-slate-400 px-3 py-2 border-t border-slate-100">값 = 그 아이템 성적서들 중 가장 낮은 등급(수축 · 사행도는 0에서 가장 먼 값) · 빨강 = 불합격이 있었던 항목 · 마우스를 올리면 자세히</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-[11px] text-slate-500 bg-slate-50 border-b border-slate-200">
              <th className="text-left px-3 py-2">상태</th>
              <th className="text-left px-2 py-2">Article · 바이어</th>
              <th className="text-left px-2 py-2">오더 · 시료</th>
              <th className="text-left px-2 py-2">의뢰일 → 발행일</th>
              <th className="text-left px-2 py-2">성적서 번호</th>
              <th className="text-right px-3 py-2" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 && <tr><td colSpan={6} className="text-center text-slate-400 py-8">{tab === 'pending' ? '결과를 기다리는 의뢰가 없어요.' : '기록이 없어요.'}</td></tr>}
              {list.map(r => {
                const st = stateOf(r);
                const wait = r.status !== 'received' ? daysSince(r.request?.requestDate) : null;
                const fid = r.request ? formIdOf(r) : null;
                const testN = r.request ? requestTestCount(r) : null;
                const hasFail = r.status === 'received' && (r.samples || []).some(s => s.verdict === 'fail');
                const lab = r.request ? labOfRecord(r) : '';
                return (
                  <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => openRecord(r)}>
                    <td className="px-3 py-2">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${st.cls}`}>{st.label}</span>
                      {fid && fid !== FORM_KOTITI && <div className="mt-1"><span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 whitespace-nowrap" title={lab ? `시험기관 ${lab}` : ''}>{formLabelOf(r)} 양식</span></div>}
                      {r.request?.retestOf && <div className="mt-1"><span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 whitespace-nowrap">재투입</span></div>}
                    </td>
                    <td className="px-2 py-2">
                      <div className="font-mono font-extrabold text-slate-800">{r.articleNo || '-'}</div>
                      <div className="text-[10px] text-slate-500">{r.buyerName}</div>
                    </td>
                    <td className="px-2 py-2">
                      <div className="font-mono text-[11px] text-slate-600">{r.orderNo || '오더 없음'}</div>
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {(r.samples || []).filter(s => s.colorName).map(s => (
                          <span key={s.key} className={`text-[10px] px-1.5 rounded border ${s.verdict === 'fail' ? 'border-red-300 text-red-700 bg-red-50' : s.verdict === 'pass' ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-slate-200 text-slate-600'}`}>
                            {s.key} {s.colorName} {verdictMark(s.verdict)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-[11px] text-slate-600">
                      {r.request?.requestDate || '-'} → {r.report?.issuedDate || <span className={wait >= 7 ? 'text-amber-700 font-bold' : 'text-slate-400'}>{wait != null ? `${wait}일째` : '-'}</span>}
                      <div className="text-[10px] text-slate-400">{r.status === 'received' ? `결과 ${r.report?.sections?.length || 0}개` : [testN != null ? `시험 ${testN}개` : '', fid !== FORM_KOTITI && lab ? `${lab} 투입` : ''].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td className="px-2 py-2 font-mono text-[11px] text-slate-600">{r.report?.reportNo || '-'}</td>
                    <td className="px-3 py-2" onClick={e => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        {hasFail && (retestedIds.has(r.id)
                          ? <button onClick={() => { if (window.confirm('이 성적서로 만든 재투입 의뢰가 이미 있어요. 하나 더 만들까요?')) openRetest(r); }} title="재투입 의뢰를 이미 만들었어요" className="px-2 py-1 text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-200 rounded flex items-center gap-1 hover:bg-slate-100"><RotateCcw className="w-3 h-3" /> 재투입함</button>
                          : <button onClick={() => openRetest(r)} title="불합격 컬러 · 불합격 항목만으로 다시 의뢰" className="px-2 py-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded flex items-center gap-1 hover:bg-red-100"><RotateCcw className="w-3 h-3" /> 재투입</button>)}
                        {fid === FORM_KOTITI && <button onClick={() => printRequest(r)} title="KOTITI 의뢰서 인쇄" className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded"><Printer className="w-4 h-4" /></button>}
                        {fid && buyerFormOf(fid) && <button onClick={() => downloadForm(r)} title={`${formLabelOf(r)} 양식 엑셀 받기`} className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded"><FileSpreadsheet className="w-4 h-4" /></button>}
                        {r.status !== 'received' && <button onClick={() => pickPdf(r)} disabled={reading} title="이 의뢰의 성적서 PDF 올리기" className="px-2 py-1 text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded flex items-center gap-1 disabled:opacity-50"><Upload className="w-3 h-3" /> 성적서</button>}
                        {r.status === 'received' && <button onClick={() => fx.openReport(r)} title="성적서 보기" className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded"><FileCheck2 className="w-4 h-4" /></button>}
                        {r.articleNo && <button onClick={() => openFds(r.articleNo)} title="이 아이템 FDS" className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded"><FileText className="w-4 h-4" /></button>}
                        <button onClick={() => deleteRecord(r)} title="삭제" className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {requestModal && (
        <TestRequestModal key={requestModal.rec.id} initial={requestModal.rec} isNew={requestModal.isNew} orders={orders} fabrics={fabrics} yarnLibrary={yarnLibrary} records={records} settings={settings}
          onSave={onSaveRequest} onClose={() => setRequestModal(null)} />
      )}
      {fx.modals}
      {settingsOpen && (
        <TestSettingsModal initial={settings} onSave={onSaveTestSettings} onClose={() => setSettingsOpen(false)} />
      )}
      {printJob?.kind === 'request' && <KotitiRequestPrint record={printJob.data} settings={settings} />}
    </div>
  );
};
