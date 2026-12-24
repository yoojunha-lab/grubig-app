import { useRef } from 'react';
import {
  SAMPLE_COLLECTION, SAMPLE_MOVES, sampleDocId, sampleRefForItem, sampleMoveProblem, sampleMoveYd, sampleYdText, withSampleMove,
} from '../../utils/labdipSampleModel';

// ============================================================
// LAB-DIP 시료 재고 (생산 ▾ LAB-DIP → [시료 관리]) 저장 — 2026-12-24, Firestore 컬렉션 labdipSamples
//  · 넣기 · 쓰기 · 세어서 맞추기 = 기록 한 줄씩 이어 적음 (mutateDocInCloud — 저장소의 지금 문서에 붙여서 두 사람이 같이 적어도 안 사라짐)
//  · L/D에 넣는 시료는 여기 안 적음 — L/D의 '시료 투입 YD'(labdips.sampleUses)를 읽어서 빠짐
//  · 계산 규칙은 utils/labdipSampleModel.js
// ============================================================
export const useLabdipSample = ({ mutateDocInCloud, showToast, user }) => {
  const savingRef = useRef(false);
  const userName = () => user?.displayName || user?.email?.split('@')[0] || '';

  // 저장 중 잠금 (빠르게 두 번 눌러도 한 번만)
  const locked = async (fn) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try { return await fn(); } finally { savingRef.current = false; }
  };

  /**
   * 넣기 · 쓰기 · 세어서 맞추기 — target: { item, sample, ref, lastAt } (목록 줄 또는 고른 아이템), type: 'in' | 'out' | 'count'
   *  반환: 저장됐으면 true
   */
  const addSampleMove = (target, type, { yd, date, memo = '' }) => locked(async () => {
    const problem = sampleMoveProblem(type, yd);
    if (problem) { showToast?.(problem, 'error'); return false; }
    const { item, sample, lastAt } = target;
    const now = new Date().toISOString();
    const move = { id: `mv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type, yd: sampleMoveYd(yd), date, memo: String(memo).trim() };
    const ref = sampleRefForItem(sample || target.ref, item);
    const ok = await mutateDocInCloud(SAMPLE_COLLECTION, sample?.id || sampleDocId(item.key), doc => withSampleMove(doc, { move, ref, now, by: userName(), existed: !!sample, lastAt }));
    if (ok) showToast?.(`${item.article || '시료'} — ${sampleYdText(move.yd)}${{ in: ' 넣었어요', out: ' 썼어요', count: '로 맞췄어요' }[type]}.`, 'success');
    return ok;
  });

  /** 잘못 적은 기록 한 줄 지우기 — 마지막 남은 기록이면 시료도 목록에서 빠짐 */
  const removeSampleMove = (row, move) => locked(async () => {
    const only = (row.sample?.moves || []).length <= 1;
    const what = `${SAMPLE_MOVES[move.kind]?.done || ''} ${sampleYdText(move.yd)}`;
    if (!window.confirm(`${row.item.article} — '${what}' 기록을 지울까요?\n지우면 재고가 다시 계산돼요.${only ? '\n\n하나 남은 기록이라 이 시료가 목록에서 빠져요.' : ''}`)) return false;
    const ok = await mutateDocInCloud(SAMPLE_COLLECTION, row.sample.id, doc => {
      if (!doc) return undefined;
      const moves = (doc.moves || []).filter(m => m.id !== move.id);
      return moves.length ? { ...doc, moves, updatedAt: new Date().toISOString(), updatedBy: userName() } : null;
    });
    if (ok) showToast?.('기록을 지웠어요.', 'success');
    return ok;
  });

  /** 메모 (생지 · 프리세팅 · 보관 자리) */
  const saveSampleMemo = (row, memo) => locked(async () => {
    const ok = await mutateDocInCloud(SAMPLE_COLLECTION, row.sample.id, doc => (doc
      ? { ...doc, memo: String(memo).trim(), updatedAt: new Date().toISOString(), updatedBy: userName() } : undefined));
    if (ok) showToast?.('메모를 저장했어요.', 'success');
    return ok;
  });

  /** 시료 지우기 (잘못 등록한 것) */
  const deleteSample = (row) => locked(async () => {
    if (!window.confirm(`'${row.item.article}' 시료를 목록에서 지울까요?\n넣기 · 쓰기 기록 ${row.sample.moves.length}개도 같이 지워지고 되돌릴 수 없어요.\n\n다 써서 없는 것이면 지우지 말고 [세어서 맞추기]에 0을 넣어 주세요.`)) return false;
    const ok = await mutateDocInCloud(SAMPLE_COLLECTION, row.sample.id, () => null);
    if (ok) showToast?.('시료를 지웠어요.', 'success');
    return ok;
  });

  return { addSampleMove, removeSampleMove, saveSampleMemo, deleteSample };
};

export default useLabdipSample;
