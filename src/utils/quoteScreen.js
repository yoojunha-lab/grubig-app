import { formatQuotePrice, formatUnitPrice, getMarginAddCurrency, isLegacyQuote, isMoqQuote, isWholesaleQuote, quoteUnit, toQuoteCurrencyAdd } from './quoteModel';
import { num, roundUsd, usd } from './helpers';

// ============================================================
// 견적서 화면(기본 정보 · 기준 견적 · 별도 견적)이 같이 쓰는 판단과 글자 — 세 칸이 같은 말 · 같은 숫자 모양을 쓰게 한 곳에서 (2026-12-30)
//  계산은 quoteModel.js, 여기는 '어떻게 보일지'만
// ============================================================

/**
 * @param quote      견적 (quoteInput)
 * @param quoteRate  화면에 보이는 견적 환율 (아직 안 적힌 새 견적은 지금 환율) — 정액을 $로 보여 줄 때
 */
export const quoteScreen = (quote, quoteRate) => {
  const currency = quote.currency;
  const isUsd = currency === 'USD';
  const unit = quoteUnit(quote);
  const isM = unit === 'M';
  const addBasis = getMarginAddCurrency(quote);         // YD당 정액은 원화로 적음 (예전 수출 견적만 $)
  const addText = (v) => (addBasis === 'USD' ? usd(v) : num(v));
  return {
    currency, isUsd, unit, isM,
    isLegacy: isLegacyQuote(quote),                     // 아주 옛날(추가 마크업) 견적 — 고치기 · 다시 계산을 막음
    isMoq: isMoqQuote(quote),
    isWholesale: isWholesaleQuote(quote),
    /** 단가 글자 — 견적서 단위로 (M 견적서는 M당) */
    unitPrice: (yd) => formatUnitPrice(yd, quote, currency),
    /** M 견적서 — 화면에는 M만 보여서, 마우스를 올리면 어느 YD 값에서 왔는지 (YD 견적은 '') */
    ydHint: (yd, what) => (isM && yd !== null && yd !== undefined ? `YD ${what} ${formatQuotePrice(yd, currency)} × 1.0936 (1M = 1.0936YD)` : ''),
    // ── YD당 정액 ──
    addBasis,
    addSym: addBasis === 'USD' ? '$' : '₩',
    addText,
    /** 수출 견적의 원화 정액 — 견적 환율로 바꾼 $ ('≈ $0.72'). 내수 · 예전 $ 정액이면 '' */
    addInUsd: (v) => (isUsd && addBasis === 'KRW' ? `≈ $${usd(roundUsd(toQuoteCurrencyAdd(v, { ...quote, exchangeRate: quoteRate || quote.exchangeRate })))}` : ''),
  };
};
