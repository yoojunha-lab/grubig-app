import React, { useEffect, useMemo, useState } from 'react';
import { PackageCheck, Plus, Search, X, CalendarClock } from 'lucide-react';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { ExtendDateDialog } from '../components/common/ExtendDateDialog';
import { StockYarnEditModal } from '../components/stockYarn/StockYarnEditModal';
import { StatusSelect } from '../components/order/common/StatusSelect';
import { DEV_T } from '../components/dashboard/devTableStyle';
import { YARN_ORDER_STATUSES } from '../constants/production';
import { shortDate, todayYmd, fmtKg } from '../utils/orderCalculations';
import {
  STOCK_TABS, makeBlankStockYarn, normalizeStockYarn, stockStatusOf, stockStatusDate, stockArrivedKg, isStockPartial,
  isStockLate, stockLateDays, stockLinksOf, stockAllocation, stockLabel, stockSearchText,
} from '../utils/stockYarnModel';

// ============================================================
// 생산 ▾ 비축사 (대표님 요청 2026-12-20 '원사는 오더 없이 비축사로 시키는 경우가 있어서 따로 등록 · 스케줄 관리')
//  · 목록: 진행중 · 입고완료 · 중지 · 전체 탭 / 찾기 / 늦은 것 위로 / [글자 크기]
//  · 줄을 누르면 입력 창 (StockYarnEditModal — 입고 기록 · 연결된 오더 · 연장 기록)
//  · 늦은 줄 [연장] → 입고 예정일 + 사유 (홈 대시보드와 같은 연장 창)
//  · 오더 연결은 생산 현황 원사 창 [비축사에서 가져오기] — 연결된 사종 줄은 여기 상태 · 입고 예정일을 따라감
// ============================================================
const COLS = [
  { key: 'status', label: '상태', cls: 'w-[120px]' },
  { key: 'name', label: '사종 · 컬러', cls: '' },
  { key: 'vendor', label: '원사처', cls: 'w-[120px]' },
  { key: 'kg', label: '발주 kg', cls: 'w-[96px]' },
  { key: 'arrived', label: '입고 kg', cls: 'w-[110px]' },
  { key: 'alloc', label: '오더에 나눔 · 남음', cls: 'w-[140px]' },
  { key: 'odate', label: '발주일', cls: 'w-[84px]' },
  { key: 'edate', label: '입고 예정', cls: 'w-[96px]' },
  { key: 'orders', label: '연결된 오더', cls: 'w-[170px]' },
  { key: 'ext', label: '연장', cls: 'w-[84px]' },
];

export const StockYarnPage = ({
  stockYarns = [], orders = [], yarnLibrary = [], yarnSuppliers = [], stockActions, onOpenOrder,
  openRequest = null, onOpenHandled,
}) => {
  const today = todayYmd();
  const [tab, setTab] = useState('open');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);   // { draft, isNew }
  const [extending, setExtending] = useState(null); // 비축사 문서
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.stockYarn.zoom', 'large');

  // 홈 대시보드에서 넘어온 '이 비축사 열기' · '새 비축사' (처음 한 번)
  useEffect(() => {
    if (!openRequest) return;
    if (openRequest.id === 'new') setEditing({ draft: makeBlankStockYarn(today), isNew: true });
    else {
      const found = stockYarns.find(s => String(s.id) === String(openRequest.id));
      if (found) setEditing({ draft: normalizeStockYarn(found), isNew: false });
    }
    onOpenHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  const items = useMemo(() => (stockYarns || []).map(raw => {
    const s = normalizeStockYarn(raw);
    const links = stockLinksOf(orders, s.id);
    return { s, links, alloc: stockAllocation(s, links), text: stockSearchText(s, links), late: stockLateDays(s, today) };
  }), [stockYarns, orders, today]);
  const term = search.trim().toUpperCase();
  const matched = items.filter(it => !term || it.text.includes(term));
  const tabCounts = Object.fromEntries(STOCK_TABS.map(t => [t.key, matched.filter(it => t.match(it.s)).length]));
  const tabMeta = STOCK_TABS.find(t => t.key === tab) || STOCK_TABS[0];
  const list = matched.filter(it => tabMeta.match(it.s)).sort((a, b) => (
    (b.late - a.late) || String(a.s.expectedDate || '9999').localeCompare(String(b.s.expectedDate || '9999')) || a.s.name.localeCompare(b.s.name)
  ));

  const yarnNameOptions = useMemo(() => [...new Set((yarnLibrary || []).map(y => String(y?.name || '').trim()).filter(Boolean))], [yarnLibrary]);
  const vendorOptions = useMemo(() => [...new Set([
    ...(yarnSuppliers || []).map(v => (typeof v === 'string' ? v : v?.name)),
    ...(stockYarns || []).map(s => s.vendor),
  ].map(v => String(v || '').trim()).filter(Boolean))], [yarnSuppliers, stockYarns]);

  const openItem = (s) => setEditing({ draft: normalizeStockYarn(stockYarns.find(x => x.id === s.id) || s), isNew: false });

  return (
    <div className="max-w-[1600px] mx-auto px-2 md:px-4 py-3 space-y-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 md:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
            <PackageCheck className="w-5 h-5 text-emerald-600" /> 비축사
          </h2>
          <span className="text-xs text-slate-500">오더 없이 미리 발주한 원사 — 입고 예정 · 부분 입고 · 오더 연결</span>
          <div className="relative flex-1 min-w-[180px] max-w-xs md:ml-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="사종 · 컬러 · 원사처 · order# 찾기"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-100" title="지우기">
                <X className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
          <ZoomToggle value={zoomKey} onChange={setZoomKey} where="비축사 표" />
          <button type="button" onClick={() => setEditing({ draft: makeBlankStockYarn(today), isNew: true })}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-sm font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700">
            <Plus className="w-4 h-4" /> 새 비축사
          </button>
        </div>
        <div className="flex items-center bg-slate-100 rounded-lg p-0.5 w-fit" role="tablist">
          {STOCK_TABS.map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-md text-sm font-bold ${tab === t.key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {t.label} <span className="font-mono">{tabCounts[t.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* PC 표 */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="[zoom:var(--sy-zoom)]" style={{ '--sy-zoom': zoom }}>
          <table className="w-full table-fixed text-left border-collapse min-w-[1180px]">
            <colgroup>{COLS.map(c => <col key={c.key} className={c.cls} />)}</colgroup>
            <thead>
              <tr className={DEV_T.headRow}>
                {COLS.map((c, i) => <th key={c.key} className={i === COLS.length - 1 ? DEV_T.thLast : DEV_T.th}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr><td colSpan={COLS.length} className="px-4 py-10 text-center text-sm text-slate-500">
                  {items.length ? '맞는 비축사가 없어요.' : '아직 비축사가 없어요 — 오른쪽 위 [새 비축사]로 넣어 주세요.'}
                </td></tr>
              )}
              {list.map(({ s, links, alloc, late }) => {
                const status = stockStatusOf(s);
                const partial = isStockPartial(s);
                const lateNow = isStockLate(s, today);
                const nos = [...new Set(links.map(l => l.order.orderNumber).filter(Boolean))];
                return (
                  <tr key={s.id} className={`group border-b border-slate-100 hover:bg-slate-50 cursor-pointer ${lateNow ? 'bg-red-50/50' : ''}`} onClick={() => openItem(s)}>
                    <td className={DEV_T.td}>
                      <StatusSelect value={status} options={YARN_ORDER_STATUSES} onChange={v => stockActions?.setStockStatus?.(s.id, v)} size="md" ariaLabel={`${stockLabel(s)} 상태`} tabIndex={-1} />
                      {partial && <div className="mt-0.5 text-[11px] font-bold text-emerald-700">부분 입고</div>}
                      {!partial && stockStatusDate(s) && <div className="mt-0.5 font-mono text-[11px] text-slate-500">{shortDate(stockStatusDate(s))}</div>}
                    </td>
                    <td className={DEV_T.td}>
                      <div className="text-[13px] font-extrabold text-slate-800 truncate" title={stockLabel(s)}>{stockLabel(s)}</div>
                      {(s.purpose || s.notes) && <div className="text-[11px] text-slate-500 truncate" title={[s.purpose, s.notes].filter(Boolean).join(' · ')}>{[s.purpose, s.notes].filter(Boolean).join(' · ')}</div>}
                    </td>
                    <td className={`${DEV_T.td} text-xs font-bold text-slate-700 truncate`}>{s.vendor || <span className="text-slate-300">-</span>}</td>
                    <td className={`${DEV_T.td} font-mono text-xs font-bold text-slate-700 text-right`}>{fmtKg(s.orderKg) ? `${fmtKg(s.orderKg)}kg` : '-'}</td>
                    <td className={`${DEV_T.td} font-mono text-xs font-bold text-right ${partial ? 'text-emerald-700' : 'text-slate-700'}`}>{stockArrivedKg(s) ? `${fmtKg(stockArrivedKg(s))}kg` : '-'}</td>
                    <td className={`${DEV_T.td} font-mono text-xs text-slate-700`}>
                      {links.length ? <>{fmtKg(alloc.used) || 0}kg{alloc.remain !== null && <span className={alloc.remain < 0 ? 'text-red-600 font-bold' : 'text-slate-500'}> · 남음 {fmtKg(alloc.remain) || 0}</span>}</> : <span className="text-slate-300">-</span>}
                    </td>
                    <td className={`${DEV_T.td} font-mono text-xs text-slate-600`}>{shortDate(s.orderDate) || '-'}</td>
                    <td className={DEV_T.td}>
                      <div className={`font-mono text-[13px] font-bold ${lateNow ? 'text-red-700' : 'text-slate-800'}`}>{shortDate(s.expectedDate) || '-'}</div>
                      {late > 0 && <div className="text-[11px] font-extrabold text-red-600">{late}일 지남</div>}
                    </td>
                    <td className={`${DEV_T.td} text-xs`}>
                      {nos.length ? (
                        <div className="flex flex-wrap gap-1">
                          {nos.map(no => (
                            <button key={no} type="button" onClick={(e) => { e.stopPropagation(); onOpenOrder?.(no); }} className="font-mono font-bold text-slate-700 hover:text-blue-700 hover:underline">{no}</button>
                          ))}
                        </div>
                      ) : <span className="text-slate-300">-</span>}
                    </td>
                    <td className={DEV_T.tdLast}>
                      {['waiting', 'ordered'].includes(status) && s.expectedDate && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); setExtending(s); }}
                          className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-bold ${lateNow ? 'border-red-300 text-red-700 bg-white hover:bg-red-50' : 'border-slate-200 text-slate-500 bg-white hover:bg-slate-50 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
                          <CalendarClock className="w-3.5 h-3.5" /> 연장
                        </button>
                      )}
                      {(s.expectHistory || []).length > 0 && <div className="text-[11px] font-bold text-slate-500 mt-0.5">연장 {s.expectHistory.length}회</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 휴대폰 */}
      <div className="md:hidden space-y-2">
        {list.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">비축사가 없어요.</p>}
        {list.map(({ s, links, late }) => (
          <div key={s.id} onClick={() => openItem(s)} className={`bg-white rounded-xl border border-slate-200 px-3 py-2 ${late > 0 ? 'border-red-200 bg-red-50/40' : ''}`}>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded border text-xs font-bold ${YARN_ORDER_STATUSES.find(x => x.key === stockStatusOf(s))?.cls || ''}`}>
                {isStockPartial(s) ? '부분 입고' : YARN_ORDER_STATUSES.find(x => x.key === stockStatusOf(s))?.label}
              </span>
              <span className="text-sm font-extrabold text-slate-800 truncate">{stockLabel(s)}</span>
              {late > 0 && <span className="ml-auto text-xs font-extrabold text-red-600 shrink-0">{late}일 지남</span>}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
              {s.vendor && <span className="font-bold text-slate-600">{s.vendor}</span>}
              <span className="font-mono">{fmtKg(stockArrivedKg(s)) || 0} / {fmtKg(s.orderKg) || '?'}kg</span>
              {s.expectedDate && <span className="font-mono">입고 예정 {shortDate(s.expectedDate)}</span>}
              {links.length > 0 && <span className="font-mono">{links.map(l => l.order.orderNumber).join(', ')}</span>}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <StockYarnEditModal
          key={editing.draft.id || 'new'}
          initial={editing.draft}
          isNew={editing.isNew}
          orders={orders}
          yarnNameOptions={yarnNameOptions}
          vendorOptions={vendorOptions}
          onSave={(draft) => stockActions?.saveStock?.(draft)}
          onDelete={(id) => stockActions?.deleteStock?.(id)}
          onUnlinkOrder={(orderId) => stockActions?.unlinkOrder?.(editing.draft.id, orderId)}
          onOpenOrder={(no) => { setEditing(null); onOpenOrder?.(no); }}
          onClose={() => setEditing(null)}
        />
      )}
      {extending && (
        <ExtendDateDialog
          no="비축사"
          title={[stockLabel(extending), extending.vendor].filter(Boolean).join(' · ')}
          word="입고 예정일"
          from={extending.expectedDate}
          targets={[{ key: 'stock', label: '입고 예정일', from: extending.expectedDate, main: true }]}
          history={extending.expectHistory || []}
          onClose={() => setExtending(null)}
          onConfirm={async ({ to, reason }) => {
            const saved = await stockActions?.extendStock?.(extending.id, { to, reason });
            if (saved) setExtending(null);
          }}
        />
      )}
    </div>
  );
};

export default StockYarnPage;
