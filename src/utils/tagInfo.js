import {
  oneLine, multiLine, uniqueUpper, normalizeCare, orderCare, normalizeQrInput, stickerFieldsFromFabric, eztexQrNumber,
} from './hangerSticker';
import { compareArticle } from './helpers';

// ============================================================
// GRUBIG ERP - TAG · 부가 정보 (EZ-TEX '원단 정보 관리'의 TAG 정보 + 원단 부가 정보를 GRP로 — 대표님 요청 2026-12-13)
//  · 아이템(원단)마다 하나: 원단 문서 tagInfo = 연결된 설계서 tagInfo (같은 값 — 저장할 때 서로 옮김, '원단 비고'와 같은 방식)
//    고치는 곳: 설계서 '정보' 탭 'TAG · 부가 정보' 칸 — 원단 관리 ✎ 로 여는 창 (2026-12-18 원가 계산기는 설계서로 합침)
//  · TAG 정보 = CONTENT(혼용률) · FABRICATION · REMARK(한·영 설명)
//    부가 정보 = CATEGORY · WEIGHT 구분 · CARE(EZ-TEX 'WASH') · FUNCTION — 목록은 TAG 목록 설정 (hangerSticker.resolveStickerOptions)
//    WEIGHT 구분은 사람이 고름 (gsm으로 자동 아님 — 대표님 결정 2026-12-13)
//  · QR = EZ-TEX QR 주소 (EZ-TEX 안의 번호라 GRP에서 못 만듦 — EZ-TEX TAG 엑셀 · QR 그림 · 번호로 넣음)
//  · 쓰는 곳: SWATCH TAG 엑셀(utils/swatchTagExcel.js) · 헹거 스티커(hangerSticker.stickerTagOf) · 고객 상담 [TAG 뽑기]
// ============================================================

/** 칸 목록 — 화면 순서 · 가져오기 미리보기 · 비교에 같이 씀. list = 여러 개 고르는 칸 */
export const TAG_FIELDS = [
  { key: 'category', label: 'CATEGORY' },
  { key: 'weightClass', label: 'WEIGHT 구분' },
  { key: 'fabrication', label: 'FABRICATION' },
  { key: 'content', label: 'CONTENT' },
  { key: 'remark', label: 'REMARK' },
  { key: 'care', label: 'CARE', list: true },
  { key: 'functions', label: 'FUNCTION', list: true },
  { key: 'qr', label: 'QR' },
];
export const tagFieldLabel = (key) => TAG_FIELDS.find(f => f.key === key)?.label || key;

export const makeBlankTagInfo = () => ({
  category: '', weightClass: '', content: '', fabrication: '', remark: '', care: [], functions: [], qr: '',
});

/** 입력 칸용 — 비어 있는 칸만 채움 (글자는 고치지 않음 — 치는 중에 띄어쓰기가 지워지지 않게) */
export const tagInfoForm = (raw) => {
  const t = raw || {};
  return {
    ...makeBlankTagInfo(),
    ...t,
    care: Array.isArray(t.care) ? t.care : normalizeCare(t.care),
    functions: Array.isArray(t.functions) ? t.functions : uniqueUpper(String(t.functions || '').split(/\r?\n|,/)),
  };
};

// 설정 목록 순서로 (목록에 없는 값은 뒤에)
const orderBy = (picked, order = []) => [...order.filter(v => picked.includes(v)), ...picked.filter(v => !order.includes(v))];

/**
 * 저장 · 엑셀에 쓰는 모양 — 칸마다 앞뒤 띄어쓰기 정리 (REMARK만 줄바꿈 허용)
 *  CATEGORY · CARE · FUNCTION은 대문자, WEIGHT 구분은 글자 그대로 (EZ-TEX 'LIGHT-WEIGHT(250gsm↓)')
 *  options(TAG 목록 설정)를 주면 CARE · FUNCTION을 그 순서로
 */
export const cleanTagInfo = (raw, options = null) => {
  const t = tagInfoForm(raw);
  const functions = uniqueUpper(t.functions);
  return {
    category: oneLine(t.category).replace(/\s+/g, ' ').toUpperCase(),
    weightClass: oneLine(t.weightClass).replace(/\s+/g, ' '),
    content: oneLine(t.content),
    fabrication: oneLine(t.fabrication),
    remark: multiLine(t.remark),
    care: options ? orderCare(t.care, options.careItems) : normalizeCare(t.care),
    functions: options ? orderBy(functions, options.functions) : functions,
    qr: normalizeQrInput(oneLine(t.qr)),
  };
};

const valueEmpty = (v) => (Array.isArray(v) ? v.length === 0 : !String(v ?? '').trim());
export const tagFieldEmpty = (t, key) => valueEmpty(t?.[key]);
export const isTagInfoEmpty = (raw) => {
  const t = cleanTagInfo(raw);
  return TAG_FIELDS.every(f => valueEmpty(t[f.key]));
};
/** 칸 글자 (목록 칸은 ' · '로) — 미리보기 · 비교 */
export const tagFieldText = (t, key) => {
  const v = t?.[key];
  return Array.isArray(v) ? v.join(' · ') : String(v ?? '');
};
// 같은 값인지 — 목록은 순서 상관없이. 글자는 띄어쓰기 · 대소문자 무시, QR은 EZ-TEX 번호가 같으면 같음
//  (디버깅 2026-12-14 — 'Single Span' ↔ 'SINGLE SPAN', 주소 끝 '/' · http ↔ https 차이가 가져오기에서 '다른 칸'으로 나왔음)
const textKey = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
const sameValue = (a, b, key) => {
  const f = TAG_FIELDS.find(x => x.key === key);
  if (f?.list) {
    const x = [...(a || [])].sort();
    const y = [...(b || [])].sort();
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }
  if (key === 'qr') {
    const na = eztexQrNumber(a);
    const nb = eztexQrNumber(b);
    if (na && nb) return na === nb;
  }
  return textKey(a) === textKey(b);
};
export const tagInfoEquals = (a, b) => {
  const x = cleanTagInfo(a);
  const y = cleanTagInfo(b);
  return TAG_FIELDS.every(f => sameValue(x[f.key], y[f.key], f.key));
};
/** 채운 칸 수 (원단 관리 · 가져오기 요약) */
export const tagFilledCount = (raw) => {
  const t = cleanTagInfo(raw);
  return TAG_FIELDS.filter(f => !valueEmpty(t[f.key])).length;
};

/**
 * 설계서 → TAG에 쓰는 아이템 모양 (원단과 같은 칸 이름) — 설계서 화면 · 저장된 설계서
 *  ART = Article 번호, WIDTH · WEIGHT = 설계서 최종 스펙(내폭 · 외폭 · gsm — 저장하면 원단에도 같은 값)
 */
export const tagItemFromSheet = (sheet) => {
  const ci = sheet?.costInput || {};
  return {
    id: sheet?.linkedFabricId ? String(sheet.linkedFabricId) : '',
    article: String(sheet?.articleNo || '').trim(),
    itemName: String(sheet?.fabricName || ''),
    widthCut: ci.widthCut,
    widthFull: ci.widthFull,
    gsm: ci.gsm,
    yarns: sheet?.yarns,
    tagInfo: sheet?.tagInfo,
  };
};

/**
 * SWATCH TAG 엑셀 칸 값 (EZ-TEX TAG 양식 AT2001_TAG.xlsx — utils/swatchTagExcel.SWATCH_CELLS)
 *  item: 원단(또는 tagItemFromSheet). WIDTH · WEIGHT 글자는 헹거 스티커와 같은 함수 (내폭/외폭 · gsm g/㎡ 실제 g/yd)
 *  CARE는 줄 하나 띄워서, FUNCTION은 EZ-TEX처럼 세 줄 띄워서 (오른쪽 긴 칸)
 */
export const swatchCellValues = (item) => {
  const t = cleanTagInfo(item?.tagInfo);
  const spec = stickerFieldsFromFabric(item);
  return {
    art: spec.art,
    fabrication: t.fabrication,
    content: t.content,
    width: spec.width,
    weight: spec.weight,
    remark: t.remark,
    care: t.care.join('\n\n'),
    functions: t.functions.join('\n\n\n'),
    qr: t.qr,
  };
};

/** 받기 전에 확인할 것 — 비어 있는 칸 이름 (QR · CONTENT · FABRICATION · WIDTH · WEIGHT) */
export const swatchMissing = (values) => [
  !values.art && 'ART',
  !values.fabrication && 'FABRICATION',
  !values.content && 'CONTENT',
  (!values.width || !values.weight) && 'WIDTH·WEIGHT',
  !values.qr && 'QR',
].filter(Boolean);

// ============================================================
// EZ-TEX TAG 가져오기 (원단 관리 [EZ-TEX TAG 가져오기] — 2026-12-13)
//  · 정리본(.json) = Claude가 EZ-TEX 원단 정보 관리에서 그대로 옮긴 것 (data-import/ — git에 안 올림)
//    { source, fetchedAt, total, emptyArts, fabrics: [{ art, name, content, fabrication, remark, category[], weight[], wash[], function[] }] }
//  · GRP에 있는 원단만 (Article 같은 것 — 띄어쓰기 · 대소문자 무시). EZ-TEX에만 있는 원단은 안 가져옴
//  · 빈 칸만 채움. GRP 값과 EZ-TEX 값이 다른 칸은 미리보기에서 골라 덮어씀 (대표님 결정)
//  · 헹거 스티커에만 적혀 있던 값(CATEGORY · CONTENT · TYPE · CARE · QR)도 이때 원단으로 옮김 — 'GRP 지금 값'으로 봄
// ============================================================

const artKey = (v) => String(v ?? '').replace(/\s+/g, '').toUpperCase();

/** 정리본 파일 글자 → 원단 줄 목록 (모양이 틀리면 오류) */
export const parseEztexTagFile = (text) => {
  let data;
  try {
    data = JSON.parse(String(text || ''));
  } catch {
    throw new Error('정리본 파일을 읽을 수 없어요. Claude가 만든 EZ-TEX TAG 정리본(.json)을 올려 주세요.');
  }
  const rows = Array.isArray(data) ? data : data?.fabrics;
  if (!Array.isArray(rows) || !rows.every(r => r && typeof r === 'object' && 'art' in r)) {
    throw new Error('EZ-TEX TAG 정리본 모양이 아니에요. (원단마다 art 칸이 있어야 해요)');
  }
  return {
    source: String(data?.source || ''),
    fetchedAt: String(data?.fetchedAt || ''),
    total: Number(data?.total) || rows.length,
    rows,
  };
};

/** EZ-TEX 원단 한 줄 → TAG 정보 (CATEGORY · WEIGHT는 첫 번째 — 여러 개면 알림) */
export const ezTagOf = (row) => {
  const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
  const tag = cleanTagInfo({
    category: first(row?.category),
    weightClass: first(row?.weight),
    content: row?.content,
    fabrication: row?.fabrication,
    remark: row?.remark,
    care: Array.isArray(row?.wash) ? row.wash : [],
    functions: Array.isArray(row?.function) ? row.function : [],
    qr: '',
  });
  const notes = [];
  if (Array.isArray(row?.category) && row.category.length > 1) notes.push(`EZ-TEX CATEGORY ${row.category.length}개 (${row.category.join(', ')}) — 첫 번째만`);
  if (Array.isArray(row?.weight) && row.weight.length > 1) notes.push(`EZ-TEX WEIGHT ${row.weight.length}개 (${row.weight.join(', ')}) — 첫 번째만`);
  return { tag, notes };
};

// 원단마다 가장 최근에 고친 헹거 스티커
const latestStickerByFabric = (stickers = []) => {
  const map = new Map();
  (stickers || []).forEach(s => {
    const id = String(s?.fabricId || '');
    if (!id) return;
    const prev = map.get(id);
    if (!prev || String(s.updatedAt || '') > String(prev.updatedAt || '')) map.set(id, s);
  });
  return map;
};
const stickerTagValues = (s) => (s ? cleanTagInfo({
  category: s.title, content: s.content, fabrication: s.type, care: s.care, qr: s.qr,
}) : null);

/**
 * 가져오기 계획 — 원단마다 채울 칸 · 다른 칸
 *  지금 GRP 값 = 연결된 설계서 TAG 정보 (설계서에 아직 없으면 원단 값) — 설계서를 열 때 · 저장할 때와 같은 기준 (설계서가 원본)
 *   (디버깅 2026-12-14 — 예전엔 원단 값만 봐서, 설계서만 저장 실패한 원단은 다시 가져와도 '바뀐 것 없음'이었음)
 *  헹거 스티커 값은 GRP 값이 하나도 없을 때만 (hangerSticker.stickerTagOf 와 같은 규칙 — 스티커에 적어 둔 값이
 *   아이템에서 지운 칸을 다시 채우지 않게)
 * @param {{ fabrics, stickers, ezRows, qrByArt, sheetOf }} p  qrByArt: Map(ART → QR 주소) — EZ-TEX TAG 엑셀에서 읽은 것
 *   sheetOf: 원단 → 연결된 설계서 (fabricRowModel.linkedSheetLookup) — 없으면 원단 값만
 * @returns {{ items: Array<{ fabric, art, ezName, inEz, current, fills, diffs, notes }>, ezOnly: string[], matched, grpOnly }}
 *   fills: [{ key, value, source: 'sticker' | 'ez' }] — 빈 칸에 넣을 값 (스티커 값 먼저, 없으면 EZ-TEX)
 *   diffs: [{ key, grp, ez, grpSource: 'item' | 'sticker' }] — GRP 값과 EZ-TEX 값이 다른 칸 (고르면 EZ-TEX로)
 */
export const planTagImport = ({ fabrics = [], stickers = [], ezRows = [], qrByArt = new Map(), sheetOf = null }) => {
  const ezByArt = new Map();
  (ezRows || []).forEach(r => { const k = artKey(r?.art); if (k && !ezByArt.has(k)) ezByArt.set(k, r); });
  const stickerOf = latestStickerByFabric(stickers);
  const grpArts = new Set();
  const items = [];
  [...(fabrics || [])]
    .filter(f => artKey(f?.article))
    .sort((a, b) => compareArticle(a.article, b.article))
    .forEach(fabric => {
      const art = artKey(fabric.article);
      grpArts.add(art);
      const ezRow = ezByArt.get(art) || null;
      const { tag: ezTag, notes } = ezRow ? ezTagOf(ezRow) : { tag: makeBlankTagInfo(), notes: [] };
      const qrFromFile = qrByArt.get(art);
      if (qrFromFile) ezTag.qr = normalizeQrInput(qrFromFile);
      const sheet = sheetOf ? sheetOf(fabric) : null;
      const current = cleanTagInfo(sheet && sheet.tagInfo != null ? sheet.tagInfo : fabric.tagInfo);
      const stickerTag = isTagInfoEmpty(current) ? stickerTagValues(stickerOf.get(String(fabric.id))) : null;
      const fills = [];
      const diffs = [];
      TAG_FIELDS.forEach(({ key }) => {
        const cur = current[key];
        const fromSticker = valueEmpty(cur) && stickerTag && !valueEmpty(stickerTag[key]);
        const base = fromSticker ? stickerTag[key] : cur;
        const ezVal = ezTag[key];
        if (fromSticker) fills.push({ key, value: base, source: 'sticker' });
        if (valueEmpty(ezVal)) return;
        if (valueEmpty(base)) fills.push({ key, value: ezVal, source: 'ez' });
        else if (!sameValue(base, ezVal, key)) diffs.push({ key, grp: base, ez: ezVal, grpSource: fromSticker ? 'sticker' : 'item' });
      });
      if (!ezRow && !qrFromFile && fills.length === 0) return; // EZ-TEX에도 없고 옮길 스티커 값도 없음
      items.push({
        fabric, art, ezName: String(ezRow?.name || ''), inEz: !!ezRow, qrFromFile: !!qrFromFile, current, fills, diffs, notes,
      });
    });
  const ezOnly = [...ezByArt.keys()].filter(k => !grpArts.has(k)).sort(compareArticle);
  return {
    items,
    ezOnly,
    matched: items.filter(i => i.inEz).length,
    grpOnly: (fabrics || []).filter(f => artKey(f?.article) && !ezByArt.has(artKey(f.article))).length,
  };
};

/** 원단 하나에 넣을 TAG 정보 — 빈 칸 채움 + 고른 다른 칸(picked: Set of key)은 EZ-TEX 값. 바뀐 게 없으면 null */
export const applyTagImport = (item, picked = new Set()) => {
  const next = { ...item.current };
  item.fills.forEach(f => {
    // 스티커 값이 먼저 들어가고, 다른 칸에서 EZ-TEX를 고르면 아래에서 덮음
    if (valueEmpty(next[f.key])) next[f.key] = f.value;
  });
  item.diffs.forEach(d => { if (picked.has(d.key)) next[d.key] = d.ez; });
  return tagInfoEquals(next, item.current) ? null : cleanTagInfo(next);
};

/** 설정 목록에 없는 값 — { categories, weightClasses, careItems, functions } (가져오기 [설정 목록에 더하기]) */
export const tagValuesMissingFromOptions = (tags = [], options) => {
  const add = { categories: new Set(), weightClasses: new Set(), careItems: new Set(), functions: new Set() };
  (tags || []).forEach(t => {
    if (t.category && !options.categories.includes(t.category)) add.categories.add(t.category);
    if (t.weightClass && !options.weightClasses.includes(t.weightClass)) add.weightClasses.add(t.weightClass);
    (t.care || []).forEach(c => { if (!options.careItems.includes(c)) add.careItems.add(c); });
    (t.functions || []).forEach(c => { if (!options.functions.includes(c)) add.functions.add(c); });
  });
  return Object.fromEntries(Object.entries(add).map(([k, v]) => [k, [...v]]));
};
