import React, { useMemo, useState } from 'react';
import { Home, Search, X, Layers, ClipboardList, PlayCircle } from 'lucide-react';
import { ZoomToggle } from '../components/common/ZoomToggle';
import { useZoomPref } from '../hooks/useZoomPref';
import { ExtendDateDialog } from '../components/common/ExtendDateDialog';
import { DashLaneSection, DashLaneCards } from '../components/home/DashboardParts';
import { DashEditPopover } from '../components/home/DashEditPopover';
import { StockYarnEditModal } from '../components/stockYarn/StockYarnEditModal';
import { useOrderEditHelpers } from '../hooks/useOrderEditHelpers';
import { dashEditTargetOf } from '../utils/dashboardEdit';
import { DASH_COLS, DASH_TABLE_CLS } from '../components/home/dashTableStyle';
import { DEV_T } from '../components/dashboard/devTableStyle';
import {
  DASH_LANES, DASH_CHIPS, buildDashboard, filterDashRows, applyLotStatus,
} from '../utils/dashboardModel';
import { applyOrderExtension, orderTargetDate, targetKey } from '../utils/dueExtension';
import { normalizeLabdip, currentRound } from '../utils/labdipModel';
import { normalizeStockYarn, stockLabel, makeBlankStockYarn, stockEditOptions } from '../utils/stockYarnModel';
import { todayYmd } from '../utils/orderCalculations';

// ============================================================
// 홈 — 생산 대시보드 (첫 화면 · 대표님 요청 2026-12-20)
//  '원사 · 편직 · 염가공 · 외관검사 등 지금 진행되고 있는 걸 칸별로 · 비축사는 따로' +
//  '관리할 게 많을 때 하나씩 보기 힘들어서 한 줄에 칸 나눠서 엑셀처럼'
//  · 공정 칸(원사 · 편직 · L/D · 염가공 · 컨펌·성적서 · 외관검사 · 출고)으로 묶은 한 표 — 줄 하나 = 할 일 하나
//  · 늦은 줄이 위로 (빨강) · 위 칩으로 거르기 (늦음 · 멈춤·주의 · 불량·리젝 · 7일 안 · 납기 D-7)
//  · 상태는 줄에서 바로 바꿈 (생산 현황 칸과 같은 저장 — 오늘 날짜로 기록)
//  · 늦은 줄 [연장] → 새 날짜 + 사유 (연장 기록 · 변경 이력)
//  · 줄을 누르면 그 자리에서 고치는 창 (대표님 요청 2026-12-20 '누르면 바로 수정 — 생산 현황 창처럼 띄워서')
//    오더 줄 = 생산 현황 현황표 · 간트와 같은 입력 창 (DashEditPopover — 어느 줄 → 어느 창은 dashboardEdit.dashEditTargetOf)
//    비축사 줄 = 비축사 입력 창 (StockYarnEditModal) · L/D 줄 = LAB-DIP 화면 (그 L/D)
//    order# 를 누르면 생산 현황(그 오더)로 · 홈에 창이 없는 줄은 생산 현황으로
//  · [진행중만 보기] — 아직 시작 안 한 '대기' 줄을 숨김 (늦음 · 납기 지남 · 멈춤·주의 · 불량 줄은 대기여도 보임 — 이 컴퓨터가 기억)
//  · 계산은 utils/dashboardModel.js (생산 현황과 같은 orderModel 함수)
// ============================================================
const LS_TYPE = 'grubig.dashboard.type';
const LS_VENDOR = 'grubig.dashboard.byVendor';
const LS_ACTIVE = 'grubig.dashboard.activeOnly';
const TYPE_TABS = [
  { key: 'all', label: '전체' },
  { key: 'main', label: '메인' },
  { key: 'sample', label: '샘플' },
];
const loadPref = (key, list, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return list.some(x => x.key === v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const savePref = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* 저장 못 해도 화면은 그대로 */ }
};

const CHIP_TONE = {
  red: { on: 'bg-red-600 text-white border-red-600', off: 'bg-white text-red-700 border-red-200 hover:bg-red-50' },
  amber: { on: 'bg-amber-500 text-white border-amber-500', off: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50' },
  rose: { on: 'bg-rose-600 text-white border-rose-600', off: 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50' },
  blue: { on: 'bg-blue-600 text-white border-blue-600', off: 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50' },
  violet: { on: 'bg-violet-600 text-white border-violet-600', off: 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50' },
};
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 연장 창 '지금 ○○' 칸 이름
const WORD_BY_LABEL = {
  '입고 예정': '입고 예정일', '종료 예정': '예상 종료일', '완료 예정': 'LOT 완료 예정일', '발행 예정': '성적서 발행 예정일',
  '출고 예정': '출고 예정일', '검사 종료 예정': '검사 예상 종료일', '공장 납기': '공장 납기',
};

export const DashboardPage = ({
  orders = [], labdips = [], stockYarns = [], stepDefs = [],
  designSheets = [], savedFabrics = [], yarnLibrary = [],
  masters = {},              // { knittingFactories, dyeingFactories, yarnSuppliers } — 입력 창 외주처 제안 (생산 현황과 같은 값)
  orderActions, stockActions, labdipActions,
  onOpenOrder, onOpenLabdip, onOpenStock, onOpenClosing,
  onMakeTestRequest = null,  // (order, color, track) — 컨펌 · 성적서 창 [시험 의뢰서 만들기] → 시험성적서 화면
  user, showToast,
}) => {
  const today = todayYmd();
  const [typeFilter, setTypeFilterState] = useState(() => loadPref(LS_TYPE, TYPE_TABS, 'all'));
  const [chipKey, setChipKey] = useState('');
  const [laneKey, setLaneKey] = useState('');
  const [search, setSearch] = useState('');
  const [byVendor, setByVendorState] = useState(() => { try { return localStorage.getItem(LS_VENDOR) === '1'; } catch { return false; } });
  const [activeOnly, setActiveOnlyState] = useState(() => { try { return localStorage.getItem(LS_ACTIVE) === '1'; } catch { return false; } });
  const { zoomKey, zoom, setZoomKey } = useZoomPref('grubig.dashboard.zoom', 'large');
  const [extendRow, setExtendRow] = useState(null);
  const [editTarget, setEditTarget] = useState(null);   // 오더 줄 입력 창 { kind, orderId, stepKey?, colorId?, anchorRect }
  const [stockEditing, setStockEditing] = useState(null); // 비축사 입력 창 { draft, isNew }
  // 입력 창 보조 값 — 생산 현황과 같은 훅 (원사 창 제안 · 염색소 · 검사처 · 외주처 · 예상 YD 스펙)
  const editHelpers = useOrderEditHelpers({ orders, designSheets, savedFabrics, yarnLibrary, stockYarns, masters });
  const stockOptions = useMemo(
    () => stockEditOptions({ yarnLibrary, yarnSuppliers: masters?.yarnSuppliers, stockYarns }),
    [yarnLibrary, masters?.yarnSuppliers, stockYarns],
  );
  const userName = user?.displayName || user?.email?.split('@')[0] || '';

  const setTypeFilter = (k) => { setTypeFilterState(k); savePref(LS_TYPE, k); };
  const setByVendor = (v) => { setByVendorState(v); savePref(LS_VENDOR, v ? '1' : '0'); };
  const setActiveOnly = (v) => { setActiveOnlyState(v); savePref(LS_ACTIVE, v ? '1' : '0'); };

  const dash = useMemo(
    () => buildDashboard({ orders, labdips, stockYarns, stepDefs, today, typeFilter, activeOnly }),
    [orders, labdips, stockYarns, stepDefs, today, typeFilter, activeOnly],
  );
  // 칩 · 찾기까지 거른 줄 (칸 바로 가기 숫자) → 칸까지 거른 줄 (표)
  const filtered = useMemo(() => filterDashRows(dash.rows, { chip: chipKey, term: search }), [dash.rows, chipKey, search]);
  const laneCount = useMemo(() => {
    const out = {};
    filtered.forEach(r => {
      const c = out[r.lane] || (out[r.lane] = { count: 0, late: 0 });
      c.count += 1;
      if (r.late > 0) c.late += 1;
    });
    return out;
  }, [filtered]);
  const lanes = laneKey ? DASH_LANES.filter(l => l.key === laneKey) : DASH_LANES;
  const rowsOf = (key) => filtered.filter(r => r.lane === key);
  const filtering = !!(chipKey || search.trim());

  // ── 줄 누르기 → 그 자리에서 고치는 창 (오더 · 비축사) · LAB-DIP 화면 ──
  //  anchorRect: 누른 칸 바로 아래에 (생산 현황 현황표와 같이) — 휴대폰 카드는 화면 가운데
  const openRow = (r, e) => {
    if (r.open?.kind === 'order') {
      const target = dashEditTargetOf(r);
      if (!target) { onOpenOrder?.(r.open.orderNumber); return; }
      const cell = e?.target?.closest?.('td');
      setEditTarget({ ...target, anchorRect: cell ? cell.getBoundingClientRect() : null });
    } else if (r.open?.kind === 'labdip') onOpenLabdip?.(r.open.id);
    else if (r.open?.kind === 'stock') {
      const raw = stockYarns.find(s => s.id === r.open.id);
      if (raw) setStockEditing({ draft: normalizeStockYarn(raw), isNew: false });
      else onOpenStock?.(r.open.id);
    }
  };
  // order# → 생산 현황 (그 오더)
  const openOrderPage = (r) => {
    if (r.open?.kind === 'order') onOpenOrder?.(r.open.orderNumber);
  };

  // ── 상태 바꾸기 (생산 현황 칸과 같은 저장 함수) ──
  const changeStatus = async (row, value) => {
    const e = row.edit;
    if (!e || value === e.value) return;
    const label = e.options.find(o => o.key === value)?.label || value;
    let ok;
    if (e.type === 'stock') ok = await stockActions?.setStockStatus?.(row.stockId, value);
    else if (e.type === 'yarn') ok = await orderActions.addYarnEvent(row.orderId, e.yarnId, value);
    else if (e.type === 'step') ok = await orderActions.setStep(row.orderId, e.key, { status: value });
    else if (e.type === 'lot') ok = await orderActions.updateOrder(row.orderId, o => applyLotStatus(o, e.colorId, e.lotId, value));
    else if (e.type === 'round') ok = await orderActions.addLotInspection(row.orderId, e.colorId, e.lotId, value);
    else if (e.type === 'track') ok = await orderActions.addTrackEvent(row.orderId, e.colorId, e.track, value);
    if (ok && e.type !== 'stock') {
      const done = ['done', 'arrived', 'ready', 'shipped', 'pass', 'repass', 'confirmed'].includes(value);
      showToast?.(`${row.orderNumber || row.kindLabel} · ${row.what} → ${label}${done ? ' (끝난 줄은 홈에서 빠져요)' : ''}`, 'success');
    }
  };

  // ── 연장 창 ──
  const extendProps = useMemo(() => {
    const r = extendRow;
    if (!r) return null;
    if (r.source === 'order') {
      const order = orders.find(o => o.id === r.orderId);
      if (!order) return null;
      const mainTarget = { ...r.extend, label: `${r.what} ${r.dateLabel}` };
      const from = orderTargetDate(order, mainTarget);
      const seen = new Set([targetKey(mainTarget)]);
      const targets = [{ key: targetKey(mainTarget), label: mainTarget.label, from, main: true, target: mainTarget }];
      // 같은 오더의 다른 늦은 줄 (같은 날짜면 기본 체크) + 오더 납기
      dash.rows.filter(x => x.source === 'order' && x.orderId === r.orderId && x.id !== r.id && x.extend && x.late > 0).forEach(x => {
        const k = targetKey(x.extend);
        if (seen.has(k)) return;
        seen.add(k);
        const t = { ...x.extend, label: `${x.what} ${x.dateLabel}` };
        const f = orderTargetDate(order, t);
        targets.push({ key: k, label: t.label, from: f, checked: f === from, target: t });
      });
      if (order.finalDueDate && !seen.has('finalDue')) {
        targets.push({ key: 'finalDue', label: '오더 납기', from: order.finalDueDate, checked: false, target: { kind: 'finalDue', label: '오더 납기' } });
      }
      return {
        no: order.orderNumber,
        title: [order.articleNo, r.what].filter(Boolean).join(' · '),
        word: WORD_BY_LABEL[r.dateLabel] || '날짜',
        from,
        targets,
        history: Array.isArray(order.extensions) ? order.extensions : [],
        onConfirm: async ({ to, reason, keys }) => {
          const picked = targets.filter(t => keys.includes(t.key)).map(t => t.target);
          const ok = await orderActions.updateOrder(order.id, o => applyOrderExtension(o, { targets: picked, to, reason, by: userName }), { note: `연장 사유: ${reason}` });
          if (ok !== false) {
            showToast?.(`${order.orderNumber} — ${picked.length}곳을 ${to}로 미뤘어요. (사유: ${reason})`, 'success');
            setExtendRow(null);
          }
        },
      };
    }
    if (r.source === 'labdip') {
      const raw = labdips.find(l => l.id === r.labdipId);
      if (!raw) return null;
      const ld = normalizeLabdip(raw);
      const firstRound = (ld.colors || []).some(c => (r.extend?.colorIds || []).includes(c.id) && (currentRound(c).no || 1) === 1);
      const targets = [{ key: 'factory', label: `공장 납기 — ${r.what}`, from: r.date, main: true }];
      if (ld.buyerDue && firstRound) targets.push({ key: 'buyer', label: '바이어 납기', from: ld.buyerDue, checked: false });
      return {
        no: r.orderNumber,
        title: [ld.buyerName, ld.article, ld.factory].filter(Boolean).join(' · '),
        word: '공장 납기',
        from: r.date,
        targets,
        history: Array.isArray(ld.dueExtensions) ? ld.dueExtensions : [],
        onConfirm: async ({ to, reason, keys }) => {
          const ok = await labdipActions?.extendLabdipDue?.(r.labdipId, { colorIds: r.extend.colorIds, buyer: keys.includes('buyer'), to, reason });
          if (ok) setExtendRow(null);
        },
      };
    }
    if (r.source === 'stock') {
      const raw = stockYarns.find(s => s.id === r.stockId);
      if (!raw) return null;
      const s = normalizeStockYarn(raw);
      return {
        no: '비축사',
        title: [stockLabel(s), s.vendor].filter(Boolean).join(' · '),
        word: '입고 예정일',
        from: s.expectedDate,
        targets: [{ key: 'stock', label: '입고 예정일', from: s.expectedDate, main: true }],
        history: s.expectHistory || [],
        onConfirm: async ({ to, reason }) => {
          const saved = await stockActions?.extendStock?.(s.id, { to, reason });
          if (saved) setExtendRow(null);
        },
      };
    }
    return null;
    // 창을 연 줄이 바뀔 때만 (열어 둔 사이 다른 PC 저장으로 같이 미룰 곳이 흔들리지 않게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extendRow]);

  const d = new Date(`${today}T00:00:00`);
  const todayText = `${today} (${WEEKDAYS[d.getDay()]})`;
  const tableProps = { today, onOpen: openRow, onOpenOrder: openOrderPage, onChangeStatus: changeStatus, onExtend: setExtendRow };

  return (
    <div className="max-w-[1800px] mx-auto px-2 md:px-4 py-3 space-y-3">
      {/* ===== 머리판 ===== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 md:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
            <Home className="w-5 h-5 text-teal-600" /> 생산 대시보드
          </h2>
          <span className="font-mono text-sm font-bold text-slate-500">{todayText}</span>
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 ml-0 md:ml-3" role="group" aria-label="메인 · 샘플">
            {TYPE_TABS.map(t => (
              <button key={t.key} type="button" onClick={() => setTypeFilter(t.key)} aria-pressed={typeFilter === t.key}
                className={`px-3 py-1 rounded-md text-xs font-bold ${typeFilter === t.key ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[180px] max-w-xs md:ml-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="order# · article · 바이어 · 업체 찾기"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-100" title="지우기">
                <X className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveOnly(!activeOnly)}
            aria-pressed={activeOnly}
            title={"아직 시작 안 한 '대기' 줄(발주대기 · ○○ 대기 · 생지출고대기 · 염색대기 · 성적서 의뢰 전 · 외관검사 대기 · 출고대기)을 숨겨요.\n늦음 · 오더 납기 지남 · 멈춤·주의 · 불량·리젝 줄은 대기여도 그대로 보여요. (이 컴퓨터가 기억해요)"}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold select-none ${activeOnly
              ? 'bg-teal-600 text-white border-teal-600 shadow-sm hover:bg-teal-700'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
          >
            <PlayCircle className="w-3.5 h-3.5" /> 진행중만 보기
            {dash.quietWaiting > 0 && (
              <span className={`font-mono text-[11px] px-1 rounded ${activeOnly ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                {activeOnly ? `대기 ${dash.quietWaiting} 숨김` : `대기 ${dash.quietWaiting}`}
              </span>
            )}
          </button>
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer select-none hover:bg-slate-50">
            <input type="checkbox" checked={byVendor} onChange={e => setByVendor(e.target.checked)} className="accent-teal-600" />
            <Layers className="w-3.5 h-3.5" /> 업체별로 묶기
          </label>
          <ZoomToggle value={zoomKey} onChange={setZoomKey} where="대시보드 표" />
        </div>

        {/* 거르기 칩 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DASH_CHIPS.map(c => {
            const on = chipKey === c.key;
            const tone = CHIP_TONE[c.tone];
            const n = dash.counts[c.key] || 0;
            return (
              <button key={c.key} type="button" onClick={() => setChipKey(on ? '' : c.key)} aria-pressed={on} title={c.help}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-bold ${on ? tone.on : tone.off} ${!n && !on ? 'opacity-50' : ''}`}>
                {c.label} <span className="font-mono text-base font-extrabold">{n}</span>
              </button>
            );
          })}
          {dash.closing > 0 && (
            <button type="button" onClick={onOpenClosing} title="출고는 끝났는데 원사재고정리 · EZTEX 재고정리 · EZTEX 종결이 남은 오더 — 생산 현황 [마무리 안 됨]으로"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-white text-sm font-bold text-emerald-700 hover:bg-emerald-50">
              <ClipboardList className="w-4 h-4" /> 마무리 안 됨 <span className="font-mono text-base font-extrabold">{dash.closing}</span>
            </button>
          )}
          {chipKey && (
            <button type="button" onClick={() => setChipKey('')} className="px-2 py-1 text-xs font-bold text-slate-500 hover:text-slate-700 underline">거르기 풀기</button>
          )}
          {dash.onHold > 0 && <span className="ml-auto text-xs text-slate-500">보류 오더 {dash.onHold}개는 빼고 봐요</span>}
        </div>

        {/* 칸 바로 가기 */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
          <button type="button" onClick={() => setLaneKey('')} aria-pressed={!laneKey}
            className={`px-3 py-1.5 rounded-lg border text-sm font-bold ${!laneKey ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
            전체 <span className="font-mono">{filtered.length}</span>
          </button>
          {DASH_LANES.map(l => {
            const c = laneCount[l.key] || { count: 0, late: 0 };
            const on = laneKey === l.key;
            return (
              <button key={l.key} type="button" onClick={() => setLaneKey(on ? '' : l.key)} aria-pressed={on}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-bold ${on ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'} ${!c.count && !on ? 'opacity-50' : ''}`}>
                <span className={`w-2 h-2 rounded-full ${l.dot}`} />
                {l.label} <span className="font-mono">{c.count}</span>
                {c.late > 0 && <span className={`text-xs font-extrabold ${on ? 'text-red-200' : 'text-red-600'}`}>늦음 {c.late}</span>}
              </button>
            );
          })}
          <span className="hidden lg:inline ml-auto text-[11px] text-slate-500">늦은 줄이 위로 · 줄을 누르면 그 자리에서 고치는 창 · order#를 누르면 생산 현황으로 · 상태는 줄에서 바로 바꿔요</span>
        </div>
      </div>

      {/* ===== 표 (PC) ===== */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="[zoom:var(--dash-zoom)]" style={{ '--dash-zoom': zoom }}>
          <table className={DASH_TABLE_CLS}>
            <colgroup>{DASH_COLS.map(c => <col key={c.key} className={c.cls} />)}</colgroup>
            <thead className="sticky top-0 z-10">
              <tr className={DEV_T.headRow}>
                {DASH_COLS.map((c, i) => (
                  <th key={c.key} className={i === DASH_COLS.length - 1 ? DEV_T.thLast : DEV_T.th}>{c.label}</th>
                ))}
              </tr>
            </thead>
            {lanes.map(l => (
              <DashLaneSection
                key={l.key}
                lane={l}
                rows={rowsOf(l.key)}
                byVendor={byVendor}
                showEmpty={!filtering}
                onAdd={l.key === 'yarn' ? () => setStockEditing({ draft: makeBlankStockYarn(today), isNew: true }) : null}
                {...tableProps}
              />
            ))}
          </table>
          {filtering && filtered.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-slate-500">맞는 줄이 없어요 — 거르기를 풀거나 찾는 글자를 바꿔 보세요.</p>
          )}
          {activeOnly && dash.quietWaiting > 0 && (
            <p className="px-4 py-2 text-center text-xs text-slate-500 border-t border-slate-100">
              '대기' 줄 {dash.quietWaiting}개를 숨겼어요 —{' '}
              <button type="button" onClick={() => setActiveOnly(false)} className="font-bold text-teal-700 underline hover:text-teal-800">대기까지 다 보기</button>
            </p>
          )}
        </div>
      </div>

      {/* ===== 휴대폰 ===== */}
      <div className="md:hidden space-y-2">
        {lanes.map(l => (
          <DashLaneCards key={l.key} lane={l} rows={rowsOf(l.key)} showEmpty={!filtering} {...tableProps} />
        ))}
      </div>

      {/* 줄을 누르면 뜨는 생산 현황 입력 창 (현황표 · 간트와 같은 창 · 같은 저장) */}
      {editTarget && (
        <DashEditPopover
          target={editTarget}
          orders={orders}
          stepDefs={stepDefs}
          actions={orderActions}
          helpers={editHelpers}
          onClose={() => setEditTarget(null)}
          onSwitch={setEditTarget}
          onMakeTestRequest={onMakeTestRequest}
        />
      )}
      {stockEditing && (
        <StockYarnEditModal
          key={stockEditing.draft.id || 'new'}
          initial={stockEditing.draft}
          isNew={stockEditing.isNew}
          orders={orders}
          yarnNameOptions={stockOptions.yarnNameOptions}
          vendorOptions={stockOptions.vendorOptions}
          onSave={(draft) => stockActions?.saveStock?.(draft)}
          onDelete={(id) => stockActions?.deleteStock?.(id)}
          onUnlinkOrder={(orderId) => stockActions?.unlinkOrder?.(stockEditing.draft.id, orderId)}
          onOpenOrder={(no) => { setStockEditing(null); onOpenOrder?.(no); }}
          onClose={() => setStockEditing(null)}
        />
      )}
      {extendProps && (
        <ExtendDateDialog
          key={extendRow?.id}
          {...extendProps}
          onClose={() => setExtendRow(null)}
        />
      )}
    </div>
  );
};

export default DashboardPage;
