import { unzipSync, strFromU8 } from 'fflate';
import { attrsOf, unescXml, decodeExcelEscapes, resolvePath, relsPathOf, parseRels } from './xlsxXml';
import { parseSharedStrings, DRAWING_ANCHOR_RE, anchorName, anchorEmbedId } from './xlsxTemplateBook';

// ============================================================
// EZ-TEX에서 받은 TAG 엑셀(AT2001_TAG.xlsx 같은 것) 읽기 — ART + QR 그림 (2026-12-13)
//  · QR 번호는 EZ-TEX 안에서 정한 번호라 EZ-TEX 원단 정보로는 못 가져옴 → EZ-TEX TAG 엑셀 안의 QR 그림에서 읽음
//  · ART = K2 칸 (EZ-TEX TAG 양식). 없으면 'ART' 이름표 오른쪽 칸, 그래도 없으면 파일 이름 앞부분 (AT2001_TAG.xlsx → AT2001)
//  · QR 그림 = 이름이 'Picture 1'인 그림 (EZ-TEX 양식). 못 찾으면 다른 그림들도 차례로 (QR 읽기는 브라우저에서 — hangerStickerQr.readQrFromImage)
//  · 브라우저 기능을 안 써서 Node에서도 돌아감
// ============================================================

const CELL_RE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

const cellText = (attrs, inner, strings) => {
  if (!inner) return '';
  if (attrs.t === 'inlineStr') {
    return decodeExcelEscapes([...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => unescXml(t[1])).join(''));
  }
  const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
  if (v == null) return '';
  return attrs.t === 's' ? String(strings[Number(v)] ?? '') : unescXml(v);
};

// 'K2' → { col: 11, row: 2 }
const refPos = (ref) => {
  const m = /^([A-Z]+)(\d+)$/.exec(String(ref || ''));
  if (!m) return null;
  const col = [...m[1]].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0);
  return { col, row: Number(m[2]) };
};

/** 파일 이름 앞부분 — 'AT2001_TAG.xlsx' → 'AT2001' */
export const artFromTagFileName = (name) => String(name || '').replace(/\.xlsx$/i, '').replace(/[_\s-]*TAG$/i, '').trim().toUpperCase();

/**
 * EZ-TEX TAG 엑셀 → { art, images: Uint8Array[] } (images 첫 번째가 QR 그림 — 'Picture 1')
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {string} [fileName] ART를 칸에서 못 찾을 때 파일 이름으로
 */
export const readEztexTagXlsx = (bytes, fileName = '') => {
  let files;
  try {
    files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  } catch {
    throw new Error('엑셀 파일을 열 수 없어요.');
  }
  const text = (p) => (files[p] ? strFromU8(files[p]) : null);
  const rootRels = parseRels(text('_rels/.rels') || '');
  const officeRel = rootRels.find(r => String(r.Type).endsWith('/officeDocument'));
  if (!officeRel) throw new Error('엑셀 통합 문서가 없어요.');
  const workbookPath = resolvePath('', officeRel.Target);
  const workbook = text(workbookPath) || '';
  const wbRels = parseRels(text(relsPathOf(workbookPath)) || '');
  const firstSheet = workbook.match(/<sheet\b[^>]*>/);
  const sheetRel = firstSheet ? wbRels.find(r => r.Id === attrsOf(firstSheet[0])['r:id']) : null;
  if (!sheetRel) throw new Error('엑셀에 시트가 없어요.');
  const sheetPath = resolvePath(workbookPath, sheetRel.Target);
  const sheetXml = text(sheetPath) || '';
  const sstRel = wbRels.find(r => r.Type.endsWith('/sharedStrings'));
  const strings = sstRel ? parseSharedStrings(text(resolvePath(workbookPath, sstRel.Target)) || '') : [];

  // 칸 글자 모으기
  const cells = [];
  for (const m of sheetXml.matchAll(CELL_RE)) {
    const attrs = attrsOf(m[1]);
    const value = cellText(attrs, m[2], strings).trim();
    const pos = refPos(attrs.r);
    if (value && pos) cells.push({ ref: attrs.r, ...pos, value });
  }
  let art = (cells.find(c => c.ref === 'K2')?.value || '').toUpperCase();
  if (!art) {
    const label = cells.find(c => /^ART\.?$/i.test(c.value));
    const right = label && cells.filter(c => c.row === label.row && c.col > label.col).sort((a, b) => a.col - b.col)[0];
    art = String(right?.value || '').toUpperCase();
  }
  if (!art) art = artFromTagFileName(fileName);

  // 그림 — 'Picture 1'(QR) 먼저, 나머지 그림은 뒤에
  const images = [];
  const sheetRels = parseRels(text(relsPathOf(sheetPath)) || '');
  const drawingRel = sheetRels.find(r => r.Type.endsWith('/drawing'));
  if (drawingRel) {
    const drawingPath = resolvePath(sheetPath, drawingRel.Target);
    const drawingXml = text(drawingPath) || '';
    const drawingRels = parseRels(text(relsPathOf(drawingPath)) || '');
    const anchors = (drawingXml.match(DRAWING_ANCHOR_RE) || []).filter(a => a.includes('<xdr:pic>'));
    anchors.sort((a, b) => (anchorName(b) === 'Picture 1') - (anchorName(a) === 'Picture 1'));
    const seen = new Set();
    anchors.forEach(a => {
      const rel = drawingRels.find(r => r.Id === anchorEmbedId(a));
      if (!rel) return;
      const p = resolvePath(drawingPath, rel.Target);
      if (seen.has(p) || !files[p]) return;
      seen.add(p);
      images.push(files[p]);
    });
  }
  return { art, images };
};
