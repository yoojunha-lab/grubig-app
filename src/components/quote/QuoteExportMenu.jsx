import React from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { DropMenu } from '../common/DropMenu';
import { getShownCustomItems, isMeterQuote } from '../../utils/quoteModel';

// ============================================================
// [PDF · 엑셀 ▾] — 바이어 견적서 내보내기 버튼 하나 (견적 목록 · 견적서 안 — 2026-12-30, 예전엔 버튼 4개)
//  kinds: 보여 줄 견적서 ('standard' 기준 견적서 · 'special' 별도 견적서) — 내보낼 품목이 없는 견적서는 빠짐
//  onPdf(kind) · onExcel(kind): useQuoteExport 의 handleDownloadPDF · handleDownloadQuoteExcel
// ============================================================

const NAMES = { standard: '기준 견적서', special: '별도 견적서' };
const DESCS = { standard: '수량 구간별 단가', special: '수량 · 컬러를 정해 따로 계산한 줄' };

export const QuoteExportMenu = ({ quote, kinds = ['standard', 'special'], onPdf, onExcel, className = '' }) => {
  const has = { standard: (quote?.items || []).length > 0, special: getShownCustomItems(quote).length > 0 };
  const list = kinds.filter(k => has[k]);
  const unit = isMeterQuote(quote) ? ' (M)' : '';
  const items = list.flatMap(k => [
    { key: `${k}_pdf`, icon: Download, tone: 'text-indigo-700', label: `${NAMES[k]} PDF${unit}`, desc: DESCS[k], onPick: () => onPdf(k) },
    { key: `${k}_xls`, icon: FileSpreadsheet, tone: 'text-emerald-700', label: `${NAMES[k]} 엑셀${unit}`, onPick: () => onExcel(k) },
  ]);
  if (!items.length) items.push({ key: 'none', label: '내보낼 품목이 없어요', desc: kinds.includes('standard') ? '원단을 먼저 넣어 주세요' : "줄을 넣고 '견적서' 칸을 체크해 주세요", disabled: true });
  return (
    <DropMenu items={items} title="바이어 견적서 내보내기" width={230} className={className}>
      <Download className="w-3 h-3" /> PDF · 엑셀
    </DropMenu>
  );
};
