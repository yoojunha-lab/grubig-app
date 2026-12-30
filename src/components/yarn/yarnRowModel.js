import { isImportSupplier, findImportCountry, getImportFreightRange, defaultSupplierOf } from '../../utils/costModel';
import React from 'react';
import { num, rateForMarket, usd, yarnNameKey } from '../../utils/helpers';
import { fibersText, normalizeFibers, fibersError, guessFibersFromYarnName, fiberKey } from '../../utils/fiberContent';
import { yarnCountOfLibraryYarn, countTriple, parseYarnCount } from '../../utils/yarnCount';
import { supplierPriceWarnings } from '../../utils/yarnPriceCheck';

// ============================================================
// 원사 단가 — 목록(YarnList) · ▸ 펼친 칸(YarnExpand) · 원사 창(YarnEditModal)이 같은 계산 (2026-10-06 모음 · 2026-12-30 공급처 한 줄씩으로)
// ============================================================

/** 단가 글자 — '$12.50' · '￦18,000' (공급처에 적은 화폐 그대로) */
export const yarnMoney = (currency, price) => (currency === 'USD' ? `$${usd(price)}` : `￦${num(price)}`);
/** 금액 하나 또는 구간 — '1,200' · '1,200~3,500' */
const rangeText = (min, max) => (min === max ? num(min) : `${num(min)}~${num(max)}`);

/**
 * 공급처 한 줄의 단가 정보
 *  · 내수 단가 = 단가(달러면 내수 환율로 — 2026-10-07 내수·수출 환율 분리) + 관세 + 운반비. 관세는 내수에만 포함, 수출에는 미포함
 *  · 수입사는 운반비가 원사 kg 구간(원가 설정 · 국가별) → 운반비 · 내수 단가를 범위로 표시
 *  · 단가가 없으면(0원) hasPrice false — '￦0'이 아니라 '단가 없음'으로 보이게
 *  · how: 내수 단가가 어떻게 나왔는지 '$12.50 × 1,400 + 관세 8% + 운반비 1,200~3,500'
 * @param {Object} exchangeRates 공통 환율 두 칸 { domestic, export }
 */
export const supplierPriceInfo = (sup, exchangeRates, costSettings) => {
  // Number()로 명시적 변환 — Firestore에서 문자열로 올 수 있음
  const rawPrice = Number(sup?.price) || 0;
  const tariff = Number(sup?.tariff) || 0;
  const rate = rateForMarket(exchangeRates, 'domestic');
  const convertedPrice = sup?.currency === 'USD' ? rawPrice * rate : rawPrice;
  const isImport = isImportSupplier(sup);
  const importCountry = isImport ? findImportCountry(costSettings, sup.importCountry) : null;
  const freightAmt = isImport ? 0 : (Number(sup?.freight) || 0);
  const freight = isImport ? getImportFreightRange(costSettings, importCountry.id) : { min: freightAmt, max: freightAmt };
  const domPrice = Math.round(convertedPrice + convertedPrice * (tariff / 100) + freightAmt);
  const dom = isImport ? { min: domPrice + freight.min, max: domPrice + freight.max } : { min: domPrice, max: domPrice };
  const money = yarnMoney(sup?.currency, rawPrice);
  const freightText = rangeText(freight.min, freight.max);
  return {
    hasPrice: rawPrice > 0, money, tariff, isImport, importCountry, freightText, domText: rangeText(dom.min, dom.max), dom,
    how: [sup?.currency === 'USD' ? `${money} × ${num(rate)}` : money, tariff > 0 && `관세 ${tariff}%`, freight.max > 0 && `운반비 ${freightText}`].filter(Boolean).join(' + '),
  };
};

/** 단가 수정일 — 대표 공급처 단가 기록의 맨 앞(최신), 없으면 원사를 저장한 날 */
export const yarnPriceDate = (y) => defaultSupplierOf(y)?.history?.[0]?.date || y?.updatedAt || '';

/**
 * 원사 한 줄 — 대표 공급처 기준 (목록)
 *  · priceWarnings: 수입 체크 · 관세 · 화폐가 이상한 것 같은 사유 ('원가 확인' 배지 — utils/yarnPriceCheck, 2026-12-29)
 */
export const getYarnRowInfo = (y, exchangeRates, costSettings) => {
  const defSup = defaultSupplierOf(y) || {};
  return { defSup, ...supplierPriceInfo(defSup, exchangeRates, costSettings), lastPriceDate: yarnPriceDate(y), priceWarnings: supplierPriceWarnings(defSup) };
};

// 분류 배지 색 — 이름으로 정해짐 (같은 분류는 늘 같은 색)
const CATEGORY_COLORS = [
  'bg-blue-100 text-blue-800 border-blue-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-purple-100 text-purple-800 border-purple-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-800 border-rose-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
];
export const getCategoryColor = (cat) => {
  const hash = String(cat).split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length];
};

// 섬유 조성이 없는 원사 설명 — 목록 · 원사 고르는 창 공용 (원단 섬유 혼용률이 '모름'이 되는 원사를 알아보게)
export const NO_FIBERS_HELP = '섬유 조성을 안 적었어요 — 이 원사가 들어간 원단은 섬유 혼용률이 \'모름\'으로 나와요 (원사 라이브러리에서 넣어 주세요)';
/**
 * 원사 이름 아래 '섬유 조성' 한 줄 (원사 고르는 창 — 2026-11-29)
 *  있으면 'Merino Wool 87 / Nylon 13', 없으면 흐린 '섬유 조성 없음'
 */
//  guessed: 원사 라이브러리엔 섬유 조성이 없고 이름에서 짐작한 것 (원사 고르는 창) — 진짜 값처럼 보이지 않게
//   '섬유 조성 없음 · 이름으로는 Cotton 100' (2026-12-20 디버깅 — 창엔 Cotton 100인데 설계서 섬유 혼용률은 '모름'이던 것)
export const YarnFiberLine = ({ fibers, guessed = false, className = '' }) => {
  const text = fibersText(fibers);
  if (guessed) {
    return React.createElement('div', {
      className: `text-[10px] font-medium normal-case tracking-normal leading-tight text-amber-700 ${className}`, title: NO_FIBERS_HELP,
    }, text ? `섬유 조성 없음 · 이름으로는 ${text}` : '섬유 조성 없음');
  }
  return React.createElement('div', {
    className: `text-[10px] font-medium normal-case tracking-normal leading-tight ${text ? 'text-slate-500' : 'text-slate-400'} ${className}`,
    title: text ? '섬유 조성 (원단 섬유 혼용률 계산용)' : NO_FIBERS_HELP,
  }, text || '섬유 조성 없음');
};

// ============================================================
// 원사 고르는 창 (YarnPickerModal — 번수 바꿔보기 · 설계서 원사 칸 공용, 2026-12-20)
// ============================================================
const upper = (v) => String(v ?? '').toUpperCase();

/** 원사 고르는 창 한 줄 — 이름 · 분류 · 번수(이름에서 읽음) · 섬유 조성(없으면 이름에서 짐작) · 대표 공급처 · 찾기 글자 */
export const yarnPickInfo = (y) => {
  const defSup = defaultSupplierOf(y) || {};
  const count = yarnCountOfLibraryYarn(y);
  const fibers = normalizeFibers(y.fibers);
  const hasFibers = fibers.length > 0 && !fibersError(fibers);
  const fiberList = hasFibers ? fibers : guessFibersFromYarnName(y.name); // 없으면 이름에서 짐작 (찾기 · '같은 섬유만'에만 — 보일 땐 '짐작')
  const triple = count.ok ? countTriple(count.denier) : '';
  const supplierNames = (y.suppliers || []).map(s => s?.name).filter(Boolean);
  return {
    yarn: y, id: String(y.id), name: String(y.name || ''), category: String(y.category || ''),
    supplier: String(defSup.name || ''), price: Number(defSup.price) || 0, currency: defSup.currency || 'KRW',
    denier: count.ok ? count.denier : null, triple, fibers: fiberList, fibersGuessed: !hasFibers,
    fiberKeys: fiberList.map(f => fiberKey(f.name)),
    hay: upper([y.name, y.category, ...supplierNames, fibersText(fiberList), triple].join(' ')),
  };
};

/** 섬유가 같은지 — 'WOOL' ↔ 'MERINOWOOL'처럼 한쪽 이름이 다른 쪽에 들어 있어도 같은 섬유로 */
const sameFiber = (a, b) => a === b || a.includes(b) || b.includes(a);

// 찾는 말이 번수로 읽히면(40수 · 30S · 24Nm · 75D · 2/48Nm) 이만큼 안의 굵기를 같은 번수로
const COUNT_SEARCH_TOL = 0.03;

/** 찾는 말 하나 → { w: 글자, denier: 번수로 읽히면 D (아니면 null) } */
const searchWordOf = (w) => {
  const c = parseYarnCount(w, '');
  return { w, denier: c.ok ? c.denier : null };
};
/** 그 말이 따로 적혀 있는지 — '75D'는 'POLY 75D'에 있고 'DTY 175D'에는 없음 */
const hasWord = (text = '', w) => {
  if (!/^\d/.test(w)) return text.includes(w);
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (i === 0 || !/[\d.]/.test(text[i - 1])) return true;
  return false;
};
/**
 * 원사 한 줄이 찾는 말 하나에 맞는지 — 번수 말은 굵기로(±3%), 아니면 글자로
 *  원사 라이브러리 목록은 메모도 찾고(memo), 이름 · 메모에 그대로 적힌 번수도 찾음(text — '30S 대체용' · 커버링사 'SP20D/N70D') — 고르는 창에는 이 두 칸이 없음
 */
const wordMatches = (r, { w, denier }) => (denier && r.denier
  ? Math.abs(r.denier / denier - 1) <= COUNT_SEARCH_TOL || hasWord(r.text, w)
  : r.hay.includes(w) || !!r.memo?.includes(w));

/**
 * 원사 고르는 창 목록 거르기 · 정렬
 *  text: 띄어쓰기로 나눈 말이 모두 맞는 원사 (이름 · 분류 · 공급처 · 섬유 · 번수 D · Nm · Ne)
 *   번수로 읽히는 말은 굵기로 찾아요 — '40수' → 40Ne(133D) 원사 · '75D' → 75D 원사만 (2/48 WOOL '375D'는 아님 — 2026-12-20 디버깅)
 *  category: 분류 ('' = 전체) · fiberKeys: 같은 섬유만 (비우면 다) · sort: 'name' | 'count' (basisDenier와 가까운 순)
 *   번수로 찾으면 찾은 번수와 가까운 순이 먼저 ('30수' → CM 30S 다음 1/52 MERINO(거의 같은 굵기))
 */
export const filterYarnPicks = (infos, { text = '', category = '', fiberKeys = [], sort = 'name', basisDenier = null } = {}) => {
  const words = upper(text).split(/\s+/).filter(Boolean).map(searchWordOf);
  const list = (infos || []).filter(r => (!category || r.category === category)
    && words.every(w => wordMatches(r, w))
    && (!fiberKeys.length || r.fiberKeys.some(k => fiberKeys.some(b => sameFiber(k, b)))));
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true });
  const near = (d) => (r) => (r.denier ? Math.abs(Math.log(r.denier / d)) : Infinity);
  const searched = words.find(w => w.denier)?.denier;
  if (searched) return [...list].sort((a, b) => near(searched)(a) - near(searched)(b) || byName(a, b));
  if (sort === 'count' && basisDenier > 0) return [...list].sort((a, b) => near(basisDenier)(a) - near(basisDenier)(b) || byName(a, b));
  return [...list].sort(byName);
};

// ============================================================
// 원사 라이브러리 목록 — 찾기 · 거르기 · 정렬 (2026-12-30, 찾기는 위 원사 고르는 창과 같은 규칙)
// ============================================================

/** 공급처 이름 비교 — 대소문자 · 앞뒤 띄어쓰기 무시 */
export const supplierKey = (name) => upper(name).trim();
/** 원사에 적은 공급처 이름 모두 (이름순) */
export const yarnSupplierNames = (yarnLibrary) =>
  [...new Set((yarnLibrary || []).flatMap(y => (y.suppliers || []).map(s => supplierKey(s?.name))))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ko'));
/** 공급처 이름 → 수입 국가 이름들 (수입으로 지정된 줄이 있는 업체만 — 원사 창 · 업체별 일괄변경에 '수입 · 중국' 표시) */
export const importCountriesBySupplier = (yarnLibrary, costSettings) => {
  const map = new Map();
  (yarnLibrary || []).forEach(y => (y.suppliers || []).filter(isImportSupplier).forEach(s => {
    const key = supplierKey(s.name);
    const country = findImportCountry(costSettings, s.importCountry).name;
    if (!map.get(key)?.includes(country)) map.set(key, [...(map.get(key) || []), country]);
  }));
  return map;
};

/** 목록 한 줄의 찾기 · 거르기 값 (원사가 바뀔 때만 다시) */
export const yarnListInfo = (y) => {
  const memo = upper(y.remarks);
  return {
    ...yarnPickInfo(y), memo, text: `${upper(y.name)}\n${memo}`, nameKey: yarnNameKey(y.name),
    categoryKey: supplierKey(y.category), supplierKeys: (y.suppliers || []).map(s => supplierKey(s?.name)).filter(Boolean), priceDate: yarnPriceDate(y),
  };
};

/** 목록에서 고른 것 — 처음 값 ('' = 전체. 다른 화면에 다녀와도 남게 App이 가지고 있음) */
export const YARN_VIEW_BLANK = { category: '', supplier: '', text: '', sort: 'name', sameName: false, page: 1 };

export const YARN_SORTS = [{ key: 'name', label: '이름순' }, { key: 'price', label: '단가 수정 최근순' }];
/**
 * @param infos    yarnListInfo 목록
 * @param sameName 같은 이름 원사만 볼 때 그 이름들 (helpers.groupSameNameYarns — 아니면 null) — 같은 이름끼리 붙여서
 *  번수로 찾으면('75D' · '30수') 찾은 번수와 가까운 순이 먼저 (고르는 창과 같음)
 */
export const filterYarnList = (infos, { text = '', category = '', supplier = '', sort = 'name', sameName = null } = {}) => {
  const list = filterYarnPicks(infos.filter(r => (!category || r.categoryKey === category)
    && (!supplier || r.supplierKeys.includes(supplier))
    && (!sameName || sameName.has(r.nameKey))), { text });
  if (sameName) return list.sort((a, b) => a.nameKey.localeCompare(b.nameKey));
  return sort === 'price' ? list.sort((a, b) => b.priceDate.localeCompare(a.priceDate)) : list;
};

/** 거르기 칸 목록 — [{ value, label: '소모 12' }] (first: 먼저 보일 차례 — 분류 관리 차례, 나머지는 이름순) */
export const yarnFilterOptions = (infos, keysOf, first = []) => {
  const count = new Map();
  infos.forEach(r => new Set(keysOf(r)).forEach(k => count.set(k, (count.get(k) || 0) + 1)));
  const at = (k) => { const i = first.indexOf(k); return i < 0 ? first.length : i; };
  return [...count.keys()].filter(Boolean).sort((a, b) => at(a) - at(b) || a.localeCompare(b, 'ko', { numeric: true }))
    .map(k => ({ value: k, label: `${k} ${count.get(k)}` }));
};

/** 분석 원사와 굵기 비교 — '25% 굵음' · '20% 가늘음' · '같은 굵기' (D가 클수록 굵음 · 무게도 그만큼) */
export const thicknessVs = (denier, basisDenier) => {
  if (!(denier > 0) || !(basisDenier > 0)) return null;
  const d = (denier / basisDenier - 1) * 100;
  if (Math.abs(d) < 3) return { tone: 'same', text: '같은 굵기' };
  return d > 0 ? { tone: 'thick', text: `${Math.round(d)}% 굵음` } : { tone: 'thin', text: `${Math.round(-d)}% 가늘음` };
};

/** 분석 원사 사종 → 같은 섬유 거르기 칸 (모르면 []) */
export const fiberKeysOfType = (type) => guessFibersFromYarnName(type).map(f => fiberKey(f.name));
