// ============================================================
// 엑셀(xlsx) 파일 안 XML 다루기 공통 — 헹거 스티커 엑셀(hangerStickerExcel.js) · 바이어 양식 엑셀(buyerForms/fillXlsxForm.js)
//  (리팩토링 2026-11-30 — 두 곳이 같은 함수를 따로 가지고 있던 것을 한 곳으로)
//  xlsx = zip 파일 · 안의 XML 을 글자로 고침 — 브라우저 기능을 안 써서 Node 에서도 돌아감
// ============================================================

export const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

// ── XML 글자 ──
export const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unescXml = (s) => String(s)
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&');
// 엑셀은 칸 글자 안의 '_x0041_' 같은 모양을 다른 글자로 읽음 → 읽을 때 풀고, 쓸 때는 '_x005F_'(밑줄)로 막음
export const decodeExcelEscapes = (s) => s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
// XML에 넣을 수 없는 글자(제어 문자 등) 빼기 — 탭·줄 바꿈은 둠
const isXmlChar = (c) => c === 0x9 || c === 0xA || c === 0xD
  || (c >= 0x20 && c <= 0xD7FF) || (c >= 0xE000 && c <= 0xFFFD) || c >= 0x10000;
/** 칸에 넣을 글자 — 줄 바꿈 맞추기 · 못 넣는 글자 빼기 · '_x0041_' 막기 (XML 이스케이프는 escXml 로 따로) */
export const encodeCellText = (s) => Array.from(String(s ?? '').replace(/\r\n?/g, '\n'))
  .filter(ch => isXmlChar(ch.codePointAt(0)))
  .join('')
  .replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_');

/** 태그 속성 글자 → { 이름: 값 } */
export const attrsOf = (s) => {
  const out = {};
  for (const m of String(s).matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = unescXml(m[2]);
  return out;
};

// ── zip 안 경로 ──
export const dirOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
export const resolvePath = (fromFile, target) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = dirOf(fromFile).split('/').filter(Boolean);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
};
export const relsPathOf = (file) => {
  const dir = dirOf(file);
  return `${dir ? `${dir}/` : ''}_rels/${file.slice(file.lastIndexOf('/') + 1)}.rels`;
};
export const relativeTo = (fromFile, toPath) => {
  const from = dirOf(fromFile).split('/').filter(Boolean);
  const to = toPath.split('/');
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i += 1;
  return [...Array(from.length - i).fill('..'), ...to.slice(i)].join('/');
};
/** _rels 파일 → [{ Id, Type, Target, … }] */
export const parseRels = (xml) => [...xml.matchAll(/<Relationship\b([^>]*?)\/?>/g)].map(m => attrsOf(m[1]));
