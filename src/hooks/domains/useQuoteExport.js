import { useState } from 'react';
import { getQuoteValidUntil, safeFilePart } from '../../utils/helpers';
import {
  calcQuotePrice, getShownTiers, itemShowsTier, getShownCustomItems, calcCustomQuotePrice,
  quotePriceBasis, buildQuoteTerms, validateQuoteForExport, isRunningRow, formatColorSplit,
  quoteUnit, toUnitPrice, toUnitMcq, toUnitWeight, tierUnitLabel, rowUnitQty,
  isMoqQuote, toUnitBreak, itemSurcharges, itemSurchargeAt, quoteSurchargeColumns, surchargeRangeLabel, surchargeExampleLine, hasSurchargeTable,
  isSmallLotRow, smallLotRowPricing, smallColorLabel,
  isGreigeRunningItem, greigeRunningLabels,
  isKgQuote, calcKgPrice, isSinglePriceQuote, calcSinglePrice, toUnitQty,
} from '../../utils/quoteModel';

// GRUBIG ERP - 바이어 견적서 내보내기 (PDF 인쇄 · 엑셀)
//  · App.jsx에서 그대로 옮김 (2026-10-06 — 동작 같음)
//  · kind: 'standard' 기준 견적서 / 'special' 별도 견적서 — 바이어에게 따로 보냄
//  · PDF는 인쇄할 견적을 따로 담아(pdfQuote) PDFRenderer가 그림 — 편집 중인 견적(quoteInput)은 건드리지 않음
//  · M 견적서 (2026-11-16, quote.priceUnit 'M'): PDF와 같이 단가·g/M·MCQ·수량·구간을 M로, 파일 이름에 '_M'
//  · kg 견적서 (2026-12-28, 고객 상담 '원단기타견적' — quote.priceUnit 'KG'): MOQ(kg) · MCQ(kg) · Price/KG 한 칸 (PDF와 같음)
//  · 단일단가 견적서 (2026-12-30, 원단기타견적 — quote.priceMode 'single'): MOQ · MCQ · Colors(up to) · Price 한 칸 (PDF와 같음)
//  · 소량 견적 방식 (2026-12-13, quote.priceModel 'moq'): PDF와 같이 MOQ 칸 · 'MOQ –' 단가 칸(기본 단가), [서차지 표 넣기]면 표 아래에 서차지 표·예시 줄

// 엑셀 칸 폭 — 정한 폭보다 글자가 길면 그만큼 넓힘 (칸 이름 · 원단명 · 'NO MOQ (RUNNING ITEM)' · 서차지 표 머리가 옆 칸에 잘리지 않게 — 2026-12-24)
//  한글은 두 칸으로 셈. 한 칸짜리 줄(서차지 표 제목 · 예시)은 옆으로 넘쳐 보이므로 안 셈
const textWidth = (v) => [...String(v ?? '')].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2E80 ? 2 : 1), 0);
const fitCols = (cols, lines) => cols.map((c, i) => ({
  wch: lines.reduce((max, cells) => (cells.length > 1 ? Math.max(max, Math.min(40, textWidth(cells[i]) + 1)) : max), c.wch),
}));

// 파일 이름 앞부분 — 'Quotation' / 'Quotation_Special', M 견적서는 끝에 '_M' (PDF·엑셀 같이)
const quoteFilePrefix = (quote, isSpecial) =>
  `Quotation${isSpecial ? '_Special' : ''}${quoteUnit(quote) === 'M' ? '_M' : ''}`;
export const useQuoteExport = ({ quoteInput, isXlsxReady, showToast }) => {
  const [isPdfGenerating, setIsPdfGenerating] = useState(false);
  const [pdfKind, setPdfKind] = useState('standard'); // 견적서 PDF 종류: 'standard' 기준 견적서 / 'special' 별도 견적서
  const [pdfQuote, setPdfQuote] = useState(null);     // 인쇄할 견적 (목록에서 고른 견적) — 편집 중인 견적(quoteInput)은 건드리지 않음

  // 바이어 견적서로 내보내기 전 확인 — 못 보내는 문제(errors)는 막고, 확인할 것(warnings)은 물어봄. 진행하면 true
  //  opts.docLabel: 안내 문구의 문서 이름 (고객 상담 원단기타견적처럼 견적 모양을 따로 만들어 넘길 때)
  const confirmQuoteExport = (quote, kind, opts = {}) => {
    const { errors, warnings } = validateQuoteForExport(quote, kind);
    const docLabel = opts.docLabel || `${kind === 'special' ? '별도' : '기준'} 견적서`;
    if (errors.length > 0) {
      alert(`${docLabel}를 만들 수 없어요.\n\n• ${errors.join('\n• ')}`);
      return false;
    }
    if (warnings.length > 0) {
      return window.confirm(`확인해 주세요.\n\n• ${warnings.join('\n• ')}\n\n그래도 ${opts.docLabel || '견적서'}를 만들까요?`);
    }
    return true;
  };

  // kind: 'standard' 기준 견적서 / 'special' 별도 견적서 — 바이어에게 따로 보냄 (대표님 요청 2026-10-05)
  //  opts: { docLabel, fileName } — 고객 상담 원단기타견적처럼 견적 모양을 따로 만들어 넘길 때 (파일 이름도 그쪽에서)
  const handleDownloadPDF = (targetQuoteFromHistory = null, kind = 'standard', opts = {}) => {
    // History 페이지 등에서 특정 견적서 출력 시 해당 견적서 데이터를 최우선으로 적용합니다.
    const targetQuote = (targetQuoteFromHistory && targetQuoteFromHistory.id) ? targetQuoteFromHistory : quoteInput;

    if (!confirmQuoteExport(targetQuote, kind, opts)) return;

    // 인쇄할 견적은 따로 담음 — 예전엔 편집 중인 견적(quoteInput)을 목록의 견적으로 덮어썼음
    setPdfQuote(targetQuote);
    setPdfKind(kind);
    setIsPdfGenerating(true);
    showToast("인쇄 다이얼로그에서 '대상 = PDF로 저장'을 선택해 주세요.", 'info');

    // [PDF v4] Chrome native 인쇄 기능 사용
    //   - window.print() + @media print 스타일 (index.css)
    //   - document.title 트릭으로 자동 파일명 제안
    //   - (예전 html2pdf 방식은 화면 위치 캡처 버그가 있어 브라우저 인쇄로 바꿈)
    setTimeout(() => {
      const oldTitle = document.title;
      const filename = opts.fileName || `${quoteFilePrefix(targetQuote, kind === 'special')}_${safeFilePart(targetQuote.buyerName)}_${targetQuote.date || ''}`.trim();
      try {
        document.title = filename;
        window.print();
      } finally {
        // 인쇄 다이얼로그 닫힌 후 복원
        document.title = oldTitle;
        setIsPdfGenerating(false);
        setPdfQuote(null);
      }
    }, 400);
  };

  // [신규] 견적서를 엑셀(.xlsx)로 내보내기
  //   - PDF와 동일한 내용(바이어/날짜/통화/유효기간 + 품목별 스펙·단가)
  //   - 단가는 판매가(calcQuotePrice / calcCustomQuotePrice — 아주 옛날 견적의 추가 마크업 포함) — PDF와 같은 값
  //   - History 행에서 호출 시 해당 견적서, 작성 화면에서 호출 시 현재 quoteInput 사용
  const handleDownloadQuoteExcel = (targetQuoteFromHistory = null, kind = 'standard', opts = {}) => {
    if (!isXlsxReady || !window.XLSX) {
      showToast('엑셀 모듈을 불러오는 중입니다. 잠시 후 다시 시도해주세요.', 'error');
      return;
    }
    const targetQuote = (targetQuoteFromHistory && targetQuoteFromHistory.id) ? targetQuoteFromHistory : quoteInput;
    // kind: 'standard' 기준 견적서 / 'special' 별도 견적서 — PDF와 같이 따로 내보냄
    //  opts: { docLabel, fileName } — PDF와 같음
    const isSpecial = kind === 'special';
    const specialRows = getShownCustomItems(targetQuote);
    if (!confirmQuoteExport(targetQuote, kind, opts)) return;

    const cur = targetQuote.currency;
    const priceBasis = quotePriceBasis(cur);
    const unit = quoteUnit(targetQuote);   // 견적서 단위 'YD' / 'M' — M는 단가·중량·MCQ·수량을 M로 환산 (quoteModel 6절)
    // 기준원가가 없는 구간(예전 견적)은 빈칸. 단가는 견적서 단위로 (M = YD 판가 × 1.0936)
    const cell = (ydPrice) => {
      const v = toUnitPrice(ydPrice, targetQuote, cur);
      return v === null || v === undefined ? '' : v;
    };
    // 표 아래 조건 — PDF 약관과 같은 문구 (quoteModel.buildQuoteTerms 한 곳에서 관리 — 원화(내수) 견적은 한글, 수출은 영문)
    const notes = buildQuoteTerms(targetQuote, isSpecial ? 'special' : 'standard').map(line => `• ${line}`);

    let rows;
    let cols;
    let surchargeBlock = [];   // 소량 견적 방식 서차지 표 (기준 견적서 · [서차지 표 넣기] — 표와 약관 사이)
    const isKg = isKgQuote(targetQuote);
    const isSingle = isSinglePriceQuote(targetQuote);
    if (isKg || isSingle) {
      // 품목마다 단가 하나 — kg 견적서(기준 수량 = MOQ · kg당, quoteModel 6-A절) · 단일단가 견적서(MOQ · MCQ · 컬러 수, 6-B절). PDF OnePriceTable과 같은 칸
      rows = (targetQuote.items || []).map((item, idx) => ({
        'No': idx + 1,
        'Article': item.article || '',
        'Spec': item.itemName || '',
        'Cut(inch)': item.widthCut ?? '',
        'Full(inch)': item.widthFull ?? '',
        'GSM': item.gsm ?? '',
        [`g/${unit}`]: toUnitWeight(item.gYd, targetQuote) || '',
        ...(isKg ? {
          'MOQ(KG/article)': item.kg?.qtyKg || '',
          'MCQ(KG/color)': item.kg?.mcqKg || '',
          [`Price/KG (${cur})`]: calcKgPrice(item, targetQuote, cur) ?? '',
        } : {
          [`MOQ(${unit}/article)`]: toUnitQty(item.single?.moqYd, targetQuote) || '',
          [`MCQ(${unit}/color)`]: toUnitQty(item.single?.mcqYd, targetQuote) || '',
          'Colors(up to)': item.single?.colors || '',
          [`Price/${unit} (${cur})`]: cell(calcSinglePrice(item, targetQuote, cur)),
        }),
      }));
      cols = [{ wch: 5 }, { wch: 18 }, { wch: 28 }, { wch: 9 }, { wch: 9 }, { wch: 7 }, { wch: 8 }, { wch: 16 }, { wch: 14 }, ...(isSingle ? [{ wch: 13 }] : []), { wch: 16 }];
    } else if (!isSpecial) {
      // 기준 견적서: 고른 구간만 (PDF와 같은 판매가·같은 조건 문구)
      const tiers = getShownTiers(targetQuote);
      const isMoq = isMoqQuote(targetQuote);
      const runningText = greigeRunningLabels(targetQuote);   // 생지 러닝 아이템 글자 (내수 한글 · 수출 영문 — PDF와 같음)
      rows = (targetQuote.items || []).map((item, idx) => {
        const row = {
          'No': idx + 1,
          'Article': item.article || '',
          'Spec': item.itemName || '',
          'Cut(inch)': item.widthCut ?? '',
          'Full(inch)': item.widthFull ?? '',
          'GSM': item.gsm ?? '',
          [`g/${unit}`]: toUnitWeight(item.gYd, targetQuote),
          // 생지 러닝 아이템 — MOQ 'NO MOQ (RUNNING ITEM)' / '없음 (생지 러닝)', 기본 단가 칸 = 2,000YD 단가 (calcQuotePrice — quoteModel 7-B절)
          ...(isMoq ? { [`MOQ(${unit}/article)`]: isGreigeRunningItem(item) ? `${runningText.moq} (${runningText.moqSub})` : item.moqYd ? toUnitBreak(item.moqYd, targetQuote) : '' } : {}),
          [`MCQ(${unit}/color)`]: toUnitMcq(item.mcqYd, targetQuote),
        };
        tiers.forEach(t => { row[`${tierUnitLabel(t, targetQuote).replace(/ (YD|M)$/, '$1')} (${cur})`] = itemShowsTier(item, t.key) ? cell(calcQuotePrice(item, t.key, targetQuote, cur)) : '—'; });
        return row;
      });
      cols = [{ wch: 5 }, { wch: 16 }, { wch: 28 }, { wch: 9 }, { wch: 9 }, { wch: 7 }, { wch: 8 }, ...(isMoq ? [{ wch: 14 }] : []), { wch: 13 }, ...tiers.map(() => ({ wch: 14 }))];
      if (hasSurchargeTable(targetQuote)) {   // [서차지 표 넣기] + 칸이 하나 이상 (PDF·약관과 같은 판단)
        // 품목마다 MOQ 서차지(원단 총수량) · MCQ 서차지(컬러당) — 숫자 칸 (0 = '–', 그 품목에 없는 구간은 빈칸)
        const sc = quoteSurchargeColumns(targetQuote);
        const val = (v) => (v === null ? '' : v > 0 ? v : '–');
        surchargeBlock = [
          [],
          [`SMALL LOT SURCHARGES (${cur} PER ${unit === 'M' ? 'METER' : 'YARD'}, ADDED TO BASE PRICE)`],
          ['', 'Article', ...sc.moq.map(c => `MOQ ${surchargeRangeLabel(c)} ${unit}`), ...sc.mcq.map(c => `MCQ ${surchargeRangeLabel(c)} ${unit}/color`)],
          ...(targetQuote.items || []).map((item, idx) => {
            const sur = itemSurcharges(item, targetQuote);
            return [idx + 1, item.article || '', ...sc.moq.map(c => val(itemSurchargeAt(sur, 'moq', c))), ...sc.mcq.map(c => val(itemSurchargeAt(sur, 'mcq', c)))];
          }),
          ...(surchargeExampleLine(targetQuote) ? [[surchargeExampleLine(targetQuote)]] : []),
        ];
      }
    } else {
      // 별도 견적서: '견적서' 체크한 줄만 (수량·컬러·조건·단가)
      //  러닝 생지 줄이 있으면 'Qty per Color(YD)' 열(250/182/242)을 Colors 옆에 더함 — 없으면 예전 모양 그대로 (2026-10-07)
      //  [소량 견적 2026-12-13] 소량 견적 줄이 있으면 Base · MOQ sur. · MCQ sur. · Amount 열을 더하고,
      //   그 원단 줄(단가 'BY COLOR') 아래에 컬러마다 한 줄 + 합계 + 시험성적서 줄 (PDF 컬러별 표와 같은 값)
      const hasSplit = specialRows.some(r => isRunningRow(r) || isSmallLotRow(r));
      const hasSmall = specialRows.some(isSmallLotRow);
      const priceKey = `Price/${unit} (${cur})`;
      const line = (v) => ({
        'No': v.no ?? '',
        'Article': v.article ?? '',
        'Spec': v.spec ?? '',
        'Cut(inch)': v.cut ?? '',
        'Full(inch)': v.full ?? '',
        'GSM': v.gsm ?? '',
        [`g/${unit}`]: v.gyd ?? '',
        [`Q'TY(${unit})`]: v.qty ?? '',
        'Colors': v.colors ?? '',
        ...(hasSplit ? { [`Qty per Color(${unit})`]: v.split ?? '' } : {}),
        [`MCQ(${unit}/color)`]: v.mcq ?? '',
        ...(hasSmall ? { 'Base': v.base ?? '', 'MOQ sur.': v.moqSur ?? '', 'MCQ sur.': v.mcqSur ?? '' } : {}),
        [priceKey]: v.price ?? '',
        ...(hasSmall ? { 'Amount': v.amount ?? '' } : {}),
      });
      rows = specialRows.flatMap((r, idx) => {
        const small = isSmallLotRow(r) ? smallLotRowPricing(r, targetQuote, cur) : null;
        const head = line({
          no: idx + 1,
          article: r.article || '',
          spec: r.itemName || '',
          cut: r.widthCut ?? '',
          full: r.widthFull ?? '',
          gsm: r.gsm ?? '',
          gyd: toUnitWeight(r.gYd, targetQuote),
          qty: rowUnitQty(r, targetQuote), // M 견적서에서 M로 넣은 러닝 생지·소량 견적 줄은 넣은 M 합계 그대로
          colors: Number(r.colors) || 0,
          split: formatColorSplit(r, { quote: targetQuote }),
          mcq: toUnitMcq(r.mcqYd, targetQuote), // 컬러당 최소 수량 — 약관: 고르지 않게 나눠 MCQ 미만이면 단가 조정
          price: small ? 'BY COLOR' : cell(calcCustomQuotePrice(r, targetQuote, cur)),
        });
        if (!small) return [head];
        const colorLines = small.lines.map((l, i) => line({
          spec: `  ${smallColorLabel(r, i)}`, qty: l.qty, colors: 1,
          base: small.base, moqSur: small.moqSur || '–', mcqSur: l.mcqSur || '–', price: l.price, amount: l.amount,
        }));
        const totalLine = line({ spec: '  TOTAL', qty: small.totalQty, amount: small.total });
        // 시험성적서 줄은 없음 — 제외면 약관 '시험성적서 비용 미포함' 한 줄만 (PDF와 같음 — 2026-12-13)
        return [head, ...colorLines, totalLine];
      });
      cols = [
        { wch: 5 }, { wch: 16 }, { wch: 28 }, { wch: 9 }, { wch: 9 }, { wch: 7 }, { wch: 8 }, { wch: 10 }, { wch: 8 },
        ...(hasSplit ? [{ wch: 18 }] : []),
        { wch: 13 },
        ...(hasSmall ? [{ wch: 10 }, { wch: 10 }, { wch: 10 }] : []),
        { wch: 16 },
        ...(hasSmall ? [{ wch: 14 }] : []),
      ];
    }

    const validUntil = getQuoteValidUntil(targetQuote.date, targetQuote.validityOption);
    const meta = [
      [`GRUBIG FABRIC QUOTATION${isSpecial ? ' - SPECIAL CONDITIONS' : ''} (${priceBasis})`],
      [`Buyer: ${targetQuote.buyerName || ''}${targetQuote.attention ? `    Attn: ${targetQuote.attention}` : ''}`],
      [`Date: ${targetQuote.date || ''}    Currency: ${cur}${unit === 'M' ? '    Unit: METER' : isKg ? '    Unit: KG' : ''}    Valid Until: ${validUntil}`],
      [],
    ];
    const ws = window.XLSX.utils.aoa_to_sheet(meta);
    window.XLSX.utils.sheet_add_json(ws, rows, { origin: 'A5' });
    if (surchargeBlock.length) window.XLSX.utils.sheet_add_aoa(ws, surchargeBlock, { origin: -1 }); // 서차지 표 (소량 견적 방식)
    window.XLSX.utils.sheet_add_aoa(ws, [[], ...notes.map(n => [n])], { origin: -1 }); // 표 아래 조건 (PDF 약관과 같은 문구)
    ws['!cols'] = fitCols(cols, [Object.keys(rows[0] || {}), ...rows.map(r => Object.values(r)), ...surchargeBlock]);

    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, isSpecial ? 'Special Quotation' : 'Quotation');
    const fileParts = [quoteFilePrefix(targetQuote, isSpecial), safeFilePart(targetQuote.buyerName), targetQuote.date].filter(Boolean);
    window.XLSX.writeFile(wb, `${opts.fileName || fileParts.join('_')}.xlsx`);
    showToast(opts.docLabel ? `${opts.docLabel}를 엑셀로 내보냈습니다.` : `${isSpecial ? specialRows.length : rows.length}개 ${isSpecial ? '별도 견적 줄' : '품목'}을 엑셀로 내보냈습니다.`, 'success');
  };

  return { isPdfGenerating, pdfKind, pdfQuote, handleDownloadPDF, handleDownloadQuoteExcel };
};
