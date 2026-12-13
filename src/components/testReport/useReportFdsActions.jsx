import React, { useRef, useState } from 'react';
import { ReportReviewModal } from './ReportReviewModal';
import { FdsEditorModal } from './FdsEditorModal';
import { FdsPrintSheet } from './FdsPrintSheet';
import { FdsSettingsModal } from './FdsSettingsModal';
import { sampleVerdicts } from '../../utils/kotitiReport';
import { recordForUploadedReport, makeBlankTestRecord, makeBlankReport, resultLinkVerdicts, articleKey, fabricOfArticle } from '../../utils/testReportModel';
import { fdsEditorStateFor } from '../../utils/fdsModel';
import { useSheetPrint, printSafeName } from '../../hooks/useSheetPrint';
import { todayLocalISO } from '../../utils/helpers';

// ============================================================
// 성적서 올리기 · 성적서 보기 · FDS 창 · FDS 인쇄 · FDS 설정 — 한 곳 (2026-12-13)
//  생산 ▾ 시험성적서 화면과 설계서 '성적서 · FDS' 칸이 같이 씀 (같은 일은 같은 함수 — CLAUDE.md §8)
//  props: records · fdsDocs · orders · fabrics · designSheets · yarnLibrary · user · saveRecord · saveFds · showToast
//         fdsSettings · onSaveFdsSettings · buyers · calcOf(원단 → 원가 엔진 결과 — MOQ · MCQ)
//  반환: { reading, pickPdf(target, { articleNo }), openManualReport, openReport(rec), openFds(articleNo, ctx), printFds(doc),
//          openFdsSettings(), startPrint, printJob, fileInput(JSX), modals(JSX) }
// ============================================================

export const useReportFdsActions = ({
  records = [], fdsDocs = [], orders = [], fabrics = [], designSheets = [], yarnLibrary = [], user = null,
  saveRecord, saveFds, showToast, fdsSettings = null, onSaveFdsSettings = null, buyers = [], calcOf = null,
}) => {
  const [reviewModal, setReviewModal] = useState(null);   // { rec, isNew }
  const [fdsModal, setFdsModal] = useState(null);         // fdsEditorStateFor 결과
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const fileRef = useRef(null);
  const uploadRef = useRef({ target: null, articleNo: '' });
  const { printJob, startPrint } = useSheetPrint();

  const printFds = (doc) => startPrint('fds', doc, `FDS_${printSafeName(doc?.articleNo)}`);

  // ── 성적서 PDF 올리기 ──
  //  target: 이 결과 대기 의뢰에 붙임 · articleNo: 이 Article 로 (설계서 칸 — PDF 에서 Article 을 못 읽으면 이 값, 다르면 노란 알림)
  const pickPdf = (target = null, { articleNo = '' } = {}) => {
    uploadRef.current = { target, articleNo };
    if (fileRef.current) { fileRef.current.value = ''; fileRef.current.click(); }
  };
  //  의뢰 없이 직접 넣는 성적서는 의뢰 칸 없음 (예전엔 빈 의뢰가 남아 목록에 오늘 의뢰일 · 빈 의뢰서 인쇄 버튼이 보였음)
  const openManualReport = (target = null, fileName = '', articleNo = '') => {
    const art = articleKey(articleNo);
    const base = target ? JSON.parse(JSON.stringify(target))
      : { ...makeBlankTestRecord({ yarnLibrary, records, user, articleNo: art, fabric: art ? fabricOfArticle(fabrics, art) : null }), request: null };
    base.report = { ...makeBlankReport(), fileName };
    base.status = 'received';
    base.samples = (base.samples || []).map(x => ({ ...x, reportColor: x.colorName, verdict: '' }));
    setReviewModal({ rec: base, isNew: true });
  };
  const onPdf = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { target, articleNo } = uploadRef.current;
    setReading(true);
    try {
      const { readKotitiPdf } = await import('../../utils/kotitiPdf');
      const parsed = await readKotitiPdf(file);
      if (!parsed.ok) {
        showToast(parsed.scanned ? '글자가 없는 PDF(스캔본)라 자동으로 못 읽어요 — 직접 입력해 주세요.' : 'KOTITI 성적서로 보이지 않아요 — 직접 입력해 주세요.', 'error');
        openManualReport(target, file.name, articleNo);
        return;
      }
      const { record, matchedRequest } = recordForUploadedReport({ parsed, fileName: file.name, records, orders, fabrics, user, target });
      const v = sampleVerdicts(parsed);
      record.samples = record.samples.map(x => ({ ...x, verdict: v[x.key] || '' }));
      const want = articleKey(articleNo);
      let note = '';
      if (want && !articleKey(record.articleNo)) record.articleNo = want;
      else if (want && articleKey(record.articleNo) !== want) note = ` ⚠ PDF의 Article(${record.articleNo})이 이 설계서(${want})와 달라요 — 확인해 주세요.`;
      const secs = record.report.sections.length;
      showToast(`${record.report.reportNo || '성적서'} 읽었어요 — 결과 ${secs}개${matchedRequest ? ` · ${record.articleNo} 결과 대기 의뢰에 붙였어요` : ''}. 확인하고 저장해 주세요.${note}`, note ? 'error' : 'success');
      setReviewModal({ rec: record, isNew: true });
    } catch (err) {
      showToast(`PDF를 읽지 못했어요: ${err?.message || err}`, 'error');
    } finally {
      setReading(false);
    }
  };
  const openReport = (rec) => setReviewModal({ rec, isNew: false });
  //  생산 현황에는 새 성적서 · 판정이 바뀐 컬러만 합격 · 불합격 (testReportModel.resultLinkVerdicts)
  const onSaveReport = async (rec) => {
    const saved = await saveRecord(rec, { linkResult: resultLinkVerdicts(reviewModal?.rec, rec, !!reviewModal?.isNew) });
    if (saved) setReviewModal(null);
    return saved;
  };

  // ── FDS ──
  //  ctx: { fabric, sheet, calc } — 설계서 칸은 열어 둔 설계서 · 그 원가 값으로 (없으면 Article 로 찾음)
  const openFds = (articleNo, ctx = {}) => setFdsModal(fdsEditorStateFor({
    articleNo, fdsDocs, records, fabrics, designSheets, yarnLibrary, settings: fdsSettings, calcOf, ...ctx,
  }));
  const onSaveFds = async (doc, { print }) => {
    const saved = await saveFds(doc);
    if (saved) {
      setFdsModal(null);
      if (print) printFds(saved);
    }
    return saved;
  };

  const fileInput = <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={onPdf} />;
  const modals = (
    <>
      {reviewModal && (
        <ReportReviewModal key={`${reviewModal.rec.id}_${reviewModal.rec.report?.readAt || ''}`} initial={reviewModal.rec} isNew={reviewModal.isNew} orders={orders}
          onSave={onSaveReport} onClose={() => setReviewModal(null)} />
      )}
      {fdsModal && (
        <FdsEditorModal key={fdsModal.doc.id} initial={fdsModal.doc} isNew={fdsModal.isNew} source={fdsModal.source} records={fdsModal.records}
          settings={fdsSettings} buyers={buyers} user={user}
          onSave={onSaveFds} onClose={() => setFdsModal(null)} onPrintDoc={printFds}
          onOpenSettings={onSaveFdsSettings ? () => setSettingsOpen(true) : null} />
      )}
      {settingsOpen && onSaveFdsSettings && (
        <FdsSettingsModal initial={fdsSettings} onSave={onSaveFdsSettings} onClose={() => setSettingsOpen(false)} />
      )}
      {printJob?.kind === 'fds' && <FdsPrintSheet doc={{ ...printJob.data, updatedAt: printJob.data.updatedAt || todayLocalISO() }} />}
    </>
  );

  return {
    reading, pickPdf, openManualReport, openReport, openFds, printFds,
    openFdsSettings: () => setSettingsOpen(true), startPrint, printJob, fileInput, modals,
  };
};
