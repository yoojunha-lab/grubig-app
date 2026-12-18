import React from 'react';
import { MessageSquareMore, Plus } from 'lucide-react';
import { DEV_REQUEST_STATUS_LABELS } from '../../constants/common';
import { replyWaitOf, REPLY_WAIT_CLS, devItemLabel } from '../../utils/devFlowModel';
import { DEV_T, DEV_CARD } from './devTableStyle';

// ============================================================
// 개발 건 한 줄의 작은 부품 — 개발/설계 현황 표 · 샘플 진행 (생산 현황) 표 공용
//  (리팩토링 2026-11-24 — 두 표가 따로 만들어서 샘플 진행 표는 가설계서 바이어 · 의뢰 상태가 빠져 있었음)
//  줄 값 계산(번호 · 품목명 · 바이어 글자)은 utils/devFlowModel (rowOdNo · rowTitle · showSheetName · rowBuyerName)
// ============================================================

/** 바이어 칸: 의뢰 바이어(+ 담당) / 설계서가 가리키는 의뢰(Drop 등)의 바이어 + 상태 / 가설계서 바이어 / 자체개발 */
export const RowBuyer = ({ row }) => {
  if (row.dev) {
    return (
      <>
        {row.dev.buyerName || '-'}
        {row.dev.assignee && <span className="block text-[10px] font-normal text-slate-400 truncate" title="영업 담당자">담당 {row.dev.assignee}</span>}
      </>
    );
  }
  if (row.linkedDev) {
    return (
      <span title="이 설계서가 가리키는 개발 의뢰는 지금 이 표에 없어요 (Drop 등)">
        {row.linkedDev.buyerName || '-'}
        <span className="ml-1 text-[10px] font-normal text-slate-400">(의뢰 {DEV_REQUEST_STATUS_LABELS[row.linkedDev.status] || row.linkedDev.status})</span>
      </span>
    );
  }
  if (row.sheet?.fromTemp?.buyerName) {
    return (
      <span title="가설계서(레시피)에 적은 바이어 — 개발 의뢰는 없어요">
        {row.sheet.fromTemp.buyerName}
        <span className="ml-1 text-[10px] font-normal text-slate-400">(가설계서)</span>
      </span>
    );
  }
  return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full border bg-slate-100 text-slate-500 border-slate-200">자체개발</span>;
};

/** 이 개발 건의 L/D 요약 배지 — 예: 'L/D 3컬러 · 컨펌 1 · 진행 2' (labdipModel.labdipDevSummary) */
export const LabdipChip = ({ summary }) => (summary?.total
  ? <span className="inline-flex items-center w-fit text-[10px] font-bold px-1.5 py-0.5 rounded border bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 whitespace-nowrap"
      title={`이 개발 건으로 의뢰한 L/D ${summary.ldNos?.join(', ') || ''} — 생산 ▾ LAB-DIP에서 봐요`}>L/D {summary.label}</span>
  : null);

/** 아이템 칩 — 한 의뢰로 아이템(설계서) 여럿을 개발할 때 (2026-12-18 '1 개발넘버로 2아이템')
 *  '아이템 2/2' (+ 하나라도 아이템화됐으면 '아이템화 1/2'). 아이템이 하나인 줄(row.item 없음)은 안 보임
 *  row.item = { no, total } · row.itemsArticled = 아이템화된 아이템 수 (devFlowModel.devItemNo) */
export const ItemChip = ({ row }) => {
  if (!row?.item) return null;
  const { total } = row.item;
  const articled = row.itemsArticled || 0;
  return (
    <span className="flex flex-wrap gap-1 mt-0.5 font-sans">
      <span className={`${DEV_T.chip} bg-teal-50 text-teal-700 border-teal-200`}
        title={`이 개발 의뢰로 아이템 ${total}개를 개발해요 — 아이템마다 설계서 · EZ-TEX 번호 · 샘플 오더 · Article이 따로예요 (만든 차례)`}>
        {devItemLabel(row.item)}
      </span>
      {articled > 0 && (
        <span className={`${DEV_T.chip} bg-emerald-50 text-emerald-700 border-emerald-200`}
          title={`아이템 ${total}개 중 ${articled}개가 아이템화됐어요 — 모든 아이템이 아이템화 또는 Drop되면 의뢰가 '아이템화 완료'로 닫혀요`}>
          아이템화 {articled}/{total}
        </span>
      )}
    </span>
  );
};

/** [+ 아이템] — 같은 개발번호로 설계서(아이템)를 하나 더 (개발/설계 현황 표 · 샘플 진행 표 · 모바일 카드 공용)
 *  size 'sm' = PC 표 · 'md' = 모바일 카드 */
export const AddItemButton = ({ dev, onClick, size = 'sm' }) => (onClick && dev ? (
  <button type="button" onClick={() => onClick(dev)}
    title={`개발 의뢰 ${dev.devOrderNo || ''}로 아이템(설계서)을 하나 더 만들어요 — 아이템마다 EZ-TEX 번호 · 샘플 오더 · Article이 따로예요. 새 설계서 위 [설계서 불러오기]로 다른 아이템 스펙을 복사할 수 있어요`}
    className={size === 'md'
      ? `${DEV_CARD.btn} bg-teal-50 text-teal-700 border border-teal-200`
      : `${DEV_T.btn} bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200`}>
    <Plus className="w-3 h-3" /> 아이템
  </button>
) : null);

/** 바이어 회신 대기 N일 배지 ('대기 중'인 의뢰 — 들어간 날부터) */
export const ReplyWaitChip = ({ dev }) => {
  const w = replyWaitOf(dev);
  if (!w) return null;
  return (
    <span className={`inline-flex items-center gap-0.5 w-fit text-[10px] font-bold px-1.5 py-0.5 rounded border ${REPLY_WAIT_CLS[w.tone]}`}
      title={`'대기 중'으로 넘어가 바이어 회신을 기다린 지 ${w.days}일 (7일부터 노랑 · 14일부터 빨강)`}>
      <MessageSquareMore className="w-2.5 h-2.5" /> 회신 대기 {w.days === 0 ? '오늘' : `${w.days}일`}
    </span>
  );
};
