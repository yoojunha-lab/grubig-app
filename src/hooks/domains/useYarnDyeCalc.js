import { useState, useRef, useMemo } from 'react';
import { todayLocalISO } from '../../utils/helpers';
import { makeBlankCalc, normalizeCalc, cleanCalcForSave, mergeCalc, calcKindLabel, calcAutoTitle } from '../../utils/yarnDyeCalc';
import { clashQuestion, TOOK_NOTE } from '../../utils/mergeDocs';
import { useLiveDocs } from '../useLiveDocs';

// ============================================================
// GRUBIG ERP - 선염 계산기 (생산 ▾ 계산기) 도메인 훅 — 대표님 요청 2026-10-07
//  - Firestore 컬렉션: yarnDyeCalcs — 계산 저장 · 다시 불러오기 · 삭제
//  - 계산 규칙은 utils/yarnDyeCalc.js (스트라이프 선염 원사 배분 / 멜란지 선염 수량 비율)
//  - 작성 중인 계산은 이 훅(App)이 들고 있어서 다른 메뉴에 다녀와도 그대로 남음
//  - 저장 안 한 변경(dyeCalcDirty): 저장될 모양(cleanCalcForSave)으로 비교 — 빈 줄만 늘린 건 변경 아님
//  - 두 곳에서 같은 계산을 고치면 여기서 고친 칸만 저장 (yarnDyeCalc.mergeCalc — 견적서 · 고객 상담과 같음, 2026-12-30)
//  - '저장할까요?'에서 [저장 안 함]은 변경을 버림 (discardDyeCalc — 저장된 모양 / 새 계산이면 빈 양식으로)
// ============================================================

const COLLECTION = 'yarnDyeCalcs';
const newCalcId = () => `ydc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const snapshotOf = (calc) => JSON.stringify(cleanCalcForSave(calc));

export const useYarnDyeCalc = (yarnDyeCalcs, saveDocToCloud, deleteDocFromCloud, showToast, user) => {
  const [dyeCalcInput, setDyeCalcInput] = useState(() => makeBlankCalc('stripe'));
  const [editingDyeCalcId, setEditingDyeCalcId] = useState(null);
  // 마지막으로 불러오거나 저장했을 때의 모양 — 지금 값과 다르면 '저장 안 한 변경'
  const [baseline, setBaseline] = useState(() => snapshotOf(makeBlankCalc('stripe')));
  const savingRef = useRef(false); // 저장 중 잠금 (빠르게 두 번 눌러도 한 번만)
  const screenRef = useRef(0);     // 화면에 띄운 계산이 바뀔 때마다 +1 — 저장을 기다리는 동안 다른 계산을 열었는지 (고객 상담과 같음 — 2026-12-30)

  const { findDoc, remember, forget } = useLiveDocs(yarnDyeCalcs); // 늘 지금 저장소 값으로
  const dyeCalcDirty = useMemo(() => snapshotOf(dyeCalcInput) !== baseline, [dyeCalcInput, baseline]);

  // 화면에 계산을 띄우고 그 모양을 기준으로
  const showCalc = (calc, id) => {
    screenRef.current += 1;
    setDyeCalcInput(calc);
    setEditingDyeCalcId(id);
    setBaseline(snapshotOf(calc));
  };

  /** 새로 계산 (kind: 'stripe' | 'melange') */
  const newDyeCalc = (kind = 'stripe') => showCalc(makeBlankCalc(kind), null);

  /** 저장된 계산 불러오기 */
  const loadDyeCalc = (doc) => {
    if (!doc) return;
    showCalc(normalizeCalc(doc), doc.id);
  };

  /** 저장 — 새 계산이면 새 문서, 불러온 계산이면 그 문서를 고침. 반환: 저장했으면 true */
  const saveDyeCalc = async () => {
    if (savingRef.current) return false;
    const src = dyeCalcInput;
    const screen = screenRef.current;
    const existing = editingDyeCalcId ? findDoc(editingDyeCalcId) : null;
    if (editingDyeCalcId && !existing && !window.confirm('이 계산은 다른 곳에서 지워졌어요.\n지금 화면 내용으로 다시 저장할까요?')) return false;
    const { calc: merged, took, clashes } = existing ? mergeCalc(src, JSON.parse(baseline), existing) : { calc: src, took: false, clashes: [] };
    const clean = cleanCalcForSave(merged);
    if (clean.rows.length === 0) {
      showToast('계산할 줄을 하나 이상 넣어 주세요.', 'error');
      return false;
    }
    if (clashes.length > 0 && !window.confirm(clashQuestion('계산', clashes, existing.updatedBy))) return false;
    const now = new Date().toISOString();
    const who = user?.displayName || user?.email?.split('@')[0] || 'Unknown';
    // 제목 칸은 없음 (대표님 지정) — 목록 제목은 'O/D · ARTICLE'. 둘 다 비면 '스트라이프 선염 2026-10-07'
    //  (저장돼 있던 제목은 직접 쓴 예전 제목일 때만 이어 씀 — 'O/D · ARTICLE' 자동 제목이었으면 지운 O/D가 남지 않게)
    const keepOldTitle = existing?.title && !calcAutoTitle(existing) ? existing.title : '';
    const title = calcAutoTitle(clean) || keepOldTitle || `${calcKindLabel(clean.kind)} ${todayLocalISO()}`;
    const createdAt = existing?.createdAt || src.createdAt || now;
    const createdBy = existing?.createdBy || src.createdBy || who;
    const docToSave = { ...clean, title, id: editingDyeCalcId || newCalcId(), createdAt, createdBy, updatedAt: now, updatedBy: who };
    savingRef.current = true;
    try {
      const ok = await saveDocToCloud(COLLECTION, docToSave);
      if (ok === false) return false; // 실패 알림은 saveDocToCloud가 띄움 — 입력값은 그대로
      remember(docToSave);
      // 저장을 기다리는 동안 다른 계산을 열었으면 그 화면은 건드리지 않음 — 앞 계산 id가 덮여 다음 저장 때 앞 계산을 덮어쓰던 것 (2026-12-30)
      if (screenRef.current === screen) {
        // 화면 입력은 그대로 — 저장을 기다리는 동안 더 넣은 값이 사라지지 않게 (그 값은 '저장 안 한 변경'으로 남음). 다른 곳에서 고친 칸만 채움
        const sent = cleanCalcForSave(src);
        setEditingDyeCalcId(docToSave.id);
        setBaseline(JSON.stringify(clean));
        setDyeCalcInput(prev => ({ ...mergeCalc(prev, sent, docToSave).calc, createdAt, createdBy }));
      }
      showToast(`'${title}' 계산을 저장했어요.${took ? TOOK_NOTE : ''}`, 'success');
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  /** 저장 안 한 변경 버리기 ('저장할까요?'의 [저장 안 함]) — 불러온 계산이면 저장된 모양으로, 새 계산이면 빈 양식으로 */
  const discardDyeCalc = () => {
    const saved = editingDyeCalcId ? findDoc(editingDyeCalcId) : null;
    if (saved) loadDyeCalc(saved);
    else newDyeCalc(dyeCalcInput.kind);
  };

  /** 삭제 (복구 불가 확인) — 지금 열려 있는 계산이면 새 계산으로. 반환: 지웠으면 true */
  const deleteDyeCalc = async (id) => {
    const target = findDoc(id);
    if (!target) return false;
    if (!window.confirm(`'${target.title || calcKindLabel(target.kind)}' 계산을 지울까요?\n지우면 되돌릴 수 없어요.`)) return false;
    const ok = await deleteDocFromCloud(COLLECTION, id);
    if (ok === false) return false;
    forget(id);
    if (editingDyeCalcId === id) newDyeCalc(target.kind);
    showToast('계산을 지웠어요.', 'success');
    return true;
  };

  return {
    dyeCalcInput, setDyeCalcInput, editingDyeCalcId, dyeCalcDirty,
    newDyeCalc, loadDyeCalc, saveDyeCalc, deleteDyeCalc, discardDyeCalc,
  };
};
