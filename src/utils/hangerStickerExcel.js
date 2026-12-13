import { buildTemplateWorkbook } from './xlsxTemplateBook';

// ============================================================
// GRUBIG ERP - 헹거 스티커 엑셀 만들기 (대표님 TAG.xlsx 양식 그대로) — 2026-10-14
//  · 양식 파일(src/assets/hanger-sticker-template.xlsx)의 첫 시트를 스티커마다 한 장씩 복사해서 값만 바꿈
//  · 스티커 1장 = 시트 1장 (시트 이름 = ART). 여러 장은 엑셀 인쇄에서 '전체 통합 문서 인쇄'
//  · 만드는 엔진은 utils/xlsxTemplateBook.js (SWATCH TAG 엑셀과 같이 씀 — 2026-12-13 꺼냄). 여기는 칸 위치만
//  · 양식 그림 = 회색 QR 자리('qrcode') + QR 그림('Picture 1')
// ============================================================

/** 값을 넣는 칸 (양식 첫 시트 기준 — 합친 칸은 왼쪽 위 칸) */
export const STICKER_CELLS = {
  art: 'E3',      // ART. (E3:E4)
  title: 'D6',    // 제목 — PERFORMANCE WOOL 자리 (D6:F7)
  content: 'E8',  // CONTENT (E8:F9)
  type: 'E10',    // TYPE (E10:F10)
  width: 'E11',   // WIDTH (E11:F11)
  weight: 'E12',  // WEIGHT (E12:F12)
  care: 'E13',    // CARE (E13:F13)
  note: 'D14',    // 아래 설명 — 맨 아래 칸 (D14:F18)
};

export const STICKER_LAYOUT = {
  label: '스티커',
  cells: STICKER_CELLS,
  qrAnchorNames: ['qrcode', 'Picture 1'],
  qrPictureName: 'Picture 1',
  fallbackSheetName: '스티커',
  emptyMessage: '뽑을 스티커가 없어요.',
};

/**
 * 헹거 스티커 엑셀 만들기 — SWATCH TAG(buildSwatchWorkbook)와 같은 모양으로 받음 (리팩토링 2026-12-14 — 예전 { sticker } 이름은 없앰)
 * @param {Uint8Array|ArrayBuffer} templateBytes 양식 xlsx (첫 시트 = 스티커 양식)
 * @param {Array<{ values: object, qrPng?: Uint8Array|null }>} pages 스티커마다 칸 값(hangerSticker.stickerCellValues) + QR 그림(PNG). QR이 없으면 QR 자리를 비움
 * @param {{ now?: Date }} [opts]
 * @returns {Uint8Array} 새 xlsx 파일
 */
export const buildStickerWorkbook = (templateBytes, pages, opts = {}) =>
  buildTemplateWorkbook(templateBytes, pages, STICKER_LAYOUT, opts);
