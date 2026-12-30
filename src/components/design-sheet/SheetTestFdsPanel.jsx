import React, { useMemo } from 'react';
import { FlaskConical, Upload, FileText, Printer, Loader2, Send, AlertTriangle, RotateCcw, FilePen } from 'lucide-react';
import { useReportFdsActions } from '../testReport/useReportFdsActions';
import { articleKey, fabricOfArticle } from '../../utils/testReportModel';
import {
  fdsIdOf, fdsRecordsOf, fdsSourceOf, normalizeFdsDoc, fdsDiffs, fdsStaleInfo, retestSkipsOf, fdsChangedSince, fdsDocOfSend,
} from '../../utils/fdsModel';

// ============================================================
// 설계서 안 '성적서 · FDS' 칸 (대표님 요청 2026-12-13 — "설계서에 FDS를 첨부 · 아이템화하면 KOTITI 성적서도 설계서에 · 그걸 토대로 FDS")
//  · 아이템화된 설계서만 (Article 이 있어야 성적서 · FDS 가 묶임) — 샘플 진행 중이면 안내 한 줄
//  · 성적서: 이 Article 시험 기록 (생산 ▾ 시험성적서와 같은 기록 — 여기서 올려도 거기 보임) · [성적서 PDF 올리기] · 줄을 누르면 성적서 창
//  · FDS: 저장 여부 · 설계서 스펙과 다른 칸 · 새 성적서 결과 안 들어감 · [FDS 만들기/열기] · [인쇄] · 바이어 전달 기록
//  원본은 시험 기록(testReports) · FDS(fabricDataSheets) — 설계서에 복사하지 않고 Article 로 찾아서 보여 줌 (§8 기준 하나)
//  props: sheet(열어 둔 설계서 값) · calc(그 원가 엔진 결과 — MOQ · MCQ) · fabrics(원단 — 이어진 원단 linkedFabricId → 없으면 Article) · designSheets · yarnLibrary · user
//         testBag: { records, fdsDocs, orders, buyers, saveRecord, saveFds, showToast, fdsSettings, onSaveFdsSettings } (App)
// ============================================================

const daysSince = (ymd) => {
  const t = Date.parse(`${ymd}T00:00:00`);
  return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null;
};
const stateOf = (r) => {
  if (r.status !== 'received') return { label: '결과 대기', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  const vs = (r.samples || []).map(x => x.verdict);
  if (vs.includes('fail') || r.report?.overall === 'fail') return { label: '불합격', cls: 'bg-red-50 text-red-700 border-red-300' };
  if ((vs.length && vs.every(v => v === 'pass')) || r.report?.overall === 'pass') return { label: '합격', cls: 'bg-emerald-50 text-emerald-700 border-emerald-300' };
  return { label: '받음', cls: 'bg-slate-50 text-slate-600 border-slate-300' };
};
const BTN = 'h-6 px-2 text-[11px] font-bold rounded flex items-center gap-1 border whitespace-nowrap';

export const SheetTestFdsPanel = ({ sheet, calc = null, fabrics = [], designSheets = [], yarnLibrary = [], user = null, testBag = null }) => {
  const art = articleKey(sheet?.articleNo);
  const linkedFabricId = sheet?.linkedFabricId;
  const fabric = useMemo(() => (linkedFabricId && (fabrics || []).find(f => String(f.id) === String(linkedFabricId))) || fabricOfArticle(fabrics, art),
    [fabrics, linkedFabricId, art]);
  const records = useMemo(() => fdsRecordsOf(testBag?.records || [], art), [testBag?.records, art]);
  const saved = (testBag?.fdsDocs || []).find(d => d.id === fdsIdOf(art)) || null;
  const source = useMemo(() => fdsSourceOf({ fabric, sheet, calc, yarnLibrary }), [fabric, sheet, calc, yarnLibrary]);
  const doc = useMemo(() => (saved ? normalizeFdsDoc(saved, source) : null), [saved, source]);
  const diffs = doc ? fdsDiffs(doc, source) : [];
  const stale = doc ? fdsStaleInfo(doc, records) : null;
  const skips = useMemo(() => retestSkipsOf(records), [records]);
  const fx = useReportFdsActions({
    records: testBag?.records || [], fdsDocs: testBag?.fdsDocs || [], orders: testBag?.orders || [], fabrics, designSheets, yarnLibrary, user,
    saveRecord: testBag?.saveRecord, saveFds: testBag?.saveFds, showToast: testBag?.showToast || (() => {}),
    fdsSettings: testBag?.fdsSettings || null, onSaveFdsSettings: testBag?.onSaveFdsSettings || null, buyers: testBag?.buyers || [],
  });

  if (!testBag || !sheet) return null;
  if (!art) {
    if (sheet.stage !== 'sampling') return null;
    return (
      <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 flex items-center gap-1.5 print:hidden">
        <FlaskConical className="w-3.5 h-3.5 text-teal-600" /> 아이템화하면 여기서 KOTITI 성적서 · FDS(바이어에게 주는 원단 자료)를 붙일 수 있어요.
      </p>
    );
  }

  const received = records.filter(r => r.status === 'received');
  const pending = records.filter(r => r.status !== 'received');
  const excluded = new Set(doc?.excludeRecordIds || []);
  const openFds = () => fx.openFds(art, { fabric, sheet, calc });

  //  창 · 파일 칸은 칸 밖에 (칸의 작은 글자 크기가 창으로 번지지 않게 — 시험성적서 화면에서 열 때와 같은 모양)
  return (
    <>
    <div className="mb-3 rounded-lg border border-teal-200 bg-teal-50/30 px-3 py-2 text-[11px] print:hidden">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-extrabold text-teal-800 flex items-center gap-1"><FlaskConical className="w-3.5 h-3.5" /> 성적서 · FDS</span>
        <span className="font-mono font-extrabold text-slate-800">{art}</span>
        <span className="text-slate-500">— 성적서는 생산 ▾ 시험성적서와 같은 기록이에요</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <button type="button" onClick={() => fx.pickPdf(null, { articleNo: art })} disabled={fx.reading}
            className={`${BTN} text-teal-700 bg-white border-teal-300 hover:bg-teal-50 disabled:opacity-50`} title="KOTITI 성적서 PDF — 결과를 자동으로 읽어요 (결과 대기 의뢰가 있으면 거기에 붙임)">
            {fx.reading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />} 성적서 PDF 올리기
          </button>
          <button type="button" onClick={() => fx.openManualReport(null, '', art)} className={`${BTN} text-slate-600 bg-white border-slate-200 hover:bg-slate-50`} title="스캔본 · 다른 시험소 성적서">
            <FilePen className="w-3 h-3" /> 직접 입력
          </button>
          <button type="button" onClick={openFds} className={`${BTN} text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100`}>
            <FileText className="w-3 h-3" /> {doc ? 'FDS 열기' : 'FDS 만들기'}
          </button>
          {doc && (
            <button type="button" onClick={() => fx.printFds(doc)} className={`${BTN} text-indigo-700 bg-white border-indigo-200 hover:bg-indigo-50`} title="저장된 FDS 인쇄 (PDF로 저장해 바이어에게)">
              <Printer className="w-3 h-3" /> 인쇄
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* 성적서 */}
        <div>
          <p className="font-bold text-slate-600 mb-1">성적서 {received.length}장{pending.length > 0 && <span className="font-normal text-amber-700"> · 결과 대기 {pending.length}</span>}</p>
          {records.length === 0 && <p className="text-slate-500">아직 성적서가 없어요 — KOTITI 성적서 PDF를 올리면 결과를 자동으로 읽고, 생산 현황 컬러에 합격/불합격이 남아요.</p>}
          <div className="space-y-1">
            {records.map(r => {
              const st = stateOf(r);
              const wait = r.status !== 'received' ? daysSince(r.request?.requestDate) : null;
              return (
                <div key={r.id} className="flex items-center gap-1.5 flex-wrap bg-white border border-slate-200 rounded px-2 py-1">
                  <span className={`text-[10px] font-bold px-1.5 rounded-full border ${st.cls}`}>{st.label}</span>
                  {r.status === 'received' ? (
                    <button type="button" onClick={() => fx.openReport(r)} className="font-mono font-bold text-slate-800 hover:text-teal-700 hover:underline" title="성적서 보기 · 고치기">
                      {r.report?.reportNo || '번호 없음'}
                    </button>
                  ) : (
                    <span className="text-slate-600">의뢰 <span className="font-mono">{r.request?.requestDate || '-'}</span>{wait != null && <span className={wait >= 7 ? 'text-amber-700 font-bold' : 'text-slate-500'}> · {wait}일째</span>}</span>
                  )}
                  {r.report?.issuedDate && <span className="font-mono text-slate-500">{r.report.issuedDate}</span>}
                  {r.orderNo && <span className="font-mono text-slate-500">{r.orderNo}</span>}
                  {(r.samples || []).filter(x => x.colorName).map(x => (
                    <span key={x.key} className={`text-[10px] px-1 rounded border ${x.verdict === 'fail' ? 'border-red-300 text-red-700 bg-red-50' : x.verdict === 'pass' ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-slate-200 text-slate-600'}`}>
                      {x.colorName}{x.verdict === 'pass' ? ' ✓' : x.verdict === 'fail' ? ' ✗' : ''}
                    </span>
                  ))}
                  {doc && excluded.has(r.id) && <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded px-1">FDS에서 뺌</span>}
                  {skips.has(r.id) && <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1" title="재투입으로 다시 시험한 컬러의 불합격 값은 FDS에 안 써요">재투입 반영</span>}
                  {r.status !== 'received' && (
                    <button type="button" onClick={() => fx.pickPdf(r)} disabled={fx.reading} className={`${BTN} ml-auto text-teal-700 bg-teal-50 border-teal-200 disabled:opacity-50`}><Upload className="w-3 h-3" /> 성적서</button>
                  )}
                  {r.report?.fileName && <span className="text-[10px] text-slate-500 truncate max-w-[180px] ml-auto" title={`${r.report.fileName} — PDF 원본은 구글 드라이브에`}>📄 {r.report.fileName}</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* FDS */}
        <div>
          <p className="font-bold text-slate-600 mb-1">FDS <span className="font-normal text-slate-500">— 바이어에게 주는 원단 자료 (ARTICLE SPEC · MOQ/MCQ · 시험 결과 · 주의사항)</span></p>
          {!doc ? (
            <p className="text-slate-500">아직 없어요 — [FDS 만들기]를 누르면 설계서 스펙 · 원단 MOQ/MCQ · 성적서 결과 · 추천 주의사항으로 채워져요.</p>
          ) : (
            <div className="space-y-1">
              <p className="text-slate-700">
                저장됨 <span className="font-mono">{String(doc.updatedAt || '').slice(0, 10) || '-'}</span>
                <span className="text-slate-500"> · 시험 결과 {(doc.rows || []).length}줄 · 주의사항 {(doc.cautions || []).filter(Boolean).length}개</span>
              </p>
              {diffs.length > 0 && (
                <p className="flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" /> 설계서와 다른 칸: <b>{diffs.map(d => d.label).join(', ')}</b> — [FDS 열기]에서 맞추기
                </p>
              )}
              {stale?.stale && received.length > 0 && (
                <p className="flex items-center gap-1 text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                  <RotateCcw className="w-3 h-3 shrink-0" /> 시험 결과가 지금 성적서와 달라요{stale.rows.length ? ` (${stale.rows.slice(0, 3).join(', ')}${stale.rows.length > 3 ? ' …' : ''})` : ''} — [FDS 열기]에서 다시 채우기
                </p>
              )}
              <div className="pt-1">
                <p className="font-bold text-indigo-800 flex items-center gap-1"><Send className="w-3 h-3" /> 바이어 전달 기록 {(doc.sends || []).length}</p>
                {(doc.sends || []).length === 0 && <p className="text-slate-500">보낸 기록이 없어요 — [FDS 열기] 아래 '보낸 기록'으로 남겨요.</p>}
                {(doc.sends || []).map(x => (
                  <div key={x.id} className="flex items-center gap-1.5">
                    <span className="font-mono text-slate-600">{x.date}</span>
                    <span className="font-bold text-slate-800">{x.buyer}</span>
                    {x.memo && <span className="text-slate-500 truncate max-w-[160px]">{x.memo}</span>}
                    {fdsChangedSince(x, doc) && <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1" title="보낸 뒤 FDS 내용을 고쳤어요">보낸 뒤 바뀜</span>}
                    <button type="button" onClick={() => fx.printFds(fdsDocOfSend(x))} className="ml-auto text-indigo-600 hover:text-indigo-800" title="그때 보낸 FDS 인쇄" aria-label={`${x.date} ${x.buyer} — 그때 보낸 FDS 인쇄`}><Printer className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    {fx.fileInput}
    {fx.modals}
    </>
  );
};
