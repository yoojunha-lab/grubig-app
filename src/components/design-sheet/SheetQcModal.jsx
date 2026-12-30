import React from 'react';
import { FileCheck, Plus } from 'lucide-react';
import { ModalFrame } from '../common/ModalFrame';
import { MODAL_CANCEL } from '../common/modalStyle';
import { QcResultTable } from '../main-detail/QcResultTable';
import { qcTargetsOf } from '../../utils/devFlowModel';

// ============================================================
// 설계서 '정보' 탭 → [연동 현황 보기] — 이 설계서에 이어진 메인 디테일 시트(QC) 결과 모두 (공용 창 틀 · 공용 표로 2026-12-30)
//  · '실측 vs 설계' 칸(SheetSampleOrderPanel) · 생산 현황 상세창과 같은 표 (main-detail/QcResultTable) — 여기는 오더 번호 · 토킹 · 수축 뒤 GSM까지
//  props: sheet(지금 적는 설계서) · details(devFlowModel.qcDetailsFor) · onCreate([작성]) · onClose
// ============================================================

export const SheetQcModal = ({ sheet, details = [], onCreate, onClose }) => {
  const { gsm, width, greige } = qcTargetsOf(sheet);
  const targets = [gsm != null && `GSM ${gsm}`, width != null && `외폭 ${width}"`].filter(Boolean).join(' · ');
  return (
    <ModalFrame title="메인 디테일 시트 연동 현황" icon={FileCheck} z="z-[130]" width="max-w-4xl" onClose={onClose} bodyClass="p-3 sm:p-4"
      sub={[sheet.articleNo, targets && `설계 ${targets} — ±5% 넘으면 노랑`].filter(Boolean).join(' · ') || null}
      footer={(
        <>
          <button type="button" onClick={onCreate} className={`${MODAL_CANCEL} mr-auto`}><Plus className="w-4 h-4" /> 메인 디테일 작성</button>
          <button type="button" onClick={onClose} className={MODAL_CANCEL}>닫기</button>
        </>
      )}>
      {details.length === 0
        ? <p className="py-10 text-center text-sm text-slate-500">이 설계서에 이어진 메인 디테일 시트가 아직 없어요 — 아래 [메인 디테일 작성]으로 만들어요.</p>
        : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <div className="min-w-[680px]"><QcResultTable details={details} targetGsm={gsm} targetWidth={width} greige={greige} showShrink full /></div>
          </div>
        )}
    </ModalFrame>
  );
};
