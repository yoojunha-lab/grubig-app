import React, { useMemo, useState } from 'react';
import { X, Save, FileCheck2, Plus, Minus, ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { SearchableSelect } from '../common/SearchableSelect';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { sampleVerdicts } from '../../utils/kotitiReport';
import { articleOfParsed, articleKey, matchColorId, prettyText, SAMPLE_KEYS_MAX } from '../../utils/testReportModel';

// ============================================================
// 성적서 확인 · 고치기 창 (B2 — 2026-11-29)
//  · PDF 를 읽어 채운 값(성적서 번호 · 발행일 · 종합 판정 · 시료 · SUMMARY · 항목별 결과)을 보여 주고 고칠 수 있음
//  · 시료마다 생산 현황 컬러를 고르면 저장할 때 그 컬러 '합격 · 불합격' 기록 (useTestReport)
//  · 스캔본 · 다른 시험소는 [직접 입력] — 빈 성적서에 항목을 더해서
//  · 생산 현황에 무엇을 남길지(새 성적서 = 모두 · 다시 저장 = 판정이 바뀐 컬러만)는 화면이 정함 (TestReportPage — resultLinkVerdicts)
//  props: initial(기록) · isNew · orders · onSave(rec) → 저장본 | null · onClose
// ============================================================

const INPUT = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-300';
const LABEL = 'block text-[11px] font-bold text-slate-500 mb-0.5';
const VERDICTS = [['', '—'], ['pass', '합격'], ['fail', '불합격']];
const verdictCls = (v) => (v === 'pass' ? 'text-emerald-700 bg-emerald-50 border-emerald-300' : v === 'fail' ? 'text-red-700 bg-red-50 border-red-300' : 'text-slate-600 bg-slate-100 border-slate-300');
const OVERALLS = [['pass', 'PASS 합격'], ['fail', 'FAIL 불합격'], ['na', 'N/A'], ['', '없음']];
// 고른 버튼 · 안 고른 버튼
const pickCls = (on, v) => (on ? `${verdictCls(v)} ring-2 ring-offset-1 ring-teal-300` : 'bg-white border-slate-200 text-slate-400');

export const ReportReviewModal = ({ initial, isNew = false, orders = [], onSave, onClose }) => {
  const [rec, setRec] = useState(() => JSON.parse(JSON.stringify(initial)));
  const [openSec, setOpenSec] = useState(() => new Set());
  // 비교 기준: PDF 에서 읽어 채운 새 성적서는 '저장 안 함'으로 봄 (그냥 닫으면 읽은 값이 사라지므로)
  //  [직접 입력]은 빈 칸으로 열린 그때가 기준 — 아무것도 안 적고 닫으면 안 물음 (2026-12-30)
  const { doSave, requestClose, dialogProps } = useGuardedModal(rec, {
    initial: isNew && initial.report?.readAt ? { ...initial, report: null, samples: [] } : null,
    onSave: () => onSave({ ...rec, status: 'received' }),
    onClose,
  });
  const rp = rec.report || {};
  const order = useMemo(() => orders.find(o => o.id === rec.orderId) || null, [orders, rec.orderId]);
  const orderOptions = useMemo(() => orders.filter(o => o.orderNumber)
    .map(o => ({ id: o.id, name: [o.orderNumber, o.articleNo, o.customer].filter(Boolean).join(' · ') })), [orders]);
  const sampleKeys = useMemo(() => {
    const fromSecs = [...new Set((rp.sections || []).flatMap(s => s.samples || []))].filter(k => /^[A-Z]$/.test(k));
    return fromSecs.length ? fromSecs : (rec.samples || []).map(s => s.key);
  }, [rp.sections, rec.samples]);

  // 성적서에 찍힌 Article 이 이 기록과 다르면 노랑 (다른 의뢰 줄에서 [성적서]를 눌렀을 때)
  //  읽을 때 찾은 Article(rp.article — 영문 성적서는 Style Number · Item 에서)을 먼저 (예전엔 Item 을 안 남겨서 영문 성적서에 헛 안내)
  const reportArticle = rp.readAt ? (rp.article || articleOfParsed(rp)) : '';
  const articleMismatch = !!reportArticle && !!rec.articleNo && reportArticle !== articleKey(rec.articleNo);
  const setReport = (patch) => setRec(prev => ({ ...prev, report: { ...prev.report, ...patch } }));
  const setSample = (idx, patch) => setRec(prev => ({ ...prev, samples: prev.samples.map((s, i) => (i === idx ? { ...s, ...patch } : s)) }));
  const setSection = (si, patch) => setRec(prev => ({ ...prev, report: { ...prev.report, sections: prev.report.sections.map((s, i) => (i === si ? { ...s, ...patch } : s)) } }));
  const setRow = (si, ri, patch) => setSection(si, { rows: rp.sections[si].rows.map((r, i) => (i === ri ? { ...r, ...patch } : r)) });
  const pickOrder = (id) => {
    const o = orders.find(x => x.id === id) || null;
    setRec(prev => ({
      ...prev, orderId: o?.id || null, orderNo: o?.orderNumber || '', buyerName: prev.buyerName || o?.customer || '',
      samples: prev.samples.map(s => {
        const cid = o ? matchColorId(s.reportColor || s.colorName, o) : '';
        return { ...s, colorId: cid, colorName: (o?.colors || []).find(c => c.id === cid)?.name || s.reportColor || s.colorName };
      }),
    }));
  };
  const addSample = () => setRec(prev => {
    const key = SAMPLE_KEYS_MAX[(prev.samples || []).length]; // 바이어 양식은 8개(A~H)까지
    return key ? { ...prev, samples: [...(prev.samples || []), { key, colorId: '', colorName: '', reportColor: '', verdict: '' }] } : prev;
  });
  const recalcVerdicts = () => {
    const v = sampleVerdicts({ samples: rec.samples, summary: rp.summary, overall: rp.overall });
    setRec(prev => ({ ...prev, samples: prev.samples.map(s => ({ ...s, verdict: v[s.key] ?? s.verdict })) }));
  };
  const addSection = () => setReport({ sections: [...(rp.sections || []), { name: '새 항목', unit: '', method: '', samples: sampleKeys, notes: [], rows: [{ label: '', values: {}, standard: '' }] }] });

  const toggleSec = (i) => setOpenSec(prev => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  // 항목 빼기 — 펼침 표시도 같이 당김 (예전엔 번호로만 기억해서 빼면 다음 항목이 펼쳐졌음)
  const removeSection = (si) => {
    setReport({ sections: rp.sections.filter((_, j) => j !== si) });
    setOpenSec(prev => new Set([...prev].filter(i => i !== si).map(i => (i > si ? i - 1 : i))));
  };

  return (
    <ModalBackdrop className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 overflow-y-auto" onClose={requestClose}>
      <div className="bg-slate-50 rounded-2xl w-full max-w-5xl shadow-2xl my-4" onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white rounded-t-2xl sticky top-0 z-10">
          <FileCheck2 className="w-5 h-5 text-teal-600 shrink-0" />
          <h3 className="text-base font-extrabold text-slate-800 whitespace-nowrap">성적서 {isNew ? '저장' : '보기 · 고치기'}</h3>
          {rp.fileName && <span className="text-[11px] text-slate-500 truncate max-w-[180px] sm:max-w-[300px]" title={rp.fileName}>📄 {rp.fileName}</span>}
          {rp.readAt && <span className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-1.5 py-0.5">PDF에서 읽음 — 확인해 주세요</span>}
          <div className="ml-auto flex gap-2 whitespace-nowrap">
            <button onClick={requestClose} className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"><X className="w-3.5 h-3.5" /> 닫기</button>
            <button onClick={() => doSave()} className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1 shadow"><Save className="w-3.5 h-3.5" /> 저장</button>
          </div>
        </div>

        <div className="p-3 sm:p-4 space-y-3">
          {/* 성적서 머리 (휴대폰은 번호 / 접수일 · 발행일 / 판정 / Article · 바이어 / 오더) */}
          <section className="bg-white border border-slate-200 rounded-xl p-3 grid grid-cols-2 md:grid-cols-6 grid-flow-row-dense gap-2">
            <div className="col-span-2"><label className={LABEL}>성적서 번호 (KOTITI No.)</label><input value={rp.reportNo || ''} onChange={e => setReport({ reportNo: e.target.value })} className={`${INPUT} font-mono font-bold`} /></div>
            <div><label className={LABEL}>접수일</label><input type="date" value={rp.receivedDate || ''} onChange={e => setReport({ receivedDate: e.target.value })} className={INPUT} /></div>
            <div><label className={LABEL}>발행일</label><input type="date" value={rp.issuedDate || ''} onChange={e => setReport({ issuedDate: e.target.value })} className={INPUT} /></div>
            <div className="col-span-2">
              <label className={LABEL}>종합 판정 (OVERALL RATING)</label>
              <div className="flex gap-1">
                {OVERALLS.map(([k, l]) => (
                  <button key={k || 'none'} type="button" onClick={() => setReport({ overall: k })}
                    className={`flex-1 px-1.5 py-1 rounded-lg border text-[11px] font-bold ${pickCls((rp.overall || '') === k, k)}`}>{l}</button>
                ))}
              </div>
            </div>
            <div><label className={LABEL}>Article</label><input value={rec.articleNo || ''} onChange={e => setRec(prev => ({ ...prev, articleNo: e.target.value.toUpperCase() }))} className={`${INPUT} font-mono font-bold`} /></div>
            <div className="col-span-2 md:col-span-3"><label className={LABEL}>생산 현황 오더 <span className="font-normal text-slate-500">— 고르면 시료마다 컬러를 이어요</span></label>
              <SearchableSelect options={orderOptions} value={rec.orderId || ''} onChange={pickOrder} placeholder="order# · Article 검색 (없으면 비워 두세요)" />
            </div>
            <div className="md:col-span-2"><label className={LABEL}>바이어</label><input value={rec.buyerName || ''} onChange={e => setRec(prev => ({ ...prev, buyerName: e.target.value }))} className={INPUT} /></div>
          </section>

          {articleMismatch && (
            <p className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-[12px] font-bold text-amber-800">
              성적서의 Article({reportArticle})이 이 의뢰({rec.articleNo})와 달라요 — 맞는 의뢰인지 확인해 주세요. 다른 의뢰면 닫고 그 줄에서 다시 올려 주세요.
            </p>
          )}

          {/* 시료 → 컬러 · 판정 */}
          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h4 className="text-xs font-extrabold text-slate-700">시료 · 판정 <span className="font-normal text-slate-500">— 컬러를 고른 시료는 저장할 때 생산 현황에 합격 · 불합격으로 남아요</span></h4>
              <div className="ml-auto flex gap-1.5 whitespace-nowrap">
                {(rp.summary || []).length > 0 && <button type="button" onClick={recalcVerdicts} className="text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 hover:bg-slate-100 flex items-center gap-1"><RotateCcw className="w-3 h-3" /> SUMMARY로 다시 판정</button>}
                {(rec.samples || []).length < SAMPLE_KEYS_MAX.length && <button type="button" onClick={addSample} className="text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 hover:bg-teal-100 flex items-center gap-1"><Plus className="w-3 h-3" /> 시료</button>}
              </div>
            </div>
            {/* PC 는 표 · 휴대폰은 시료마다 위아래로 (색상 / 컬러 / 판정 — 예전엔 칸이 좁아 글자가 세로로 꺾였음) */}
            <table className="block sm:table w-full text-[12px]">
              <thead className="hidden sm:table-header-group"><tr className="text-[11px] text-slate-500 border-b border-slate-200">
                <th className="text-left py-1 w-10">시료</th><th className="text-left py-1">성적서 색상</th><th className="text-left py-1">생산 현황 컬러</th><th className="text-left py-1 w-48">판정</th>
              </tr></thead>
              <tbody className="block sm:table-row-group divide-y divide-slate-100">
                {(rec.samples || []).map((s, i) => (
                  <tr key={s.key} className="grid grid-cols-[32px_minmax(0,1fr)] items-center py-1.5 sm:py-0 sm:table-row">
                    <td className="row-span-3 self-start py-1.5 sm:py-1 font-black text-slate-700">({s.key})</td>
                    <td className="py-1"><input value={s.reportColor ?? ''} onChange={e => setSample(i, { reportColor: e.target.value })} placeholder="성적서 색상" aria-label={`(${s.key}) 성적서 색상`} className="w-full border border-slate-200 rounded px-1.5 py-0.5" /></td>
                    <td className="py-1 sm:px-1.5">
                      {order ? (
                        <select value={s.colorId || ''} onChange={e => { const c = order.colors.find(x => x.id === e.target.value); setSample(i, { colorId: e.target.value, colorName: c?.name || s.reportColor || '' }); }}
                          className={`w-full border rounded px-1.5 py-0.5 ${s.colorId ? 'border-teal-300 bg-teal-50' : 'border-amber-300 bg-amber-50'}`}>
                          <option value="">— 컬러 고르기 (안 고르면 생산 현황에 안 남음) —</option>
                          {(order.colors || []).map(c => <option key={c.id} value={c.id}>{c.name || '(이름 없음)'}</option>)}
                        </select>
                      ) : <span className="text-[11px] text-slate-500">오더를 고르면 컬러를 이을 수 있어요</span>}
                    </td>
                    <td className="py-1">
                      <div className="flex gap-1">
                        {VERDICTS.map(([k, l]) => (
                          <button key={k || 'none'} type="button" onClick={() => setSample(i, { verdict: k })}
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold ${pickCls((s.verdict || '') === k, k)}`}>{l}</button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* SUMMARY */}
          {(rp.summary || []).length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-3">
              <h4 className="text-xs font-extrabold text-slate-700 mb-2">SUMMARY (항목별 판정)</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-0.5">
                {rp.summary.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 text-[12px] border-b border-slate-100 py-0.5">
                    <span className="flex-1 font-bold text-slate-700">{prettyText(r.name)}</span>
                    {r.remark && <span className="text-[11px] text-slate-500">{r.remark}</span>}
                    <select value={r.verdict || ''} onChange={e => setReport({ summary: rp.summary.map((x, j) => (j === i ? { ...x, verdict: e.target.value } : x)) })}
                      className={`border rounded px-1 py-0.5 text-[11px] font-bold ${verdictCls(r.verdict)}`}>
                      <option value="">—</option><option value="pass">합격</option><option value="fail">불합격</option><option value="na">해당 없음</option>
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 항목별 결과 */}
          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h4 className="text-xs font-extrabold text-slate-700">항목별 결과 <span className="font-normal text-slate-500">— {(rp.sections || []).length}개 · 눌러서 펼쳐요 (FDS · 아이템별 결과에 씀)</span></h4>
              <button type="button" onClick={addSection} className="ml-auto text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-0.5 hover:bg-teal-100 flex items-center gap-1 whitespace-nowrap"><Plus className="w-3 h-3" /> 항목 추가</button>
            </div>
            {(rp.sections || []).length === 0 && <p className="text-[12px] text-slate-500 py-3 text-center">결과 항목이 없어요. 스캔본이면 [항목 추가]로 직접 넣어 주세요.</p>}
            <div className="space-y-1">
              {(rp.sections || []).map((sc, si) => {
                const keys = (sc.samples || []).length ? sc.samples : ['result'];
                const open = openSec.has(si);
                const preview = (sc.rows || []).slice(0, 3).map(r => `${r.label ? `${prettyText(r.label)} ` : ''}${Object.values(r.values || {}).join(' / ')}`).join(' · ');
                return (
                  <div key={si} className="border border-slate-200 rounded-lg">
                    <button type="button" onClick={() => toggleSec(si)} className="w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-slate-50">
                      {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                      <span className="text-[12px] font-extrabold text-slate-800">{prettyText(sc.name)}</span>
                      {sc.unit && <span className="text-[11px] text-slate-500">{sc.unit}</span>}
                      {!open && <span className="text-[11px] text-slate-500 truncate">{preview}</span>}
                    </button>
                    {open && (
                      <div className="px-2 pb-2 space-y-1.5">
                        <div className="grid grid-cols-6 gap-1.5">
                          <div className="col-span-4 sm:col-span-2"><label className={LABEL}>항목</label><input value={sc.name} onChange={e => setSection(si, { name: e.target.value })} className={INPUT} /></div>
                          <div className="col-span-2 sm:col-span-1"><label className={LABEL}>단위</label><input value={sc.unit || ''} onChange={e => setSection(si, { unit: e.target.value })} className={INPUT} /></div>
                          <div className="col-span-6 sm:col-span-3"><label className={LABEL}>시험 방법</label><input value={sc.method || ''} onChange={e => setSection(si, { method: e.target.value })} className={INPUT} /></div>
                        </div>
                        <div className="overflow-x-auto">
                        <table className="w-full text-[12px]">
                          <thead><tr className="text-[11px] text-slate-500">
                            <th className="text-left min-w-[84px]">구분</th>{keys.map(k => <th key={k} className="text-left w-28 min-w-[64px]">{k === 'result' ? '결과' : `(${k})`}</th>)}<th className="text-left w-24 min-w-[64px]">기준</th><th className="w-6" />
                          </tr></thead>
                          <tbody>
                            {(sc.rows || []).map((r, ri) => (
                              <tr key={ri}>
                                <td className="pr-1"><input value={r.label || ''} onChange={e => setRow(si, ri, { label: e.target.value })} className="w-full border border-slate-200 rounded px-1 py-0.5" /></td>
                                {keys.map(k => (
                                  <td key={k} className="pr-1"><input value={r.values?.[k] ?? ''} onChange={e => setRow(si, ri, { values: { ...r.values, [k]: e.target.value } })} className="w-full border border-slate-200 rounded px-1 py-0.5 font-mono" /></td>
                                ))}
                                <td className="pr-1"><input value={r.standard || ''} onChange={e => setRow(si, ri, { standard: e.target.value })} className="w-full border border-slate-200 rounded px-1 py-0.5 font-mono" /></td>
                                <td><button type="button" onClick={() => setSection(si, { rows: sc.rows.filter((_, j) => j !== ri) })} title="이 줄 빼기" aria-label="이 줄 빼기" className="p-0.5 text-slate-400 hover:text-red-500"><Minus className="w-3 h-3" /></button></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setSection(si, { rows: [...(sc.rows || []), { label: '', values: {}, standard: '' }] })} className="text-[11px] font-bold text-teal-700 flex items-center gap-0.5"><Plus className="w-3 h-3" /> 줄 추가</button>
                          <button type="button" onClick={() => { if (window.confirm(`'${prettyText(sc.name)}' 항목을 뺄까요?`)) removeSection(si); }} className="ml-auto text-[11px] font-bold text-red-600">항목 빼기</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <label className={LABEL}>메모</label>
            <textarea value={rec.memo || ''} onChange={e => setRec(prev => ({ ...prev, memo: e.target.value }))} rows={2} className={`${INPUT} resize-none`} />
          </section>
        </div>
      </div>
      <UnsavedChangesDialog {...dialogProps} message="성적서에 저장하지 않은 내용이 있어요." />
    </ModalBackdrop>
  );
};
