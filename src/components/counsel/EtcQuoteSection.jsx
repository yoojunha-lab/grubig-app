import React, { useMemo, useState } from 'react';
import { Plus, FilePlus, ListChecks, Archive, RefreshCw, Pencil, Copy, Trash2, ArrowUp, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { FabricPickerModal } from '../quote/FabricPickerModal';
import { DropMenu } from '../common/DropMenu';
import { Th, Td, TInput, TTextarea, TSelect } from '../design-sheet/SheetCells';
import { ExportButtons, SurchargeLine, ToggleButton, GreigeRunningBadge } from '../quote/QuoteParts';
import { COST_WARNING_TITLE } from '../cost/CostWarnings';
import { QUOTE_VALIDITY_OPTIONS, num, rateForMarket, rateLabel, todayLocalISO } from '../../utils/helpers';
import { MOQ_BASE_TIER_KEY, MOQ_QUOTE_TIERS, SALES_CHANNELS, SALES_CHANNEL_WHOLESALE } from '../../constants/quote';
import {
  chemIncludedParts, formatQuotePrice, formatUnitPrice, getKgRate, getSingleRate, getTierAddRaw, isGreigeRunningItem, isSinglePriceQuote, itemSurcharges, quoteTestFeePerColor, quoteUnit,
  tierPriceInversion, toUnitQty,
} from '../../utils/quoteModel';
import { noteRows, quoteValidUntilText } from '../../utils/counselModel';
import {
  ETC_PRICE_MODES, ETC_UNITS, appendEtcLines, applyEtcCondToAll, buildEtcQuote, duplicateEtcLine, etcChanges, etcHeadPrice, etcLineFromFabric, etcLineFromTemp, etcLinesToPrice, etcMarketOf, etcPriceCells,
  etcQuoteFileName, etcQuoteRate, etcYarnText, fabricsNotInQuote, hasEtcQuote, inheritEtcCond, makeBlankEtcLine, moveEtcLineUp, putEtcLine, removeEtcLine, repriceEtcQuote,
} from '../../utils/etcQuoteModel';
import { TempSheetPickModal } from './CounselPickers';
import { CounselSection } from './CounselParts';
import { CT, INFO_GRID, MINI_BTN, MINI_MAIN, MINI_PLAIN } from './counselTableStyle';
import { EtcLineModal } from './EtcLineModal';
import { EtcChangeChips } from './EtcQuoteParts';

// ============================================================
// 고객 상담 — '원단기타견적' 칸 (2026-12-28 대표님 요청 — 예전 '견적'(견적서 연결) 자리, 가설계서 대신)
//  줄 넣기 [+ 견적 넣기 ▾]: 아티클 불러오기(견적서와 같은 창 — 줄마다 [추가], 하나만 넣고 닫으면 바로 고치기 창) · 상담 원단 불러오기 · 새 스펙으로 · 예전 가설계서에서
//  줄마다 [고치기] = EtcLineModal — 원사 단가 · 편직비 · 염가공료 · 폭 · 중량 · 원사 … 이 견적에만
//  2026-12-29 컴팩트: 견적 줄 = 한 줄(Article · 폭 · GSM · 단가 4개), ▸를 누르면 원사 · 기준원가 · 바꾼 것 · 서차지 ·
//   경고(원가 확인 · 단가 뒤집힘 · 다시 계산)는 접혀도 보임
//  2026-12-29 (5): 이익율 · 정액 · 견적서에 넣을 구간은 견적 줄 창 안에서 품목마다 (예전 '판매가 조건' 칸은 없앰) ·
//   여기에는 견적서 한 장에 하나인 것만 — [서차지 표 넣기] · [외관검사 제외] · [시험성적서 제외] 버튼 · 견적 비고는 맨 아래 한 줄 전체
//  2026-12-30 단가 방식 [구간 단가 / 단일단가]: 단일단가면 줄마다 MOQ · MCQ · 컬러 수 · 단가 하나 (견적서 단위 YD · M로 보임), 서차지 표 없음. kg 견적은 원래 단가 하나
//   칸 자리를 내려고 '견적서 보냄' 체크는 제목 줄로 (스와치 발송 [발송 완료]와 같은 자리)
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
  const q = c.etcQuote;
  const market = etcMarketOf(c.marketType);
  const isKg = q.priceUnit === 'KG';
  const ctx = useMemo(() => ({ yarnLibrary, exchangeRates, costSettings }), [yarnLibrary, exchangeRates, costSettings]);
  const nowRate = rateForMarket(exchangeRates, market);
  const rate = etcQuoteRate(q, market, exchangeRates);
  const setQ = (fn) => setC(prev => ({ ...prev, etcQuote: fn(prev.etcQuote) }));
  const patchQ = (p) => setQ(prev => ({ ...prev, ...p }));

  const quote = buildEtcQuote(c);
  const money = (v) => formatQuotePrice(v, quote.currency);
  const isSingle = isSinglePriceQuote(quote);
  const isOne = isKg || isSingle;   // 품목마다 단가 하나
  const unit = quoteUnit(quote);
  const oneMoney = (v) => (isSingle ? formatUnitPrice(v, quote, quote.currency) : money(v));   // 단일단가는 견적서 단위로 (M 견적서면 M당)
  const onePer = isKg ? 'kg' : unit === 'M' ? 'M' : 'yd';
  const ydQuote = { ...quote, priceUnit: 'YD' };   // 구간 단가는 화면이 늘 YD (M는 PDF · 엑셀만) — 서차지 · 단가 뒤집힘도 표와 같은 YD 숫자로
  const stale = etcLinesToPrice(c);
  const marketMoved = stale.some(l => l.priced?.market !== market);
  const validUntil = quoteValidUntilText(q);
  const hasLines = q.items.length > 0;

  // ── 줄 넣기 ──
  const addLines = (lines, note) => {
    if (!lines.length) return;
    const next = appendEtcLines(q, lines, { market, rate }, ctx);
    setQ(() => next);
    // 하나만 넣으면 바로 고치기 창으로 (세부 조정이 목적이라)
    if (lines.length === 1) setEditing({ line: next.items.at(-1), isNew: false });
    fold.setOpen(true);
    showToast(note, 'success');
  };
  const addFabrics = (fabrics) => addLines(fabrics.map(etcLineFromFabric), `견적에 아티클 ${fabrics.length}개를 불러왔어요.`);
  // 아티클 불러오기 창 — [추가]마다 바로 견적 줄로 (같은 아티클을 조건만 바꿔 여러 번 넣을 수 있음)
  const pickFabrics = (fabrics) => {
    const lines = fabrics.map(etcLineFromFabric);
    setQ(prev => appendEtcLines(prev, lines, { market, rate }, ctx));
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
  const counselFabrics = fabricsNotInQuote(q, c.fabrics.map(r => fabricMap.get(String(r.fabricId))));
  // toAll: 창에서 [모든 품목에 똑같이]를 켜고 넣음 — 이 품목의 이익율 · 정액 · 구간을 다른 품목에도
  const applyLine = (line, toAll) => {
    setQ(prev => { const next = putEtcLine(prev, line, rate); return toAll ? applyEtcCondToAll(next, line, { market, rate }, ctx) : next; });
    fold.setOpen(true);
    showToast(`${toAll ? `견적에 넣고, ${isSingle ? 'MOQ · MCQ · 컬러 수 · 이익율 · 정액' : '이익율 · 정액 · 구간'}을 모든 품목에 똑같이 맞췄어요.` : '견적에 넣었어요.'} 상담 [저장]을 눌러야 저장돼요.`, 'success');
  };
  const copyLine = (line) => setQ(prev => putEtcLine(prev, duplicateEtcLine(line), rate));
  const removeLine = (line, label) => { if (window.confirm(`견적에서 '${label}' 줄을 뺄까요? (저장해야 반영돼요)`)) setQ(prev => removeEtcLine(prev, line.id)); };
  const reprice = () => {
    if (!stale.length && !window.confirm(`견적 ${q.items.length}줄을 지금 원사 단가 · 원가 설정 · 환율(${rateLabel(market)} ₩${num(nowRate)})로 다시 계산할까요?\n고친 스펙 · 단가 · 이익율은 그대로예요.`)) return;
    setQ(prev => repriceEtcQuote(prev, market, ctx));
    showToast('지금 원가로 다시 계산했어요. 상담 [저장]을 눌러야 저장돼요.', 'success');
  };
  const doExport = (kind) => onExport?.(quote, kind, etcQuoteFileName(quote));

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
      inversion: isOne ? '' : tierPriceInversion(item, ydQuote), warnings: item.costWarnings || [],
    };
  });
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
  // 이익율 · 정액 · 견적서에 넣는 구간 — 품목마다 (펼친 줄에)
  const wholesale = q.salesChannel === SALES_CHANNEL_WHOLESALE;
  const oneAdd = (line, own, tierKey) => (wholesale ? '정액 없음 (도매상)' : `정액 YD당 ₩${num(own === '' ? getTierAddRaw({ marginAdd: line.marginAdd }, tierKey || MOQ_BASE_TIER_KEY) : own)}`);
  const condText = (line, item) => (isKg ? [`이익율 ${getKgRate(item, quote)}%`, oneAdd(line, line.kgAdd, item.kg?.tierKey)]
    : isSingle ? [`이익율 ${getSingleRate(item, quote)}%`, oneAdd(line, line.single.add, item.single?.tierKey)] : [
    `이익율 ${tierValues(line.marginRate)}%`,
    wholesale ? '정액 없음 (도매상)' : `정액 ${tierValues(line.marginAdd, v => `₩${num(v)}`)}`,
    line.shownTiers.length < MOQ_QUOTE_TIERS.length && `견적서에는 ${MOQ_QUOTE_TIERS.filter(t => line.shownTiers.includes(t.key)).map(tierName).join(' · ')}만`,
  ]).filter(Boolean).join(' · ');
  // 펼친 내용
  const lineDetail = ({ line, item, cells, changes, inversion, warnings }) => (
    <div className="space-y-1 text-[11px] text-slate-600">
      <div><b className="text-slate-500">원사</b> {etcYarnText(line.yarns, yarnLibrary) || '—'} <span className="text-slate-400">·</span> <span className="font-mono">{num(item.gYd)} g/YD</span></div>
      <div className="flex flex-wrap gap-x-3">
        <b className="text-slate-500">기준원가</b>
        {cells.map((cell, k) => (
          <span key={cell.key} className="whitespace-nowrap">{isKg ? 'kg당' : isSingle ? 'YD당' : tierName(MOQ_QUOTE_TIERS[k])}{' '}
            <span className="font-mono">{baseMoved(cell) && <><span className="line-through text-slate-400">{money(cell.originBase)}</span> → </>}<b className="text-slate-700">{money(cell.base)}</b></span></span>
        ))}
      </div>
      <div><b className="text-slate-500">조건</b> {condText(line, item)}</div>
      <EtcChangeChips changes={changes} max={8} />
      {line.memo && <div><b className="text-slate-500">메모</b> {line.memo}</div>}
      {!isOne && line.priced?.market === market && <SurchargeLine sur={itemSurcharges(item, ydQuote)} currency={quote.currency} unit="YD" warnings={item.smallLot?.warnings} testSeparate={!q.excludeChem} emptyText="원단 MOQ · MCQ를 계산하지 못했어요 — 원사 · 원가 칸을 확인해 주세요." />}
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
  const colCount = 6 + (isKg ? 3 : isSingle ? 4 : MOQ_QUOTE_TIERS.length) + 1;
  // 단가가 하나인 견적의 칸 — MOQ(kg은 기준 수량) · MCQ · 컬러 수(단일단가만). 휴대폰 카드 · PC 표가 같이 씀
  const oneSpecs = (item) => (isKg ? [
    { label: '기준 수량', w: 'w-[92px]', text: item.kg ? `${num(item.kg.qtyKg)} kg` : '—', title: item.kg ? `≈ ${num(item.kg.qtyYd)} YD` : undefined },
    { label: 'MCQ', w: 'w-[80px]', text: item.kg?.mcqKg ? `${num(item.kg.mcqKg)} kg` : '—' },
  ] : [
    { label: `MOQ (${unit})`, w: 'w-[70px] whitespace-nowrap', text: item.single ? num(toUnitQty(item.single.moqYd, quote)) : '—' },
    { label: `MCQ (${unit})`, w: 'w-[68px] whitespace-nowrap', text: item.single ? num(toUnitQty(item.single.mcqYd, quote)) : '—' },
    { label: '컬러 수', w: 'w-[52px] whitespace-nowrap', text: item.single ? num(item.single.colors) : '—' },
  ]);

  // ── 제목 줄 (접혀 있어도 보임)
  const warnN = rows.filter(r => r.warnings.length > 0).length;
  const status = (
    <>
      {hasEtcQuote(q) && (q.done ? <span className="text-[11px] font-bold text-slate-500">완료</span> : <span className="text-[11px] font-extrabold text-amber-600">미완료</span>)}
      {stale.length > 0 && <span className={`${tag} bg-amber-50 border-amber-200 text-amber-800`}>다시 계산 필요 {stale.length}</span>}
      {warnN > 0 && <span className={`${tag} bg-red-50 border-red-200 text-red-600`}>원가 확인 {warnN}</span>}
    </>
  );
  const summary = rows.map(({ item, cells }) => {
    const { price, tierLabel } = etcHeadPrice(cells);
    return `${item.article || '(이름 없음)'} ${tierLabel && `${tierLabel} `}${oneMoney(price)}${isOne ? `/${onePer}` : ''}`;
  }).join(' · ');
  const addItems = [
    { key: 'fabric', icon: Plus, tone: 'text-indigo-700', label: '아티클 불러오기', desc: '원단 관리에서 골라 원사 · 편직비 · 폭 · 중량을 이 견적에만 바꿔요', onPick: () => { setPicked([]); setPicker('fabric'); } },
    { key: 'counsel', icon: ListChecks, tone: 'text-indigo-700', label: `상담 원단 불러오기${counselFabrics.length ? ` (${counselFabrics.length})` : ''}`, disabled: !counselFabrics.length,
      desc: counselFabrics.length ? '위 상담 원단을 그대로 (이미 견적에 있는 원단은 빼고)' : '불러올 상담 원단이 없어요', onPick: () => addFabrics(counselFabrics) },
    { key: 'new', icon: FilePlus, tone: 'text-indigo-700', label: '새 스펙으로', desc: '없는 원단 — 원단명 · 폭 · 중량 · 원사를 직접 적어 원가를 내요', onPick: () => setEditing({ line: inheritEtcCond(q, makeBlankEtcLine()), isNew: true }) },
    tempDesignSheets.length > 0 && { key: 'temp', icon: Archive, tone: 'text-slate-700', label: '예전 가설계서에서', desc: '예전에 저장한 가설계서의 스펙 · 원가', onPick: () => setPicker('temp') },
  ];
  // 견적서 한 장에 한 번 — 서차지 표 · 제외 (약관 문구가 견적서 전체에 한 줄이라 품목마다 못 나눔)
  const testFee = quoteTestFeePerColor(quote);
  const testTitle = `누르면 원가에서 시험성적서(이화학) 비용을 빼고, 견적서에 '미포함' 한 줄이 나가요${testFee ? `\n지금: ${q.excludeChem ? '단가에서 뺌' : `단가에 포함${isSingle ? ' (적은 컬러 수만큼)' : chemIncludedParts(quote, 'ko') ? ` (${chemIncludedParts(quote, 'ko')})` : ''} · 추가 컬러는`} 컬러당 ${testFee.currency === 'USD' ? `$${num(testFee.amount)}` : `₩${num(testFee.amount)}`} (우리만 봐요)` : ''}`;

  return (
    <>
    <CounselSection fold={fold} title="원단기타견적" count={q.items.length} status={status} summary={summary}
      actions={(
        <>
          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 whitespace-nowrap cursor-pointer select-none mr-1" title="견적서를 바이어에게 보냈으면 체크 — 상담 목록에 '완료'로 보여요">
            <input type="checkbox" checked={q.done} onChange={e => patchQ({ done: e.target.checked, ...(e.target.checked && !q.date ? { date: todayLocalISO() } : {}) })} className="w-3.5 h-3.5 accent-indigo-600" /> 견적서 보냄
          </label>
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
        <Th>견적 단위</Th>
        <Td>
          <TSelect value={q.priceUnit} onChange={e => patchQ({ priceUnit: e.target.value })} aria-label="견적 단위" title={`YD: YD당 단가 · M: ${isSingle ? 'M당 단가 (MOQ · MCQ도 M로 넣어요)' : 'PDF · 엑셀만 M로 바꿔 나가요'} · KG: 품목마다 기준 수량(kg) 하나, kg당 단가 하나`}
            className={q.priceUnit === 'YD' ? '' : 'font-bold text-teal-700'}>
            {ETC_UNITS.map(u => <option key={u} value={u}>{isSingle && u === 'M' ? 'M' : UNIT_LABELS[u]}</option>)}
          </TSelect>
        </Td>
        <Th>단가 방식</Th>
        <Td>
          {isKg ? <span className="px-1.5 text-xs text-slate-500" title="kg 견적은 품목마다 kg당 단가 하나예요">kg당 단가 하나</span> : (
            <TSelect value={q.priceMode} onChange={e => patchQ({ priceMode: e.target.value })} aria-label="단가 방식" title="구간 단가: 기본 · 2,000 · 3,000 · 5,000YD 단가 · 단일단가: 품목마다 MOQ · MCQ · 컬러 수를 정해 단가 하나 ([고치기] 안에서)"
              className={isSingle ? 'font-bold text-teal-700' : ''}>
              {ETC_PRICE_MODES.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </TSelect>
          )}
        </Td>
        <Th auto={!!c.contact} title="견적서 ATTN 칸 — 비우면 위 담당자가 나가요">받는 사람</Th>
        <Td><TInput auto={!!c.contact} value={q.attention} onChange={e => patchQ({ attention: e.target.value })} placeholder={c.contact ? `= ${c.contact}` : 'ATTN'} aria-label="받는 사람" /></Td>
        <Th>거래 구분</Th>
        <Td sm={3}>
          <TSelect value={q.salesChannel} onChange={e => patchQ({ salesChannel: e.target.value })} aria-label="거래 구분" title={SALES_CHANNELS.map(ch => `${ch.label}: ${ch.hint}`).join(' · ')} className={wholesale ? 'font-bold text-orange-600' : ''}>
            {SALES_CHANNELS.map(ch => <option key={ch.key} value={ch.key}>{ch.label}</option>)}
          </TSelect>
        </Td>
        <Th title="견적서 한 장에 한 번 나가는 것 — 품목마다 다른 이익율 · 정액 · 구간은 품목 [고치기] 안에 있어요">견적 조건</Th>
        <Td span={3}>
          <div className="w-full min-h-[32px] px-1.5 py-1 flex flex-wrap items-center gap-1">
            {!isOne && (
              <ToggleButton compact tone="teal" on={q.showSurchargeTable} onClick={() => patchQ({ showSurchargeTable: !q.showSurchargeTable })}
                title={q.showSurchargeTable ? '견적서에 품목마다 MOQ · MCQ 서차지 표와 예시 줄이 나가요' : "끄면 견적서에는 '소량은 요청 시 서차지로 견적' 한 줄만 — 바이어가 물어보면 켜고 다시 뽑아요"}>서차지 표 넣기</ToggleButton>
            )}
            <ToggleButton compact on={q.excludeVisual} onClick={() => patchQ({ excludeVisual: !q.excludeVisual })} title="누르면 원가에서 외관검사 비용을 빼고, 견적서에 '미포함' 한 줄이 나가요">외관검사 제외</ToggleButton>
            <ToggleButton compact on={q.excludeChem} onClick={() => patchQ({ excludeChem: !q.excludeChem })} title={testTitle}>시험성적서 제외</ToggleButton>
          </div>
        </Td>
      </div>

      {/* 견적 줄 */}
      <div className="mt-2">
        {!hasLines ? (
          <div className="py-3 px-2 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded">[견적 넣기 ▾]로 견적할 원단을 넣어요. 고친 값은 이 견적에만 쓰고 원단 관리 · 설계서는 안 바뀌어요.</div>
        ) : (
          <>
            {stale.length > 0 && (
              <div className="mb-1.5 flex flex-wrap items-center gap-2 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-900">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {marketMoved ? '내수/수출이 바뀌어서 단가를 다시 계산해야 하는' : '단일단가가 아직 없는 (예전에 넣은)'} 줄이 {stale.length}개 있어요.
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
                    {isOne ? (
                      <>
                        {oneSpecs(r.item).map(sp => <span key={sp.label}><span className="block text-[10px] text-slate-500">{sp.label}</span><b className="font-mono text-xs">{sp.text}</b></span>)}
                        <span className={isKg ? 'col-span-2' : ''}><span className="block text-[10px] text-slate-500">판매가 / {onePer}</span><b className="font-mono text-xs text-emerald-800">{oneMoney(r.cells[0].price)}</b></span>
                      </>
                    ) : r.cells.map((cell, k) => (
                      <span key={cell.key} className={cell.shown ? '' : 'opacity-40'}><span className="block text-[10px] text-slate-500">{tierName(MOQ_QUOTE_TIERS[k])}</span><b className="font-mono text-xs text-emerald-800">{money(cell.price)}</b></span>
                    ))}
                  </div>
                  {openLines.has(r.line.id) && lineDetail(r)}
                  <div className="flex items-center justify-end gap-0.5">{lineActions(r, i)}</div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto border border-slate-200">
              <table className={`w-full table-fixed text-left ${isSingle ? 'min-w-[760px]' : 'min-w-[830px]'}`}>
                <thead>
                  <tr className={CT.headRow}>
                    <th className="w-[26px]" />
                    <th className="px-1 py-1 w-7 text-center">No</th>
                    <th className="px-1.5 py-1 w-[120px] 2xl:w-[190px]">ARTICLE</th>
                    <th className="px-1.5 py-1 whitespace-nowrap">원단명</th>
                    <th className="px-1.5 py-1 w-[70px] 2xl:w-[76px] whitespace-nowrap">폭 (내/외)</th>
                    <th className="px-1.5 py-1 w-[48px] text-right">GSM</th>
                    {isOne ? (
                      <>{oneSpecs({}).map(sp => <th key={sp.label} className={`px-1.5 py-1 ${sp.w} text-right`}>{sp.label}</th>)}<th className={`px-1.5 py-1 text-right whitespace-nowrap ${isKg ? 'w-[96px]' : 'w-[86px]'}`}>판매가 / {onePer}</th></>
                    ) : MOQ_QUOTE_TIERS.map(t => (
                      <th key={t.key} className={`px-1.5 py-1 w-[70px] 2xl:w-[78px] text-right whitespace-nowrap ${quote.shownTiers.includes(t.key) ? '' : 'text-slate-400'}`}
                        title={`판매가 / yd${t.key === MOQ_BASE_TIER_KEY ? ' · MOQ~1,999YD' : ''}${quote.shownTiers.includes(t.key) ? '' : ' — 견적서에는 안 나가는 구간 ([고치기]에서 품목마다 켜요)'}`}>{tierName(t)}</th>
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
                          {isOne && oneSpecs(r.item).map(sp => <td key={sp.label} className={`${CT.td} ${CT.mono} text-right whitespace-nowrap`} title={sp.title}>{sp.text}</td>)}
                          {r.cells.map(cell => (
                            <td key={cell.key} className={`${CT.td} text-right font-mono font-extrabold text-xs text-emerald-800 whitespace-nowrap ${cell.shown ? '' : 'opacity-40'}`}
                              title={`${cell.shown ? '' : '견적서에는 안 나가는 구간 · '}기준원가 ${baseMoved(cell) ? `${money(cell.originBase)} → ` : ''}${money(cell.base)}${isSingle ? ' / yd' : ''}`}>{oneMoney(cell.price)}</td>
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

      {hasLines && (
        <div className="mt-1.5 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px] text-slate-600">
          <span className="whitespace-nowrap">견적 환율 <b className="font-mono">₩{num(rate)}</b></span>
          {rate !== nowRate && <span className="font-bold text-amber-700 whitespace-nowrap" title="[현재 원가로 다시 계산]하면 지금 환율로 바뀌어요">지금 환율 ₩{num(nowRate)}</span>}
          <button type="button" onClick={reprice} title="견적 줄을 지금 원사 단가 · 원가 설정 · 환율로 다시 계산해요" className={`${MINI_BTN} ${MINI_PLAIN}`}><RefreshCw className="w-3 h-3" /> 현재 원가로 다시 계산</button>
        </div>
      )}

      {/* 견적 비고 — 맨 아래 한 줄 전체 (대표님 2026-12-29) */}
      <div className={`${INFO_GRID} mt-2`}>
        <Th title="우리만 봐요 — 견적서에 안 나가요">견적 비고</Th>
        <Td span={7} sm={3}><TTextarea value={q.note} onChange={e => patchQ({ note: e.target.value })} rows={Math.max(3, noteRows(q.note, 80, 20))} placeholder="우리만 봐요 — 예) 타겟 단가 $9, 재견적 필요" aria-label="견적 비고" className="block" /></Td>
      </div>
    </CounselSection>

    {/* 창 — 접는 칸 밖에 (칸이 접혀 있어도 [견적 넣기 ▾]에서 고르면 떠야 해서) */}
    {picker === 'fabric' && (
      <FabricPickerModal isOpen repeat onClose={closePicker} fabrics={savedFabrics} existingFabricIds={q.items.map(l => l.fabricId).filter(Boolean)} counts={pickedCounts}
        title="견적할 아티클 불러오기" hint="하나만 넣고 [완료]하면 바로 고치기 창이 열려요."
        onPick={(id) => pickFabrics([fabricMap.get(String(id))])} onUnpick={unpickFabric} onPickAll={pickFabrics} />
    )}
    {picker === 'temp' && (
      <TempSheetPickModal sheets={tempDesignSheets} buyerName={c.buyerName} onClose={() => setPicker(null)}
        onPick={(sheet) => { setPicker(null); addLines([etcLineFromTemp(sheet)], `가설계서 '${sheet.fabricName || '이름 없음'}'을 불러왔어요.`); }} />
    )}
    {editing && (
      <EtcLineModal key={editing.line.id} initial={editing.line} isNew={editing.isNew} counsel={c} q={q} rate={rate} ctx={ctx}
        runningFabric={fabricMap.get(String(editing.line.fabricId))?.greigeRunning === true}
        onApply={applyLine} onClose={() => setEditing(null)} />
    )}
    </>
  );
};
