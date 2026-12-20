import React from 'react';
import { CalendarClock, Plus, ArrowUpRight } from 'lucide-react';
import { FoldHead } from '../common/FoldHead';
import { useFoldPref } from '../../hooks/useFoldPref';
import { StatusSelect } from '../order/common/StatusSelect';
import { DEV_T } from '../dashboard/devTableStyle';
import { shortDate } from '../../utils/orderCalculations';
import { dayBadgeOf, groupByVendor } from '../../utils/dashboardModel';
import { DASH_COLS } from './dashTableStyle';

// ============================================================
// 홈 대시보드 표 부품 — 공정 칸마다 묶인 엑셀형 표 (대표님 요청 2026-12-20 '한 줄에 칸 나눠서 엑셀처럼')
//  · PC: 한 표 · 같은 칸 순서 (상태 · order# · article · 바이어 · 업체 · 내용 · 수량 · 예정일 · 늦음 · 납기 · 연장)
//    칸(공정) 머리 줄은 접고 펼침 (FoldHead + useFoldPref — 이 컴퓨터가 기억)
//  · 휴대폰: 같은 줄을 두 줄 카드로
//  · 줄을 누르면 onOpen(row, event) — 홈에서 그 자리에 입력 창 (DashboardPage) · order# 를 누르면 onOpenOrder(row) — 생산 현황으로
//  · 표 칸 글자 · 머리 줄 모양은 개발/설계 현황 표(devTableStyle DEV_T)와 같게
// ============================================================


const TONE_CLS = {
  late: 'bg-red-50 text-red-700 border-red-200',
  stall: 'bg-amber-50 text-amber-800 border-amber-200',
  soon: 'bg-orange-50 text-orange-700 border-orange-200',
  ok: 'bg-white text-slate-600 border-slate-200',
};
export const DayBadge = ({ row, today }) => {
  const b = dayBadgeOf(row, today);
  if (!b.text) return <span className="text-slate-300">-</span>;
  return <span className={`inline-block max-w-full truncate px-1.5 py-0.5 rounded border text-xs font-extrabold ${TONE_CLS[b.tone] || TONE_CLS.ok}`} title={b.text}>{b.text}</span>;
};

const DueCell = ({ row }) => {
  if (!row.due) return <span className="text-slate-300">-</span>;
  const d = row.dueDays;
  const tone = d === null ? 'text-slate-500' : d < 0 ? 'text-red-600' : d <= 7 ? 'text-orange-600' : 'text-slate-500';
  return (
    <div className="leading-tight">
      <div className="font-mono text-xs font-bold text-slate-700">{shortDate(row.due)}</div>
      {d !== null && <div className={`text-[11px] font-bold ${tone}`}>{d < 0 ? `${-d}일 지남` : d === 0 ? '오늘' : `D-${d}`}</div>}
    </div>
  );
};

const KindTag = ({ row }) => {
  if (row.source === 'order') {
    return row.orderType === 'sample'
      ? <span className="text-[10px] font-extrabold px-1 py-px rounded border text-violet-700 bg-violet-50 border-violet-200">샘플</span>
      : null;
  }
  if (row.source === 'stock') return <span className="text-[10px] font-extrabold px-1 py-px rounded border text-emerald-700 bg-emerald-50 border-emerald-200">비축사</span>;
  return <span className="text-[10px] font-extrabold px-1 py-px rounded border text-rose-700 bg-rose-50 border-rose-200">L/D</span>;
};

const StatusCell = ({ row, onChangeStatus }) => (
  <div className="min-w-0">
    <StatusControl row={row} onChangeStatus={onChangeStatus} />
    {row.statusNote && <div className="mt-0.5 text-[11px] font-bold text-emerald-700 truncate">{row.statusNote}</div>}
  </div>
);
const StatusControl = ({ row, onChangeStatus }) => (row.edit ? (
  <StatusSelect
    value={row.edit.value}
    options={row.edit.options}
    onChange={(v) => onChangeStatus(row, v)}
    size="md"
    placeholder={row.status.label}
    ariaLabel={`${row.orderNumber || row.kindLabel} ${row.what} 상태`}
    title={`${row.status.label} — 바꾸면 바로 저장돼요 (오늘 날짜로 기록)`}
    tabIndex={-1}
  />
) : (
  <span className={`inline-flex items-center max-w-full truncate pl-2.5 pr-2.5 py-1 rounded-md border text-xs font-bold ${row.status.cls}`} title={row.status.label}>
    {row.status.label}
  </span>
));

// order# — 오더 줄은 눌러서 생산 현황(그 오더)로 (줄의 다른 곳은 입력 창)
const OrderNo = ({ row, onOpenOrder, className = '' }) => {
  if (!row.orderNumber) return null;
  if (row.source !== 'order' || !onOpenOrder) {
    return <span className={`font-mono font-extrabold text-slate-800 truncate ${className}`} title={(row.linkedOrders || []).join(', ') || row.orderNumber}>{row.orderNumber}</span>;
  }
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onOpenOrder(row); }}
      className={`group/no inline-flex items-center gap-0.5 max-w-full font-mono font-extrabold text-slate-800 hover:text-teal-700 hover:underline ${className}`}
      title="생산 현황에서 이 오더 보기"
    >
      <span className="truncate">{row.orderNumber}</span>
      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400 opacity-0 group-hover/no:opacity-100" />
    </button>
  );
};

const ExtendCell = ({ row, onExtend }) => {
  if (!row.extend) return row.extCount ? <span className="text-[11px] font-bold text-slate-500">연장 {row.extCount}회</span> : null;
  const late = row.late > 0;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onExtend(row); }}
        className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-bold ${late
          ? 'border-red-300 text-red-700 bg-white hover:bg-red-50'
          : 'border-slate-200 text-slate-500 bg-white hover:bg-slate-50 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
        title={late ? '늦었어요 — 사유를 적고 날짜를 미뤄요' : '미리 연장 — 사유를 적고 날짜를 미뤄요'}
      >
        <CalendarClock className="w-3.5 h-3.5" /> 연장
      </button>
      {row.extCount > 0 && <span className="text-[11px] font-bold text-slate-500">연장 {row.extCount}회</span>}
    </div>
  );
};

/** PC 표 한 줄 */
export const DashRow = ({ row, today, onOpen, onOpenOrder, onChangeStatus, onExtend }) => {
  const bg = row.late > 0 ? 'bg-red-50/50' : row.issue ? 'bg-rose-50/40' : 'bg-white';
  return (
    <tr
      className={`group border-b border-slate-100 hover:bg-slate-50 cursor-pointer ${bg}`}
      onClick={(e) => onOpen(row, e)}
      title={row.source === 'order' ? '눌러서 바로 고치기 (order#를 누르면 생산 현황으로)' : row.source === 'labdip' ? '눌러서 LAB-DIP에서 보기' : '눌러서 비축사 고치기'}
    >
      <td className={`${DEV_T.td} align-middle`}><StatusCell row={row} onChangeStatus={onChangeStatus} /></td>
      <td className={DEV_T.td}>
        {row.orderNumber
          ? <div className="text-[13px] min-w-0"><OrderNo row={row} onOpenOrder={onOpenOrder} /></div>
          : row.source === 'stock' && <div className="text-[11px] text-slate-500">오더 연결 전</div>}
        <div className="flex items-center gap-1 mt-0.5"><KindTag row={row} /></div>
      </td>
      <td className={`${DEV_T.td} font-mono text-xs font-bold text-emerald-700 truncate`} title={row.article}>{row.article || <span className="text-slate-300">-</span>}</td>
      <td className={`${DEV_T.td} text-xs font-bold text-slate-700 truncate`} title={row.buyer}>{row.buyer || <span className="text-slate-300">-</span>}</td>
      <td className={`${DEV_T.td} text-xs font-bold text-slate-700 truncate`} title={row.vendor}>{row.vendor || <span className="text-slate-300">-</span>}</td>
      <td className={`${DEV_T.td} text-[13px] text-slate-800`}>
        <div className="truncate" title={row.what}>{row.what}</div>
        {row.warn && row.stall === 0 && <div className="text-[11px] font-bold text-amber-700 truncate">⚠ {row.warn}</div>}
      </td>
      <td className={`${DEV_T.td} font-mono text-xs font-bold text-slate-700 text-right truncate`} title={row.qty}>{row.qty || <span className="text-slate-300">-</span>}</td>
      <td className={DEV_T.td}>
        {row.date ? (
          <div className="leading-tight">
            <div className={`font-mono text-[13px] font-bold ${row.late > 0 ? 'text-red-700' : 'text-slate-800'}`}>{shortDate(row.date)}</div>
            <div className="text-[11px] text-slate-500 truncate">{row.dateLabel}</div>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">{row.dateLabel || <span className="text-slate-300">-</span>}</span>
        )}
      </td>
      <td className={DEV_T.td}><DayBadge row={row} today={today} /></td>
      <td className={DEV_T.td}><DueCell row={row} /></td>
      <td className={DEV_T.tdLast}><ExtendCell row={row} onExtend={onExtend} /></td>
    </tr>
  );
};

/** 공정 칸 하나 (PC 표의 tbody) — 머리 줄 + (업체 묶음) + 줄 */
export const DashLaneSection = ({ lane, rows, today, byVendor, showEmpty, onOpen, onOpenOrder, onChangeStatus, onExtend, onAdd }) => {
  const { open, toggle } = useFoldPref(`grubig.dashboard.lane.${lane.key}.open`, true);
  if (!rows.length && !showEmpty) return null;
  const late = rows.filter(r => r.late > 0).length;
  const issue = rows.filter(r => r.issue).length;
  const title = (
    <span className="flex items-center gap-2">
      <span className={`w-2.5 h-2.5 rounded-full ${lane.dot}`} />
      <span className="text-[15px] font-extrabold text-slate-800">{lane.label}</span>
      <span className="text-[13px] font-bold text-slate-500">{rows.length}건</span>
      {late > 0 && <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-red-600 text-white">늦음 {late}</span>}
      {issue > 0 && <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">불량·리젝 {issue}</span>}
    </span>
  );
  const groups = byVendor ? groupByVendor(rows) : [{ vendor: '', rows }];
  return (
    <tbody>
      <tr className="border-b border-slate-200">
        <td colSpan={DASH_COLS.length} className={`px-2 py-2 bg-slate-50 border-l-4 ${lane.bar}`}>
          <div className="flex items-center gap-2">
            <FoldHead open={open} onToggle={toggle} title={title} titleCls="" right={<span className="text-[11px] text-slate-500">{lane.hint}</span>} className="flex-1 min-w-0" />
            {onAdd && (
              <button type="button" onClick={onAdd} className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-300 bg-white text-emerald-700 text-xs font-bold hover:bg-emerald-50">
                <Plus className="w-3.5 h-3.5" /> 비축사
              </button>
            )}
          </div>
        </td>
      </tr>
      {open && rows.length === 0 && (
        <tr><td colSpan={DASH_COLS.length} className="px-3 py-3 text-center text-xs text-slate-400 bg-white">지금 이 칸에서 진행 중인 일이 없어요</td></tr>
      )}
      {open && groups.map(g => (
        <React.Fragment key={g.vendor || '_all'}>
          {byVendor && (
            <tr className="bg-white border-b border-slate-100">
              <td colSpan={DASH_COLS.length} className="px-3 py-1 text-xs font-bold text-slate-600">
                {g.vendor} <span className="text-slate-400">· {g.rows.length}건</span>
                {g.late > 0 && <span className="ml-1 text-red-600">· 늦음 {g.late}</span>}
              </td>
            </tr>
          )}
          {g.rows.map(r => <DashRow key={r.id} row={r} today={today} onOpen={onOpen} onOpenOrder={onOpenOrder} onChangeStatus={onChangeStatus} onExtend={onExtend} />)}
        </React.Fragment>
      ))}
    </tbody>
  );
};

/** 휴대폰 — 공정 칸 하나 (카드 줄) */
export const DashLaneCards = ({ lane, rows, today, showEmpty, onOpen, onOpenOrder, onChangeStatus, onExtend }) => {
  const { open, toggle } = useFoldPref(`grubig.dashboard.lane.${lane.key}.open`, true);
  if (!rows.length && !showEmpty) return null;
  const late = rows.filter(r => r.late > 0).length;
  return (
    <section className={`bg-white rounded-xl border border-slate-200 border-l-4 ${lane.bar} overflow-hidden`}>
      <div className="px-3 py-2">
        <FoldHead
          open={open}
          onToggle={toggle}
          titleCls=""
          title={(
            <span className="flex items-center gap-2">
              <span className="text-[15px] font-extrabold text-slate-800">{lane.label}</span>
              <span className="text-[13px] font-bold text-slate-500">{rows.length}건</span>
              {late > 0 && <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-red-600 text-white">늦음 {late}</span>}
            </span>
          )}
        />
      </div>
      {open && (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {rows.length === 0 && <p className="px-3 py-3 text-xs text-slate-400 text-center">진행 중인 일이 없어요</p>}
          {rows.map(r => (
            <div key={r.id} className={`px-3 py-2 ${r.late > 0 ? 'bg-red-50/50' : ''}`} onClick={() => onOpen(r, null)}>
              <div className="flex items-center gap-2">
                <StatusCell row={r} onChangeStatus={onChangeStatus} />
                {r.orderNumber && <span className="text-sm min-w-0"><OrderNo row={r} onOpenOrder={onOpenOrder} /></span>}
                <KindTag row={r} />
                <span className="ml-auto shrink-0"><DayBadge row={r} today={today} /></span>
              </div>
              <div className="mt-1 text-[13px] text-slate-800 truncate">{r.what}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                {r.article && <span className="font-mono font-bold text-emerald-700">{r.article}</span>}
                {r.vendor && <span className="font-bold text-slate-600 truncate">{r.vendor}</span>}
                {r.qty && <span className="font-mono">{r.qty}</span>}
                {r.date && <span className="font-mono">{r.dateLabel} {shortDate(r.date)}</span>}
                {r.extend && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); onExtend(r); }} className={`ml-auto shrink-0 px-2 py-0.5 rounded border text-xs font-bold ${r.late > 0 ? 'border-red-300 text-red-700' : 'border-slate-200 text-slate-500'}`}>연장</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
