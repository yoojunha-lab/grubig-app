import { mergeRows, sameValue, takeUntouched } from './mergeDocs';

// ============================================================
// PI / 거래확인서 '문서' 규칙 — 저장 안 한 변경 비교 · 두 곳에서 같은 문서를 고칠 때 합치기 (2026-12-30)
//  고객 상담 · 견적서 · LAB-DIP 과 같은 방식 (utils/mergeDocs). 예전엔 통째로 덮어써서 나중 저장이 앞 저장을 지웠음
//  ([새 창으로]로 같은 문서를 두 창에 열 수 있게 되면서 일어나기 쉬워짐)
//  금액 계산은 constants/proformaInvoice.js
// ============================================================
const str = (v) => String(v ?? '').trim();

/** 저장하는 품목 줄인지 — 품번 · 설명 · 수량 중 하나는 있어야 (빈 줄은 저장할 때 뺌) */
export const isPIItemFilled = (it) => !!(str(it?.article) || str(it?.description) || Number(it?.qty) > 0);

const ITEM_KEYS = ['article', 'description', 'hsCode', 'color', 'qty', 'unit', 'unitPrice'];
const itemShape = (it) => ({ id: str(it?.id), ...Object.fromEntries(ITEM_KEYS.map(k => [k, str(it?.[k])])) });

const BUYER = ['buyerCompany', 'buyerAddress', 'buyerTel', 'buyerContact', 'buyerEmail', 'buyerBizNo'];
const NOTIFY = ['notifyCompany', 'notifyAddress', 'notifyTel', 'notifyContact'];
//  수출 / 내수를 바꾸면 같이 바뀌는 칸 (통화 · 거래조건 — useProformaInvoice.setMarketType)
const MARKET = ['marketType', 'currency'];
const TERMS = ['priceTerm', 'paymentTerms', 'leadTime', 'portLoading', 'finalDest', 'qtyTolerance', 'taxInvoice', 'deliveryMethod', 'freightBearer', 'vatNote'];
const SINGLES = [
  ['piNo', '문서번호'], ['date', '발행일'], ['validUntil', '유효기한'], ['buyerPoNo', '매수인 발주번호'],
  ['freightAmt', '운반비'], ['insuranceAmt', '보험료'], ['discountAmt', '할인'], ['remarks', '비고'],
];
const FIELDS = [...SINGLES.map(([k]) => k), ...BUYER, ...NOTIFY, ...MARKET, ...TERMS];

/** 비교할 모양 — 화면에서 고치는 칸만 (번호표 · 작성자 · 저장한 때 · 빈 품목 줄은 뺌) */
export const piCompareShape = (pi) => ({
  ...Object.fromEntries(FIELDS.map(k => [k, str(pi?.[k])])),
  items: (pi?.items || []).filter(isPIItemFilled).map(itemShape),
});

/**
 * 이 화면에서 안 고친 칸은 저장소 값(그 사이 다른 곳에서 고친 것) 그대로 — 품목은 한 줄씩, 매수인이 서로 다르면 매수인 칸을 한 묶음으로
 * @param mine 이 화면의 문서  @param before 불러왔을 때 모양 (piCompareShape)  @param stored 저장소 문서
 * @returns {{ pi, took: boolean, clashes: string[] }} took = 다른 쪽 값을 받음 · clashes = 둘 다 고친 곳 (pi 에는 이 화면 값)
 */
export const mergePI = (mine, before, stored) => {
  const m = piCompareShape(mine);
  const s = piCompareShape(stored);
  const values = Object.fromEntries(FIELDS.map(k => [k, stored?.[k] ?? '']));
  const pi = { ...mine };
  const clashes = [];
  let took = false;
  const takeGroup = (keys, label) => {
    if (takeUntouched(pi, [keys], { mine: m, before, stored: s, values })) { took = true; return; }
    const differs = (x, y) => keys.some(k => !sameValue(x?.[k], y?.[k]));
    if (differs(m, before) && differs(s, before) && differs(m, s) && !clashes.includes(label)) clashes.push(label);
  };
  SINGLES.forEach(([k, label]) => takeGroup([k], label));
  if (m.buyerCompany === s.buyerCompany) BUYER.forEach(k => takeGroup([k], '매수인'));
  else takeGroup(BUYER, '매수인');
  if (m.marketType === s.marketType) {
    NOTIFY.forEach(k => takeGroup([k], m.marketType === 'domestic' ? '납품처' : '통지처'));
    [...MARKET, ...TERMS].forEach(k => takeGroup([k], '거래조건'));
  } else takeGroup([...MARKET, ...TERMS, ...NOTIFY], '수출 / 내수 · 거래조건');

  const filled = (items) => (items || []).filter(isPIItemFilled);
  const rows = mergeRows(it => it.id, { mine: m.items, before: before?.items || [], stored: s.items, mineRows: filled(mine.items), storedRows: filled(stored.items) });
  if (rows.took) { pi.items = [...rows.rows, ...(mine.items || []).filter(it => !isPIItemFilled(it))]; took = true; }
  if (rows.clashRows.length > 0) clashes.push('품목');
  return { pi, took, clashes };
};
