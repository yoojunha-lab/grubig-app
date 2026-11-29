import { useRef } from 'react';
import {
  testRecordError, applyTestRequestToOrder, applyTestResultToOrder, verdictsByColor,
} from '../../utils/testReportModel';

// ============================================================
// 시험성적서 — 저장 · 삭제 · 생산 현황 연결 · FDS 저장 (대표님 요청 2026-11-29 — docs/test-report.md)
//  Firestore: testReports (의뢰 + 성적서 한 건) · fabricDataSheets (FDS — Article 마다 하나) · settings/general.testRequestSettings (의뢰자 정보, App)
//  생산 현황 연결 (오더 · 컬러를 고른 기록만):
//   · 의뢰 저장 → 그 컬러 '시험성적서' 체크 + '발행중'(불합격 다음이면 '재투입') — 이미 발행중이면 그대로
//   · 성적서 저장 → 시료마다 고른 컬러에 '합격'(전에 불합격이 있었으면 '재합격') · '불합격' (발행일로)
//  저장 규약: 저장이 끝나고 성공했을 때만 알림 · 처리 중 잠금(useRef)
// ============================================================

export const useTestReport = ({ saveDocToCloud, deleteDocFromCloud, showToast, user, orderActions = null }) => {
  const savingRef = useRef(false);

  // 생산 현황 오더에 기록 — 성공하면 붙일 말, 오더가 없으면 ''
  const linkOrder = async (rec, kind) => {
    if (!rec.orderId || typeof orderActions?.updateOrder !== 'function') return '';
    if (kind === 'request') {
      const colorIds = (rec.samples || []).map(s => s.colorId).filter(Boolean);
      if (!colorIds.length) return '';
      const ok = await orderActions.updateOrder(rec.orderId,
        o => applyTestRequestToOrder(o, colorIds, rec.request?.requestDate),
        { note: `시험 의뢰서 (${rec.articleNo || ''})` });
      return ok === false ? ' (생산 현황 기록은 저장하지 못했어요)' : ` 생산 현황 ${rec.orderNo || ''} 컬러 ${colorIds.length}개 '발행중'.`;
    }
    const byColor = verdictsByColor(rec);
    if (!Object.keys(byColor).length) return '';
    const ok = await orderActions.updateOrder(rec.orderId,
      o => applyTestResultToOrder(o, byColor, rec.report?.issuedDate),
      { note: `시험성적서 ${rec.report?.reportNo || ''}` });
    if (ok === false) return ' (생산 현황 기록은 저장하지 못했어요)';
    const fails = Object.values(byColor).filter(v => v === 'fail').length;
    return ` 생산 현황 ${rec.orderNo || ''} — 합격 ${Object.keys(byColor).length - fails} · 불합격 ${fails}.`;
  };

  /**
   * 기록 저장 — opts.linkRequest: 의뢰를 생산 현황에 / opts.linkResult: 성적서 결과를 생산 현황에
   *  반환: 저장한 기록 (실패 · 막힘이면 null)
   */
  const saveRecord = async (rec, { linkRequest = false, linkResult = false, quiet = false } = {}) => {
    const err = testRecordError(rec);
    if (err) { showToast(err, 'error'); return null; }
    if (savingRef.current) return null;
    savingRef.current = true;
    try {
      const doc = { ...rec, updatedAt: new Date().toISOString(), updatedBy: user?.email || '' };
      const ok = await saveDocToCloud('testReports', doc);
      if (ok === false) return null;
      let note = '';
      if (linkRequest) note += await linkOrder(doc, 'request');
      if (linkResult) note += await linkOrder(doc, 'result');
      if (!quiet) showToast(`${doc.status === 'received' ? '성적서를' : '시험 의뢰를'} 저장했어요.${note}`, 'success');
      return doc;
    } finally {
      savingRef.current = false;
    }
  };

  const deleteRecord = async (rec) => {
    if (!rec?.id) return false;
    const label = [rec.articleNo, rec.report?.reportNo || rec.request?.requestDate].filter(Boolean).join(' · ');
    if (!window.confirm(`시험 기록 '${label}'을(를) 삭제할까요?\n되돌릴 수 없어요. (생산 현황에 남은 '발행중 · 합격' 기록은 그대로예요)`)) return false;
    const ok = await deleteDocFromCloud('testReports', rec.id);
    if (ok === false) return false;
    showToast('시험 기록을 삭제했어요.', 'success');
    return true;
  };

  const saveFds = async (doc) => {
    if (!String(doc?.articleNo || '').trim()) { showToast('Article이 비어 있어요.', 'error'); return null; }
    if (savingRef.current) return null;
    savingRef.current = true;
    try {
      const next = { ...doc, updatedAt: new Date().toISOString(), updatedBy: user?.email || '' };
      const ok = await saveDocToCloud('fabricDataSheets', next);
      if (ok === false) return null;
      showToast(`${next.articleNo} FDS를 저장했어요.`, 'success');
      return next;
    } finally {
      savingRef.current = false;
    }
  };

  return { saveRecord, deleteRecord, saveFds };
};
