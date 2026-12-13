import { buildTemplateWorkbook } from './xlsxTemplateBook';

// ============================================================
// GRUBIG ERP - SWATCH TAG 엑셀 (바이어에게 보내는 스와치 카드 — 대표님 요청 2026-12-13)
//  · 양식 = EZ-TEX에서 받던 TAG 엑셀 그대로 (src/assets/swatch-tag-template.xlsx = 대표님이 준 AT2001_TAG.xlsx)
//    A4 세로 · 인쇄 영역 B2:P50 · GRUBIG 로고 · 컬러 칩 자리 6개(#A~#F) · 회사 주소 · RWS · WOOLMARK 로고 (모든 TAG에 — 대표님 결정)
//  · 원단 하나 = 시트 하나 (시트 이름 = ART). 만드는 엔진은 utils/xlsxTemplateBook.js (헹거 스티커와 같음)
//  · 칸 값은 utils/tagInfo.swatchCellValues (원단 TAG · 부가 정보 + 폭 · 중량)
// ============================================================

/** 값을 넣는 칸 (합친 칸은 왼쪽 위 칸) — EZ-TEX TAG 엑셀과 같은 자리 */
export const SWATCH_CELLS = {
  art: 'K2',          // ART (K2:M3)
  fabrication: 'J4',  // FABRICATION — 원단 구조 (J4:N5)
  content: 'F6',      // CONTENT — 혼용률 (F6:I7)
  width: 'K6',        // WIDTH (K6:M6)
  weight: 'K7',       // WEIGHT (K7:M7)
  remark: 'C8',       // REMARK — 한·영 설명 (C8:O9, 작은 글씨)
  care: 'O10',        // CARE — 세탁 (O10:P15)
  functions: 'O16',   // FUNCTION (O16:P32)
};

export const SWATCH_LAYOUT = {
  label: 'SWATCH TAG',
  cells: SWATCH_CELLS,
  qrAnchorNames: ['qrcode', 'Picture 1'], // EZ-TEX 양식 — 회색 QR 자리 + QR 그림 (I2:I5)
  qrPictureName: 'Picture 1',
  fallbackSheetName: 'TAG',
  emptyMessage: '뽑을 원단이 없어요.',
};

/**
 * SWATCH TAG 엑셀 만들기
 * @param {Uint8Array|ArrayBuffer} templateBytes 양식 xlsx
 * @param {Array<{ values: object, qrPng?: Uint8Array|null }>} pages 원단마다 칸 값(swatchCellValues) + QR 그림(PNG)
 * @returns {Uint8Array} 새 xlsx 파일
 */
export const buildSwatchWorkbook = (templateBytes, pages, opts = {}) =>
  buildTemplateWorkbook(templateBytes, pages, SWATCH_LAYOUT, opts);
