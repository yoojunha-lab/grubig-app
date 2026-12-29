import React from 'react';
import { createPortal } from 'react-dom';
import { num } from '../../utils/helpers';
import {
  calcQuotePrice, getShownTiers, getShownCustomItems, calcCustomQuotePrice, quotePriceBasis, buildQuoteTerms,
  quoteValidUntilLine, formatColorSplit,
  quoteUnit, formatUnitPrice, toUnitMcq, toUnitWeight, tierHeaderLines, rowUnitQty,
  isMoqQuote, toUnitBreak, itemSurcharges, itemSurchargeAt, quoteSurchargeColumns, surchargeRangeLabel, surchargeExampleLine, hasSurchargeTable,
  isSmallLotRow, smallLotRowPricing, smallColorLabel, formatQuotePrice,
  isGreigeRunningItem, itemTierCells, greigeRunningLabels,
  isKgQuote, calcKgPrice, isSinglePriceQuote, calcSinglePrice, toUnitQty,
} from '../../utils/quoteModel';
import { formatSurcharge } from '../../utils/surchargeModel';

// 견적서 PDF — 단일 연속 표 + 브라우저 자동 페이지 분할 방식.
//  · 행 높이(Spec 줄바꿈)와 무관하게 행이 페이지 경계에서 잘리지 않음 (각 행 break-inside: avoid)
//  · 표 머리글(바이어/날짜 띠 + 컬럼 헤더)을 thead 로 두어 매 인쇄 페이지 상단에 자동 반복
//  · 1페이지 상단에 로고/인사, 표 끝에 약관(Made in Korea)
//  · [구버전 폐기] '페이지당 고정 행수'로 미리 자르던 splitPages 방식은 행이 2줄로 길어지면
//    한 장에 안 들어가 다음 장으로 흘러넘쳐(헤더 없이) 끊겨 보이는 문제가 있어 제거함.
//  · [2026-10-05] kind 로 두 문서를 따로 출력
//    - 'standard' 기준 견적서: 고른 구간(shownTiers)만, 구간 조건·제외 항목·부가세/FOB 문구
//    - 'special'  별도 견적서: 별도 견적 중 '견적서' 체크한 줄만 (수량·컬러·단가). 외관검사·시험성적서 제외는 약관 줄로
//  · 약관·가격 기준 문구는 quoteModel.buildQuoteTerms / quotePriceBasis — 엑셀 내보내기와 같은 문구
//  · [2026-10-07] 원화(내수) 견적서는 표 끝 약관(유효기간·조건 줄)만 한글 — 제목·표 머리는 영문 그대로 (대표님 요청)
//  · [2026-10-07] 별도 견적서의 러닝 생지 줄은 수량 아래에 컬러별 수량(250/182/242)을 작게 적음 ('러닝 생지'라는 말은 안 나감)
//  · [2026-11-16] M 견적서 (quote.priceUnit 'M'): 단가·g/M·MCQ·수량·구간 이름을 M로 (quoteModel 6절 — 원가·화면은 YD 그대로)
//    구간 이름은 같은 숫자에 M (300 M = 300YD 단가 환산). 폭은 인치 그대로
//  · [2026-12-13] 소량 견적 방식 (quote.priceModel 'moq'): MOQ 칸 · 'BASE (MOQ–1,999 YD)' 단가 칸.
//    [서차지 표 넣기]를 켰을 때만 표 아래에 품목별 MOQ·MCQ 서차지 표와 예시 줄 (끄면 약관에 '요청 시' 한 줄 — quoteModel 7절)
//  · [2026-12-13] 별도 견적서의 소량 견적 줄: 원단 줄 아래에 컬러별 작은 표 (COLOR · Q'TY · BASE · MOQ · MCQ · UNIT PRICE · AMOUNT)
//    + 합계 — 단가 칸은 'BY COLOR' (quoteModel 7-A절 smallLotRowPricing). 시험성적서 줄은 없음 (약관 '시험성적서 비용 미포함' 한 줄만 — 2026-12-13)
//  · [2026-12-13 7차] 생지 러닝 아이템: MOQ 칸 'NO MOQ / RUNNING ITEM'(내수 '없음 / 생지 러닝'), 기본 · 2,000YD 칸을 합쳐 2,000YD 단가 +
//    'ANY Q'TY'(내수 '수량 무관') — quoteModel 7-B절 itemTierCells. 약관에 MOQ 없음 · 1,000YD 이하 시험성적서 별도 줄
//  · [2026-12-28] kg 견적서 (고객 상담 '원단기타견적' — quote.priceUnit 'KG'): 구간 칸 대신 MOQ(kg) · MCQ(kg) · PRICE / KG 한 칸 (OnePriceTable, quoteModel 6-A절)
//  · [2026-12-30] 단일단가 견적서 (원단기타견적 — quote.priceMode 'single'): 같은 표에 MOQ · MCQ · COLORS(UP TO) · PRICE / YD(M) 한 칸 (quoteModel 6-B절)

const inch = (v) => (v === '' || v === null || v === undefined ? '—' : `${v}"`);   // 폭을 안 적은 새 스펙은 '—'

// 품목마다 단가 하나인 견적서 표 — kg 견적서(기준 수량 · kg당 단가) · 단일단가 견적서(MOQ · MCQ · 컬러 수 · YD/M당 단가)
const OnePriceTable = ({ quote, currency }) => {
  const isKg = isKgQuote(quote);
  const unit = isKg ? 'KG' : quoteUnit(quote);
  const widths = isKg ? [14, 25, 6, 6, 7, 7, 11, 10, 14] : [13, 20, 6, 6, 6, 7, 11, 10, 9, 12];
  const qty = (v) => (v ? `${num(v)} ${unit}` : '—');
  const specOf = (item) => (isKg
    ? { moq: item.kg?.qtyKg, mcq: item.kg?.mcqKg, price: formatQuotePrice(calcKgPrice(item, quote, currency), currency) }
    : { moq: toUnitQty(item.single?.moqYd, quote), mcq: toUnitQty(item.single?.mcqYd, quote), colors: item.single?.colors, price: formatUnitPrice(calcSinglePrice(item, quote, currency), quote, currency) });
  return (
    <table className="w-full text-[11px] text-left border-collapse" style={{ tableLayout: 'fixed' }}>
      <colgroup>
        {widths.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}
      </colgroup>
      <thead>
        <tr>
          <th colSpan={widths.length} className="text-left font-bold text-slate-400 uppercase pt-0 pb-1" style={{ fontSize: '9px', letterSpacing: '0.04em' }}>
            {quote.buyerName || ''} · {quote.date} · {currency}{isKg ? ' · PER KG' : unit === 'M' ? ' · PER METER' : ''}
          </th>
        </tr>
        <tr className="border-b-2 border-slate-800">
          <th className="py-2 font-bold text-slate-900 uppercase">Article</th>
          <th className="py-2 font-bold text-slate-900 uppercase">Spec</th>
          <th className="py-2 font-bold text-slate-900 text-center uppercase">Cut</th>
          <th className="py-2 font-bold text-slate-900 text-center uppercase">Full</th>
          <th className="py-2 font-bold text-slate-900 text-right uppercase">GSM</th>
          <th className="py-2 font-bold text-slate-900 text-right uppercase">g/{isKg ? 'YD' : unit}</th>
          <th className="py-2 font-bold text-slate-900 text-right uppercase">MOQ<span className="block text-[8px] font-semibold">PER ARTICLE</span></th>
          <th className="py-2 font-bold text-right text-orange-600 uppercase">MCQ<span className="block text-[8px] font-semibold">PER COLOR</span></th>
          {!isKg && <th className="py-2 font-bold text-slate-900 text-right uppercase">Colors<span className="block text-[8px] font-semibold">UP TO</span></th>}
          <th className="py-2 font-bold text-slate-900 text-right uppercase">Price / {unit}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {(quote.items || []).map((item, idx) => {
          const spec = specOf(item);
          return (
            <tr key={idx} className="avoid-break">
              <td className="py-3 font-bold text-slate-800 uppercase break-words">{item.article}</td>
              <td className="py-3 text-slate-600 break-words leading-tight">{item.itemName}</td>
              <td className="py-3 text-center text-slate-500">{inch(item.widthCut)}</td>
              <td className="py-3 text-center text-slate-500">{inch(item.widthFull)}</td>
              <td className="py-3 text-right text-slate-500">{item.gsm}</td>
              <td className="py-3 text-right text-slate-500 font-mono">{num(toUnitWeight(item.gYd, quote))}</td>
              <td className="py-3 text-right text-slate-900 font-mono font-bold whitespace-nowrap">{qty(spec.moq)}</td>
              <td className="py-3 text-right text-slate-900 font-mono font-bold whitespace-nowrap">{qty(spec.mcq)}</td>
              {!isKg && <td className="py-3 text-right text-slate-900 font-mono font-bold">{spec.colors || '—'}</td>}
              <td className="py-3 text-right font-mono font-bold">{spec.price}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

// 기준 견적서 열 너비(%) — 구간 수에 따라 스펙 칸과 가격 칸을 나눔 (소량 견적 방식은 MOQ 칸이 하나 더)
const standardColumns = (n, withMoq = false) => {
  const narrow = n >= 6;
  // 소량 견적 방식: MOQ·MCQ 칸을 넓힘 ('1,000 YD'가 한 줄에 들어가게 — 대표님 2026-12-13), 폭·GSM·G/YD 칸에서 덜어 옴
  const info = withMoq
    ? { article: 11, cut: 4.5, full: 4.5, gsm: 5, gyd: 5.5, mcq: 9, moq: 9 }
    : narrow
      ? { article: 10, cut: 4, full: 4, gsm: 5, gyd: 5, mcq: 7 }
      : { article: 12, cut: 5, full: 5, gsm: 6, gyd: 6.5, mcq: 8 };
  const price = n <= 3 ? 11 : n === 4 ? 10 : n === 5 ? 8.5 : 7.5;
  const used = Object.values(info).reduce((s, v) => s + v, 0) + price * n;
  return { ...info, spec: Math.max(10, 100 - used), price };
};

export const PDFRenderer = ({
  isPdfGenerating,
  printRef,
  quoteInput,
  kind = 'standard',
}) => {
  const isSpecial = kind === 'special';
  const currency = quoteInput.currency;
  const items = quoteInput.items || [];
  const shownTiers = getShownTiers(quoteInput);
  const rows = getShownCustomItems(quoteInput);
  const isMoq = isMoqQuote(quoteInput);                                        // 소량 견적 방식 (MOQ 칸 · 서차지 표)
  const showSurcharge = hasSurchargeTable(quoteInput);   // [서차지 표 넣기] + 칸이 하나 이상 (없으면 약관 '요청 시' 줄)
  const col = standardColumns(shownTiers.length, isMoq);
  const priceBasis = quotePriceBasis(currency);
  const terms = buildQuoteTerms(quoteInput, isSpecial ? 'special' : 'standard'); // 내수 = 한글, 수출 = 영문
  const validUntil = quoteValidUntilLine(quoteInput);                           // '견적 유효기간: …까지' / 'VALID UNTIL: …'
  const unit = quoteUnit(quoteInput);                                           // 견적서 단위 'YD' / 'M'
  const isM = unit === 'M';
  const isKg = isKgQuote(quoteInput);                                           // kg 견적서 (원단기타견적)
  const unitPrice = (ydPrice) => formatUnitPrice(ydPrice, quoteInput, currency); // YD 판가 → 견적서 단위 판가
  const runningText = greigeRunningLabels(quoteInput);                          // 생지 러닝 아이템 글자 (내수 한글 · 수출 영문)

  // [PDF 좌측 잘림 v4 — native window.print() 방식]
  //   Chrome native 인쇄(window.print) + @media print CSS (index.css) 로 출력.
  //   PDFRenderer 는 항상 DOM에 존재하지만 화면 밖에 숨김, 인쇄 시점에만 visible.
  return createPortal(
    <div
      className="pdf-render-root"
      data-generating={isPdfGenerating ? 'true' : 'false'}
      style={{
        position: 'fixed',
        top: 0,
        left: '-99999px',
        width: '794px',
        margin: 0,
        padding: 0,
        backgroundColor: '#ffffff',
        zIndex: 9998,
        textAlign: 'left',
        boxSizing: 'border-box'
      }}
    >
      <div ref={printRef} className="pdf-render-inner" style={{ width: '794px', margin: 0, padding: 0, backgroundColor: '#ffffff', textAlign: 'left', boxSizing: 'border-box' }}>
        <div className="px-8 py-6">
          {/* 1페이지 상단: 로고 + 제목 + To/Date (한 덩어리로 안 잘리게) */}
          <div className="avoid-break">
            <div className="flex justify-center mb-6">
              <div className="text-center w-full">
                <img src="/logo.png" alt="GRUBIG Logo" className="h-[100px] object-contain mx-auto mb-2" onError={(e) => e.target.style.display = 'none'} />
              </div>
            </div>
            <div className="text-center border-b-2 border-slate-800 pb-3 mb-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-1 tracking-tight">FABRIC QUOTATION</h2>
              <p className="text-slate-500 text-sm font-bold">{isSpecial ? `SPECIAL CONDITIONS · ${priceBasis}` : priceBasis}</p>
            </div>
            <div className="flex justify-between mb-6">
              <div className="w-1/2">
                <p className="text-[10px] text-slate-400 uppercase font-bold mb-1">To</p>
                <h2 className="text-xl font-bold text-slate-900 uppercase leading-none mb-1">
                  {quoteInput.buyerName || ''}
                </h2>
                {quoteInput.attention && <p className="text-xs font-bold text-slate-600 uppercase">ATTN: {quoteInput.attention}</p>}
              </div>
              <div className="w-1/2 text-right">
                <p className="text-[10px] text-slate-400 uppercase font-bold mb-1">Date</p>
                <h2 className="text-lg font-bold text-slate-900">{quoteInput.date}</h2>
                <p className="text-[10px] text-slate-500 mt-1">Currency: {quoteInput.currency}{isM ? ' · Unit: METER' : isKg ? ' · Unit: KG' : ''}</p>
              </div>
            </div>
          </div>

          {isKg || isSinglePriceQuote(quoteInput) ? <OnePriceTable quote={quoteInput} currency={currency} /> : !isSpecial ? (
            /* ── 기준 견적서: 단일 연속 표 — thead(바이어 띠 + 컬럼헤더)가 매 인쇄 페이지 상단에 자동 반복 ── */
            <table className={`w-full ${shownTiers.length >= 6 ? 'text-[10px]' : 'text-[11px]'} text-left border-collapse`} style={{ tableLayout: 'fixed' }}>
              {/* [D1] colgroup 명시 - Article·Spec 잘림 방지 + 가격 컬럼 일관 폭 */}
              <colgroup>
                <col style={{ width: `${col.article}%` }} />{/* Article */}
                <col style={{ width: `${col.spec}%` }} />{/* Spec (item name) */}
                <col style={{ width: `${col.cut}%` }} />{/* Cut */}
                <col style={{ width: `${col.full}%` }} />{/* Full */}
                <col style={{ width: `${col.gsm}%` }} />{/* GSM */}
                <col style={{ width: `${col.gyd}%` }} />{/* g/YD */}
                {isMoq && <col style={{ width: `${col.moq}%` }} />}{/* MOQ (소량 견적 방식) */}
                <col style={{ width: `${col.mcq}%` }} />{/* MCQ */}
                {shownTiers.map(t => <col key={t.key} style={{ width: `${col.price}%` }} />)}
              </colgroup>
              <thead>
                {/* 바이어/날짜 띠 — 2·3장에서도 어느 견적서인지 식별되도록 매 페이지 반복 */}
                <tr>
                  <th colSpan={(isMoq ? 8 : 7) + shownTiers.length} className="text-left font-bold text-slate-400 uppercase pt-0 pb-1" style={{ fontSize: '9px', letterSpacing: '0.04em' }}>
                    {quoteInput.buyerName || ''} · {quoteInput.date} · {quoteInput.currency}{isM ? ' · PER METER' : ''}
                  </th>
                </tr>
                <tr className="border-b-2 border-slate-800">
                  <th className="py-2 font-bold text-slate-900 uppercase">Article</th>
                  <th className="py-2 font-bold text-slate-900 uppercase">Spec</th>
                  <th className="py-2 font-bold text-slate-900 text-center uppercase">Cut</th>
                  <th className="py-2 font-bold text-slate-900 text-center uppercase">Full</th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">GSM</th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">g/{unit}</th>
                  {isMoq && <th className="py-2 font-bold text-slate-900 text-right uppercase">MOQ<span className="block text-[8px] font-semibold">PER ARTICLE</span></th>}
                  <th className="py-2 font-bold text-slate-900 text-right text-orange-600 uppercase">MCQ<span className="block text-[8px] font-semibold">PER COLOR</span></th>
                  {shownTiers.map(t => (
                    <th key={t.key} className="py-2 font-bold text-slate-900 text-right uppercase">
                      {/* 기본 단가는 'BASE (MOQ–' / '1,999 YD)' 두 줄 고정 (대표님 2026-12-13) */}
                      {tierHeaderLines(t, quoteInput).map((ln, i) => <span key={i} className="block whitespace-nowrap">{ln}</span>)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item, idx) => {
                  const running = isMoq && isGreigeRunningItem(item);   // 생지 러닝 아이템 — MOQ 없음 · 2,000YD 단가부터 (칸 합침)
                  return (
                    <tr key={idx} className="avoid-break">
                      <td className="py-3 font-bold text-slate-800 uppercase break-words">{item.article}</td>
                      <td className="py-3 text-slate-600 break-words leading-tight">{item.itemName}</td>
                      <td className="py-3 text-center text-slate-500">{inch(item.widthCut)}</td>
                      <td className="py-3 text-center text-slate-500">{inch(item.widthFull)}</td>
                      <td className="py-3 text-right text-slate-500">{item.gsm}</td>
                      <td className="py-3 text-right text-slate-500 font-mono">{num(toUnitWeight(item.gYd, quoteInput))}</td>
                      {isMoq && (running
                        ? <td className="py-3 text-right text-slate-900 font-bold whitespace-nowrap">{runningText.moq}<span className="block text-[8px] font-semibold text-slate-500">{runningText.moqSub}</span></td>
                        : <td className="py-3 text-right text-slate-900 font-mono font-bold whitespace-nowrap">{item.moqYd ? `${num(toUnitBreak(item.moqYd, quoteInput))} ${unit}` : '—'}</td>)}
                      <td className="py-3 text-right text-slate-900 font-mono font-bold whitespace-nowrap">{num(toUnitMcq(item.mcqYd, quoteInput))} {unit}</td>
                      {itemTierCells(item, shownTiers, quoteInput).map(c => (
                        <td key={c.keys.join('_')} colSpan={c.span > 1 ? c.span : undefined}
                          className={`py-3 font-mono ${c.span > 1 ? 'text-center' : 'text-right'} ${shownTiers.some(t => t.main && c.keys.includes(t.key)) ? 'font-bold' : ''}`}>
                          {c.shown ? unitPrice(calcQuotePrice(item, c.key, quoteInput, currency)) : <span className="text-slate-400">—</span>}
                          {c.anyQty && c.shown && <span className="block text-[8px] font-sans font-semibold text-slate-500">{runningText.anyQty}</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            /* ── 별도 견적서: 줄마다 수량·컬러·조건이 다른 단가 ── */
            <table className="w-full text-[11px] text-left border-collapse" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '13%' }} />{/* Article */}
                <col style={{ width: '22%' }} />{/* Spec */}
                <col style={{ width: '6%' }} />{/* Cut */}
                <col style={{ width: '6%' }} />{/* Full */}
                <col style={{ width: '6%' }} />{/* GSM */}
                <col style={{ width: '7%' }} />{/* g/YD */}
                <col style={{ width: '10%' }} />{/* Q'TY */}
                <col style={{ width: '7%' }} />{/* COLORS */}
                <col style={{ width: '10%' }} />{/* MCQ / COLOR */}
                <col style={{ width: '13%' }} />{/* PRICE/YD */}
              </colgroup>
              <thead>
                <tr>
                  <th colSpan={10} className="text-left font-bold text-slate-400 uppercase pt-0 pb-1" style={{ fontSize: '9px', letterSpacing: '0.04em' }}>
                    {quoteInput.buyerName || ''} · {quoteInput.date} · {quoteInput.currency}{isM ? ' · PER METER' : ''} · SPECIAL CONDITIONS
                  </th>
                </tr>
                <tr className="border-b-2 border-slate-800">
                  <th className="py-2 font-bold text-slate-900 uppercase">Article</th>
                  <th className="py-2 font-bold text-slate-900 uppercase">Spec</th>
                  <th className="py-2 font-bold text-slate-900 text-center uppercase">Cut</th>
                  <th className="py-2 font-bold text-slate-900 text-center uppercase">Full</th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">GSM</th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">g/{unit}</th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">Q'TY</th>
                  <th className="py-2 font-bold text-slate-900 text-center uppercase">Colors</th>
                  <th className="py-2 font-bold text-slate-900 text-right text-orange-600 uppercase">MCQ<span className="block text-[8px] font-semibold">PER COLOR</span></th>
                  <th className="py-2 font-bold text-slate-900 text-right uppercase">Price / {unit}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row, idx) => {
                  const split = formatColorSplit(row, { wrap: true, quote: quoteInput }); // 러닝 생지·소량 견적 줄 — 컬러가 많아도 수량 칸 안에서 줄바꿈 (M 견적서는 컬러별 M)
                  const small = isSmallLotRow(row) ? smallLotRowPricing(row, quoteInput, currency) : null;
                  if (small) {
                    return (
                      <React.Fragment key={row.id || idx}>
                        <tr className="avoid-break">
                          <td className="pt-3 pb-1 font-bold text-slate-800 uppercase break-words">{row.article}</td>
                          <td className="pt-3 pb-1 text-slate-600 break-words leading-tight">{row.itemName}</td>
                          <td className="pt-3 pb-1 text-center text-slate-500">{row.widthCut}"</td>
                          <td className="pt-3 pb-1 text-center text-slate-500">{row.widthFull}"</td>
                          <td className="pt-3 pb-1 text-right text-slate-500">{row.gsm}</td>
                          <td className="pt-3 pb-1 text-right text-slate-500 font-mono">{num(toUnitWeight(row.gYd, quoteInput))}</td>
                          <td className="pt-3 pb-1 text-right text-slate-900 font-mono font-bold">{num(rowUnitQty(row, quoteInput))} {unit}</td>
                          <td className="pt-3 pb-1 text-center text-slate-900 font-mono font-bold">{num(row.colors)}</td>
                          <td className="pt-3 pb-1 text-right text-slate-900 font-mono whitespace-nowrap">{num(toUnitMcq(row.mcqYd, quoteInput))} {unit}</td>
                          <td className="pt-3 pb-1 text-right font-bold text-slate-500 uppercase" style={{ fontSize: '9px' }}>By color ↓</td>
                        </tr>
                        <tr className="avoid-break" style={{ borderTopWidth: 0 }}>
                          <td />
                          <td colSpan={9} className="pb-3 pt-0">
                            <SmallLotLines row={row} pricing={small} currency={currency} unit={unit} />
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  }
                  return (
                    <tr key={row.id || idx} className="avoid-break">
                      <td className="py-3 font-bold text-slate-800 uppercase break-words">{row.article}</td>
                      <td className="py-3 text-slate-600 break-words leading-tight">{row.itemName}</td>
                      <td className="py-3 text-center text-slate-500">{row.widthCut}"</td>
                      <td className="py-3 text-center text-slate-500">{row.widthFull}"</td>
                      <td className="py-3 text-right text-slate-500">{row.gsm}</td>
                      <td className="py-3 text-right text-slate-500 font-mono">{num(toUnitWeight(row.gYd, quoteInput))}</td>
                      <td className="py-3 text-right text-slate-900 font-mono font-bold">
                        {num(rowUnitQty(row, quoteInput))} {unit}
                        {split && <span className="block text-[9px] font-normal text-slate-500 mt-0.5">{split}</span>}
                      </td>
                      <td className="py-3 text-center text-slate-900 font-mono font-bold">{num(row.colors)}</td>
                      <td className="py-3 text-right text-slate-900 font-mono whitespace-nowrap">{num(toUnitMcq(row.mcqYd, quoteInput))} {unit}</td>
                      <td className="py-3 text-right font-mono font-bold">{unitPrice(calcCustomQuotePrice(row, quoteInput, currency))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* 소량 견적 방식 — 서차지 표 ([서차지 표 넣기]를 켰을 때만 · 기준 견적서) */}
          {!isSpecial && showSurcharge && <SurchargeTable quote={quoteInput} unit={unit} />}

          {/* 표 끝 약관 — 한 덩어리로 안 잘리게 */}
          <div className="border-t-2 border-slate-800 pt-6 mt-10 text-[10px] text-slate-500 font-medium leading-relaxed pb-4 avoid-break">
            <p className="mb-1">• {validUntil.label}: <span className="font-bold text-slate-800">{validUntil.date}</span>{validUntil.suffix}</p>
            {terms.map((line, i) => (
              <p key={line} className={i === terms.length - 1 ? 'mb-4' : 'mb-1'}>• {line}</p>
            ))}
            <div className="mt-6 pt-4 border-t border-slate-200 text-center text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">
              Made in Korea
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

/**
 * 기준 견적서 서차지 표 (소량 견적 방식 · [서차지 표 넣기]) — 품목마다 MOQ 서차지(원단 총수량) · MCQ 서차지(컬러당), 견적서 단위당.
 *  칸 = 구간 시작으로 묶음 (원단마다 구간이 그 원단 MOQ·MCQ에서 끝남 — 약관 'ONLY BELOW EACH ARTICLE'S MOQ / MCQ')
 *  '–' = 서차지 없음 (원단 MOQ·MCQ 이상 또는 올림 단위보다 작음), 빈칸 = 서차지 정보 없는 품목. 아래에 예시 줄
 */
const SurchargeTable = ({ quote, unit }) => {
  const cols = quoteSurchargeColumns(quote);
  if (cols.moq.length + cols.mcq.length === 0) return null;
  const currency = quote.currency;
  const example = surchargeExampleLine(quote);
  const cell = (v) => (v === null ? '' : v > 0 ? `+${formatSurcharge(v, currency)}` : '–');
  return (
    <div className="mt-8">
      <p className="text-[11px] font-bold text-slate-900 uppercase mb-1 avoid-break">Small lot surcharges (per {unit === 'M' ? 'meter' : 'yard'}, added to base price)</p>
      <table className="w-full text-[10px] text-left border-collapse" style={{ tableLayout: 'fixed' }}>
        <thead>
          <tr className="border-b border-slate-400">
            <th className="py-1.5 font-bold text-slate-900 uppercase" style={{ width: '22%' }} rowSpan={2}>Article</th>
            {cols.moq.length > 0 && <th colSpan={cols.moq.length} className="py-1 font-bold text-slate-900 text-center uppercase border-l border-slate-300">MOQ surcharge<span className="block text-[8px] font-semibold text-slate-500">TOTAL QTY PER ARTICLE ({unit})</span></th>}
            {cols.mcq.length > 0 && <th colSpan={cols.mcq.length} className="py-1 font-bold text-orange-600 text-center uppercase border-l border-slate-300">MCQ surcharge<span className="block text-[8px] font-semibold text-slate-500">QTY PER COLOR ({unit})</span></th>}
          </tr>
          <tr className="border-b-2 border-slate-800">
            {cols.moq.map((c, i) => <th key={`m${c.from}`} className={`py-1.5 font-bold text-slate-900 text-right font-mono ${i === 0 ? 'border-l border-slate-300' : ''}`}>{surchargeRangeLabel(c)}</th>)}
            {cols.mcq.map((c, i) => <th key={`c${c.from}`} className={`py-1.5 font-bold text-slate-900 text-right font-mono ${i === 0 ? 'border-l border-slate-300' : ''}`}>{surchargeRangeLabel(c)}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {(quote.items || []).map((item, idx) => {
            const sur = itemSurcharges(item, quote);
            return (
              <tr key={idx} className="avoid-break">
                <td className="py-2 font-bold text-slate-800 uppercase break-words">{item.article}</td>
                {cols.moq.map((c, i) => <td key={`m${c.from}`} className={`py-2 text-right font-mono ${i === 0 ? 'border-l border-slate-200' : ''}`}>{cell(itemSurchargeAt(sur, 'moq', c))}</td>)}
                {cols.mcq.map((c, i) => <td key={`c${c.from}`} className={`py-2 text-right font-mono ${i === 0 ? 'border-l border-slate-200' : ''}`}>{cell(itemSurchargeAt(sur, 'mcq', c))}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
      {example && <p className="text-[10px] text-slate-600 font-bold mt-2 avoid-break">{example}</p>}
    </div>
  );
};

/**
 * 별도 견적서 — 소량 견적 줄의 컬러별 표 (대표님 결정 2026-12-13 · 예시 견적서 모양 그대로)
 *  COLOR · Q'TY · BASE · MOQ SUR. · MCQ SUR. · UNIT PRICE · AMOUNT + 합계
 *  시험성적서 줄은 없음 — 제외면 약관에 '시험성적서 비용 미포함' 한 줄만 (대표님 2026-12-13 — 바이어한테 컬러당 금액은 안 적음)
 *  단가·서차지는 견적서 단위 (M 견적서는 M당) — quoteModel.smallLotRowPricing
 */
const SmallLotLines = ({ row, pricing, currency, unit }) => {
  const money = (v) => formatQuotePrice(v, currency);
  const sur = (v) => (Number(v) > 0 ? `+${formatSurcharge(v, currency)}` : '–');
  return (
    <table className="w-full border border-slate-200 text-[10px]" style={{ tableLayout: 'fixed' }}>
      <colgroup>
        <col style={{ width: '22%' }} /><col style={{ width: '12%' }} /><col style={{ width: '13%' }} />
        <col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '14%' }} /><col style={{ width: '15%' }} />
      </colgroup>
      <thead className="bg-slate-50 text-slate-500 uppercase">
        <tr>
          <th className="py-1 px-2 text-left font-bold">Color</th>
          <th className="py-1 px-2 text-right font-bold">Q'TY</th>
          <th className="py-1 px-2 text-right font-bold">Base</th>
          <th className="py-1 px-2 text-right font-bold">MOQ sur.</th>
          <th className="py-1 px-2 text-right font-bold">MCQ sur.</th>
          <th className="py-1 px-2 text-right font-bold text-slate-800">Unit price / {unit}</th>
          <th className="py-1 px-2 text-right font-bold">Amount</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {pricing.lines.map((l, i) => (
          <tr key={i}>
            <td className="py-1 px-2 font-bold text-slate-700 uppercase break-words">{smallColorLabel(row, i)}</td>
            <td className="py-1 px-2 text-right font-mono">{num(l.qty)} {unit}</td>
            <td className="py-1 px-2 text-right font-mono text-slate-600">{money(pricing.base)}</td>
            <td className="py-1 px-2 text-right font-mono text-slate-600">{sur(pricing.moqSur)}</td>
            <td className="py-1 px-2 text-right font-mono text-slate-600">{sur(l.mcqSur)}</td>
            <td className="py-1 px-2 text-right font-mono font-bold text-slate-900">{money(l.price)}</td>
            <td className="py-1 px-2 text-right font-mono text-slate-700">{money(l.amount)}</td>
          </tr>
        ))}
        <tr className="border-t border-slate-300">
          <td className="py-1 px-2 font-bold text-slate-800 uppercase">Total</td>
          <td className="py-1 px-2 text-right font-mono font-bold">{num(pricing.totalQty)} {unit}</td>
          <td colSpan={4} />
          <td className="py-1 px-2 text-right font-mono font-bold text-slate-900">{money(pricing.total)}</td>
        </tr>
      </tbody>
    </table>
  );
};
