import React from 'react';
import { PackageCheck, FileText, Edit2, ExternalLink, Factory, ChevronDown, ChevronRight } from 'lucide-react';
import { rowOdNo, rowTitle, showSheetName } from '../../utils/devFlowModel';
import { RowBuyer, LabdipChip, ItemChip, AddItemButton } from './DevRowParts';
import { DEV_TABLE_CLS, DEV_COL, DEV_T, DEV_CARD } from './devTableStyle';

// ============================================================
// 개발/설계 현황 — '샘플 진행 (생산 현황)' 표 (개발 고도화 2026-11-24)
//  EZ-TEX 를 등록해 생산 현황 샘플 오더로 넘어간 개발 건 — 예전엔 등록하는 순간 이 화면에서 사라져서
//  납기 · 지연이 개발 메뉴에서 안 보였음. 진행 · 아이템화 · Drop 은 그대로 생산 현황에서 (여기는 보기 + 바로 가기)
//  한 줄 = { key, kind: 'prod', dev, sheet, order, linkedDev, state, deadline, done, urgency, sampleDays, labdip }
//   state: utils/devFlowModel.productionStateOf (편직중 · 염색중 · 완료 · 아이템화 대기 …)
//  빠지는 것: 아이템화(→ 보관함 '아이템화 완료') · Drop(→ 보관함 'Drop된 의뢰')
//  2026-11-28: 머리를 누르면 접기 (처음엔 접힘 — 대표님 '접어놨다가 필요하면 펼쳐서', 접혀도 건수 · 지연 N 은 보임)
//              지연 · 임박 줄 [연장] · '연장 N회' (부르는 쪽 DevStatusPage 가 버튼 · 표시를 그려서 넘김)
//  2026-12-03: 줄 순서는 위 표 [정렬] 칸대로 (부르는 쪽이 정렬해서 넘김 — 기본 O/D No. 큰 번호가 위)
//              표 안 글자 한 단계씩 키움 (대표님 '글자 크기도 조금 키워줘')
//              품목명 왼쪽 ARTICLE 칸 — 설계서 Article 칸 값 (대표님 결정: 생산 현황 오더 article# 은 안 씀, 없으면 '-')
//              위 '개발 의뢰 현황' 표와 글자 크기 · 칸 폭 · 칸 순서 · 버튼 모양을 맞춤 (devTableStyle — 대표님 '싱크로나이즈')
//  2026-12-18: 한 의뢰로 아이템 여럿 — O/D No. 아래 '아이템 2/2' 칩 · [+ 아이템] (위 표와 같은 부품 DevRowParts)
// ============================================================

const ROW_BG = {
  overdue: 'bg-rose-50/40 border-l-4 border-l-rose-500',
  urgent: 'border-l-4 border-l-orange-400',
  normal: '',
};


const StateChip = ({ state }) => (state
  ? <span className={`inline-block w-fit text-[11px] font-bold px-1.5 py-0.5 rounded border ${state.cls}`} title="생산 현황 샘플 오더의 지금 상황">{state.label}</span>
  : <span className={`text-[11px] ${DEV_T.empty}`}>-</span>);

export const DevSampleProgress = ({
  rows = [],
  deadlineBadge,          // (날짜) => { t, c } | null — 개발 의뢰 현황 표와 같은 D-day 배지
  onOpenProductionOrder,  // (order#) => 생산 현황으로 가서 그 오더 보기
  onOpenSheet,            // (설계서) => 설계서 창
  onEditDev,              // (의뢰) => 의뢰 수정 창
  folded = false,         // 접힘 (머리만)
  onToggleFold,           // () => 접기 / 펼치기
  overdueCount = 0,       // 머리의 빨간 '지연 N'
  extendButton,           // (줄) => [연장] 버튼 (지연 · 임박 줄만, 아니면 null)
  extensionChip,          // (줄) => '연장 N회' (없으면 null)
  onAddItem,              // (의뢰) => [+ 아이템] — 같은 개발번호로 설계서(아이템) 하나 더 (2026-12-18)
  canAddItem = () => false, // (줄) => [+ 아이템]을 보일지 (Drop · 아이템화 완료 의뢰는 안 보임)
}) => {
  if (!rows.length) return null;
  const openOrder = (row) => row.order?.orderNumber && onOpenProductionOrder?.(row.order.orderNumber);
  //  줄 글자는 개발/설계 현황 표와 같은 함수 (devFlowModel — 리팩토링 2026-11-24)
  const odNo = rowOdNo;
  const title = rowTitle;
  const sheetName = (row) => (showSheetName(row) ? row.sheet?.fabricName : '');
  const articleOf = (row) => String(row.sheet?.articleNo || '').trim();

  return (
    <div id="dev-sample-progress" style={{ scrollMarginTop: 80 }} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <button type="button" onClick={() => onToggleFold?.()} title={folded ? '눌러서 펼치기' : '눌러서 접기'}
        className={`w-full text-left bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 ${folded ? '' : 'border-b border-slate-200'}`}>
        <span className="text-sm font-extrabold text-slate-800 flex items-center gap-2 flex-wrap">
          {folded ? <ChevronRight className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          <Factory className="w-4 h-4 text-amber-600" />
          샘플 진행 (생산 현황)
          <span className="text-[11px] font-normal text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">{rows.length}건</span>
          {overdueCount > 0 && <span className="text-[10px] font-extrabold px-1 rounded bg-red-500 text-white">지연 {overdueCount}</span>}
          {folded && <span className="text-[10px] font-bold text-slate-500">접혀 있어요 — 눌러서 펼치기</span>}
        </span>
        {!folded && <span className="block text-[11px] text-slate-500 mt-0.5 font-normal">EZ-TEX를 등록해 생산 현황에서 진행 중인 샘플이에요. 진행 · 아이템화 · Drop은 생산 현황에서 해요 — 아이템화되면 여기서 빠져요. 순서는 위 표의 [정렬] 칸을 따라요.</span>}
      </button>

      {!folded && <>
      {/* PC 표 — 위 '개발 의뢰 현황' 표와 칸 순서 · 폭이 같음 (devTableStyle) */}
      <div className="hidden md:block overflow-x-auto">
        <table className={DEV_TABLE_CLS}>
          <thead>
            <tr className={DEV_T.headRow}>
              <th className={`${DEV_T.th} ${DEV_COL.odNo}`}>O/D No. · EZ-TEX</th>
              <th className={`${DEV_T.th} ${DEV_COL.buyer}`}>바이어</th>
              <th className={`${DEV_T.th} ${DEV_COL.article}`} title="설계서의 Article 칸">ARTICLE</th>
              <th className={DEV_T.th}>품목명 · 설계서</th>
              <th className={`${DEV_T.th} ${DEV_COL.stage}`}>생산 상황</th>
              <th className={`${DEV_T.th} ${DEV_COL.due}`}>납기</th>
              <th className={`${DEV_T.thLast} ${DEV_COL.actions}`}>바로 가기</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const db = !row.done && row.deadline && deadlineBadge ? deadlineBadge(row.deadline) : null;
              return (
                <tr key={row.key} className={`${DEV_T.row} ${ROW_BG[row.urgency] || ''}`}>
                  <td className={DEV_T.td}>
                    <div className={DEV_T.odNo}>{odNo(row) || <span className="text-slate-500">자체</span>}</div>
                    {row.order?.orderNumber && <div className={DEV_T.odSub}>{row.order.orderNumber}</div>}
                    <ItemChip row={row} />
                  </td>
                  <td className={`${DEV_T.td} ${DEV_T.buyer} truncate`}><RowBuyer row={row} /></td>
                  <td className={`${DEV_T.td} ${DEV_T.article} truncate`} title="설계서의 Article 칸">
                    {articleOf(row) || <span className={DEV_T.empty}>-</span>}
                  </td>
                  <td className={`${DEV_T.td} ${DEV_T.title}`}>
                    <div className={DEV_T.titleText} title={title(row)}>{title(row)}</div>
                    {sheetName(row) && (
                      <div className={DEV_T.sheetName}>
                        <FileText className="w-3 h-3 shrink-0" /><span className="truncate">{sheetName(row)}</span>
                      </div>
                    )}
                    <LabdipChip summary={row.labdip} />
                  </td>
                  <td className={DEV_T.td}>
                    <div className="flex flex-col gap-0.5">
                      <StateChip state={row.state} />
                      {row.sampleDays != null && <span className={DEV_T.note}>샘플 진행 {row.sampleDays === 0 ? '오늘부터' : `${row.sampleDays}일째`}</span>}
                    </div>
                  </td>
                  <td className={`${DEV_T.td} ${DEV_T.due}`}>
                    {row.deadline ? (
                      <div className="flex flex-col gap-0.5">
                        <span className={DEV_T.dueDate}>{row.deadline}</span>
                        {db && <span className={`${DEV_T.badge} ${db.c}`}>{db.t}</span>}
                        {extendButton?.(row)}
                        {extensionChip?.(row)}
                      </div>
                    ) : <span className={DEV_T.empty} title="생산 현황 오더 · 설계서 · 의뢰 어디에도 납기가 없어요">납기 없음</span>}
                  </td>
                  <td className={DEV_T.tdLast}>
                    <div className="flex gap-1 justify-end flex-wrap items-center">
                      {row.order?.orderNumber && onOpenProductionOrder && (
                        <button onClick={() => openOrder(row)}
                          className={`${DEV_T.btn} bg-amber-500 hover:bg-amber-600 text-white shadow-sm`}
                          title={`생산 현황에서 샘플 오더 ${row.order.orderNumber} 보기 (진행 · 아이템화 · Drop)`}>
                          <ExternalLink className="w-3 h-3" /> 생산 현황 열기
                        </button>
                      )}
                      {onOpenSheet && (
                        <button onClick={() => onOpenSheet(row.sheet)}
                          className={`${DEV_T.btn} bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200`}
                          title="설계서 열기 (보기 · 수정)">
                          <FileText className="w-3 h-3" /> 설계서 열기
                        </button>
                      )}
                      {canAddItem(row) && <AddItemButton dev={row.dev} onClick={onAddItem} />}
                      {row.dev && onEditDev && (
                        <button onClick={() => onEditDev(row.dev)}
                          className={`${DEV_T.btn} bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200`}
                          title="의뢰 수정 — 샘플 납기 · 바이어를 바꾸면 설계서 · 샘플 오더도 바꿀지 물어봐요">
                          <Edit2 className="w-3 h-3" /> 의뢰 수정
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 모바일 카드 — 위 표 카드와 같은 크기 (devTableStyle) */}
      <div className={DEV_CARD.list}>
        {rows.map(row => {
          const db = !row.done && row.deadline && deadlineBadge ? deadlineBadge(row.deadline) : null;
          return (
            <div key={row.key} className={`${DEV_CARD.box} ${ROW_BG[row.urgency] || ''}`}>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className={`${DEV_CARD.kindChip} bg-amber-50 text-amber-800 border-amber-200 inline-flex items-center gap-1`}>
                  <PackageCheck className="w-3 h-3" /> 샘플 진행
                </span>
                <span className={`${DEV_CARD.corner} font-mono`}>{row.order?.orderNumber || ''}</span>
              </div>
              <p className={DEV_CARD.odNo}>
                {odNo(row) || '자체'}
                {articleOf(row) && <span className={DEV_CARD.article} title="설계서의 Article 칸"><span className={DEV_CARD.articleLabel}>ARTICLE</span>{articleOf(row)}</span>}
              </p>
              <ItemChip row={row} />
              <p className={DEV_CARD.title}>{title(row)}</p>
              {sheetName(row) && <p className={DEV_CARD.sheetName}><FileText className="w-3 h-3 shrink-0" /> {sheetName(row)}</p>}
              <p className={DEV_CARD.buyer}><RowBuyer row={row} /></p>
              {row.labdip && <div className="mb-2 flex flex-wrap gap-1.5"><LabdipChip summary={row.labdip} /></div>}
              <div className="mb-2 flex items-center gap-2 flex-wrap">
                <StateChip state={row.state} />
                {row.deadline && <span className={DEV_CARD.dueDate}>{row.deadline}</span>}
                {db && <span className={`${DEV_CARD.badge} ${db.c}`}>{db.t}</span>}
                {extendButton?.(row)}
                {extensionChip?.(row)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {row.order?.orderNumber && onOpenProductionOrder && (
                  <button onClick={() => openOrder(row)} className={`${DEV_CARD.btn} flex-1 bg-amber-500 text-white`}>
                    <ExternalLink className="w-3 h-3" /> 생산 현황 열기
                  </button>
                )}
                {onOpenSheet && (
                  <button onClick={() => onOpenSheet(row.sheet)} className={`${DEV_CARD.btn} flex-1 bg-indigo-50 text-indigo-700 border border-indigo-200`}>
                    <FileText className="w-3 h-3" /> 설계서 열기
                  </button>
                )}
                {canAddItem(row) && <AddItemButton dev={row.dev} onClick={onAddItem} size="md" />}
                {row.dev && onEditDev && (
                  <button onClick={() => onEditDev(row.dev)} className={`${DEV_CARD.btn} bg-blue-50 text-blue-600 border border-blue-200`}>
                    <Edit2 className="w-3 h-3" /> 의뢰 수정
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </>}
    </div>
  );
};
