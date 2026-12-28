import React, { useMemo, useState } from 'react';
import { Plus, FilePlus, ListChecks, Archive, RefreshCw, RotateCcw, Pencil, Copy, Trash2, ArrowUp, AlertTriangle } from 'lucide-react';
import { AddArticleModal } from '../collection/AddArticleModal';
import { ExportButtons, ExcludeToggles, SurchargeLine, SurchargeTableToggle, GreigeRunningBadge } from '../quote/QuoteParts';
import { COST_WARNING_TITLE } from '../cost/CostWarnings';
import { QUOTE_VALIDITY_OPTIONS, num, rateForMarket, rateLabel, todayLocalISO } from '../../utils/helpers';
import { MOQ_BASE_TIER_KEY, MOQ_QUOTE_TIERS } from '../../constants/quote';
import {
  chemIncludedParts, formatQuotePrice, isGreigeRunningItem, itemSurcharges, quoteTestFeePerColor, tierPriceInversion,
} from '../../utils/quoteModel';
import { quoteValidUntilText } from '../../utils/counselModel';
import {
  blankEtcQuote, buildEtcQuote, duplicateEtcLine, etcChanges, etcLineFromFabric, etcLineFromTemp, etcLinesToPrice, etcMarketOf, etcPriceCells,
  etcQuoteFileName, etcYarnText, makeBlankEtcLine, moveEtcLineUp, priceEtcLine, putEtcLine, removeEtcLine, repriceEtcQuote,
} from '../../utils/etcQuoteModel';
import { TempSheetPickModal } from './CounselPickers';
import { EtcLineModal } from './EtcLineModal';
import { EtcChangeChips, EtcChannelToggle, EtcMarginTable, EtcTierName, EtcUnitToggle } from './EtcQuoteParts';

// ============================================================
// 고객 상담 — '원단기타견적' 칸 (2026-12-28 대표님 요청 — 예전 '견적'(견적서 연결) 자리, 가설계서 대신)
//  줄 넣기: [아티클 불러오기](여러 개) · [상담 원단 불러오기] · [새 스펙으로] · [예전 가설계서에서]
//  줄마다 [고치기] = EtcLineModal — 원사 단가 · 편직비 · 염가공료 · 폭 · 중량 · 원사 … 이 견적에만
//  견적서 PDF · 엑셀은 영업 ▾ 견적서와 같은 양식 (onExport(quote, 'pdf' | 'excel', fileName))
//  단가는 넣을 때 고정 — [현재 원가로 다시 계산]을 누를 때만 지금 원가 · 환율로 (견적서와 같은 원칙)
//  계산은 utils/etcQuoteModel · docs/counsel.md
// ============================================================

const btn = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
const inputCls = 'w-full border border-slate-200 rounded-lg px-2.5 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white';
const lbl = 'block text-[11px] font-bold text-slate-500 mb-1';
const iconBtn = 'p-1 rounded text-slate-400 disabled:opacity-30 disabled:cursor-not-allowed';

export const EtcQuoteSection = ({ c, setC, savedFabrics = [], fabricMap, yarnLibrary = [], exchangeRates, costSettings, tempDesignSheets = [], onExport, showToast = () => {} }) => {
  const [picker, setPicker] = useState(null);     // 'fabric' | 'temp'
  const [editing, setEditing] = useState(null);   // { line, isNew }
  const q = c.etcQuote;
  const market = etcMarketOf(c.marketType);
  const isExport = market === 'export';
  const isKg = q.priceUnit === 'KG';
  const ctx = useMemo(() => ({ yarnLibrary, exchangeRates, costSettings }), [yarnLibrary, exchangeRates, costSettings]);
  const nowRate = rateForMarket(exchangeRates, market);
  const rate = q.exchangeRate || nowRate;
  const setQ = (fn) => setC(prev => ({ ...prev, etcQuote: fn(prev.etcQuote) }));
  const patchQ = (p) => setQ(prev => ({ ...prev, ...p }));

  const quote = buildEtcQuote(c);
  const money = (v) => formatQuotePrice(v, quote.currency);
  const stale = etcLinesToPrice(c);
  const validUntil = quoteValidUntilText(q);
  const hasLines = q.items.length > 0;

  // ── 줄 넣기 ──
  const addLines = (lines, note) => {
    if (!lines.length) return;
    const priced = lines.map(l => priceEtcLine(l, { market, rate }, ctx));
    setQ(prev => priced.reduce((acc, l) => putEtcLine(acc, l, rate), prev));
    // 하나만 넣으면 바로 고치기 창으로 (세부 조정이 목적이라)
    if (priced.length === 1) setEditing({ line: priced[0], isNew: false });
    showToast(note, 'success');
  };
  const addFabrics = (fabrics) => addLines(fabrics.map(etcLineFromFabric), `견적에 아티클 ${fabrics.length}개를 불러왔어요.`);
  const inQuote = new Set(q.items.map(l => l.fabricId).filter(Boolean));
  const counselFabrics = c.fabrics.map(r => fabricMap.get(String(r.fabricId))).filter(f => f && !inQuote.has(String(f.id)));
  const applyLine = (line) => {
    setQ(prev => putEtcLine(prev, line, rate));
    showToast('견적에 넣었어요. 상담 [저장]을 눌러야 저장돼요.', 'success');
  };
  const copyLine = (line) => setQ(prev => putEtcLine(prev, duplicateEtcLine(line), rate));
  const removeLine = (line, label) => { if (window.confirm(`견적에서 '${label}' 줄을 뺄까요? (저장해야 반영돼요)`)) setQ(prev => removeEtcLine(prev, line.id)); };
  const reprice = () => {
    if (!stale.length && !window.confirm(`견적 ${q.items.length}줄을 지금 원사 단가 · 원가 설정 · 환율(${rateLabel(market)} ₩${num(nowRate)})로 다시 계산할까요?\n고친 스펙 · 단가 · 이익율은 그대로예요.`)) return;
    setQ(prev => repriceEtcQuote(prev, market, ctx));
    showToast('지금 원가로 다시 계산했어요. 상담 [저장]을 눌러야 저장돼요.', 'success');
  };
  const doExport = (kind) => onExport?.(quote, kind, etcQuoteFileName(quote));
  const resetMargins = () => { const b = blankEtcQuote(); patchQ({ marginRate: b.marginRate, marginAdd: b.marginAdd }); };

  // ── 견적 줄 (PC 표 · 휴대폰 카드가 같이 씀)
  const rows = q.items.map((line, i) => {
    const item = quote.items[i];
    const changes = etcChanges(line, { yarnLibrary, costSettings });
    const inversion = isKg ? '' : tierPriceInversion(item, quote);
    // 아래 줄에 적을 것이 있을 때만 (kg 견적은 서차지가 없어 빈 줄이 남던 것)
    const hasSub = !isKg || changes.length > 0 || !!line.memo || !!inversion || (item.costWarnings || []).length > 0;
    return { line, item, cells: etcPriceCells(item, quote, line), changes, inversion, hasSub };
  });
  const priceOf = (cell) => (
    <>
      <div className="font-mono font-extrabold text-sm text-emerald-800">{money(cell.price)}</div>
      <div className="text-[10px] font-mono text-slate-500" title={cell.originBase !== null && cell.originBase !== cell.base ? '영업 기준원가 (원래 → 지금)' : '영업 기준원가'}>
        {cell.originBase !== null && cell.originBase !== cell.base && <><span className="line-through">{money(cell.originBase)}</span>→</>}{money(cell.base)}
      </div>
    </>
  );
  const lineSpec = ({ line, item }) => (
    <>
      <div className="flex flex-wrap items-center gap-1">
        <b className="font-mono text-xs text-slate-800">{item.article || '(이름 없음)'}</b>
        {isGreigeRunningItem(item) && <GreigeRunningBadge />}
        {line.fabricId && !fabricMap.has(line.fabricId) && <span className="text-[10px] font-bold text-red-500" title="원단 관리에서 지워진 원단 — 이 견적은 불러온 값으로 그대로 계산돼요">원단 없음</span>}
      </div>
      {item.itemName && <div className="text-sm text-slate-700">{item.itemName}</div>}
      <div className="text-[11px] text-slate-500 font-mono">{line.cost.widthCut || '-'}/{line.cost.widthFull || '-'}" · {line.cost.gsm || '-'} GSM · {num(item.gYd)} g/YD</div>
      <div className="text-[11px] text-slate-500">{etcYarnText(line.yarns, yarnLibrary)}</div>
    </>
  );
  const lineSub = ({ line, item, changes, inversion }) => (
    <>
      <EtcChangeChips changes={changes} max={6} />
      {line.memo && <div className="text-[11px] text-slate-600">메모: {line.memo}</div>}
      {!isKg && line.priced?.market === market && <SurchargeLine sur={itemSurcharges(item, quote)} currency={quote.currency} unit="YD" warnings={item.smallLot?.warnings} testSeparate={!q.excludeChem} emptyText="원단 MOQ · MCQ를 계산하지 못했어요 — 원사 · 원가 칸을 확인해 주세요." />}
      {inversion && <div className="flex items-start gap-1 text-[11px] font-bold text-amber-700"><AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> 수량이 많은데 더 비싸요: {inversion}</div>}
      {(item.costWarnings || []).length > 0 && <div className="flex items-start gap-1 text-[11px] font-bold text-red-600"><AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {COST_WARNING_TITLE}: {item.costWarnings.join(' / ')}</div>}
    </>
  );
  const lineActions = ({ line, item }, i) => (
    <>
      <button type="button" onClick={() => setEditing({ line, isNew: false })} className="px-2 py-0.5 text-[11px] font-bold rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 flex items-center gap-1 whitespace-nowrap"><Pencil className="w-3 h-3" /> 고치기</button>
      <button type="button" onClick={() => setQ(prev => moveEtcLineUp(prev, line.id))} disabled={i === 0} title="위로 (견적서에 이 순서로 나가요)" className={`${iconBtn} hover:text-slate-700 hover:bg-slate-100`}><ArrowUp className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => copyLine(line)} title="같은 줄 하나 더 — 조건만 바꿔 비교 견적" className={`${iconBtn} hover:text-indigo-600 hover:bg-indigo-50`}><Copy className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => removeLine(line, item.article || `${i + 1}번`)} title="빼기" className={`${iconBtn} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
    </>
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-indigo-50/20 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h3 className="text-sm font-extrabold text-slate-700 flex items-center gap-1.5">
          원단기타견적 <span className="text-[11px] font-mono font-bold text-slate-400">{q.items.length}개</span>
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setPicker('fabric')} className={`${btn} bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700`}><Plus className="w-3.5 h-3.5" /> 아티클 불러오기</button>
          <button type="button" onClick={() => addFabrics(counselFabrics)} disabled={counselFabrics.length === 0} title="위 상담 원단을 견적에 그대로 불러와요 (이미 견적에 있는 원단은 빼고)"
            className={`${btn} bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100`}><ListChecks className="w-3.5 h-3.5" /> 상담 원단 불러오기{counselFabrics.length > 0 ? ` (${counselFabrics.length})` : ''}</button>
          <button type="button" onClick={() => setEditing({ line: makeBlankEtcLine(), isNew: true })} className={`${btn} bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50`}><FilePlus className="w-3.5 h-3.5" /> 새 스펙으로</button>
          {tempDesignSheets.length > 0 && (
            <button type="button" onClick={() => setPicker('temp')} title="예전에 저장한 가설계서의 스펙 · 원가를 불러와요" className={`${btn} bg-white text-slate-600 border-slate-200 hover:bg-slate-50`}><Archive className="w-3.5 h-3.5" /> 예전 가설계서에서</button>
          )}
        </div>
      </div>
      <p className="text-[11px] text-slate-500 mb-3">아티클을 불러와 원사 단가 · 편직비 · 염가공료 · 폭 · 중량 · 원사를 이 견적에만 바꾸거나, 새 스펙으로 원가를 내요. 원단 관리 · 설계서는 안 바뀌어요.</p>

      {/* 견적 정보 */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div><label className={lbl}>견적일</label>
          <input type="date" value={q.date} onChange={e => patchQ({ date: e.target.value })} aria-label="견적일" className={`${inputCls} font-mono`} /></div>
        <div className="lg:col-span-2"><label className={lbl}>유효기간 {validUntil && <span className="font-medium text-slate-400">~ {validUntil}</span>}</label>
          <select value={q.validityOption} onChange={e => patchQ({ validityOption: e.target.value })} aria-label="유효기간" className={inputCls}>
            {QUOTE_VALIDITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></div>
        <div><label className={lbl}>받는 사람 <span className="font-medium text-slate-400">선택</span></label>
          <input value={q.attention} onChange={e => patchQ({ attention: e.target.value })} placeholder="ATTN" aria-label="받는 사람" className={inputCls} /></div>
        <div><label className={lbl}>견적 단위</label><EtcUnitToggle value={q.priceUnit} onChange={u => patchQ({ priceUnit: u })} /></div>
        <div className="col-span-2 lg:col-span-1"><label className={lbl}>거래 구분</label><EtcChannelToggle value={q.salesChannel} onChange={v => patchQ({ salesChannel: v })} /></div>
      </div>

      {/* 견적 줄 */}
      <div className="mt-3">
        {!hasLines ? (
          <div className="py-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg bg-white">견적할 원단을 넣어요 — [아티클 불러오기] 또는 [새 스펙으로]</div>
        ) : (
          <>
            {stale.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0" /> 내수/수출이 바뀌어서 단가를 다시 계산해야 하는 줄이 {stale.length}개 있어요.
                <button type="button" onClick={reprice} className={`${btn} bg-amber-600 text-white border-amber-600 hover:bg-amber-700`}><RefreshCw className="w-3.5 h-3.5" /> 다시 계산</button>
              </div>
            )}
            {/* 휴대폰 — 줄마다 카드 (단가가 옆으로 밀려 안 보이지 않게) */}
            <div className="sm:hidden space-y-2">
              {rows.map((r, i) => (
                <div key={r.line.id} className="border border-slate-200 rounded-lg bg-white p-2.5 space-y-2">
                  <div className="flex items-start gap-2" onClick={() => setEditing({ line: r.line, isNew: false })}>
                    <span className="font-mono text-xs text-slate-400 pt-px">{i + 1}</span>
                    <div className="min-w-0 flex-1">{lineSpec(r)}</div>
                  </div>
                  {isKg ? (
                    <div className="flex items-end justify-between gap-2 rounded bg-slate-50 px-2 py-1.5">
                      <span className="text-[11px] text-slate-600">기준 <b className="font-mono">{r.item.kg ? `${num(r.item.kg.qtyKg)} kg` : '—'}</b> · MCQ <b className="font-mono">{r.item.kg?.mcqKg ? `${num(r.item.kg.mcqKg)} kg` : '—'}</b></span>
                      <span className="text-right"><span className="text-[10px] font-bold text-slate-500">판매가 / kg</span>{priceOf(r.cells[0])}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {MOQ_QUOTE_TIERS.map((t, k) => (
                        <div key={t.key} className={`rounded bg-slate-50 px-2 py-1.5 min-w-0 ${q.shownTiers.includes(t.key) ? '' : 'opacity-50'}`}>
                          <div className="text-[10px] font-bold text-slate-600 leading-tight">{t.key === MOQ_BASE_TIER_KEY ? '기본 단가 (MOQ~1,999)' : t.label}</div>
                          <div className="text-right">{priceOf(r.cells[k])}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {r.hasSub && <div className="space-y-1">{lineSub(r)}</div>}
                  <div className="flex items-center justify-end gap-1">{lineActions(r, i)}</div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-lg bg-white">
              <table className="w-full text-sm min-w-[860px]">
                <thead>
                  <tr className="text-left text-[11px] font-extrabold text-slate-500 bg-slate-50 border-b border-slate-200">
                    <th className="py-2 px-2 w-8 text-center">No</th>
                    <th className="py-2 px-2">ARTICLE · 스펙</th>
                    {isKg ? (
                      <><th className="py-2 px-2 w-28 text-right">기준 수량</th><th className="py-2 px-2 w-24 text-right">MCQ</th><th className="py-2 px-2 w-32 text-right">판매가 / kg</th></>
                    ) : MOQ_QUOTE_TIERS.map(t => (
                      <th key={t.key} className={`py-2 px-2 w-24 text-right ${q.shownTiers.includes(t.key) ? '' : 'text-slate-400'}`} title={q.shownTiers.includes(t.key) ? '판매가 / yd' : '견적서에는 안 나가는 구간 (아래 표에서 켜요)'}><EtcTierName t={t} /></th>
                    ))}
                    <th className="py-2 px-2 w-36 text-center">작업</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r, i) => (
                    <React.Fragment key={r.line.id}>
                      <tr className="hover:bg-slate-50/60 cursor-pointer" onClick={() => setEditing({ line: r.line, isNew: false })}>
                        <td className="py-2 px-2 text-center font-mono text-xs text-slate-400 align-top">{i + 1}</td>
                        <td className="py-2 px-2 align-top min-w-[240px]">{lineSpec(r)}</td>
                        {isKg && (
                          <>
                            <td className="py-2 px-2 text-right align-top font-mono text-xs text-slate-700 whitespace-nowrap">{r.item.kg ? <>{num(r.item.kg.qtyKg)} kg<div className="text-[10px] text-slate-500">≈ {num(r.item.kg.qtyYd)} YD</div></> : '—'}</td>
                            <td className="py-2 px-2 text-right align-top font-mono text-xs text-slate-700 whitespace-nowrap">{r.item.kg?.mcqKg ? `${num(r.item.kg.mcqKg)} kg` : '—'}</td>
                          </>
                        )}
                        {(isKg ? r.cells.slice(0, 1) : r.cells).map(cell => (
                          <td key={cell.key} className={`py-2 px-2 text-right align-top whitespace-nowrap ${isKg || q.shownTiers.includes(cell.key) ? '' : 'opacity-50'}`}>{priceOf(cell)}</td>
                        ))}
                        <td className="py-2 px-2 align-top" onClick={e => e.stopPropagation()}><div className="flex items-center justify-center gap-0.5">{lineActions(r, i)}</div></td>
                      </tr>
                      {r.hasSub && (
                        <tr className="!border-t-0">
                          <td />
                          <td colSpan={isKg ? 5 : MOQ_QUOTE_TIERS.length + 2} className="px-2 pb-2 space-y-1">{lineSub(r)}</td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 판매가 조건 · 견적서 */}
      {hasLines && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-800 flex flex-wrap items-center gap-1.5">판매가 — 견적서와 같은 계산
              <span className={`text-[10px] font-bold rounded px-1.5 py-0.5 border text-white ${isExport ? 'bg-emerald-600 border-emerald-600' : 'bg-blue-600 border-blue-600'}`}>{isExport ? '수출 $' : '내수 ₩'} · 견적 환율 ₩{num(rate)}</span>
              {rate !== nowRate && <span className="text-[11px] font-bold text-amber-700">지금 환율 ₩{num(nowRate)} — [현재 원가로 다시 계산]하면 바뀌어요</span>}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={resetMargins} title="매출이익율 · YD당 정액을 견적서 기본값으로" className={`${btn} bg-white text-slate-600 border-slate-300 hover:bg-slate-50`}><RotateCcw className="w-3 h-3" /> 기본값으로</button>
              <button type="button" onClick={reprice} title="견적 줄을 지금 원사 단가 · 원가 설정 · 환율로 다시 계산해요" className={`${btn} bg-white text-slate-700 border-slate-300 hover:bg-slate-50`}><RefreshCw className="w-3.5 h-3.5" /> 현재 원가로 다시 계산</button>
              {onExport && <ExportButtons label="견적서" unit={q.priceUnit} onPdf={() => doExport('pdf')} onExcel={() => doExport('excel')} />}
            </div>
          </div>
          <EtcMarginTable q={q} isExport={isExport} rate={rate} onPatch={patchQ} />
          {!isKg && (
            <SurchargeTableToggle checked={q.showSurchargeTable} onChange={v => patchQ({ showSurchargeTable: v })} testFee={quoteTestFeePerColor(quote)}
              chemIncluded={!q.excludeChem} chemParts={chemIncludedParts(quote, 'ko')} />
          )}
          <ExcludeToggles label="이 견적" visual={q.excludeVisual} chem={q.excludeChem} onChange={(field, value) => patchQ({ [field]: value })}
            note="누르면 원가에서 그 비용을 빼고, 견적서에 '미포함'으로 적혀요." />
          <p className="text-[11px] text-slate-500">
            {isKg
              ? '판매가 = kg당 기준원가 ÷ (1 − 이익율) + 정액(kg으로 환산) · 이익율 · 정액은 기준 수량이 든 구간 값을 써요. 견적서에는 품목마다 kg당 단가 하나만 나가요.'
              : '판매가 = 영업 기준원가 ÷ (1 − 매출이익율%) + YD당 정액. 견적서에는 단가만 나가고 원가 · 바꾼 내용은 안 나가요.'}
          </p>
        </div>
      )}

      {/* 완료 · 비고 */}
      <div className="mt-3 flex flex-col sm:flex-row gap-3">
        <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer select-none shrink-0 sm:pt-6">
          <input type="checkbox" checked={q.done} onChange={e => patchQ({ done: e.target.checked, ...(e.target.checked && !q.date ? { date: todayLocalISO() } : {}) })} className="w-4 h-4 accent-indigo-600" />
          견적서 보냄 (완료)
        </label>
        <div className="flex-1 min-w-0"><label className={lbl}>견적 비고 <span className="font-medium text-slate-400">우리만 봐요</span></label>
          <textarea value={q.note} onChange={e => patchQ({ note: e.target.value })} rows={2} placeholder="예) 타겟 단가 $9 — 재견적 필요" aria-label="견적 비고" className={`${inputCls} resize-y`} /></div>
      </div>

      {/* 창 */}
      {picker === 'fabric' && (
        <AddArticleModal isOpen onClose={() => setPicker(null)} fabrics={savedFabrics} yarnLibrary={yarnLibrary} existingFabricIds={[]}
          title="견적할 아티클 불러오기" hint="여러 개 고를 수 있어요. 하나만 고르면 바로 고치기 창이 열려요. (같은 아티클을 또 넣어도 돼요)"
          onConfirm={(fabrics) => { setPicker(null); addFabrics(fabrics); }} />
      )}
      {picker === 'temp' && (
        <TempSheetPickModal sheets={tempDesignSheets} buyerName={c.buyerName} onClose={() => setPicker(null)}
          onPick={(sheet) => { setPicker(null); addLines([etcLineFromTemp(sheet)], `가설계서 '${sheet.fabricName || '이름 없음'}'을 불러왔어요.`); }} />
      )}
      {editing && (
        <EtcLineModal key={editing.line.id} initial={editing.line} isNew={editing.isNew} counsel={c} q={q} rate={rate} ctx={ctx}
          onApply={applyLine} onClose={() => setEditing(null)} />
      )}
    </section>
  );
};
