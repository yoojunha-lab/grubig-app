import { useRef } from 'react';
import {
  STOCK_COLLECTION, normalizeStockYarn, cleanStockYarnForSave, validateStockYarn, withStockStatus, applyStockExtension,
  stockLinksOf, applyStockToOrder, unlinkStockFromOrder, stockLabel,
} from '../../utils/stockYarnModel';
import { YARN_ORDER_STATUSES } from '../../constants/production';

// ============================================================
// 비축사 (생산 ▾ 비축사 — 대표님 요청 2026-12-20) — Firestore 컬렉션 stockYarns
//  · 저장하면 연결된 오더 사종 줄이 따라옴 (원사처 · 입고 예정일 · 상태 — stockYarnModel.applyStockToOrder)
//    오더 저장은 생산 현황과 같은 orderActions.updateOrder (변경 이력 '비축사 … 따라옴')
//  · 지우면 연결된 오더 사종 줄은 지금 값 그대로 남고 연결만 풀림
//  · 계산 규칙은 utils/stockYarnModel.js
// ============================================================
const newStockId = () => `stock_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const useStockYarn = ({ stockYarns = [], orders = [], orderActions, saveDocToCloud, deleteDocFromCloud, showToast, user }) => {
  const savingRef = useRef(false);
  const userName = () => user?.displayName || user?.email?.split('@')[0] || '';
  const findDoc = (id) => (stockYarns || []).find(s => String(s.id) === String(id)) || null;

  // 연결된 오더 사종 줄 따라오게 (오더마다 한 번 — 바뀐 게 없으면 updateOrder 가 저장을 건너뜀)
  const syncOrders = async (stock) => {
    const ids = [...new Set(stockLinksOf(orders, stock.id).map(l => l.order.id))];
    for (const id of ids) {
      await orderActions?.updateOrder?.(id, o => applyStockToOrder(o, stock), { note: `비축사 ${stockLabel(stock)} 따라옴` });
    }
    return ids.length;
  };

  /** 저장 — 반환: 저장된 문서 (확인에 막히거나 실패하면 null) */
  const saveStock = async (input, { message = '' } = {}) => {
    if (savingRef.current) return null;
    const clean = cleanStockYarnForSave(input);
    const problem = validateStockYarn(clean);
    if (problem) { showToast?.(problem, 'error'); return null; }
    const id = input?.id || newStockId();
    const existing = findDoc(id);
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
      const synced = await syncOrders(toSave);
      showToast?.(message || `${existing ? '비축사를 저장했어요' : '새 비축사를 저장했어요'}${synced ? ` — 연결된 오더 ${synced}개도 따라왔어요` : ''}.`, 'success');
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
    showToast?.('비축사를 지웠어요.', 'success');
    return true;
  };

  return { saveStock, setStockStatus, extendStock, unlinkOrder, deleteStock };
};

export default useStockYarn;
