import React from 'react';
import { CalendarClock, Plus, Pencil, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import { FoldHead } from '../common/FoldHead';
import { useFoldPref } from '../../hooks/useFoldPref';
import { StatusSelect } from '../order/common/StatusSelect';
import { shortDate } from '../../utils/orderCalculations';
import { dayBadgeOf, groupByVendor, DUE_SOON_DAYS } from '../../utils/dashboardModel';
import { dashColsOf, isWideArticleLane, DASH_TABLE_CLS, DASH_T, DASH_PANEL_MAX_H, DASH_BOX_CLS } from './dashTableStyle';

// ============================================================
// 홈 대시보드 표 부품 — 공정 묶음마다 작은 표 (대표님 요청 2026-12-20 'EZ-TEX처럼 두 칸 · 글자가 작아도 한 번에 잘 보이게')
//  · PC: 공정 묶음 하나 = 작은 표 하나 (DashLanePanel) — 두 칸으로 놓음 (DashboardPage)
//    줄 하나 = 한 줄: 상태 · order# · article · 내용 · 수량 · 업체 · 예정일 · 늦음 · 납기 · 연장 (원단명 · 바이어는 article 에 마우스)
//    article 칸: Article 이 없으면 원단명 (ArticleText) · 편직 표만 article 칸이 넓음 (dashTableStyle.dashColsOf)
//    묶음 머리 줄은 접고 펼침 (FoldHead + useFoldPref — 이 컴퓨터가 기억) · 줄이 많으면 묶음 안에서 내려 봄 · [이 칸만 크게]
//  · 휴대폰: 같은 줄을 두 줄 카드로 (DashLaneCards)
//  · 줄을 누르면 onOpen(row, event) — 홈에서 그 자리에 입력 창 (DashboardPage) · order# 를 누르면 onOpenOrder(row) — 생산 현황으로
//  · 글자: 내용 · order# 12px / 나머지 11px / 배지 10px · 회색은 slate-400 이상 · 번호 · 날짜 font-mono (terminology §5)
// ============================================================

const TONE_CLS = {
  late: 'bg-red-50 text-red-700 border-red-200',
  stall: 'bg-amber-50 text-amber-800 border-amber-200',
  soon: 'bg-orange-50 text-orange-700 border-orange-200',
  ok: 'bg-white text-slate-600 border-slate-200',
};
// 늦음 · 남음 배지 — badge(dayBadgeOf 결과)를 주면 다시 계산 안 함
export const DayBadge = ({ row, today, badge = null, className = '' }) => {
  const b = badge || dayBadgeOf(row, today);
  if (!b.text) return null;
  return <span className={`inline-block max-w-full truncate px-1 py-px rounded border text-[10px] font-extrabold leading-tight ${TONE_CLS[b.tone] || TONE_CLS.ok} ${className}`} title={b.text}>{b.text}</span>;
};

// 예정일 + 늦음 · 남음 (한 칸 — 날짜가 없으면 '편직 끝 10/3' · '투입일 미정' 같은 설명)
const DateCell = ({ row, today }) => {
  const badge = dayBadgeOf(row, today);
  return (
    <div className="flex items-center gap-1 min-w-0" title={[row.dateLabel, row.date].filter(Boolean).join(' ')}>
      {row.date
        ? <span className={`shrink-0 font-mono text-[11px] font-bold ${row.late > 0 ? 'text-red-700' : 'text-slate-700'}`}>{shortDate(row.date)}</span>
        : row.dateLabel && <span className="shrink truncate text-[10px] text-slate-500">{row.dateLabel}</span>}
      <DayBadge row={row} badge={badge} className="min-w-0" />
      {!row.date && !row.dateLabel && !badge.text && <span className="text-[11px] text-slate-400">-</span>}
    </div>
  );
};

// 오더 납기 (지남 빨강 · D-7 안 주황 — '납기 D-7' 카드와 같은 DUE_SOON_DAYS)
const DueCell = ({ row }) => {
  if (!row.due) return <span className="text-[11px] text-slate-400">-</span>;
  const d = row.dueDays;
  const tone = d === null ? 'text-slate-600' : d < 0 ? 'text-red-600' : d <= DUE_SOON_DAYS ? 'text-orange-600' : 'text-slate-600';
  const tip = d === null ? '오더 납기' : d < 0 ? `오더 납기 ${-d}일 지남` : d === 0 ? '오더 납기 오늘' : `오더 납기 D-${d}`;
  return <span className={`font-mono text-[11px] font-bold ${tone}`} title={tip}>{shortDate(row.due)}</span>;
};

// order# 가 이보다 길면 '샘플' 작은 표를 빼고 번호를 보라색으로 (번호가 먼저 다 보이게 — 대표님 2026-12-20 'F-2… 씹힘')
const LONG_ORDER_NO = 9;
const isSampleRow = (row) => row.source === 'order' && row.orderType === 'sample';
const showSampleTag = (row) => isSampleRow(row) && String(row.orderNumber || '').length <= LONG_ORDER_NO;

// 줄 구분 작은 표 — 샘플 오더 · 비축사 (L/D 줄은 L/D 칸에만 있어서 표 없음)
const KindTag = ({ row }) => {
  if (row.source === 'order') {
    return showSampleTag(row)
      ? <span className="shrink-0 text-[10px] font-extrabold px-0.5 rounded border text-violet-700 bg-violet-50 border-violet-200" title="샘플 오더">샘플</span>
      : null;
  }
  if (row.source === 'stock') {
    return (
      <span className="shrink-0 text-[10px] font-extrabold px-1 rounded border text-emerald-700 bg-emerald-50 border-emerald-200" title={row.orderNumber ? '비축사 — 오더에 연결됨' : '비축사 — 아직 오더에 연결 전'}>
        비축사
      </span>
    );
  }
  return null;
};

// article 칸 — Article 이 없으면 원단명 (아이템화 전 샘플 오더는 Article 이 없어서 원단명으로 알아봄 — 대표님 요청 2026-12-21)
//  Article 번호는 초록 font-mono · 원단명은 회색 보통 글씨 (번호와 구분) · 둘 다 없으면 '-'
//  마우스를 올리면 Article · 원단명 · 바이어 (PC 표 모든 공정 · 휴대폰 카드 같은 규칙)
const articleTipOf = (row) => [row.article, row.fabricName, row.buyer].filter(Boolean).join(' · ');
//  withName: 칸이 넓은 표(편직)는 Article 번호 옆에 원단명도 같이 (대표님 '같이 보이기' 2026-12-21)
//   번호는 늘 다 보이고 원단명은 남는 폭만큼 (넘치면 …) · 칸이 좁아지면 원단명은 숨김 (index.css .dash-knit-name)
const ARTICLE_NO_CLS = 'font-mono font-bold text-emerald-700';
const ArticleText = ({ row, dash = true, withName = false }) => {
  if (!row.article) {
    if (row.fabricName) return <span className="font-bold text-slate-600">{row.fabricName}</span>;
    return dash ? <span className="text-slate-400">-</span> : null;
  }
  if (!withName || !row.fabricName) return <span className={ARTICLE_NO_CLS}>{row.article}</span>;
  return (
    <span className="flex items-baseline gap-1.5 min-w-0">
      {/* 번호는 줄어들지 않음 — 칸보다 길 때만 … (max-w-full) */}
      <span className={`shrink-0 max-w-full truncate ${ARTICLE_NO_CLS}`}>{row.article}</span>
      <span className="dash-knit-name min-w-0 truncate text-slate-500">{row.fabricName}</span>
    </span>
  );
};

// 상태 — 고칠 수 있으면 드롭다운 (바로 저장), 아니면 글자 칩
const StatusControl = ({ row, onChangeStatus, compact = false }) => (row.edit ? (
  <StatusSelect
    value={row.edit.value}
    options={row.edit.options}
    onChange={(v) => onChangeStatus(row, v)}
    size={compact ? 'sm' : 'md'}
    className={compact ? '[&_select]:text-[11px] [&_select]:py-0.5' : ''}
    placeholder={row.status.label}
    ariaLabel={`${row.orderNumber || row.kindLabel} ${row.what} 상태`}
    title={`${row.status.label} — 바꾸면 바로 저장돼요 (오늘 날짜로 기록)`}
    tabIndex={-1}
  />
) : (
  <span className={`inline-flex items-center max-w-full truncate rounded-full border font-bold ${compact ? 'px-1.5 py-0.5 text-[11px] leading-tight' : 'px-2.5 py-1 text-xs'} ${row.status.cls}`} title={row.status.label}>
    {row.status.label}
  </span>
));

// order# — 오더 줄은 눌러서 생산 현황(그 오더)로 (줄의 다른 곳은 입력 창 — 마우스를 올리면 밑줄)
//  번호가 칸에서 먼저 — 숨은 아이콘 자리 없음 · 긴 샘플 번호는 '샘플' 표 대신 보라색 글자
const OrderNo = ({ row, onOpenOrder, className = '' }) => {
  if (!row.orderNumber) return null;
  const tone = isSampleRow(row) && !showSampleTag(row) ? 'text-violet-700' : 'text-slate-800';
  const sampleTip = isSampleRow(row) ? '샘플 오더 · ' : '';
  if (row.source !== 'order' || !onOpenOrder) {
    return <span className={`min-w-0 truncate font-mono font-extrabold ${tone} ${className}`} title={(row.linkedOrders || []).join(', ') || `${sampleTip}${row.orderNumber}`}>{row.orderNumber}</span>;
  }
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onOpenOrder(row); }}
      className={`min-w-0 max-w-full truncate text-left font-mono font-extrabold ${tone} hover:text-teal-700 hover:underline ${className}`}
      title={`${row.orderNumber} — ${sampleTip}눌러서 생산 현황에서 이 오더 보기`}
    >
      {row.orderNumber}
    </button>
  );
};

// 연장 — 늦은 줄은 빨간 버튼, 아니면 마우스를 올렸을 때만 · 연장한 횟수는 작은 숫자
const ExtendCell = ({ row, onExtend }) => {
  if (!row.extend) return row.extCount ? <span className="text-[10px] font-bold text-slate-500" title={`연장 ${row.extCount}회`}>{row.extCount}회</span> : null;
  const late = row.late > 0;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onExtend(row); }}
      className={`relative inline-flex items-center justify-center w-7 h-6 rounded-md border ${late
        ? 'border-red-300 text-red-700 bg-white hover:bg-red-50'
        : 'border-slate-200 text-slate-500 bg-white hover:bg-slate-50 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
      title={`${late ? '늦었어요 — 사유를 적고 날짜를 미뤄요' : '미리 연장 — 사유를 적고 날짜를 미뤄요'}${row.extCount ? ` (연장 ${row.extCount}회)` : ''}`}
      aria-label="연장"
    >
      <CalendarClock className="w-3.5 h-3.5" />
      {row.extCount > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-slate-600 text-white text-[10px] font-bold leading-[14px]">{row.extCount}</span>}
    </button>
  );
};

/** PC 표 한 줄 (한 줄 — 내용 칸만 늘어남) · wideArticle: article 칸이 넓은 표(편직) — 번호 옆에 원단명도 */
export const DashRow = ({ row, today, wideArticle = false, onOpen, onOpenOrder, onChangeStatus, onExtend }) => {
  const bg = row.late > 0 ? 'bg-red-50/60' : row.issue ? 'bg-rose-50/50' : 'bg-white';
  const editable = row.source !== 'labdip';
  return (
    <tr
      className={`${DASH_T.row} ${bg}`}
      onClick={(e) => onOpen(row, e)}
      title={row.source === 'order' ? '눌러서 바로 고치기 (order#를 누르면 생산 현황으로)' : row.source === 'labdip' ? '눌러서 LAB-DIP에서 보기' : '눌러서 비축사 고치기'}
    >
      <td className={DASH_T.td}><StatusControl row={row} onChangeStatus={onChangeStatus} compact /></td>
      <td className={DASH_T.td}>
        <div className="flex items-center gap-1 min-w-0">
          {row.orderNumber && <OrderNo row={row} onOpenOrder={onOpenOrder} className="text-xs" />}
          <KindTag row={row} />
          {!row.orderNumber && row.source === 'stock' && <span className="truncate text-[10px] text-slate-500">연결 전</span>}
        </div>
      </td>
      <td className={`${DASH_T.td} truncate text-[11px]`} title={articleTipOf(row) || undefined}>
        <ArticleText row={row} withName={wideArticle} />
      </td>
      <td className={DASH_T.td} title={[row.what, row.statusNote, row.qty].filter(Boolean).join(' · ')}>
        {/* 내용은 남는 폭을 다 쓰고 (최소 3글자쯤) · 부분 입고 · 수량은 오른쪽 끝 — 넘치면 수량부터 줄임 */}
        <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
          <span className="flex-1 min-w-[3rem] truncate text-xs text-slate-800">{row.what}</span>
          {row.statusNote && <span className="shrink-0 max-w-[5.5rem] truncate px-1 rounded border border-emerald-200 bg-emerald-50 text-[10px] font-bold text-emerald-700">{row.statusNote}</span>}
          {row.warn && row.late > 0 && <span className="shrink-0" title={row.warn}><AlertTriangle className="w-3 h-3 text-amber-600" aria-label={row.warn} /></span>}
          {row.qty && <span className="shrink max-w-[45%] truncate font-mono text-[11px] text-slate-500">{row.qty}</span>}
          {editable && <Pencil className="w-3 h-3 shrink-0 text-teal-600 hidden group-hover:block" aria-hidden="true" />}
        </div>
      </td>
      <td className={`${DASH_T.td} truncate text-[11px] font-bold text-slate-700`} title={row.vendor}>{row.vendor || <span className="font-normal text-slate-400">-</span>}</td>
      <td className={DASH_T.td}><DateCell row={row} today={today} /></td>
      <td className={DASH_T.td}><DueCell row={row} /></td>
      <td className={`${DASH_T.td} text-center`}><ExtendCell row={row} onExtend={onExtend} /></td>
    </tr>
  );
};

/**
 * 공정 묶음 하나 (PC — 작은 표)
 *  single: [이 칸만 크게] 로 이 묶음만 보는 중 (높이 제한 없음) · onFocus: [이 칸만 크게] / [모든 칸 보기]
 */
export const DashLanePanel = ({
  lane, rows, today, byVendor, showEmpty, single = false, onFocus, onOpen, onOpenOrder, onChangeStatus, onExtend, onAdd,
}) => {
  const { open, toggle } = useFoldPref(`grubig.dashboard.lane.${lane.key}.open`, true);
  if (!rows.length && !showEmpty) return null;
  const late = rows.filter(r => r.late > 0).length;
  const issue = rows.filter(r => r.issue).length;
  const waiting = rows.filter(r => r.waiting).length;
  const title = (
    <span className="flex items-center gap-1.5 min-w-0">
      <span className={`w-2 h-2 rounded-full shrink-0 ${lane.dot}`} />
      <span className="text-[13px] font-extrabold text-slate-800 shrink-0">{lane.label}</span>
      <span className="text-[11px] font-bold text-slate-500 shrink-0">{rows.length}건</span>
      {late > 0 && <span className="shrink-0 text-[10px] font-extrabold px-1 py-px rounded bg-red-600 text-white">늦음 {late}</span>}
      {issue > 0 && <span className="shrink-0 text-[10px] font-extrabold px-1 py-px rounded bg-rose-100 text-rose-700 border border-rose-200">불량·리젝 {issue}</span>}
      {waiting > 0 && <span className="shrink-0 text-[10px] font-bold text-slate-500">대기 {waiting}</span>}
    </span>
  );
  const groups = byVendor ? groupByVendor(rows) : [{ vendor: '', rows }];
  const cols = dashColsOf(lane.key); // 칸 폭 — 편직만 article 칸이 넓음 (원단명)
  const wideArticle = isWideArticleLane(lane.key); // 넓은 article 칸 — 번호 옆에 원단명도
  return (
    <section className={`bg-white rounded-xl border border-slate-200 border-l-4 ${lane.bar} shadow-sm overflow-hidden`}>
      <div className="flex items-center gap-1.5 px-2 py-1.5 bg-slate-50 border-b border-slate-200">
        <FoldHead
          open={open}
          onToggle={toggle}
          title={title}
          titleCls="min-w-0"
          right={<span className="hidden 2xl:inline text-[10px] text-slate-500">{lane.hint}</span>}
          className="flex-1 min-w-0"
        />
        {onAdd && (
          <button type="button" onClick={onAdd} className="shrink-0 flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-emerald-300 bg-white text-emerald-700 text-[11px] font-bold hover:bg-emerald-50">
            <Plus className="w-3 h-3" /> 비축사
          </button>
        )}
        {onFocus && (
          <button type="button" onClick={onFocus} title={single ? '모든 칸 보기' : '이 칸만 크게 보기 (줄 다 보기)'}
            className="shrink-0 p-1 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-700 hover:bg-slate-100">
            {single ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
      {open && rows.length === 0 && (
        <p className="px-3 py-2 text-[11px] text-slate-400">지금 이 칸에서 진행 중인 일이 없어요</p>
      )}
      {open && rows.length > 0 && (
        <div className={`overflow-auto ${DASH_BOX_CLS} ${single ? '' : DASH_PANEL_MAX_H}`}>
          <table className={DASH_TABLE_CLS}>
            <colgroup>{cols.map(c => <col key={c.key} className={c.cls} />)}</colgroup>
            <thead className="sticky top-0 z-[1]">
              <tr className={DASH_T.headRow}>
                {cols.map(c => <th key={c.key} className={`${DASH_T.th} bg-slate-50 ${c.key === 'ext' ? 'text-center' : ''}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <React.Fragment key={g.vendor || '_all'}>
                  {byVendor && (
                    <tr className="bg-slate-50/60 border-b border-slate-100">
                      <td colSpan={cols.length} className="px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        {g.vendor} <span className="text-slate-500">· {g.rows.length}건</span>
                        {g.late > 0 && <span className="ml-1 text-red-600">· 늦음 {g.late}</span>}
                      </td>
                    </tr>
                  )}
                  {g.rows.map(r => <DashRow key={r.id} row={r} today={today} wideArticle={wideArticle} onOpen={onOpen} onOpenOrder={onOpenOrder} onChangeStatus={onChangeStatus} onExtend={onExtend} />)}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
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
                <div className="min-w-0">
                  <StatusControl row={r} onChangeStatus={onChangeStatus} />
                  {r.statusNote && <div className="mt-0.5 text-[11px] font-bold text-emerald-700 truncate">{r.statusNote}</div>}
                </div>
                {r.orderNumber && <span className="text-sm min-w-0"><OrderNo row={r} onOpenOrder={onOpenOrder} /></span>}
                <KindTag row={r} />
                <span className="ml-auto shrink-0"><DayBadge row={r} today={today} /></span>
              </div>
              <div className="mt-1 text-[13px] text-slate-800 truncate">{r.what}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                {(r.article || r.fabricName) && (
                  <span className={r.article ? 'shrink-0' : 'min-w-0 truncate'} title={articleTipOf(r)}><ArticleText row={r} dash={false} /></span>
                )}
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
