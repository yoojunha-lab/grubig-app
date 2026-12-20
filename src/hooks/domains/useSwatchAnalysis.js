import { useRef } from 'react';
import {
  ANALYSIS_COLLECTION, cleanAnalysisForSave, validateAnalysis, nextAnalysisNo, analysisDocId, normalizeAnalysis,
} from '../../utils/swatchAnalysisModel';

// ============================================================
// GRUBIG ERP (GRP) - 개발 ▾ 분석표 도메인 훅 — 2026-12-20 (docs/dev-flow.md '분석표' 절)
//  - Firestore 컬렉션: swatchAnalyses
//  - 분석 번호는 새로 저장할 때 붙음 (분석일 '20261220-001') — 문서 id = 번호로 '없을 때만 만들기' (고객 상담과 같음)
//  - 저장 · 삭제는 끝까지 기다리고 성공했을 때만 알림 (저장 규약 §3) · 빠르게 두 번 눌러도 한 번만 (savingRef)
//  - '의뢰 접수' 의뢰에 분석표를 처음 저장하면 '분석 중'으로 (대표님 2026-12-20 — 분석표는 해도 되고 안 해도 됨: 단계를 막지는 않음)
//  - 계산 · 모양은 utils/swatchAnalysisModel.js
// ============================================================

export const useSwatchAnalysis = (analyses, devRequests, saveDocToCloud, createDocInCloud, deleteDocFromCloud, showToast, user, updateDevStatus) => {
  const savingRef = useRef(false);
  const userName = () => user?.displayName || user?.email?.split('@')[0] || 'Unknown';
  const findDoc = (id) => (analyses || []).find(a => String(a.id) === String(id)) || null;

  /**
   * 저장 — input: 창의 분석표 (id 가 있으면 고쳐 저장) · 반환: 저장된 문서 (막히거나 실패하면 null — 창 값은 그대로)
   */
  const saveAnalysis = async (input) => {
    if (savingRef.current) return null;
    const clean = cleanAnalysisForSave(input);
    const problem = validateAnalysis(clean);
    if (problem) { showToast(problem, 'error'); return null; }
    const selfId = String(input?.id || '');
    const existing = selfId ? findDoc(selfId) : null;
    const now = new Date().toISOString();
    const who = userName();
    const dev = clean.devRequestId ? (devRequests || []).find(d => String(d.id) === String(clean.devRequestId)) : null;
    const base = {
      // 폼에 없는 칸(나중에 생길 칸)은 저장소 값 유지 (저장 규약 §3)
      ...(existing || {}),
      ...clean,
      // 의뢰 번호 · 바이어 글자는 지금 의뢰 값으로 (의뢰를 나중에 지워도 마지막 값이 남게)
      devOrderNo: dev ? String(dev.devOrderNo || clean.devOrderNo || '') : clean.devOrderNo,
      authorName: existing?.authorName || input?.authorName || who,
      createdAt: existing?.createdAt || input?.createdAt || now,
      updatedAt: now,
      updatedBy: who,
    };

    savingRef.current = true;
    try {
      let toSave;
      let bumpedNote = '';
      if (selfId) {
        toSave = { ...base, id: selfId, analysisNo: String(existing?.analysisNo || clean.analysisNo || nextAnalysisNo(analyses, clean.analysisDate)) };
        const ok = await saveDocToCloud(ANALYSIS_COLLECTION, toSave);
        if (ok === false) return null; // 실패 알림은 saveDocToCloud
      } else {
        const taken = [];
        let analysisNo = nextAnalysisNo(analyses, clean.analysisDate);
        for (let tries = 0; ; tries += 1) {
          toSave = { ...base, id: analysisDocId(analysisNo), analysisNo };
          const res = await createDocInCloud(ANALYSIS_COLLECTION, toSave);
          if (res === true) break;
          if (res === false) return null; // 실패 알림은 createDocInCloud
          if (tries >= 4) {
            showToast(`분석 번호 ${analysisNo} — 같은 번호 분석표가 이미 있어요. 잠시 뒤 다시 저장해 주세요.`, 'error');
            return null;
          }
          taken.push({ analysisNo });
          analysisNo = nextAnalysisNo([...(analyses || []), ...taken], clean.analysisDate);
          bumpedNote = ' (다른 곳에서 같은 번호를 먼저 써서 다음 번호를 붙였어요)';
        }
      }
      // '의뢰 접수' 의뢰 → '분석 중' (새 분석표일 때만 — 고쳐 저장할 때는 단계를 안 건드림)
      let stageNote = '';
      if (!selfId && dev && dev.status === 'pending' && updateDevStatus) {
        if (await updateDevStatus(dev.id, 'analyzing')) stageNote = ` · ${dev.devOrderNo || '의뢰'} '분석 중'으로 넘겼어요`;
      }
      showToast(`분석표 ${toSave.analysisNo} ${selfId ? '저장했어요' : '새로 저장했어요'}${bumpedNote}${stageNote}`, 'success');
      return normalizeAnalysis(toSave);
    } finally {
      savingRef.current = false;
    }
  };

  /** 설계안만 저장 (설계서 옆 분석표 칸 — 다른 칸은 저장소 값 그대로) · 반환: 저장했는지 */
  const saveAnalysisPlans = async (id, plans) => {
    if (savingRef.current) return false;
    const existing = findDoc(id);
    if (!existing) { showToast('분석표를 찾지 못했어요 — 지워졌을 수 있어요.', 'error'); return false; }
    savingRef.current = true;
    try {
      const clean = cleanAnalysisForSave({ ...existing, plans });
      const ok = await saveDocToCloud(ANALYSIS_COLLECTION, {
        ...existing, plans: clean.plans, updatedAt: new Date().toISOString(), updatedBy: userName(),
      });
      if (ok === false) return false;
      showToast(`분석표 ${existing.analysisNo || ''} 설계안을 저장했어요`, 'success');
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  /** 삭제 (영구 — 확인은 부르는 쪽 창에서) · 반환: 지웠는지 */
  const deleteAnalysis = async (id) => {
    if (savingRef.current || !id) return false;
    savingRef.current = true;
    try {
      const ok = await deleteDocFromCloud(ANALYSIS_COLLECTION, id);
      if (ok === false) return false; // 실패 알림은 deleteDocFromCloud
      showToast('분석표를 삭제했어요', 'success');
      return true;
    } finally {
      savingRef.current = false;
    }
  };

  return { saveAnalysis, saveAnalysisPlans, deleteAnalysis, analystName: userName };
};
