// ============================================================
// 생산 현황 입력 창 공용 — Enter 저장 · 수량 칸 글자 · 출고 줄 고치기 (2026-12-20 검토 R1)
//  출고 · 생지 출고 · 컨펌 · pp · 스와치 창이 같은 규칙 (예전엔 창마다 복사본)
//  .jsx 는 부품만 내보내야 화면 새로고침(Fast Refresh)이 깨지지 않아서 함수는 여기
//  (아직 복사본이 남은 창: 공정 · 외관검사 · 마무리 · 가납기 · 날짜 메모 — 다음에 맞출 후보)
// ============================================================
import { toNumberOrNull, todayYmd } from '../../../utils/orderCalculations';

/** Enter 로 저장할지 (Shift+Enter · 한글 조합 중 Enter · 버튼 · 체크 칸은 제외) */
export const isSubmitEnter = (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return false;
  if (e.nativeEvent.isComposing || e.keyCode === 229) return false;
  const tag = e.target?.tagName;
  return tag === 'INPUT' && e.target.type !== 'checkbox';
};

/**
 * 수량 칸 글자 → { value(0보다 큰 수 | null), bad(숫자가 아님) } — 쉼표 허용 · 빈칸은 비움
 *  zeroOk: 0 은 '비움'으로 (pp · 수선감) / 아니면 0 도 잘못 (출고 수량 — '0보다 큰 숫자로')
 */
export const parseQty = (text, { zeroOk = false } = {}) => {
  const t = String(text ?? '').trim();
  if (!t) return { value: null, bad: false };
  const n = toNumberOrNull(t);
  if (n === null || n < 0 || (n === 0 && !zeroOk)) return { value: null, bad: true };
  return { value: n > 0 ? n : null, bad: false };
};
/** 저장된 수량 → 칸 글자 */
export const qtyText = (v) => (v === null || v === undefined ? '' : String(v));

// ---------- 출고 줄 목록 고치기 (생지 출고 · 출고 창 — 줄 모양은 common/OutLines) ----------
export const updateRow = (list, id, patch) => list.map(r => (r.id === id ? { ...r, ...patch } : r));
// 출고 체크했는데 날짜가 비었으면 오늘로 (간트에 보이게)
export const toggleRowDone = (list, id, done) => list.map(r => {
  if (r.id !== id) return r;
  return done && !r.date ? { ...r, done, date: todayYmd() } : { ...r, done };
});
export const removeRow = (list, id) => list.filter(r => r.id !== id);
