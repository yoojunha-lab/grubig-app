import { useRef } from 'react';
import {
  testRecordError, applyTestRequestToOrder, applyTestResultToOrder, articleKey, testTracksOfRecord, testTrackLabel,
} from '../../utils/testReportModel';

// ============================================================
// 시험성적서 — 저장 · 삭제 · 생산 현황 연결 · FDS 저장 (대표님 요청 2026-11-29 — docs/test-report.md)
//  Firestore: testReports (의뢰 + 성적서 한 건) · fabricDataSheets (FDS — Article 마다 하나) · settings/general.testRequestSettings (의뢰자 정보, App)
//  생산 현황 연결 (오더 · 컬러를 고른 기록만):
//   · 의뢰 저장 → 그 컬러 '시험성적서' 체크 + '발행중'(불합격 다음이면 '재투입') — 이미 발행중이면 그대로
//   · 성적서 저장 → 시료마다 고른 컬러에 '합격'(전에 불합격이 있었으면 '재합격') · '불합격' (발행일로)
//   · 다시 저장할 때는 새로 고른 · 판정이 바뀐 컬러만 (창이 정해서 넘김 — linkRequest: [colorId] · linkResult: { colorId: verdict })
//   · 어느 줄(KC · GB)인지는 의뢰서 시험 기준으로 (testReportModel.testTracksOfRecord — 2026-12-20 엑셀 정리표 2차)
//     (리팩토링 · 디버깅 2026-11-30 — 예전엔 다시 저장할 때마다 모든 컬러에 '발행중' · '불합격'이 또 쌓여 새 차수가 닫히거나 '재합격'이 잘못 남았음)
//  저장 규약: 저장이 끝나고 성공했을 때만 알림 · 처리 중 잠금(useRef)
// ============================================================

export const useTestReport = ({ saveDocToCloud, deleteDocFromCloud, showToast, user, orderActions = null, orders = [] }) => {
  const savingRef = useRef(false);

  // 생산 현황 오더에 기록 — 성공하면 붙일 말, 기록할 게 없으면 ''
  //  request: 발행중으로 할 컬러 id 목록 · result: { colorId: 'pass' | 'fail' }
  const linkOrder = async (rec, { request = [], result = {} }) => {
    if (!rec.orderId || typeof orderActions?.updateOrder !== 'function') return '';
    const order = (orders || []).find(o => o.id === rec.orderId);
    const alive = (id) => !order || (order.colors || []).some(c => c.id === id); // 지운 컬러는 뺌
    const reqIds = (request || []).filter(alive);
    const resPairs = Object.entries(result || {}).filter(([id, v]) => alive(id) && (v === 'pass' || v === 'fail'));
    if (!reqIds.length && !resPairs.length) return '';
    const tracks = testTracksOfRecord(rec);
    const ok = await orderActions.updateOrder(rec.orderId, o => {
      let next = o;
      if (reqIds.length) next = applyTestRequestToOrder(next, reqIds, rec.request?.requestDate, tracks);
      if (resPairs.length) next = applyTestResultToOrder(next, Object.fromEntries(resPairs), rec.report?.issuedDate, tracks);
      return next;
    }, { note: resPairs.length ? `시험성적서 ${rec.report?.reportNo || ''}`.trim() : `시험 의뢰서 (${rec.articleNo || ''})` });
    if (ok === false) return ' (생산 현황 기록은 저장하지 못했어요)';
    const parts = [];
    if (reqIds.length) parts.push(`컬러 ${reqIds.length}개 '발행중'`);
    if (resPairs.length) {
      const fails = resPairs.filter(([, v]) => v === 'fail').length;
      parts.push(`합격 ${resPairs.length - fails} · 불합격 ${fails}`);
    }
    return ` 생산 현황 ${rec.orderNo || ''} ${testTrackLabel(tracks)} 성적서 — ${parts.join(' · ')}.`;
  };

  /**
   * 기록 저장 — opts.linkRequest: '발행중'으로 할 컬러 id 목록 / opts.linkResult: { colorId: 'pass' | 'fail' } (창이 바뀐 것만 정해서 넘김)
   *  반환: 저장한 기록 (실패 · 막힘이면 null)
   */
  const saveRecord = async (rec, { linkRequest = [], linkResult = {}, quiet = false } = {}) => {
    const err = testRecordError(rec);
    if (err) { showToast(err, 'error'); return null; }
    if (savingRef.current) return null;
    savingRef.current = true;
    try {
      // Article 은 띄어쓰기 · 소문자 없이 (아이템별 결과 · FDS 가 Article 로 묶여서)
      const doc = { ...rec, articleNo: articleKey(rec.articleNo), updatedAt: new Date().toISOString(), updatedBy: user?.email || '' };
      const ok = await saveDocToCloud('testReports', doc);
      if (ok === false) return null;
      const note = await linkOrder(doc, { request: linkRequest, result: linkResult });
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
      const next = {
        ...doc,
        care: (doc.care || []).map(c => String(c).trim()).filter(Boolean),   // 빈 줄은 빼고 저장 (위 칸 = 아이템 TAG CARE)
        careExtra: (doc.careExtra || []).map(c => String(c).trim()).filter(Boolean), // FDS 에만 더 적는 CARE 줄 (2026-12-13 — 이 칸이 있으면 새 모양)
        updatedAt: new Date().toISOString(), updatedBy: user?.email || '',
      };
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
