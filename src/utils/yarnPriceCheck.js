import { isImportSupplier } from './costModel';
import { num, usd } from './helpers';

// ============================================================
// 원사 공급처 단가 확인 — 수입 체크 · 관세 · 화폐를 잘못 넣은 것 같은 줄 찾기 (대표님 결정 2026-12-29)
//  · 원사 목록 '원가 확인' 배지(대표 공급처) · 원사 저장 전 확인 창(모든 공급처) · 원사 엑셀 등록 안내가 같은 규칙
//  · 막지는 않음 — 맞는 값일 수도 있어서 알려만 줌. 단가 0원은 원가 엔진 경고(costModel.buildCostWarnings)가 이미 알려 줌
// ============================================================

/** 원화 단가가 이보다 적으면 달러 단가를 적은 건 아닌지 확인 (원/kg) */
export const KRW_PRICE_MIN = 1000;
/** 달러 단가가 이보다 많으면 원화 단가를 적은 건 아닌지 확인 ($/kg) */
export const USD_PRICE_MAX = 100;

/** 새 공급처 줄 관세 — 0%에서 시작 (수입사만 관세를 적음. 예전 8%는 국내 원사에 그대로 남아 내수 단가가 비싸졌음) */
export const DEFAULT_SUPPLIER_TARIFF = 0;

/** 원가 계산에 쓰는 대표 공급처 (대표 표시가 없으면 첫 줄 — costModel.buildMaterialLines와 같은 규칙) */
export const defaultSupplierOf = (yarn) => yarn?.suppliers?.find(s => s?.isDefault) || yarn?.suppliers?.[0] || null;

/** 공급처 한 줄의 확인할 것 (없으면 []) */
export const supplierPriceWarnings = (sup) => {
  if (!sup) return [];
  const warnings = [];
  const price = Number(sup.price) || 0;
  const tariff = Number(sup.tariff) || 0;
  const isUsd = sup.currency === 'USD';
  const isImport = isImportSupplier(sup);
  if (!isImport && tariff > 0) warnings.push(`[수입] 체크가 없는데 관세 ${tariff}% — 국내 원사면 관세를 0으로, 수입 원사면 [수입]을 체크`);
  if (!isImport && isUsd) warnings.push('달러 단가인데 [수입] 체크가 없음 — 수입 원사면 체크해야 운반비가 kg 구간으로 계산돼요');
  if (!isUsd && price > 0 && price < KRW_PRICE_MIN) warnings.push(`원화 단가가 ￦${num(price)}/kg (￦${num(KRW_PRICE_MIN)} 미만) — 달러 단가를 적은 건 아닌지 확인`);
  if (isUsd && price > USD_PRICE_MAX) warnings.push(`달러 단가가 $${usd(price)}/kg ($${num(USD_PRICE_MAX)} 초과) — 원화 단가를 적은 건 아닌지 확인`);
  return warnings;
};

/** 원사의 모든 공급처에서 확인할 것 — 저장 전 확인 창 글자 '[업체] 사유' (업체 이름은 늘 앞에) */
export const yarnSaveWarnings = (suppliers) => (suppliers || []).flatMap(s =>
  supplierPriceWarnings(s).map(w => `[${String(s.name || '').trim() || '업체 이름 없음'}] ${w}`));
