// ============================================================
// 섬유 혼용률 (대표님 요청 2026-11-29 — 설계서 보강 A)
//  · 원사마다 '섬유 조성' (원사 라이브러리 yarn.fibers = [{ name, pct }]) — 예: F/60Nm SW/N 87/13 → Merino Wool 87 / Nylon 13
//  · 원단(설계서 · 원단)의 섬유 혼용률 = 원사 비율 × 원사의 섬유 조성 → 같은 섬유끼리 더함 → 정수 %(합 100)
//    예: 76% (Merino Wool 78 / Nylon 22) + 24% (Nylon 83 / PU 17) → 59%Merino Wool 37%Nylon 4%PU
//  · 글자 모양은 EZ-TEX 택 정보(content)와 같게: '59%Merino Wool(17.5mic) 37%Nylon 4%PU'
//  · 앞으로 KOTITI 시험 의뢰서 '조성섬유' · FDS 'FIBER CONTENT' · 헹거 스티커 CONTENT 에 같은 값을 씀
//  · '혼용률'(원사 비율)과 헷갈리지 않게 화면에서는 늘 '섬유 혼용률'이라고 부름 (docs/terminology.md)
// ============================================================

const str = (v) => String(v ?? '');
const round1 = (n) => Math.round(n * 10) / 10;

/** 섬유 이름 비교 키 — 대소문자 · 띄어쓰기 무시 ('Merino Wool' = 'MERINO  WOOL') */
export const fiberKey = (name) => str(name).replace(/\s+/g, '').toUpperCase();

/** 자주 쓰는 섬유 이름 (입력 칸 추천 — 다른 이름도 넣을 수 있음) */
export const FIBER_SUGGESTIONS = [
  'Merino Wool', 'Wool', 'Nylon', 'PU', 'Polyester', 'Cotton', 'Tencel', 'Modal', 'Rayon',
  'Acrylic', 'Cashmere', 'Silk', 'Linen', 'Recycled Polyester', 'Recycled Nylon',
];

/** 섬유 조성 줄 정리 — 이름 앞뒤 띄어쓰기 빼고, % 는 숫자(소수 첫째 자리), 이름도 %도 없는 줄은 뺌 */
export const normalizeFibers = (list) => (Array.isArray(list) ? list : [])
  .map(f => ({ name: str(f?.name).trim().replace(/\s+/g, ' '), pct: f?.pct === '' || f?.pct == null ? '' : round1(Number(f.pct) || 0) }))
  .filter(f => f.name || (f.pct !== '' && f.pct !== 0));

/** 섬유 조성 합계 (%) */
export const fiberTotal = (list) => round1(normalizeFibers(list).reduce((s, f) => s + (Number(f.pct) || 0), 0));

/**
 * 섬유 조성 확인 — 문제가 있으면 알림 글자, 없으면 '' (비어 있으면 '' — 섬유 조성은 안 적어도 저장됨)
 *  · 이름 없는 줄 · 0% 이하 · 합계 100% 아님 · 같은 섬유 두 줄
 */
export const fibersError = (list) => {
  const rows = normalizeFibers(list);
  if (!rows.length) return '';
  if (rows.some(f => !f.name)) return '섬유 조성에 이름이 빈 줄이 있어요.';
  if (rows.some(f => !(Number(f.pct) > 0))) return '섬유 조성 %는 0보다 커야 해요.';
  const keys = rows.map(f => fiberKey(f.name));
  if (new Set(keys).size !== keys.length) return '섬유 조성에 같은 섬유가 두 줄 있어요. 한 줄로 합쳐 주세요.';
  const total = fiberTotal(rows);
  if (total !== 100) return `섬유 조성 합계가 ${total}%예요. 100%로 맞춰 주세요.`;
  return '';
};

/** 섬유 조성 → 엑셀 · 목록 글자 'Merino Wool 87 / Nylon 13' */
export const fibersText = (list) => normalizeFibers(list)
  .filter(f => f.name)
  .map(f => `${f.name} ${f.pct === '' ? '?' : f.pct}`)
  .join(' / ');

/**
 * 글자 → 섬유 조성 (원사 엑셀 'Fibers' 칸) — 못 읽으면 null
 *  'Merino Wool 87 / Nylon 13' · '87% Merino Wool, 13% Nylon' · '87%Merino Wool 13%Nylon' 모두 읽음
 */
export const parseFibersText = (text) => {
  const s = str(text).trim();
  if (!s) return null;
  let parts;
  if (/\d\s*%/.test(s) && !/[/,·;]/.test(s)) {
    // '87%Merino Wool 13%Nylon' — % 앞 숫자마다 끊음
    parts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*%\s*([^%\d]+?)(?=\s*\d+(?:\.\d+)?\s*%|$)/g)].map(m => `${m[1]}% ${m[2]}`);
  } else {
    parts = s.split(/\s*[/,·;]\s*/);
  }
  const rows = parts.map(p => {
    const t = p.trim();
    if (!t) return null;
    let m = /^(\d+(?:\.\d+)?)\s*%?\s*(.+)$/.exec(t);          // '87% Merino Wool'
    if (m) return { name: m[2].trim(), pct: Number(m[1]) };
    m = /^(.+?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%?$/.exec(t);       // 'Merino Wool 87'
    if (m) return { name: m[1].trim(), pct: Number(m[2]) };
    return null;
  }).filter(Boolean);
  return rows.length ? normalizeFibers(rows) : null;
};

// ── 원사 이름에서 섬유 조성 추측 ([이름에서 채우기] — 누를 때만, 고칠 수 있음) ──
//  약자는 그루빅 원사 이름에 쓰는 것 (SW/N 87/13 = 슈퍼워시 울/나일론 → EZ-TEX 택에는 Merino Wool · Nylon)
const FIBER_ABBR = [
  [/^(SW|MW|MERINO)$/, 'Merino Wool'],
  [/^(W|WO|WL|WOOL)$/, 'Wool'],
  [/^(N|NY|NYLON|PA)$/, 'Nylon'],
  [/^(PU|SP|OP|SPAN|SPANDEX|U|EL|LYCRA)$/, 'PU'],
  [/^(P|PE|PES|POLY|POLYESTER|T\/C)$/, 'Polyester'],
  [/^(C|CO|CM|CD|COTTON)$/, 'Cotton'],
  [/^(TE|TC|TENCEL|LY|LYOCELL)$/, 'Tencel'],
  [/^(MD|MO|MODAL)$/, 'Modal'],
  [/^(R|RA|RAYON|VI|VISCOSE)$/, 'Rayon'],
  [/^(A|AC|ACRYL|ACRYLIC)$/, 'Acrylic'],
  [/^(CA|CS|CASH|CASHMERE)$/, 'Cashmere'],
  [/^(S|SE|SILK)$/, 'Silk'],
  [/^(L|LI|LINEN)$/, 'Linen'],
];
const fiberOfAbbr = (token) => FIBER_ABBR.find(([re]) => re.test(str(token).toUpperCase()))?.[1] || '';

// 한 가지 섬유 원사 이름에 들어 있는 낱말 (2/48 WOOL · NYLON 70D · SPAN 40D · CM 30S …)
const SINGLE_WORDS = [
  [/MERINO/, 'Merino Wool'],
  [/\bWOOL\b/, 'Wool'],
  [/\bNYLON\b|\bNY\b/, 'Nylon'],
  [/\bSPAN(DEX)?\b|\bPU\b|\bOP\b|\bLYCRA\b|\bCREORA\b|\bROICA\b|\bELASTANE\b|스판/, 'PU'],
  [/\bPOLY(ESTER)?\b|\bPES\b|\bPE\b/, 'Polyester'],
  [/\bCOTTON\b|\bCM\b|\bCD\b/, 'Cotton'],
  [/\bTENCEL\b|\bLYOCELL\b/, 'Tencel'],
  [/\bMODAL\b/, 'Modal'],
  [/\bRAYON\b|\bVISCOSE\b/, 'Rayon'],
  [/\bACRYLIC\b/, 'Acrylic'],
  [/\bCASHMERE\b/, 'Cashmere'],
];

/** 커버링사 · 코어사처럼 섞어 꼰 원사인지 (이름) — 비율은 이름만으로 알 수 없음 */
export const isCoveringYarnName = (name) => /COVER|커버링|\bACY\b|\bSCY\b|\bDCY\b|\bCSY\b/.test(str(name).toUpperCase());

/**
 * 원사 이름 → 섬유 조성 추측 — 모르면 []
 *  · 'SW/N 87/13' · 'W/N/PU=64/32/4' 처럼 약자/약자 숫자/숫자 → 그대로
 *  · 한 가지 섬유 이름(WOOL · NYLON · SPAN …) → 그 섬유 100%
 *  · 커버링사(NYLON 40/70 COVERING)는 비율을 알 수 없어서 [] — 직접 적어 주세요
 */
export const guessFibersFromYarnName = (name) => {
  const s = str(name).toUpperCase();
  if (!s.trim()) return [];
  //  약자 뒤 번수가 붙어 있어도 (CM30/SP=95/5 → CM · SP)
  const blend = /([A-Z]{1,7}\d*(?:\/[A-Z]{1,7}\d*)+)\s*[=:]?\s*(\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)+)/.exec(s);
  if (blend) {
    const names = blend[1].split('/').map(t => fiberOfAbbr(t.replace(/\d+$/, '')));
    const nums = blend[2].split('/').map(Number);
    if (names.length === nums.length && names.every(Boolean)) {
      const rows = normalizeFibers(names.map((n, i) => ({ name: n, pct: nums[i] })));
      if (!fibersError(rows)) return rows;
    }
  }
  if (isCoveringYarnName(s)) return [];
  const hits = [...new Set(SINGLE_WORDS.filter(([re]) => re.test(s)).map(([, n]) => n))];
  // MERINO 와 WOOL 이 같이 있으면 Merino Wool 하나
  const list = hits.includes('Merino Wool') ? hits.filter(n => n !== 'Wool') : hits;
  return list.length === 1 ? [{ name: list[0], pct: 100 }] : [];
};

// ── 스판 원사 알아보기 (설계서 편직 사양 '스판' 칸) ──
const SPANDEX_FIBER = /^(PU|SPANDEX|ELASTANE|LYCRA|OP|EL|CREORA|스판)/i;
export const isSpandexFiber = (name) => SPANDEX_FIBER.test(str(name).trim());

/**
 * 원사가 스판이면 어떤 스판인지 — 'bare'(베어 스판 — 스판장치로 넣음) · 'covering'(커버링사 — 일반 급사) · null(스판 아님)
 *  이름(PU · OP · SPAN · LYCRA · COVERING …) · 분류(SPANDEX) · 섬유 조성(PU 100 = 베어, PU 일부 = 커버링)으로 봄
 */
export const spandexKindOfYarn = (yarn) => {
  if (!yarn) return null;
  const name = str(yarn.name).toUpperCase();
  const fibers = normalizeFibers(yarn.fibers);
  const spanPct = fibers.filter(f => isSpandexFiber(f.name)).reduce((s, f) => s + (Number(f.pct) || 0), 0);
  if (isCoveringYarnName(name)) return 'covering';
  if (spanPct >= 90) return 'bare';
  if (spanPct > 0) return 'covering';
  if (/\b(PU|OP|SPAN|SPANDEX|LYCRA|CREORA|ELASTANE)\b|스판/.test(name) || /SPAN|스판/.test(str(yarn.category).toUpperCase())) {
    // 섬유 조성이 적혀 있는데 스판이 없으면 (예: 'SPAN' 이 다른 뜻) 스판 아님
    return fibers.length ? null : 'bare';
  }
  return null;
};

// 원사 칸 yarnId('id::공급처' 형식도) → 원사 라이브러리의 원사
const yarnOfSlot = (slot, yarnLibrary) => {
  const id = str(slot?.yarnId).split('::')[0];
  return id ? (yarnLibrary || []).find(y => str(y.id) === id) || null : null;
};

/** 설계서 원사 칸 중 스판 원사 — [{ slot: 1~4, yarn, kind }] (비율 0 인 칸은 뺌) */
export const spandexSlotsOf = (yarnSlots, yarnLibrary) => (yarnSlots || [])
  .map((s, i) => ({ slot: i + 1, ratio: Number(s?.ratio) || 0, yarn: yarnOfSlot(s, yarnLibrary) }))
  .filter(x => x.yarn && x.ratio > 0)
  .map(x => ({ ...x, kind: spandexKindOfYarn(x.yarn) }))
  .filter(x => x.kind);

// 정수 % 로 — 합이 100이 되게 (나머지가 큰 섬유부터 1%씩)
const toWholePercents = (rows) => {
  const floors = rows.map(r => ({ ...r, whole: Math.floor(r.raw), rest: r.raw - Math.floor(r.raw) }));
  let left = 100 - floors.reduce((s, r) => s + r.whole, 0);
  [...floors].sort((a, b) => b.rest - a.rest).forEach(r => { if (left > 0) { r.whole += 1; left -= 1; } });
  return floors;
};

/**
 * 원단(설계서 · 원단)의 섬유 혼용률
 *  yarnSlots: [{ yarnId, ratio }] (설계서 yarns · 원단 yarns) · yarnLibrary: 원사 라이브러리
 *  반환 {
 *    parts: [{ name, pct }]  — 큰 순서. 모든 원사에 섬유 조성이 있으면 정수 %(합 100), 아니면 아는 만큼(소수 첫째 자리)
 *    complete: 모든 원사에 섬유 조성이 있고 원사 비율 합이 100인지
 *    missing: [{ slot, name }] — 섬유 조성이 없는 원사 (라이브러리에 없는 원사 포함)
 *    label: '59%Merino Wool 37%Nylon 4%PU' (complete 일 때만, 아니면 '')
 *  }
 */
export const fabricFiberBlend = (yarnSlots, yarnLibrary) => {
  const slots = (yarnSlots || [])
    .map((s, i) => ({ slot: i + 1, ratio: Number(s?.ratio) || 0, yarnId: str(s?.yarnId), tempName: str(s?.tempName) }))
    .filter(s => s.ratio > 0 && (s.yarnId || s.tempName));
  const missing = [];
  const sum = new Map(); // 섬유 키 → { name, raw }
  let ratioTotal = 0;
  slots.forEach(s => {
    ratioTotal += s.ratio;
    const yarn = yarnOfSlot(s, yarnLibrary);
    const fibers = normalizeFibers(yarn?.fibers);
    if (!yarn || !fibers.length || fibersError(fibers)) {
      missing.push({ slot: s.slot, name: yarn?.name || s.tempName || s.yarnId.replace(/^UNREGISTERED_/, '') });
      return;
    }
    fibers.forEach(f => {
      const k = fiberKey(f.name);
      const cur = sum.get(k) || { name: f.name, raw: 0 };
      cur.raw += (s.ratio * Number(f.pct)) / 100;
      sum.set(k, cur);
    });
  });
  const complete = slots.length > 0 && missing.length === 0 && round1(ratioTotal) === 100;
  const rows = [...sum.values()].sort((a, b) => b.raw - a.raw);
  const parts = complete
    ? toWholePercents(rows).filter(r => r.whole > 0).sort((a, b) => b.whole - a.whole).map(r => ({ name: r.name, pct: r.whole }))
    : rows.map(r => ({ name: r.name, pct: round1(r.raw) }));
  return { parts, complete, missing, label: complete ? fiberBlendLabel(parts) : '' };
};

/** 섬유 혼용률 글자 — EZ-TEX 택 모양 '59%Merino Wool 37%Nylon 4%PU' */
export const fiberBlendLabel = (parts) => (parts || []).map(p => `${p.pct}%${p.name}`).join(' ');
