import { useRef } from 'react';
import { useLiveDocs } from '../useLiveDocs';
import {
  STOCK_COLLECTION, normalizeStockYarn, cleanStockYarnForSave, validateStockYarn, withStockStatus, applyStockExtension,
  stockLinksOf, applyStockToOrder, unlinkStockFromOrder, stockLabel, mergeStock,
} from '../../utils/stockYarnModel';
import { YARN_ORDER_STATUSES } from '../../constants/production';

// ============================================================
// 비축사 (생산 ▾ 비축사 — 대표님 요청 2026-12-20) — Firestore 컬렉션 stockYarns
//  · 저장하면 연결된 오더 사종 줄이 따라옴 (원사처 · 입고 예정일 · 상태 — stockYarnModel.applyStockToOrder)
//    오더 저장은 생산 현황과 같은 orderActions.updateOrder (변경 이력 '비축사 … 따라옴')
//  · 창을 열어 둔 사이 다른 곳(홈 · 다른 PC)에서 고친 칸은 그대로 두고, 창에서 고친 칸만 저장 (mergeStock — 2026-12-30)
//  · 지우면 연결된 오더 사종 줄은 지금 값 그대로 남고 연결만 풀림
//  · 계산 규칙은 utils/stockYarnModel.js
// ============================================================
const newStockId = () => `stock_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const useStockYarn = ({ stockYarns = [], orders = [], orderActions, saveDocToCloud, deleteDocFromCloud, showToast, user }) => {
  const savingRef = useRef(false);
  const userName = () => user?.displayName || user?.email?.split('@')[0] || '';
  const { findDoc, remember, forget } = useLiveDocs(stockYarns); // 늘 지금 저장소 값으로

  // 연결된 오더 사종 줄 따라오게 (오더마다 한 번 — 바뀐 게 없으면 updateOrder 가 저장을 건너뜀)
  const syncOrders = async (stock) => {
    const ids = [...new Set(stockLinksOf(orders, stock.id).map(l => l.order.id))];
    for (const id of ids) {
      await orderActions?.updateOrder?.(id, o => applyStockToOrder(o, stock), { note: `비축사 ${stockLabel(stock)} 따라옴` });
    }
    return ids.length;
  };

  /**
   * 저장 — 반환: 저장된 문서 (확인에 막히거나 실패하면 null)
   *  before: 입력 창이 기준으로 삼은 값 — 주면 그 사이 다른 곳에서 고친 칸을 합침 (상태 드롭다운 · 연장은 지금 값에서 바로 바꾸므로 안 줌)
   */
  const saveStock = async (input, { before = null, message = '' } = {}) => {
    if (savingRef.current) return null;
    const id = input?.id || newStockId();
    const existing = findDoc(id);
    if (input?.id && !existing && !window.confirm('이 비축사는 다른 곳에서 지워졌어요.\n지금 화면 내용으로 다시 저장할까요?')) return null;
    const { stock, took, clashes } = before && existing ? mergeStock(input, before, normalizeStockYarn(existing)) : { stock: input, took: false, clashes: [] };
    const clean = cleanStockYarnForSave(stock);
    const problem = validateStockYarn(clean);
    if (problem) { showToast?.(problem, 'error'); return null; }
    if (clashes.length > 0 && !window.confirm(
      `그 사이 ${existing.updatedBy ? `${existing.updatedBy} 님도` : '다른 곳에서도'} 이 비축사의 같은 칸을 고쳤어요: ${clashes.join(' · ')}\n\n`
      + '[확인] 지금 화면 값으로 저장 (그쪽에서 고친 값은 없어져요)\n[취소] 저장하지 않고 그대로 두기'
    )) return null;
    const now = new Date().toISOString();
    const who = userName();
    const toSave = {
      ...(existing || {}),
      ...clean,
      id,
      authorName: existing?.authorName || who,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      updatedBy: who,
    };
    savingRef.current = true;
    try {
      const ok = await saveDocToCloud(STOCK_COLLECTION, toSave);
      if (ok === false) return null;
      remember(toSave);
      const synced = await syncOrders(toSave);
      showToast?.(message || `${existing ? '비축사를 저장했어요' : '새 비축사를 저장했어요'}${synced ? ` — 연결된 오더 ${synced}개도 따라왔어요` : ''}.${took ? ' (그 사이 다른 곳에서 고친 칸도 그대로 남겼어요)' : ''}`, 'success');
      return toSave;
    } finally {
      savingRef.current = false;
    }
  };

  /** 상태 바꾸기 (대시보드 · 목록 드롭다운 — 그날 날짜로 기록) */
  const setStockStatus = (id, status) => {
    const doc = findDoc(id);
    if (!doc) return Promise.resolve(null);
    const label = YARN_ORDER_STATUSES.find(s => s.key === status)?.label || status;
    return saveStock(withStockStatus(normalizeStockYarn(doc), status), { message: `${stockLabel(doc)} — ${label}(으)로 바꿨어요.` });
  };

  /** 입고 예정 연장 (사유) */
  const extendStock = (id, { to, reason }) => {
    const doc = findDoc(id);
    if (!doc) return Promise.resolve(null);
    return saveStock(applyStockExtension(normalizeStockYarn(doc), { to, reason, by: userName() }), { message: `${stockLabel(doc)} 입고 예정을 ${to}로 미뤘어요.` });
  };

  /** 오더 하나 연결 풀기 (사종 줄은 지금 값 그대로) */
  const unlinkOrder = async (stockId, orderId) => {
    const doc = findDoc(stockId);
    const ok = await orderActions?.updateOrder?.(orderId, o => unlinkStockFromOrder(o, stockId), { note: `비축사 ${doc ? stockLabel(doc) : ''} 연결 풀기` });
    if (ok !== false) showToast?.('연결을 풀었어요 — 그 오더 사종 줄은 지금 값 그대로 남아요.', 'success');
    return ok !== false;
  };

  /** 지우기 — 연결된 오더가 있으면 연결을 먼저 풂 */
  const deleteStock = async (id) => {
    const doc = findDoc(id);
    if (!doc) return false;
    const links = stockLinksOf(orders, id);
    const nos = [...new Set(links.map(l => l.order.orderNumber).filter(Boolean))];
    const msg = `비축사 '${stockLabel(doc)}'를 지울까요?${nos.length ? `\n\n연결된 오더 ${nos.length}개(${nos.join(', ')})는 연결만 풀리고 사종 줄은 그대로 남아요.` : ''}\n(지우면 되돌릴 수 없어요)`;
    if (!window.confirm(msg)) return false;
    const orderIds = [...new Set(links.map(l => l.order.id))];
    for (const oid of orderIds) {
      const ok = await orderActions?.updateOrder?.(oid, o => unlinkStockFromOrder(o, id), { note: `비축사 ${stockLabel(doc)} 삭제 — 연결 풀기` });
      if (ok === false) {
        showToast?.('연결된 오더를 풀지 못해서 지우지 않았어요. 다시 해 주세요.', 'error');
        return false;
      }
    }
    const ok = await deleteDocFromCloud(STOCK_COLLECTION, id);
    if (ok === false) return false;
    forget(id);
    showToast?.('비축사를 지웠어요.', 'success');
    return true;
  };

  return { saveStock, setStockStatus, extendStock, unlinkOrder, deleteStock };
};

export default useStockYarn;
