import React, { useMemo, useState } from 'react';
import { Plus, FilePlus, ListChecks, Archive, RefreshCw, RotateCcw, Pencil, Copy, Trash2, ArrowUp, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { FabricPickerModal } from '../quote/FabricPickerModal';
import { DropMenu } from '../common/DropMenu';
import { FoldHead } from '../common/FoldHead';
import { Th, Td, TInput, TTextarea, TSelect } from '../design-sheet/SheetCells';
import { ExportButtons, ExcludeToggles, SurchargeLine, SurchargeTableToggle, GreigeRunningBadge } from '../quote/QuoteParts';
import { COST_WARNING_TITLE } from '../cost/CostWarnings';
import { useFoldPref } from '../../hooks/useFoldPref';
import { QUOTE_VALIDITY_OPTIONS, num, rateForMarket, rateLabel, todayLocalISO } from '../../utils/helpers';
import { MOQ_BASE_TIER_KEY, MOQ_QUOTE_TIERS, SALES_CHANNELS, SALES_CHANNEL_WHOLESALE } from '../../constants/quote';
import {
  chemIncludedParts, formatQuotePrice, isGreigeRunningItem, itemSurcharges, quoteTestFeePerColor, tierPriceInversion,
} from '../../utils/quoteModel';
import { noteRows, quoteValidUntilText } from '../../utils/counselModel';
import {
  ETC_UNITS, blankEtcQuote, buildEtcQuote, duplicateEtcLine, etcChanges, etcLineFromFabric, etcLineFromTemp, etcLinesToPrice, etcMarketOf, etcPriceCells,
  etcQuoteFileName, etcYarnText, hasEtcQuote, makeBlankEtcLine, moveEtcLineUp, priceEtcLine, putEtcLine, removeEtcLine, repriceEtcQuote,
} from '../../utils/etcQuoteModel';
import { TempSheetPickModal } from './CounselPickers';
import { CounselSection } from './CounselParts';
import { COUNSEL_FOLD_KEYS, CT, INFO_GRID, MINI_BTN, MINI_MAIN, MINI_PLAIN } from './counselTableStyle';
import { EtcLineModal } from './EtcLineModal';
import { EtcChangeChips, EtcMarginTable } from './EtcQuoteParts';

// ============================================================
// 고객 상담 — '원단기타견적' 칸 (2026-12-28 대표님 요청 — 예전 '견적'(견적서 연결) 자리, 가설계서 대신)
//  줄 넣기 [+ 견적 넣기 ▾]: 아티클 불러오기(견적서와 같은 창 — 줄마다 [추가], 하나만 넣고 닫으면 바로 고치기 창) · 상담 원단 불러오기 · 새 스펙으로 · 예전 가설계서에서
//  줄마다 [고치기] = EtcLineModal — 원사 단가 · 편직비 · 염가공료 · 폭 · 중량 · 원사 … 이 견적에만
//  2026-12-29 컴팩트: 견적 줄 = 한 줄(Article · 폭 · GSM · 단가 4개), ▸를 누르면 원사 · 기준원가 · 바꾼 것 · 서차지 ·
//   이익율 · 정액 · 서차지 표 · 제외는 '판매가 조건' 한 줄로 접음 (요약은 늘 보임) · 경고(원가 확인 · 단가 뒤집힘 · 다시 계산)는 접혀도 보임
//  견적서 PDF · 엑셀은 영업 ▾ 견적서와 같은 양식 (onExport(quote, 'pdf' | 'excel', fileName))
//  단가는 넣을 때 고정 — [현재 원가로 다시 계산]을 누를 때만 지금 원가 · 환율로 (견적서와 같은 원칙)
//  계산은 utils/etcQuoteModel · docs/counsel.md
// ============================================================

const UNIT_LABELS = { YD: 'YD', M: 'M (PDF · 엑셀만)', KG: 'KG (kg당 단가 하나)' };
const tierName = (t) => (t.key === MOQ_BASE_TIER_KEY ? '기본 단가' : t.label);
const tag = 'shrink-0 inline-flex items-center gap-0.5 rounded border px-1 text-[10px] leading-4 font-bold whitespace-nowrap';
// 구간마다 같으면 하나로 ('25%'), 다르면 이어서 ('30 · 25 · 20 · 20%')
const tierValues = (map, fmt = (v) => v) => {
  const list = MOQ_QUOTE_TIERS.map(t => Number(map[t.key]) || 0);
  return list.every(v => v === list[0]) ? `${fmt(list[0])}` : list.map(fmt).join(' · ');
};

export const EtcQuoteSection = ({ c, setC, fold, savedFabrics = [], fabricMap, yarnLibrary = [], exchangeRates, costSettings, tempDesignSheets = [], onExport, showToast = () => {} }) => {
  const [picker, setPicker] = useState(null);     // 'fabric' | 'temp'
  const [picked, setPicked] = useState([]);       // 추가 창에서 이번에 넣은 줄 [{ id, fabricId }]
  const [editing, setEditing] = useState(null);   // { line, isNew }
  const [openLines, setOpenLines] = useState(() => new Set());   // ▸ 펼친 견적 줄
  const condFold = useFoldPref(COUNSEL_FOLD_KEYS.quoteCond);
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
    fold.setOpen(true);
    showToast(note, 'success');
  };
  const addFabrics = (fabrics) => addLines(fabrics.map(etcLineFromFabric), `견적에 아티클 ${fabrics.length}개를 불러왔어요.`);
  // 아티클 불러오기 창 — [추가]마다 바로 견적 줄로 (같은 아티클을 조건만 바꿔 여러 번 넣을 수 있음)
  const pickFabrics = (fabrics) => {
    const lines = fabrics.map(f => priceEtcLine(etcLineFromFabric(f), { market, rate }, ctx));
    setQ(prev => lines.reduce((acc, l) => putEtcLine(acc, l, rate), prev));
    setPicked(prev => [...prev, ...lines.map((l, i) => ({ id: l.id, fabricId: String(fabrics[i].id) }))]);
    fold.setOpen(true);
  };
  const unpickFabric = (fabricId) => {
    const last = picked.filter(p => p.fabricId === String(fabricId)).at(-1);
    if (!last) return;
    setQ(prev => removeEtcLine(prev, last.id));
    setPicked(prev => prev.filter(p => p.id !== last.id));
  };
  const pickedCounts = picked.reduce((m, p) => m.set(p.fabricId, (m.get(p.fabricId) || 0) + 1), new Map());
  const closePicker = () => {
    setPicker(null);
    if (!picked.length) return;
    const only = picked.length === 1 ? q.items.find(l => l.id === picked[0].id) : null;
    if (only) setEditing({ line: only, isNew: false });   // 하나만 넣으면 바로 고치기 창으로 (세부 조정이 목적이라)
    showToast(`견적에 아티클 ${picked.length}개를 불러왔어요.`, 'success');
  };
  const inQuote = new Set(q.items.map(l => l.fabricId).filter(Boolean));
  const counselFabrics = c.fabrics.map(r => fabricMap.get(String(r.fabricId))).filter(f => f && !inQuote.has(String(f.id)));
  const applyLine = (line) => {
    setQ(prev => putEtcLine(prev, line, rate));
    fold.setOpen(true);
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

  const toggleLine = (id) => setOpenLines(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // ── 견적 줄 (PC 표 · 휴대폰 카드가 같이 씀)
  const rows = q.items.map((line, i) => {
    const item = quote.items[i];
    return {
      line, item, cells: etcPriceCells(item, quote, line), changes: etcChanges(line, { yarnLibrary, costSettings }),
      inversion: isKg ? '' : tierPriceInversion(item, quote), warnings: item.costWarnings || [],
    };
  });
  const shownOn = (cell) => isKg || q.shownTiers.includes(cell.key);
  const baseMoved = (cell) => cell.originBase !== null && cell.originBase !== cell.base;
  // 접혀 있어도 보이는 표시 — 경고 · 바꾼 것
  const lineFlags = ({ line, item, changes, inversion, warnings }) => (
    <>
      {isGreigeRunningItem(item) && <GreigeRunningBadge />}
      {line.fabricId && !fabricMap.has(line.fabricId) && <span className={`${tag} bg-red-50 border-red-200 text-red-600`} title="원단 관리에서 지워진 원단 — 이 견적은 불러온 값으로 그대로 계산돼요">원단 없음</span>}
      {warnings.length > 0 && <span className={`${tag} bg-red-50 border-red-200 text-red-600`} title={`${COST_WARNING_TITLE}: ${warnings.join(' / ')}`}><AlertTriangle className="w-3 h-3" /> 원가 확인</span>}
      {inversion && <span className={`${tag} bg-amber-50 border-amber-200 text-amber-800`} title={`수량이 많은데 더 비싸요: ${inversion}`}><AlertTriangle className="w-3 h-3" /> 단가 뒤집힘</span>}
      {changes.length > 0 && <span className={`${tag} bg-sky-50 border-sky-200 text-sky-800`} title={changes.map(ch => `${ch.label}: ${ch.from} → ${ch.to}`).join('\n')}>바꾼 것 {changes.length}</span>}
    </>
  );
  // 펼친 내용
  const lineDetail = ({ line, item, cells, changes, inversion, warnings }) => (
    <div className="space-y-1 text-[11px] text-slate-600">
      <div><b className="text-slate-500">원사</b> {etcYarnText(line.yarns, yarnLibrary) || '—'} <span className="text-slate-400">·</span> <span className="font-mono">{num(item.gYd)} g/YD</span></div>
      <div className="flex flex-wrap gap-x-3">
        <b className="text-slate-500">기준원가</b>
        {(isKg ? cells.slice(0, 1) : cells).map((cell, k) => (
          <span key={cell.key} className="whitespace-nowrap">{isKg ? 'kg당' : tierName(MOQ_QUOTE_TIERS[k])}{' '}
            <span className="font-mono">{baseMoved(cell) && <><span className="line-through text-slate-400">{money(cell.originBase)}</span> → </>}<b className="text-slate-700">{money(cell.base)}</b></span></span>
        ))}
      </div>
      <EtcChangeChips changes={changes} max={8} />
      {line.memo && <div><b className="text-slate-500">메모</b> {line.memo}</div>}
      {!isKg && line.priced?.market === market && <SurchargeLine sur={itemSurcharges(item, quote)} currency={quote.currency} unit="YD" warnings={item.smallLot?.warnings} testSeparate={!q.excludeChem} emptyText="원단 MOQ · MCQ를 계산하지 못했어요 — 원사 · 원가 칸을 확인해 주세요." />}
      {inversion && <div className="font-bold text-amber-700">수량이 많은데 더 비싸요: {inversion}</div>}
      {warnings.length > 0 && <div className="font-bold text-red-600">{COST_WARNING_TITLE}: {warnings.join(' / ')}</div>}
    </div>
  );
  const lineActions = ({ line, item }, i) => (
    <>
      <button type="button" onClick={() => setEditing({ line, isNew: false })} className="h-5 px-1.5 text-[11px] font-bold rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 flex items-center gap-0.5 whitespace-nowrap"><Pencil className="w-3 h-3" /> 고치기</button>
      <button type="button" onClick={() => setQ(prev => moveEtcLineUp(prev, line.id))} disabled={i === 0} title="위로 (견적서에 이 순서로 나가요)" className={`${CT.icon} hover:text-slate-700 hover:bg-slate-100`}><ArrowUp className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => copyLine(line)} title="같은 줄 하나 더 — 조건만 바꿔 비교 견적" className={`${CT.icon} hover:text-indigo-600 hover:bg-indigo-50`}><Copy className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => removeLine(line, item.article || `${i + 1}번`)} title="빼기" className={`${CT.icon} hover:text-red-600 hover:bg-red-50`}><Trash2 className="w-3.5 h-3.5" /></button>
    </>
  );
  const openBtn = (id, label) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); toggleLine(id); }} aria-expanded={openLines.has(id)} aria-label={`${label} ${openLines.has(id) ? '접기' : '펼치기'}`} title="원사 · 기준원가 · 바꾼 것 · 서차지"
      className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 align-middle">
      {openLines.has(id) ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
    </button>
  );
  const colCount = 6 + (isKg ? 3 : MOQ_QUOTE_TIERS.length) + 1;

  // ── 제목 줄 (접혀 있어도 보임)
  const warnN = rows.filter(r => r.warnings.length > 0).length;
  const status = (
    <>
      {hasEtcQuote(q) && (q.done ? <span className="text-[11px] font-bold text-slate-500">완료</span> : <span className="text-[11px] font-extrabold text-amber-600">미완료</span>)}
      {stale.length > 0 && <span className={`${tag} bg-amber-50 border-amber-200 text-amber-800`}>다시 계산 필요 {stale.length}</span>}
      {warnN > 0 && <span className={`${tag} bg-red-50 border-red-200 text-red-600`}>원가 확인 {warnN}</span>}
    </>
  );
  const summary = rows.map(({ item, cells }) => `${item.article || '(이름 없음)'} ${money(cells[0]?.price)}${isKg ? '/kg' : ''}`).join(' · ');
  const addItems = [
    { key: 'fabric', icon: Plus, tone: 'text-indigo-700', label: '아티클 불러오기', desc: '원단 관리에서 골라 원사 · 편직비 · 폭 · 중량을 이 견적에만 바꿔요', onPick: () => { setPicked([]); setPicker('fabric'); } },
    { key: 'counsel', icon: ListChecks, tone: 'text-indigo-700', label: `상담 원단 불러오기${counselFabrics.length ? ` (${counselFabrics.length})` : ''}`, disabled: !counselFabrics.length,
      desc: counselFabrics.length ? '위 상담 원단을 그대로 (이미 견적에 있는 원단은 빼고)' : '불러올 상담 원단이 없어요', onPick: () => addFabrics(counselFabrics) },
    { key: 'new', icon: FilePlus, tone: 'text-indigo-700', label: '새 스펙으로', desc: '없는 원단 — 원단명 · 폭 · 중량 · 원사를 직접 적어 원가를 내요', onPick: () => setEditing({ line: makeBlankEtcLine(), isNew: true }) },
    tempDesignSheets.length > 0 && { key: 'temp', icon: Archive, tone: 'text-slate-700', label: '예전 가설계서에서', desc: '예전에 저장한 가설계서의 스펙 · 원가', onPick: () => setPicker('temp') },
  ];
  const wholesale = q.salesChannel === SALES_CHANNEL_WHOLESALE;
  const condSummary = [
    `이익율 ${tierValues(q.marginRate)}%`,
    wholesale ? '정액 없음 (도매상)' : `정액 ${tierValues(q.marginAdd, v => `₩${num(v)}`)}`,
    !isKg && q.shownTiers.length < MOQ_QUOTE_TIERS.length && `견적서 구간 ${q.shownTiers.length}개만`,
    !isKg && (q.showSurchargeTable ? '서차지 표 넣음' : '서차지 표 안 넣음'),
    q.excludeVisual && '외관검사 제외', q.excludeChem && '시험성적서 제외',
    `견적 환율 ₩${num(rate)}`,
  ].filter(Boolean).join(' · ');

  return (
    <>
    <CounselSection fold={fold} title="원단기타견적" count={q.items.length} status={status} summary={summary}
      actions={(
        <>
          <DropMenu items={addItems} title="견적 넣기" width={300} className={`${MINI_BTN} ${MINI_MAIN}`}><Plus className="w-3 h-3" /> 견적 넣기</DropMenu>
          {hasLines && onExport && <ExportButtons compact label="견적서" unit={q.priceUnit} onPdf={() => doExport('pdf')} onExcel={() => doExport('excel')} />}
        </>
      )}>
      {/* 견적 정보 */}
      <div className={INFO_GRID}>
        <Th>견적일</Th>
        <Td sm={3}><TInput type="date" value={q.date} onChange={e => patchQ({ date: e.target.value })} aria-label="견적일" className="font-mono" /></Td>
        <Th title={validUntil ? `~ ${validUntil}까지` : undefined}>유효기간</Th>
        <Td>
          <TSelect value={q.validityOption} onChange={e => patchQ({ validityOption: e.target.value })} aria-label="유효기간" title={validUntil ? `~ ${validUntil}까지` : undefined}>
            {QUOTE_VALIDITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </TSelect>
        </Td>
        <Th auto={!!c.contact} title="견적서 ATTN 칸 — 비우면 위 담당자가 나가요">받는 사람</Th>
        <Td><TInput auto={!!c.contact} value={q.attention} onChange={e => patchQ({ attention: e.target.value })} placeholder={c.contact ? `= ${c.contact}` : 'ATTN'} aria-label="받는 사람" /></Td>
        <Th>견적 단위</Th>
        <Td>
          <TSelect value={q.priceUnit} onChange={e => patchQ({ priceUnit: e.target.value })} aria-label="견적 단위" title="YD: 구간 4개 단가 · M: PDF · 엑셀만 M로 바꿔 나가요 · KG: 품목마다 기준 수량(kg) 하나, kg당 단가 하나"
            className={q.priceUnit === 'YD' ? '' : 'font-bold text-teal-700'}>
            {ETC_UNITS.map(u => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
          </TSelect>
        </Td>
        <Th>거래 구분</Th>
        <Td>
          <TSelect value={q.salesChannel} onChange={e => patchQ({ salesChannel: e.target.value })} aria-label="거래 구분" title={SALES_CHANNELS.map(ch => `${ch.label}: ${ch.hint}`).join(' · ')} className={wholesale ? 'font-bold text-orange-600' : ''}>
            {SALES_CHANNELS.map(ch => <option key={ch.key} value={ch.key}>{ch.label}</option>)}
          </TSelect>
        </Td>
        <Th>견적서 보냄</Th>
        <Td sm={3}>
          <label className="w-full h-full min-h-[32px] px-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
            <input type="checkbox" checked={q.done} onChange={e => patchQ({ done: e.target.checked, ...(e.target.checked && !q.date ? { date: todayLocalISO() } : {}) })} className="w-3.5 h-3.5 accent-indigo-600" /> 완료
          </label>
        </Td>
        <Th title="우리만 봐요 — 견적서에 안 나가요">견적 비고</Th>
        <Td span={3}><TTextarea value={q.note} onChange={e => patchQ({ note: e.target.value })} rows={noteRows(q.note)} placeholder="우리만 봐요 — 예) 타겟 단가 $9, 재견적 필요" aria-label="견적 비고" className="!min-h-[32px] block" /></Td>
      </div>

      {/* 견적 줄 */}
      <div className="mt-2">
        {!hasLines ? (
          <div className="py-3 px-2 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded">[견적 넣기 ▾]로 견적할 원단을 넣어요. 고친 값은 이 견적에만 쓰고 원단 관리 · 설계서는 안 바뀌어요.</div>
        ) : (
          <>
            {stale.length > 0 && (
              <div className="mb-1.5 flex flex-wrap items-center gap-2 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-900">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> 내수/수출이 바뀌어서 단가를 다시 계산해야 하는 줄이 {stale.length}개 있어요.
                <button type="button" onClick={reprice} className={`${MINI_BTN} bg-amber-600 text-white border-amber-600 hover:bg-amber-700`}><RefreshCw className="w-3 h-3" /> 다시 계산</button>
              </div>
            )}
            {/* 휴대폰 — 줄마다 카드 (단가가 옆으로 밀려 안 보이지 않게) */}
            <div className="sm:hidden border border-slate-200 divide-y divide-slate-200">
              {rows.map((r, i) => (
                <div key={r.line.id} className="p-2 space-y-1.5">
                  <div className="flex items-start gap-1" onClick={() => setEditing({ line: r.line, isNew: false })}>
                    {openBtn(r.line.id, r.item.article)}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1"><b className="font-mono text-xs text-slate-800">{r.item.article || '(이름 없음)'}</b>{lineFlags(r)}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.item.itemName} <span className="font-mono">{r.line.cost.widthCut || '-'}/{r.line.cost.widthFull || '-'}" · {r.line.cost.gsm || '-'} GSM</span></div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-center">
                    {isKg ? (
                      <>
                        <span><span className="block text-[10px] text-slate-500">기준 수량</span><b className="font-mono text-xs">{r.item.kg ? `${num(r.item.kg.qtyKg)}kg` : '—'}</b></span>
                        <span><span className="block text-[10px] text-slate-500">MCQ</span><b className="font-mono text-xs">{r.item.kg?.mcqKg ? `${num(r.item.kg.mcqKg)}kg` : '—'}</b></span>
                        <span className="col-span-2"><span className="block text-[10px] text-slate-500">판매가 / kg</span><b className="font-mono text-xs text-emerald-800">{money(r.cells[0].price)}</b></span>
                      </>
                    ) : r.cells.map((cell, k) => (
                      <span key={cell.key} className={shownOn(cell) ? '' : 'opacity-50'}><span className="block text-[10px] text-slate-500">{tierName(MOQ_QUOTE_TIERS[k])}</span><b className="font-mono text-xs text-emerald-800">{money(cell.price)}</b></span>
                    ))}
                  </div>
                  {openLines.has(r.line.id) && lineDetail(r)}
                  <div className="flex items-center justify-end gap-0.5">{lineActions(r, i)}</div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto border border-slate-200">
              <table className="w-full table-fixed min-w-[830px] text-left">
                <thead>
                  <tr className={CT.headRow}>
                    <th className="w-[26px]" />
                    <th className="px-1 py-1 w-7 text-center">No</th>
                    <th className="px-1.5 py-1 w-[120px] 2xl:w-[190px]">ARTICLE</th>
                    <th className="px-1.5 py-1 whitespace-nowrap">원단명</th>
                    <th className="px-1.5 py-1 w-[70px] 2xl:w-[76px] whitespace-nowrap">폭 (내/외)</th>
                    <th className="px-1.5 py-1 w-[48px] text-right">GSM</th>
                    {isKg ? (
                      <><th className="px-1.5 py-1 w-[92px] text-right">기준 수량</th><th className="px-1.5 py-1 w-[80px] text-right">MCQ</th><th className="px-1.5 py-1 w-[96px] text-right">판매가 / kg</th></>
                    ) : MOQ_QUOTE_TIERS.map(t => (
                      <th key={t.key} className={`px-1.5 py-1 w-[70px] 2xl:w-[78px] text-right whitespace-nowrap ${q.shownTiers.includes(t.key) ? '' : 'text-slate-400'}`}
                        title={`판매가 / yd${t.key === MOQ_BASE_TIER_KEY ? ' · MOQ~1,999YD' : ''}${q.shownTiers.includes(t.key) ? '' : ' — 견적서에는 안 나가는 구간 (판매가 조건에서 켜요)'}`}>{tierName(t)}</th>
                    ))}
                    <th className="px-1.5 py-1 w-[138px] 2xl:w-[146px]" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const open = openLines.has(r.line.id);
                    return (
                      <React.Fragment key={r.line.id}>
                        <tr className={`${CT.row} ${open ? 'bg-indigo-50/40' : ''}`} onClick={() => setEditing({ line: r.line, isNew: false })}>
                          <td className="p-0 text-center">{openBtn(r.line.id, r.item.article)}</td>
                          <td className="px-1 py-1 text-center font-mono text-[10px] text-slate-400">{i + 1}</td>
                          <td className={CT.td}><div className="font-mono font-extrabold text-xs text-slate-800 truncate" title={r.item.article}>{r.item.article || '(이름 없음)'}</div></td>
                          <td className={CT.td}><div className="flex items-center gap-1 min-w-0"><span className="text-xs text-slate-700 truncate" title={r.item.itemName}>{r.item.itemName}</span>{lineFlags(r)}</div></td>
                          <td className={`${CT.td} ${CT.mono}`}>{r.line.cost.widthCut || '-'}/{r.line.cost.widthFull || '-'}"</td>
                          <td className={`${CT.td} ${CT.mono} text-right`}>{r.line.cost.gsm || '-'}</td>
                          {isKg && (
                            <>
                              <td className={`${CT.td} ${CT.mono} text-right`} title={r.item.kg ? `≈ ${num(r.item.kg.qtyYd)} YD` : undefined}>{r.item.kg ? `${num(r.item.kg.qtyKg)} kg` : '—'}</td>
                              <td className={`${CT.td} ${CT.mono} text-right`}>{r.item.kg?.mcqKg ? `${num(r.item.kg.mcqKg)} kg` : '—'}</td>
                            </>
                          )}
                          {(isKg ? r.cells.slice(0, 1) : r.cells).map(cell => (
                            <td key={cell.key} className={`${CT.td} text-right font-mono font-extrabold text-xs text-emerald-800 whitespace-nowrap ${shownOn(cell) ? '' : 'opacity-50'}`}
                              title={`기준원가 ${baseMoved(cell) ? `${money(cell.originBase)} → ` : ''}${money(cell.base)}`}>{money(cell.price)}</td>
                          ))}
                          <td className="p-0" onClick={e => e.stopPropagation()}><div className="flex items-center justify-center gap-0.5">{lineActions(r, i)}</div></td>
                        </tr>
                        {open && <tr className={CT.open}><td colSpan={colCount} className="py-1.5 pl-9 pr-3">{lineDetail(r)}</td></tr>}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 판매가 조건 — 한 줄로 접음 */}
      {hasLines && (
        <div className="mt-2 border border-slate-200 rounded">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1 bg-slate-50/80">
            <div className="flex-1 min-w-[200px]">
              <FoldHead open={condFold.open} onToggle={condFold.toggle} title="판매가 조건" titleCls="text-xs font-extrabold text-slate-700 whitespace-nowrap shrink-0" className="!flex-nowrap overflow-hidden min-h-[24px]"
                summary={<span className="text-[11px] text-slate-600 truncate min-w-0" title={condSummary}>{condSummary}</span>} />
            </div>
            {rate !== nowRate && <span className="text-[11px] font-bold text-amber-700 whitespace-nowrap" title="[현재 원가로 다시 계산]하면 지금 환율로 바뀌어요">지금 환율 ₩{num(nowRate)}</span>}
            <button type="button" onClick={reprice} title="견적 줄을 지금 원사 단가 · 원가 설정 · 환율로 다시 계산해요" className={`${MINI_BTN} ${MINI_PLAIN}`}><RefreshCw className="w-3 h-3" /> 현재 원가로 다시 계산</button>
          </div>
          {condFold.open && (
            <div className="p-2 border-t border-slate-200 grid 2xl:grid-cols-2 gap-2 items-start">
              <EtcMarginTable q={q} isExport={isExport} rate={rate} onPatch={patchQ} />
              <div className="space-y-1.5 min-w-0">
                {!isKg && (
                  <SurchargeTableToggle checked={q.showSurchargeTable} onChange={v => patchQ({ showSurchargeTable: v })} testFee={quoteTestFeePerColor(quote)}
                    chemIncluded={!q.excludeChem} chemParts={chemIncludedParts(quote, 'ko')} />
                )}
                <ExcludeToggles label="이 견적" visual={q.excludeVisual} chem={q.excludeChem} onChange={(field, value) => patchQ({ [field]: value })}
                  note="누르면 원가에서 그 비용을 빼고, 견적서에 '미포함'으로 적혀요." />
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-slate-500 leading-snug">
                    {isKg
                      ? '판매가 = kg당 기준원가 ÷ (1 − 이익율) + 정액(kg으로 환산). 이익율 · 정액은 기준 수량이 든 구간 값을 써요.'
                      : '판매가 = 영업 기준원가 ÷ (1 − 매출이익율%) + YD당 정액. 견적서에는 단가만 나가요.'}
                  </p>
                  <button type="button" onClick={resetMargins} title="매출이익율 · YD당 정액을 견적서 기본값으로" className={`${MINI_BTN} ${MINI_PLAIN} shrink-0`}><RotateCcw className="w-3 h-3" /> 기본값으로</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </CounselSection>

    {/* 창 — 접는 칸 밖에 (칸이 접혀 있어도 [견적 넣기 ▾]에서 고르면 떠야 해서) */}
    {picker === 'fabric' && (
      <FabricPickerModal isOpen repeat onClose={closePicker} fabrics={savedFabrics} yarnLibrary={yarnLibrary} existingFabricIds={[...inQuote]} counts={pickedCounts}
        title="견적할 아티클 불러오기" hint="하나만 넣고 [완료]하면 바로 고치기 창이 열려요."
        onPick={(id) => pickFabrics([fabricMap.get(String(id))])} onUnpick={unpickFabric} onPickAll={pickFabrics} />
    )}
    {picker === 'temp' && (
      <TempSheetPickModal sheets={tempDesignSheets} buyerName={c.buyerName} onClose={() => setPicker(null)}
        onPick={(sheet) => { setPicker(null); addLines([etcLineFromTemp(sheet)], `가설계서 '${sheet.fabricName || '이름 없음'}'을 불러왔어요.`); }} />
    )}
    {editing && (
      <EtcLineModal key={editing.line.id} initial={editing.line} isNew={editing.isNew} counsel={c} q={q} rate={rate} ctx={ctx}
        onApply={applyLine} onClose={() => setEditing(null)} />
    )}
    </>
  );
};
