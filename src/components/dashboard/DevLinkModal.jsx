import React from 'react';
import { Link2 } from 'lucide-react';
import { PickNone, PickTableModal } from '../common/PickTableModal';

// ============================================================
// 의뢰 연결 창 — 자체 설계서를 이미 있는 개발 의뢰에 잇기 (개발/설계 현황 줄 끝 [⋯])
//  · 고르면 그 의뢰가 '개발 확정'으로 이어짐 — 이미 설계서가 있는 의뢰면 아이템으로 하나 더 붙음
//  · 모양: 하나 고르는 창 공용 표 (common/PickTableModal — 2026-12-30, 예전엔 이 창만 카드 목록이었음)
//  props: sheet(이을 설계서) · devs(이을 수 있는 의뢰 — Drop · 아이템화 완료는 뺀 것) · itemsOfDev(d) · statusLabels · statusCls · onPick(dev) · onClose
// ============================================================

const nameOf = d => d.devItem || d.targetSpec?.composition || '';
const textOf = d => [d.devOrderNo, d.buyerName, d.devItem, d.targetSpec?.composition].filter(Boolean).join(' ');

export const DevLinkModal = ({ sheet, devs = [], itemsOfDev, statusLabels, statusCls, onPick, onClose }) => {
  const StatusChip = (d) => <span className={`text-[10px] font-bold px-1.5 py-px rounded border whitespace-nowrap ${statusCls[d.status] || ''}`}>{statusLabels[d.status] || d.status}</span>;
  const columns = [
    {
      label: '개발번호', width: 'w-[88px] sm:w-[96px]', className: 'font-mono font-extrabold !text-violet-700',
      cell: d => (d.devOrderNo ? <div className="truncate" title={d.devOrderNo}>{d.devOrderNo}</div> : <PickNone />),
    },
    {
      label: '개발 아이템',
      cell: d => {
        const items = itemsOfDev(d);
        const itemsChip = items.length > 0 && (
          <span className="shrink-0 text-[10px] font-bold px-1.5 py-px rounded border bg-teal-50 text-teal-700 border-teal-200 whitespace-nowrap"
            title={items.map((x, i) => `아이템 ${i + 1}: ${x.fabricName || '원단명 없음'}`).join('\n')}>아이템 {items.length}개 있음</span>
        );
        return (
          <>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="sm:truncate font-bold text-slate-800" title={nameOf(d)}>{nameOf(d) || '(아이템 이름 없음)'}</span>
              <span className="hidden sm:inline-flex shrink-0">{itemsChip}</span>
            </div>
            <div className="sm:hidden mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">{d.buyerName && <span className="mr-0.5">{d.buyerName}</span>}{StatusChip(d)}{itemsChip}</div>
          </>
        );
      },
    },
    { label: '바이어', width: 'w-[150px]', phone: false, cell: d => (d.buyerName ? <div className="truncate" title={d.buyerName}>{d.buyerName}</div> : <PickNone />) },
    { label: '상태', width: 'w-[92px]', phone: false, cell: StatusChip },
  ];
  return (
    <PickTableModal title="의뢰 연결" icon={Link2} z="z-[120]" onClose={onClose}
      hint={<><b className="text-slate-700">{sheet.fabricName || '이 설계서'}</b>에 이을 개발 의뢰를 골라요. 고르면 그 의뢰가 <b className="text-emerald-700">개발 확정</b>이 되고, 이미 설계서가 있는 의뢰면 <b className="text-teal-700">아이템</b>으로 하나 더 붙어요.</>}
      rows={devs} textOf={textOf} columns={columns} onPick={onPick} pickLabel="연결"
      unit="의뢰" searchHint="개발번호 · 바이어 · 개발 아이템" emptyText="이을 수 있는 의뢰가 없어요. (Drop · 아이템화 완료는 빼고 보여요)" />
  );
};
