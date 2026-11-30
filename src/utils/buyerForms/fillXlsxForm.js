import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';

// ============================================================
// 바이어 양식 엑셀 채우기 (공통 — 대표님 결정 2026-11-30: 바이어 양식은 받을 때마다 Claude 와 하나씩 넣음)
//  · 양식 파일(xlsx)은 그대로 두고 첫 시트의 '글자 칸'과 '체크박스'만 바꿈 → 글꼴 · 칸 크기 · 합친 칸 · 로고 · 인쇄 설정 그대로
//  · 글자 칸: 칸 주소(C4 …)에 글자를 넣음 (합친 칸은 왼쪽 위 칸) — 칸 모양(s)은 양식 그대로, 비운 값은 양식 글자 그대로 둠
//  · 체크박스: 엑셀 '양식 컨트롤' 체크박스 — 번호(shapeId, 양식마다 칸 지도에 적어 둠)로 찾아
//    ctrlProps(새 엑셀이 읽는 곳)와 VML(예전 엑셀 · 다른 프로그램이 읽는 곳) 두 곳에 같이 체크
//  · 브라우저 기능을 안 써서 Node 에서도 돌아감 (양식 칸 지도 검사)
//  · 헹거 스티커 엑셀(utils/hangerStickerExcel.js)과 같은 방식 — 그쪽은 시트를 여러 장 복사, 이쪽은 한 장 그대로 채움
// ============================================================

const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescXml = (s) => String(s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&');
// XML 에 넣을 수 없는 글자(제어 문자 등) 빼기 — 탭 · 줄 바꿈은 둠 / 엑셀이 '_x0041_' 모양을 다른 글자로 읽는 것 막기
const isXmlChar = (c) => c === 0x9 || c === 0xA || c === 0xD
  || (c >= 0x20 && c <= 0xD7FF) || (c >= 0xE000 && c <= 0xFFFD) || c >= 0x10000;
const cellText = (s) => Array.from(String(s ?? '').replace(/\r\n?/g, '\n'))
  .filter(ch => isXmlChar(ch.codePointAt(0)))
  .join('')
  .replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_');

const attrsOf = (s) => {
  const out = {};
  for (const m of String(s).matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = unescXml(m[2]);
  return out;
};
const dirOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const resolvePath = (fromFile, target) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = dirOf(fromFile).split('/').filter(Boolean);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
};
const relsPathOf = (file) => {
  const dir = dirOf(file);
  return `${dir ? `${dir}/` : ''}_rels/${file.slice(file.lastIndexOf('/') + 1)}.rels`;
};
const parseRels = (xml) => [...xml.matchAll(/<Relationship\b([^>]*?)\/?>/g)].map(m => attrsOf(m[1]));

// 칸 하나 바꾸기 — <c r="C4" s="189"/> → <c r="C4" s="189" t="inlineStr"><is><t>…</t></is></c>
const setCell = (xml, ref, value) => {
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
  const m = re.exec(xml);
  if (!m) throw new Error(`양식에 ${ref} 칸이 없어요.`);
  const attrs = attrsOf(m[1]);
  const style = attrs.s !== undefined ? ` s="${escXml(attrs.s)}"` : '';
  const t = cellText(value);
  const space = /^\s|\s$|\n/.test(t) ? ' xml:space="preserve"' : '';
  const next = `<c r="${ref}"${style} t="inlineStr"><is><t${space}>${escXml(t)}</t></is></c>`;
  return xml.slice(0, m.index) + next + xml.slice(m.index + m[0].length);
};

// 체크박스 — ctrlProp 파일의 checked · VML 모양의 <x:Checked>
const setCtrlChecked = (xml, on) => {
  const x = xml.replace(/\s+checked="[^"]*"/, '');
  return on ? x.replace(/<formControlPr\b/, '<formControlPr checked="Checked"') : x;
};
const setVmlChecked = (vml, shapeId, on) => {
  const re = new RegExp(`<v:shape\\b[^>]*\\bid="_x0000_s${shapeId}"[\\s\\S]*?</v:shape>`);
  const m = re.exec(vml);
  if (!m) return { vml, found: false };
  let shape = m[0].replace(/\s*<x:Checked>[^<]*<\/x:Checked>/g, '');
  if (on) shape = shape.replace(/(\s*)<\/x:ClientData>/, '$1 <x:Checked>1</x:Checked>$1</x:ClientData>');
  return { vml: vml.slice(0, m.index) + shape + vml.slice(m.index + m[0].length), found: true };
};

/**
 * 양식의 체크박스 목록 (칸 지도 만들 때 · 검사할 때) — [{ shapeId, name, ctrlPath }]
 */
export const listFormCheckboxes = (templateBytes) => {
  const ctx = openTemplate(templateBytes);
  return [...ctx.controls.entries()].map(([shapeId, c]) => ({ shapeId, ...c }));
};

const openTemplate = (templateBytes) => {
  let files;
  try {
    files = unzipSync(templateBytes instanceof Uint8Array ? templateBytes : new Uint8Array(templateBytes));
  } catch {
    throw new Error('양식 파일을 열 수 없어요.');
  }
  const text = (p) => {
    if (!files[p]) throw new Error(`양식에 ${p}가 없어요.`);
    return strFromU8(files[p]);
  };
  const officeRel = parseRels(text('_rels/.rels')).find(r => String(r.Type).endsWith('/officeDocument'));
  if (!officeRel) throw new Error('양식에 통합 문서가 없어요.');
  const workbookPath = resolvePath('', officeRel.Target);
  const workbook = text(workbookPath);
  const wbRels = parseRels(text(relsPathOf(workbookPath)));
  const firstSheet = workbook.match(/<sheet\b[^>]*>/);
  const sheetRel = firstSheet ? wbRels.find(r => r.Id === attrsOf(firstSheet[0])['r:id']) : null;
  if (!sheetRel) throw new Error('양식에 시트가 없어요.');
  const sheetPath = resolvePath(workbookPath, sheetRel.Target);
  const sheetXml = text(sheetPath);
  const sheetRels = files[relsPathOf(sheetPath)] ? parseRels(text(relsPathOf(sheetPath))) : [];

  // 체크박스: <control shapeId="1025" r:id="rId5" name="Check Box 1"> → ctrlProps/ctrlProp1.xml
  const controls = new Map();
  for (const m of sheetXml.matchAll(/<control\b([^>]*)>/g)) {
    const a = attrsOf(m[1]);
    const rel = sheetRels.find(r => r.Id === a['r:id']);
    if (!a.shapeId || !rel) continue;
    controls.set(Number(a.shapeId), { name: a.name || '', ctrlPath: resolvePath(sheetPath, rel.Target) });
  }
  // VML (예전 방식 그림 — 체크박스 모양이 들어 있는 것: legacyDrawing)
  const legacy = sheetXml.match(/<legacyDrawing\b[^>]*r:id="([^"]+)"/);
  const vmlRel = legacy ? sheetRels.find(r => r.Id === legacy[1]) : null;
  const vmlPath = vmlRel ? resolvePath(sheetPath, vmlRel.Target) : null;
  return { files, sheetPath, sheetXml, controls, vmlPath };
};

/**
 * 양식 엑셀 채우기
 * @param {Uint8Array|ArrayBuffer} templateBytes 양식 xlsx
 * @param {{ cells?: Record<string, string>, checks?: number[] }} fill  cells: { 'C4': '㈜그루빅통상' } (빈 글자는 양식 그대로) · checks: 체크할 체크박스 번호(shapeId)
 * @returns {Uint8Array} 새 xlsx
 */
export const fillXlsxForm = (templateBytes, { cells = {}, checks = [] } = {}) => {
  const ctx = openTemplate(templateBytes);
  const out = { ...ctx.files };

  let sheet = ctx.sheetXml;
  Object.entries(cells || {}).forEach(([ref, value]) => {
    if (String(value ?? '').trim() === '') return;
    sheet = setCell(sheet, ref, value);
  });
  out[ctx.sheetPath] = strToU8(sheet);

  const want = new Set((checks || []).map(Number));
  const unknown = [...want].filter(id => !ctx.controls.has(id));
  if (unknown.length) throw new Error(`양식에 없는 체크박스예요: ${unknown.join(', ')}`);
  let vml = ctx.vmlPath && ctx.files[ctx.vmlPath] ? strFromU8(ctx.files[ctx.vmlPath]) : null;
  ctx.controls.forEach((c, shapeId) => {
    const on = want.has(shapeId);
    if (ctx.files[c.ctrlPath]) out[c.ctrlPath] = strToU8(setCtrlChecked(strFromU8(ctx.files[c.ctrlPath]), on));
    if (vml != null) vml = setVmlChecked(vml, shapeId, on).vml;
  });
  if (vml != null) out[ctx.vmlPath] = strToU8(vml);

  return zipSync(out, { level: 6 });
};
