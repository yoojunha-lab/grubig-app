import { compareArticle, todayLocalISO, getQuoteValidUntil } from './helpers';
import { stickerFieldsFromFabric } from './hangerSticker';
import { normalizeAttachments, attachmentsForSave } from './attachFiles';
import { blankEtcQuote, normalizeEtcQuote, hasEtcQuote, etcArticleLabel } from './etcQuoteModel';

// ============================================================
// GRUBIG ERP (GRP) - 영업 ▾ 고객 상담 관리 계산 — 대표님 요청 2026-12-13 (docs/counsel.md)
//  EZ-TEX '고객 상담 관리'를 GRP로 옮김 (EZ-TEX 상담은 더 안 씀 — 예전 상담은 가져오지 않음)
//  - 상담 한 건: 상담 번호(상담일-순번) · 구분(상담 · 기타견적 · 스와치요청 · 전시회 — 2026-12-29) · 상담일 · 고객사 · 담당자 · 이메일 · 전화번호 · 주소(고객사 쪽 — 2026-12-29) · 브랜드 · 내수/수출 · 상담자 · 비고
//               + 상담 원단 · 스와치 발송(보낸 날 · 완료 · 원단) · 원단기타견적(etcQuote — 2026-12-28, 계산은 etcQuoteModel)
//  - 예전 견적(quote — 견적일 · 비고 · GRP 견적서 연결)은 2026-12-28부터 새로 적지 않음. 적어 둔 상담에만 읽기로 보임 (지우지 않음)
//  - 원단 줄은 fabricId로 원단 관리를 가리킴 — Article · 원단명 · 폭 · 중량은 늘 지금 원단 값
//    (헹거 스티커 · 컬렉션과 같은 규칙). 담을 때 적어 둔 값은 원단이 지워졌을 때만 씀
//  - 화면 없는 순수 함수만 (저장은 hooks/domains/useCounsel.js)
// ============================================================

export const COUNSEL_SCHEMA = 1;

/** 내수/수출 이름 — 값은 견적서와 같음 ('domestic' | 'export') */
export const marketLabel = (m) => (m === 'export' ? '수출' : '내수');

/**
 * 구분 — 무엇 때문에 적은 상담인지 (대표님 요청 2026-12-29). 하나만 고름 · 구분이 없던 예전 상담은 '상담'
 *  목록은 회사 공통 설정에서 더하고 뺌 (settings/general.counselKinds — [구분 설정]). 이 넷은 저장 전 기본 목록
 *  모양 [{ key, label, off }] — off: 목록에서 지운 것 (고르는 칸에는 안 나오고, 그 구분으로 적은 상담에는 이름이 그대로)
 *  key 'swatch' · 'quote'는 고르면 그 칸(스와치 발송 · 원단기타견적)이 펼쳐짐
 */
export const COUNSEL_KINDS = [
  { key: 'counsel', label: '상담' },
  { key: 'quote', label: '기타견적' },
  { key: 'swatch', label: '스와치요청' },
  { key: 'exhibition', label: '전시회' },
];
const DEFAULT_KIND = COUNSEL_KINDS[0].key;
const str = (v) => String(v ?? '').trim();
const cleanKind = (k) => str(k) || DEFAULT_KIND;
export const cleanKindName = (v) => str(v).replace(/\s+/g, ' ');

/** 저장된 구분 목록 → 쓸 목록 (아직 저장 전이거나 쓸 것이 하나도 없으면 기본 넷) */
export const resolveCounselKinds = (raw) => {
  const seen = new Set();
  const list = (Array.isArray(raw) ? raw : [])
    .map(k => ({ key: str(k?.key), label: cleanKindName(k?.label), ...(k?.off === true ? { off: true } : {}) }))
    .filter(k => k.key && k.label && !seen.has(k.key) && seen.add(k.key));
  return list.some(k => !k.off) ? list : COUNSEL_KINDS;
};
/** 고를 수 있는 구분 */
export const activeCounselKinds = (kinds) => (kinds || COUNSEL_KINDS).filter(k => !k.off);
/** 고르는 칸 — 지금 쓰는 구분 + 목록에서 지웠지만 이미 쓰인 구분(usedKeys)도 */
export const counselKindOptions = (kinds, usedKeys = []) => (kinds || COUNSEL_KINDS).filter(k => !k.off || usedKeys.includes(k.key));
/** 구분 이름 — 목록에 없으면 '—' */
export const kindLabel = (k, kinds = COUNSEL_KINDS) => kinds.find(x => x.key === cleanKind(k))?.label || '—';
/** 새 상담 구분 — '상담', 목록에서 지웠으면 맨 위 것 */
export const defaultCounselKind = (kinds) => {
  const list = activeCounselKinds(kinds);
  return (list.find(k => k.key === DEFAULT_KIND) || list[0]).key;
};
const sameName = (a, b) => a.replace(/\s/g, '').toUpperCase() === b.replace(/\s/g, '').toUpperCase();
/** 구분 더하기 — 지웠던 이름이면 그 구분을 다시 씀 (그 구분으로 적은 예전 상담과 이어지게). 반환 { kinds, error } */
export const addCounselKind = (kinds, name) => {
  const label = cleanKindName(name);
  if (!label) return { kinds, error: '구분 이름을 적어 주세요.' };
  const found = kinds.find(k => sameName(k.label, label));
  if (found && !found.off) return { kinds, error: `'${found.label}'은(는) 이미 있어요.` };
  if (found) return { kinds: [...kinds.filter(k => k !== found), { key: found.key, label }], error: '' };
  return { kinds: [...kinds, { key: `k_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label }], error: '' };
};
/** 구분 지우기 — 고르는 목록에서만 빠짐 */
export const removeCounselKind = (kinds, key) => kinds.map(k => (k.key === key ? { ...k, off: true } : k));

const isYmd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(str(v));

// ------------------------------------------------------------
// 1. 빈 상담 · 읽기 · 저장 모양
// ------------------------------------------------------------

const blankSwatch = () => ({ sendDate: '', done: false, fabrics: [] });
const blankQuote = () => ({ date: '', validityOption: '2weeks', done: false, note: '', quoteIds: [] });

/** 새 상담 — 상담일 오늘, 상담자 = 로그인한 사람 */
export const makeBlankCounsel = ({ counselor = '', today = todayLocalISO(), kind = DEFAULT_KIND } = {}) => ({
  id: '',
  counselNo: '',
  kind,
  counselDate: today,
  buyerName: '',
  contact: '',
  email: '',
  phone: '',
  address: '',
  brand: '',
  marketType: 'domestic',
  counselor: str(counselor),
  note: '',
  attachments: [],      // 첨부파일 이름 · 크기 (내용은 counselFiles 에 따로 — utils/attachFiles)
  attachRemoved: [],    // 이 화면에서 지운 첨부 id — 저장할 때 씀 (문서에는 안 남음)
  fabrics: [],
  swatch: blankSwatch(),
  quote: blankQuote(),
  etcQuote: blankEtcQuote(),
  favoriteBy: [],
});

/** 원단 줄 구별 — 원단 id로, 원단이 없는 줄은 Article 글자로 */
const fabricRowKey = (r) => (r.fabricId ? `id:${r.fabricId}` : `art:${str(r.article).toUpperCase()}`);

/** 원단 줄 정리 — fabricId 없는 줄도 Article 글자가 있으면 남김 (원단을 지운 뒤) */
const normalizeFabricRow = (r) => ({
  fabricId: str(r?.fabricId),
  article: str(r?.article).toUpperCase(),
  itemName: str(r?.itemName),
  width: str(r?.width),
  weight: str(r?.weight),
});
const normalizeFabricRows = (rows) => {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).map(normalizeFabricRow).filter(r => {
    if (!r.fabricId && !r.article) return false;
    const key = fabricRowKey(r);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** 저장소 문서 → 화면 모양 (빠진 칸 채움) */
export const normalizeCounsel = (raw = {}) => {
  const sw = raw.swatch || {};
  const q = raw.quote || {};
  return {
    ...makeBlankCounsel({ today: str(raw.counselDate) || todayLocalISO() }),
    id: str(raw.id),
    counselNo: str(raw.counselNo),
    kind: cleanKind(raw.kind),
    counselDate: isYmd(raw.counselDate) ? str(raw.counselDate) : todayLocalISO(),
    buyerName: str(raw.buyerName),
    contact: str(raw.contact),
    email: str(raw.email),
    phone: str(raw.phone),
    address: str(raw.address),
    brand: str(raw.brand),
    marketType: raw.marketType === 'export' ? 'export' : 'domestic',
    counselor: str(raw.counselor),
    note: String(raw.note ?? ''),
    attachments: normalizeAttachments(raw.attachments),
    attachRemoved: (Array.isArray(raw.attachRemoved) ? raw.attachRemoved : []).map(str).filter(Boolean),
    fabrics: normalizeFabricRows(raw.fabrics),
    swatch: {
      sendDate: isYmd(sw.sendDate) ? str(sw.sendDate) : '',
      done: sw.done === true,
      fabrics: normalizeFabricRows(sw.fabrics),
    },
    quote: {
      date: isYmd(q.date) ? str(q.date) : '',
      validityOption: str(q.validityOption) || '2weeks',
      done: q.done === true,
      note: String(q.note ?? ''),
      quoteIds: [...new Set((Array.isArray(q.quoteIds) ? q.quoteIds : []).map(str).filter(Boolean))],
    },
    etcQuote: normalizeEtcQuote(raw.etcQuote),
    favoriteBy: [...new Set((Array.isArray(raw.favoriteBy) ? raw.favoriteBy : []).map(str).filter(Boolean))],
    authorName: str(raw.authorName),
    createdAt: raw.createdAt || '',
    updatedAt: raw.updatedAt || '',
    updatedBy: str(raw.updatedBy),
  };
};

/**
 * 저장할 칸만 (작성 화면 값 → 문서). '저장 안 한 변경' 비교는 이 모양 위에서 (counselCompareShape) —
 *  앞뒤 띄어쓰기 · 빈 원단 줄 · 즐겨찾기(누르면 바로 저장되는 칸) · id · 날짜 기록은 비교에서 빠짐
 */
export const cleanCounselForSave = (c) => {
  const n = normalizeCounsel(c);
  return {
    schemaVersion: COUNSEL_SCHEMA,
    counselNo: n.counselNo,
    kind: n.kind,
    counselDate: n.counselDate,
    buyerName: n.buyerName,
    contact: n.contact,
    email: n.email,
    phone: n.phone,
    address: n.address,
    brand: n.brand,
    marketType: n.marketType,
    counselor: n.counselor,
    note: String(c?.note ?? '').replace(/\s+$/, ''),
    attachments: attachmentsForSave(n.attachments),
    fabrics: n.fabrics,
    swatch: n.swatch,
    quote: { ...n.quote, note: String(c?.quote?.note ?? '').replace(/\s+$/, '') },
    etcQuote: n.etcQuote,
  };
};

/**
 * '저장 안 한 변경' 비교 모양 — 저장할 칸과 같고, 원단 줄은 '어떤 원단이 담겼는지'만 봄.
 *  Article · 원단명 · 폭 · 중량은 사람이 고치는 칸이 아니라 저장할 때 지금 원단 값으로 다시 적히므로,
 *  원단 관리에서 폭을 고친 뒤 상담을 열거나 저장해도 '저장 안 한 변경'으로 잡히지 않게
 */
const fabricRowKeys = (rows) => (rows || []).map(fabricRowKey);
export const counselCompareShape = (c) => {
  const clean = cleanCounselForSave(c);
  return { ...clean, attachments: clean.attachments.map(a => a.id), fabrics: fabricRowKeys(clean.fabrics), swatch: { ...clean.swatch, fabrics: fabricRowKeys(clean.swatch.fabrics) } };
};

// 묶음마다: 여기서 하나도 안 고쳤고(처음 모양 그대로) 저장소가 다르면 저장소 값으로. 반환: 하나라도 받았으면 true
const takeUntouched = (out, groups, { mine, before, stored, values }) => {
  const same = (a, b, k) => JSON.stringify(a?.[k]) === JSON.stringify(b?.[k]);
  const taken = groups.filter(keys => keys.every(k => same(mine, before, k)) && !keys.every(k => same(mine, stored, k)));
  taken.flat().forEach(k => { out[k] = values[k]; });
  return taken.length > 0;
};
const BUYER_GROUP = ['buyerName', 'contact', 'email', 'phone', 'address', 'brand'];
/**
 * 두 PC가 같은 상담을 고칠 때 — 이 화면에서 안 고친 칸은 저장소 값(다른 PC가 그 사이 고친 것)을 그대로 둠 (디버깅 2026-12-30)
 *  같이 움직이는 칸은 묶음으로: 내수/수출 + 원단기타견적(단가가 달라짐) · 보낸 날 + 발송 완료 · 고객사가 서로 다르면 고객사 + 연락처
 *  같은 칸을 둘 다 고쳤으면 나중에 저장한 쪽. 첨부파일은 따로 (attachmentsAfterSave)
 * @param mine   이 화면의 상담  @param before 불러왔을 때 모양 (counselCompareShape)  @param stored 저장소 상담
 * @returns {{ counsel, took: boolean }} took = 다른 쪽 값을 받은 칸이 있음
 */
export const mergeCounsel = (mine, before, stored) => {
  const m = counselCompareShape(mine);
  const s = counselCompareShape(stored);
  const counsel = { ...mine, swatch: { ...mine.swatch } };
  const oneByOne = ['kind', 'counselDate', 'counselor', 'note', 'fabrics', 'quote'].map(k => [k]);
  const buyer = m.buyerName === s.buyerName ? BUYER_GROUP.map(k => [k]) : [BUYER_GROUP];
  const tookTop = takeUntouched(counsel, [...oneByOne, ...buyer, ['marketType', 'etcQuote']], { mine: m, before, stored: s, values: stored });
  const tookSwatch = takeUntouched(counsel.swatch, [['sendDate', 'done'], ['fabrics']], { mine: m.swatch, before: before?.swatch, stored: s.swatch, values: stored.swatch });
  return { counsel, took: tookTop || tookSwatch };
};

/** 저장 전 확인 — 문제가 있으면 알림 글, 없으면 null */
export const validateCounsel = (clean) => {
  if (!isYmd(clean.counselDate)) return '상담일을 넣어 주세요.';
  if (!clean.buyerName) return '고객사를 적거나 골라 주세요.';
  return null;
};

// ------------------------------------------------------------
// 2. 상담 번호 — 상담일 '20261213-001' (EZ-TEX와 같은 모양, 상담일마다 001부터)
// ------------------------------------------------------------

/** 그 상담일의 다음 번호 */
export const nextCounselNo = (counsels, date) => {
  const day = (isYmd(date) ? str(date) : todayLocalISO()).replace(/-/g, '');
  const max = (counsels || []).reduce((m, c) => {
    const hit = str(c?.counselNo).match(/^(\d{8})-(\d+)$/);
    return hit && hit[1] === day ? Math.max(m, Number(hit[2]) || 0) : m;
  }, 0);
  return `${day}-${String(max + 1).padStart(3, '0')}`;
};

/** 문서 id — 번호로 '없을 때만 만들기' (두 PC가 같은 번호로 동시에 저장해도 겹치지 않게 — LAB-DIP와 같음) */
export const counselDocId = (counselNo) => `cs_${str(counselNo)}`;

// ------------------------------------------------------------
// 3. 원단 줄 — 늘 지금 원단 값 (지워졌으면 담을 때 적어 둔 값)
// ------------------------------------------------------------

/** 원단 → 원단 줄 (담을 때 적어 둘 값 — 폭 · 중량 글자는 헹거 스티커 TAG와 같은 모양) */
export const fabricRowOf = (fabric) => {
  const spec = stickerFieldsFromFabric(fabric);
  return {
    fabricId: str(fabric?.id),
    article: spec.art,
    itemName: str(fabric?.itemName),
    width: spec.width,
    weight: spec.weight,
  };
};

/** 원단 id → 원단 (목록 한 번 만들어 두고 씀) */
export const fabricMapOf = (fabrics) => new Map((fabrics || []).map(f => [String(f.id), f]));

/** 화면에 보일 원단 줄 — { article, itemName, width, weight, missing(원단이 지워짐) } */
export const fabricView = (row, fabricMap) => {
  const fabric = row?.fabricId ? fabricMap?.get(String(row.fabricId)) : null;
  if (fabric) return { ...fabricRowOf(fabric), missing: false };
  return { ...normalizeFabricRow(row), missing: true };
};

/** 비고 칸 줄 수 — 적은 만큼만 커짐 (한 줄 글자 수 · 최대 줄 — 칸 폭에 맞춰, 그 뒤는 칸 안에서 스크롤) */
export const noteRows = (text, perLine = 40, max = 8) =>
  Math.min(max, String(text || '').split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0));

/** 접힌 칸 요약 — Article 이어 쓰기 ('GB-2401 · PW1050') */
export const articleSummary = (rows, fabricMap) => (rows || []).map(r => fabricView(r, fabricMap).article).filter(Boolean).join(' · ');

/** 줄들 — 저장할 때마다 지금 원단 값으로 다시 적어 둠 (컬렉션과 같음 — 원단을 나중에 지워도 마지막 값이 남게) */
export const refreshFabricRows = (rows, fabricMap) =>
  (rows || []).map(r => {
    const fabric = r?.fabricId ? fabricMap?.get(String(r.fabricId)) : null;
    return fabric ? fabricRowOf(fabric) : normalizeFabricRow(r);
  });

/**
 * 원단 담기 — 이미 있는 원단은 빼고, Article 순서 자리에 끼워 넣음
 * @returns {{ rows, added: number, skipped: number }}
 */
export const addFabricRows = (rows, fabrics, fabricMap) => {
  const list = [...(rows || [])];
  const has = new Set(list.map(fabricRowKey));
  let added = 0;
  let skipped = 0;
  (fabrics || []).forEach(f => {
    const row = fabricRowOf(f);
    const key = `id:${row.fabricId}`;
    if (!row.fabricId || has.has(key)) { skipped += 1; return; }
    has.add(key);
    list.push(row);
    added += 1;
  });
  const articleOf = (r) => fabricView(r, fabricMap).article;
  list.sort((a, b) => compareArticle(articleOf(a), articleOf(b)));
  return { rows: list, added, skipped };
};

// 붙여넣은 글에서 Article처럼 생긴 글자 ('PW1060' · 'GB-2401A') — 못 찾았을 때 알려 줄 것과 원단명 · 수량 같은 다른 칸을 가름
const ARTICLE_LIKE = /^[A-Z]{1,5}-?\d{2,}[A-Z0-9-]*$/;
const PASTE_HEADER = /^(NO\.?|ART|ARTICLE|ART\.?\s*\/?\s*NO\.?|아티클|품번|원단명)$/;

/**
 * 붙여넣은 글 → 원단 (대표님 요청 2026-12-29 '아티클은 복사에서 한번에 붙여넣기로')
 *  엑셀 세로 줄 · 가로 줄 · 여러 칸(Article 옆에 원단명 · 수량이 같이 와도 됨) · 쉼표/띄어쓰기로 이어진 글(카톡 · 메일)
 *  Article은 견적서 복붙과 같이 글자가 똑같을 때만 (대소문자 · 앞뒤 띄어쓰기 무시)
 *  Article 옆 칸의 원단명('C40/SP20 SINGLE JERSEY')에 든 번수 글자는 '못 찾은 Article'로 안 봄
 * @returns {{ fabrics: Array, notFound: string[] }} notFound = 원단 관리에 없는 Article (겹치면 하나)
 */
export const fabricsFromPastedText = (text, savedFabrics) => {
  const byArticle = new Map();
  (savedFabrics || []).forEach(f => {
    const key = str(f?.article).toUpperCase();
    if (key && !byArticle.has(key)) byArticle.set(key, f);
  });
  const clean = (v) => str(String(v ?? '').replace(/[\u200b\ufeff"']/g, '').replace(/\u00a0/g, ' ')).toUpperCase();
  const found = new Map();
  const missed = new Set();
  const take = (key) => { const f = byArticle.get(key); found.set(String(f.id), f); };
  String(text ?? '').split(/\r\n|\r|\n/).forEach(line => {
    const cells = line.split('\t').map(clean).filter(Boolean);
    if (!cells.length) return;
    const read = cells.map(cell => {
      if (byArticle.has(cell)) { take(cell); return { hit: true, miss: [], words: false }; }
      // 한 칸에 여러 Article — 쉼표 · 띄어쓰기 · '/' 로 이어 적은 것
      const parts = cell.split(/[,;·、\s]+/).flatMap(t => (byArticle.has(t) ? [t] : t.split('/'))).filter(Boolean);
      const known = parts.filter(t => byArticle.has(t));
      known.forEach(take);
      const others = parts.filter(t => !byArticle.has(t));
      return { hit: known.length > 0, miss: others.filter(t => ARTICLE_LIKE.test(t)), words: others.some(t => !ARTICLE_LIKE.test(t)) };
    });
    const hit = read.some(r => r.hit);
    const miss = read.flatMap(r => (hit && !r.hit && r.words ? [] : r.miss));
    miss.forEach(m => missed.add(m));
    // Article처럼 안 생긴 줄도 조용히 버리지 않고 알려 줌 (제목 줄은 빼고)
    if (!hit && !miss.length && !PASTE_HEADER.test(cells[0])) missed.add(cells[0].slice(0, 30));
  });
  return { fabrics: [...found.values()], notFound: [...missed] };
};

/** 원단 줄 빼기 */
export const removeFabricRow = (rows, row) => (rows || []).filter(r => {
  if (row.fabricId) return String(r.fabricId) !== String(row.fabricId);
  return !!r.fabricId || str(r.article) !== str(row.article); // 원단이 없는 줄은 Article 글자로
});

/** 컬렉션 → 원단 (컬렉션 아티클 중 지금 원단 관리에 있는 것만) */
export const fabricsOfCollection = (collection, fabricMap) =>
  (collection?.items || []).map(it => fabricMap.get(String(it?.fabricId))).filter(Boolean);

// ------------------------------------------------------------
// 4. 스와치 · 견적 상태
// ------------------------------------------------------------

/** 스와치 — 'none'(원단 없음) | 'waiting'(아직 안 보냄) | 'sent'(보냄 — 완료 체크) */
export const swatchStatus = (c) => {
  const sw = c?.swatch || {};
  if (!(sw.fabrics || []).length) return sw.done ? 'sent' : 'none';
  return sw.done ? 'sent' : 'waiting';
};

/** 예전 견적 칸(2026-12-28 전 — 견적일 · 비고 · 견적서 연결)에 적은 것이 있는지 — 있는 상담에만 읽기로 보임 */
export const hasLegacyQuote = (c) => {
  const q = c?.quote || {};
  return !!(q.done || q.date || (q.quoteIds || []).length || str(q.note));
};

/** 견적 — 'none'(견적 없음) | 'waiting'(견적 내야 함) | 'done'(완료). 원단기타견적을 적은 상담은 그 완료로, 아니면 예전 견적 칸으로 */
export const quoteStatus = (c) => {
  if (hasEtcQuote(c?.etcQuote)) return c.etcQuote.done ? 'done' : 'waiting';
  if (!hasLegacyQuote(c)) return 'none';
  return c.quote.done ? 'done' : 'waiting';
};

/** 견적 유효기간 끝나는 날 글자 (견적일 없으면 '') — 견적서와 같은 계산 */
export const quoteValidUntilText = (q) => (isYmd(q?.date) ? getQuoteValidUntil(q.date, q.validityOption || '2weeks', 'ko') : '');

/**
 * 스와치 보낸 날을 넣으면 완료 자동 체크 · 완료를 체크했는데 날짜가 없으면 오늘 · 보낸 날을 지우면 완료도 풀림 (날짜 없이 '보냄'으로 남지 않게)
 *  (EZ-TEX에서는 날짜를 넣고 완료를 안 눌러 '미완료'로 남은 상담이 많았음 — 대표님과 정함 2026-12-13)
 */
export const withSwatchPatch = (swatch, patch, today = todayLocalISO()) => {
  const next = { ...(swatch || blankSwatch()), ...patch };
  if ('sendDate' in patch && patch.sendDate && !swatch?.sendDate) next.done = true;
  if ('sendDate' in patch && !patch.sendDate && swatch?.sendDate) next.done = false;
  if ('done' in patch && patch.done && !next.sendDate) next.sendDate = today;
  return next;
};

// ------------------------------------------------------------
// 5. 목록 — 찾기 · 거르기 · 정렬
// ------------------------------------------------------------

/** 찾기 글자 — 상담 번호 · 고객사 · 담당자 · 이메일 · 전화번호(숫자만 적어도) · 주소 · 브랜드 · 상담자 · 비고 · 첨부파일 이름 · 견적 비고 · 상담/스와치 원단 Article · 원단명 · 견적 줄 */
export const counselSearchText = (c, fabricMap, kinds) => {
  const rows = [...(c.fabrics || []), ...(c.swatch?.fabrics || [])].map(r => fabricView(r, fabricMap));
  return [
    c.counselNo, kindLabel(c.kind, kinds), c.buyerName, c.contact, c.email, c.phone, str(c.phone).replace(/\D/g, ''), c.address, c.brand, c.counselor, c.note, c.quote?.note, c.etcQuote?.note,
    ...(c.attachments || []).map(a => a.name),
    ...rows.flatMap(r => [r.article, r.itemName]),
    ...(c.etcQuote?.items || []).flatMap(l => [etcArticleLabel(l, c.marketType), l.name, l.specText, l.memo]),
  ].filter(Boolean).join(' ').toUpperCase();
};

/** 찾을 곳 — 원단 Article만 따로 (EZ-TEX 'Art/No 상담 원단 · 스와치 원단') */
export const COUNSEL_ART_SCOPES = [
  { key: 'any', label: '어디든' },
  { key: 'counsel', label: '상담 원단' },
  { key: 'swatch', label: '스와치 원단' },
  { key: 'quote', label: '견적' },
];

export const blankCounselFilters = () => ({
  term: '', from: '', to: '', kind: 'all', market: 'all', counselor: 'all', mine: false, favorite: false,
  swatch: 'all', quote: 'all', article: '', articleIn: 'any',
});

/** 거르기 칸을 하나라도 바꿨는지 ([거르기 지우기] 보일 때) */
export const hasCounselFilters = (f) => {
  const b = blankCounselFilters();
  return Object.keys(b).some(k => f[k] !== b[k]);
};

/**
 * '전체 상담 ▾' 드롭다운 하나 ↔ 거르기 칸 셋(내 상담 · 즐겨찾기 · 상담자) — 2026-12-29 목록 한 줄로 모음
 *  값: 'all' | 'mine' | 'favorite' | 'by:이름'
 */
export const counselWhoValue = (f) => (f.mine ? 'mine' : f.favorite ? 'favorite' : f.counselor !== 'all' ? `by:${f.counselor}` : 'all');
export const counselWhoPatch = (value) => ({
  mine: value === 'mine',
  favorite: value === 'favorite',
  counselor: String(value).startsWith('by:') ? String(value).slice(3) : 'all',
});

/**
 * 상담 거르기
 * @param {Array<{ c, text }>} items 정규화한 상담 + 찾기 글자
 * @param {Object} f 거르기 칸 (blankCounselFilters 모양)
 * @param {{ me, meKey, fabricMap }} ctx me = 로그인 이름(내 상담), meKey = 즐겨찾기 키
 */
export const filterCounsels = (items, f, { me = '', meKey = '', fabricMap } = {}) => {
  const term = str(f.term).toUpperCase();
  const art = str(f.article).toUpperCase();
  return (items || []).filter(({ c, text }) => {
    if (term && !text.includes(term)) return false;
    if (f.from && c.counselDate < f.from) return false;
    if (f.to && c.counselDate > f.to) return false;
    if (f.kind !== 'all' && c.kind !== f.kind) return false;
    if (f.market !== 'all' && c.marketType !== f.market) return false;
    if (f.counselor !== 'all' && c.counselor !== f.counselor) return false;
    if (f.mine && (!me || c.counselor !== me)) return false;
    if (f.favorite && !(c.favoriteBy || []).includes(meKey)) return false;
    if (f.swatch !== 'all') {
      const s = swatchStatus(c);
      if (f.swatch === 'has' ? s === 'none' : s !== f.swatch) return false;
    }
    if (f.quote !== 'all') {
      const s = quoteStatus(c);
      if (f.quote === 'has' ? s === 'none' : s !== f.quote) return false;
    }
    if (art) {
      const inScope = (key) => f.articleIn === 'any' || f.articleIn === key;
      const rows = [...(inScope('counsel') ? c.fabrics || [] : []), ...(inScope('swatch') ? c.swatch?.fabrics || [] : [])];
      const quoted = inScope('quote') ? c.etcQuote?.items || [] : [];
      if (!rows.some(r => fabricView(r, fabricMap).article.includes(art))
        && !quoted.some(l => etcArticleLabel(l, c.marketType).toUpperCase().includes(art))) return false;
    }
    return true;
  });
};

/** 목록 순서 — 상담일 최신순, 같은 날은 번호 큰 것 먼저 (EZ-TEX와 같음) */
export const sortCounsels = (items) => [...(items || [])].sort((a, b) =>
  String(b.c.counselDate).localeCompare(String(a.c.counselDate))
  || String(b.c.counselNo).localeCompare(String(a.c.counselNo))
  || String(b.c.updatedAt || '').localeCompare(String(a.c.updatedAt || '')));

/** 상담자 이름들 (목록 거르기 · 작성 칸 고르기) — 많이 쓴 순 */
export const counselorNames = (counsels) => {
  const count = new Map();
  (counsels || []).forEach(c => { const n = str(c?.counselor); if (n) count.set(n, (count.get(n) || 0) + 1); });
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n);
};

const buyerKey = (name) => str(name).toUpperCase();
// 그 고객사 상담에 적었던 값들 (겹치면 하나 · 가나다순)
const usedByBuyer = (counsels, buyerName, field) => {
  const key = buyerKey(buyerName);
  return [...new Set((counsels || [])
    .filter(c => buyerKey(c?.buyerName) === key)
    .map(c => str(c?.[field])).filter(Boolean))].sort((a, b) => a.localeCompare(b));
};

/** 그 고객사에 쓴 브랜드들 (작성 칸 고르기) */
export const brandsOfBuyer = (counsels, buyerName) => usedByBuyer(counsels, buyerName, 'brand');

/** 거래처(partners)에서 이름이 같은 곳 (대소문자 무시) — 없으면 null */
export const partnerOfName = (partners, buyerName) => {
  const key = buyerKey(buyerName);
  return key ? (partners || []).find(p => buyerKey(p?.name) === key) || null : null;
};

/** 고객사 쪽 연락처 칸 — 거래처를 고르면 거래처에 적힌 값이 들어옴 (이메일 · 전화번호 · 주소는 대표님 요청 2026-12-29) */
export const BUYER_INFO_KEYS = ['contact', 'email', 'phone', 'address'];

/** 거래처에 적힌 연락처 값들 (칸마다 — 전화번호는 휴대폰 먼저, 그다음 회사 전화) */
const partnerInfoValues = (partner) => ({
  contact: [str(partner?.contact)],
  email: [str(partner?.email)],
  phone: [str(partner?.mobile), str(partner?.tel)],
  address: [str(partner?.address)],
});

/**
 * 거래처 → 이 상담에 넣을 연락처
 *  typedContact: 담당자를 거래처와 다른 사람으로 적어 두었으면, 거래처 담당자의 휴대폰 · 이메일은 넣지 않음 (다른 사람 번호가 붙지 않게 — 회사 전화 · 주소만)
 */
const partnerInfo = (partner, typedContact = '') => {
  const v = partnerInfoValues(partner);
  const otherPerson = !!str(typedContact) && !!v.contact[0] && buyerKey(typedContact) !== buyerKey(v.contact[0]);
  return {
    contact: v.contact[0],
    email: otherPerson ? '' : v.email[0],
    phone: otherPerson ? v.phone[1] : v.phone[0] || v.phone[1],
    address: v.address[0],
  };
};

/** 고객사 칸에 적을 때 추천 — 거래처 이름 + 예전 상담에 직접 적었던 이름 */
export const buyerNameOptions = (counsels, partners) => {
  const names = new Map();
  [...(partners || []).map(p => p?.name), ...(counsels || []).map(c => c?.buyerName)].forEach(n => {
    const key = buyerKey(n);
    if (key && !names.has(key)) names.set(key, str(n));
  });
  return [...names.values()].sort((a, b) => a.localeCompare(b));
};

/** 그 고객사에 쓴 담당자 · 이메일 · 전화번호 · 주소 (작성 칸 고르기) — 거래처에 적힌 값 먼저, 그다음 예전 상담에 적었던 값 */
export const buyerInfoOptions = (counsels, buyerName, partners, key) => (buyerKey(buyerName)
  ? [...new Set([...partnerInfoValues(partnerOfName(partners, buyerName))[key], ...usedByBuyer(counsels, buyerName, key)].filter(Boolean))]
  : []);

/**
 * 고객사를 골랐을 때 바뀌는 칸 — 담당자 · 이메일 · 전화번호 · 주소는 거래처에 적힌 값으로 (2026-12-29)
 *  고객사가 바뀌면 앞 고객사 값은 지움. 고객사보다 먼저 적었거나 같은 고객사를 다시 고르면 적은 값은 그대로 두고 빈 칸만 채움
 *  여기서 고친 값은 이 상담에만 (거래처는 안 바뀜)
 */
export const buyerPatch = (c, partner) => {
  const buyerName = str(partner?.name);
  const changed = !!str(c?.buyerName) && buyerKey(c.buyerName) !== buyerKey(buyerName);
  const keeps = (key) => !changed && !!str(c?.[key]);
  const info = partnerInfo(partner, keeps('contact') ? c.contact : '');
  return { buyerName, ...Object.fromEntries(BUYER_INFO_KEYS.map(key => [key, keeps(key) ? c[key] : info[key]])) };
};

/**
 * 고객사를 직접 적고 칸을 나갔을 때 (일회성 고객사 — 대표님 요청 2026-12-29 '수기로도 쓸 수 있게')
 *  거래처에 있는 이름이면 고른 것과 같음 (거래처에 적힌 이름 · 연락처). 없으면 적은 이름 그대로 이 상담에만 — 거래처에는 등록 안 함
 *  before: 적기 전 고객사 — 그 거래처에서 자동으로 들어온 연락처만 지움 (직접 적은 값은 그대로)
 */
export const typedBuyerPatch = (c, before, partners) => {
  const buyerName = str(c?.buyerName);
  const partner = partnerOfName(partners, buyerName);
  if (partner) return buyerPatch({ ...c, buyerName: before }, partner);
  const autos = buyerKey(before) !== buyerKey(buyerName) ? partnerInfoValues(partnerOfName(partners, before)) : null;
  return {
    buyerName,
    ...Object.fromEntries(BUYER_INFO_KEYS.map(key => [key, autos && str(c?.[key]) && autos[key].includes(str(c[key])) ? '' : c?.[key] || ''])),
  };
};

/** 직접 적은 고객사 → [거래처로 등록] 창에 미리 채울 값 (전화번호가 휴대폰 번호면 휴대폰 칸, 아니면 전화 칸) */
export const partnerDraftOf = (c) => {
  const phone = str(c?.phone);
  const isMobile = /^(01|8201|821)/.test(phone.replace(/\D/g, ''));
  return {
    name: str(c?.buyerName), contact: str(c?.contact), email: str(c?.email), address: str(c?.address),
    ...(phone ? { [isMobile ? 'mobile' : 'tel']: phone } : {}),
  };
};

// ------------------------------------------------------------
// 6. 복제 — 같은 원단으로 다른 고객사 상담 (EZ-TEX에서 같은 38개를 고객사마다 다시 담던 것)
// ------------------------------------------------------------

/** 복제 — 구분 · 원단 · 스와치 원단 · 내수/수출만 가져가고, 번호 · 고객사 · 연락처 · 첨부파일 · 날짜 · 진행 기록은 새로 */
export const duplicateCounsel = (src, { counselor = '', today = todayLocalISO() } = {}) => {
  const s = normalizeCounsel(src);
  return {
    ...makeBlankCounsel({ counselor: counselor || s.counselor, today }),
    kind: s.kind,
    marketType: s.marketType,
    fabrics: s.fabrics,
    swatch: { ...blankSwatch(), fabrics: s.swatch.fabrics },
  };
};
