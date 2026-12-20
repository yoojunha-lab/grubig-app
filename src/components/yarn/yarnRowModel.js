import { isImportSupplier, findImportCountry, getImportFreightRange } from '../../utils/costModel';
import React from 'react';
import { rateForMarket } from '../../utils/helpers';
import { fibersText, normalizeFibers, fibersError, guessFibersFromYarnName, fiberKey } from '../../utils/fiberContent';
import { yarnCountOfLibraryYarn, countTriple } from '../../utils/yarnCount';

// ============================================================
// 원사 목록 — PC 행(YarnLibraryRow)·모바일 카드(MobileYarnCard) 공통 계산 (2026-10-06 모음)
// ============================================================

/**
 * 대표 공급처 기준 단가 정보
 *  · 관세는 내수(Dom)에만 포함, 수출(Export)에는 미포함
 *  · 달러 원사의 원화 단가는 내수 환율로 (목록은 내수 단가를 보여 줌 — 2026-10-07 내수·수출 환율 분리)
 *  · 수입사는 운반비가 원사 kg 구간(원가 설정 · 국가별) → 운반비·내수 단가를 범위(importRange)로 표시
 *  · 최종 수정일: 대표 공급처 단가 이력 history[0](최신), 없으면 원사 updatedAt
 * @param {Object} exchangeRates 공통 환율 두 칸 { domestic, export }
 */
export const getYarnRowInfo = (y, exchangeRates, costSettings) => {
  const defSup = y.suppliers?.find(s => s.isDefault) || y.suppliers?.[0] || {};
  // Number()로 명시적 변환 — Firestore에서 문자열로 올 수 있음
  const rawPrice = Number(defSup.price) || 0;
  const rate = rateForMarket(exchangeRates, 'domestic');
  const convertedPrice = defSup.currency === 'USD' ? rawPrice * rate : rawPrice;
  const tariffAmt = convertedPrice * (Number(defSup.tariff || 0) / 100);
  const isImport = isImportSupplier(defSup);
  const importCountry = isImport ? findImportCountry(costSettings, defSup.importCountry) : null;
  const importRange = isImport ? getImportFreightRange(costSettings, importCountry.id) : null;
  const freightAmt = isImport ? 0 : (Number(defSup.freight) || 0);
  const domPrice = Math.round(convertedPrice + tariffAmt + freightAmt);
  const lastPriceDate = (defSup.history && defSup.history.length > 0) ? defSup.history[0].date : (y.updatedAt || null);
  return { defSup, rate, rawPrice, convertedPrice, tariffAmt, isImport, importCountry, importRange, freightAmt, domPrice, lastPriceDate };
};

// 분류(카테고리) 배지 색 — 이름으로 정해짐 (같은 분류는 늘 같은 색)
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

/**
 * 원사 이름 아래 '섬유 조성' 한 줄 (PC 행 · 모바일 카드 공용 — 2026-11-29)
 *  있으면 'Merino Wool 87 / Nylon 13', 없으면 흐린 '섬유 조성 없음' (원단 섬유 혼용률이 '모름'이 되는 원사를 알아보게)
 */
export const YarnFiberLine = ({ fibers, className = '' }) => {
  const text = fibersText(fibers);
  return React.createElement('div', {
    className: `text-[10px] font-medium normal-case tracking-normal leading-tight ${text ? 'text-slate-500' : 'text-slate-300'} ${className}`,
    title: text ? '섬유 조성 (원단 섬유 혼용률 계산용)' : '섬유 조성을 안 적었어요 — 이 원사가 들어간 원단은 섬유 혼용률이 \'모름\'으로 나와요',
  }, text || '섬유 조성 없음');
};

// ============================================================
// 원사 고르는 창 (YarnPickerModal — 번수 바꿔보기 · 설계서 원사 칸 공용, 2026-12-20)
// ============================================================
const upper = (v) => String(v ?? '').toUpperCase();

/** 원사 고르는 창 한 줄 — 이름 · 분류 · 번수(이름에서 읽음) · 섬유 조성(없으면 이름에서 짐작) · 대표 공급처 · 찾기 글자 */
export const yarnPickInfo = (y) => {
  const defSup = y.suppliers?.find(s => s.isDefault) || y.suppliers?.[0] || {};
  const count = yarnCountOfLibraryYarn(y);
  const fibers = normalizeFibers(y.fibers);
  const fiberList = fibers.length && !fibersError(fibers) ? fibers : guessFibersFromYarnName(y.name);
  const triple = count.ok ? countTriple(count.denier) : '';
  const supplierNames = (y.suppliers || []).map(s => s?.name).filter(Boolean);
  return {
    yarn: y, id: String(y.id), name: String(y.name || ''), category: String(y.category || ''),
    supplier: String(defSup.name || ''), price: Number(defSup.price) || 0, currency: defSup.currency || 'KRW',
    denier: count.ok ? count.denier : null, triple, fibers: fiberList,
    fiberKeys: fiberList.map(f => fiberKey(f.name)),
    hay: upper([y.name, y.category, ...supplierNames, fibersText(fiberList), triple].join(' ')),
  };
};

/** 섬유가 같은지 — 'WOOL' ↔ 'MERINOWOOL'처럼 한쪽 이름이 다른 쪽에 들어 있어도 같은 섬유로 */
const sameFiber = (a, b) => a === b || a.includes(b) || b.includes(a);

/**
 * 원사 고르는 창 목록 거르기 · 정렬
 *  text: 띄어쓰기로 나눈 말이 모두 들어 있는 원사 (이름 · 분류 · 공급처 · 섬유 · 번수 D · Nm · Ne)
 *  category: 분류 ('' = 전체) · fiberKeys: 같은 섬유만 (비우면 다) · sort: 'name' | 'count' (basisDenier와 가까운 순)
 */
export const filterYarnPicks = (infos, { text = '', category = '', fiberKeys = [], sort = 'name', basisDenier = null } = {}) => {
  const words = upper(text).split(/\s+/).filter(Boolean);
  const list = (infos || []).filter(r => (!category || r.category === category)
    && words.every(w => r.hay.includes(w))
    && (!fiberKeys.length || r.fiberKeys.some(k => fiberKeys.some(b => sameFiber(k, b)))));
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true });
  if (sort === 'count' && basisDenier > 0) {
    const gap = (r) => (r.denier ? Math.abs(Math.log(r.denier / basisDenier)) : Infinity);
    return [...list].sort((a, b) => gap(a) - gap(b) || byName(a, b));
  }
  return [...list].sort(byName);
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
