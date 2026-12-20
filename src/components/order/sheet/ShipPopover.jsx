import React, { useState } from 'react';
import { Info, Plus, AlertTriangle } from 'lucide-react';
import { PopoverShell } from '../common/PopoverShell';
import { usePopoverSave } from '../common/usePopoverSave';
import { SHIP_OUT_KINDS, OUT_ACCENTS } from '../../../constants/production';
import {
  createShipOut, getShipState, getShipBalance, getShipOverDone, getRepairInfo, ppYdText,
} from '../../../utils/orderModel';
import { ShipBalText } from '../common/CellLine';
import { OutEditRows } from '../common/OutLines';
import { fmtKg, shortDate, todayYmd, toNumberOrNull } from '../../../utils/orderCalculations';

// ============================================================
// 출고 입력 창 (컬러 1개 — 현황표 출고 칸 · 상세창 · 간트 출고 막대 · [+] 메뉴 · 홈 출고 줄)
//  대표님 결정 2026-12-20 엑셀 정리표 3차 ④ '검사소 PASS = 출고 하나로' — 생지 출고 창과 같은 모양 · 규칙
// ------------------------------------------------------------
// - 출고마다 한 줄: 날짜 · 전체/부분 · YD · 메모 · 출고 체크 (공용 줄 부품 order/common/OutLines)
//   · 체크 안 한 줄 = 예상 (엑셀 '11/18 예상') — bal. 은 체크한 줄만, 예상까지 더한 값은 괄호
//   · '전체' 줄 체크 = 이 컬러 출고 끝 → 오더 출고가 다 끝나면 자동 완료 (규칙 그대로)
//   · 오더 YD 보다 모자란데 '전체'를 체크하면 저장할 때 한 번 묻기 (useOrder.confirmShipFull — 생지 출고와 같음)
// - bal. = 출고 YD − 오더 YD. pp · 수선감은 넣지 않고 아래 '따로' 참고 (2차 결정 ①)
// - 출고가 염색 완료 YD 보다 많으면 노란 안내 (완료 YD 를 안 고친 걸 놓치지 않게)
// - 외관검사 LOT 가 모두 '출고완료'라 자동으로 체크한 줄은 줄 위에 안내 — 고치면 손으로 고친 줄
// - 로컬 draft 로 편집 → [저장] 한 번에 onSave(entries, base). Enter = 저장, 닫을 때 저장 안 한 변경이 있으면 묻기
//   base = 열 때 목록 → 저장할 때 지금 저장된 목록과 합침 (열어 둔 사이 현황표에서 체크한 출고가 지워지지 않게)
// props: order, color, anchorRect(null = 화면 가운데), onClose, onSave(entries, base) => Promise<boolean>,
//        prefillDate(간트에서 고른 날 — 그 날 출고 줄을 미리 넣어 둠)
// ============================================================

const ydText = (v) => (v === null || v === undefined ? '' : String(v));
const ydBad = (text) => {
  const t = String(text ?? '').trim();
  if (!t) return false;
  const n = toNumberOrNull(t);
  return n === null || n <= 0;
};
const ydOf = (text) => {
  const n = toNumberOrNull(String(text ?? '').trim());
  return n !== null && n > 0 ? n : null;
};

// 저장 모양 (auto 는 그대로 넘김 — 손으로 고쳤는지는 orderModel.applyShipOuts 가 봄)
const clean = (rows) => rows.map(r => ({
  id: r.id, date: r.date || '', kind: r.kind === 'partial' ? 'partial' : 'full',
  memo: String(r.memo || '').trim(), done: !!r.done, yd: ydOf(r.qty), auto: r.auto || null,
}));
// 바뀌었는지 볼 때는 자동 표시를 빼고
const compareKey = (rows) => JSON.stringify(clean(rows).map(({ auto: _auto, ...r }) => r));

const makeState = (color, prefillDate = '') => {
  const initial = (color?.shipOuts || []).map(g => ({ ...g, qty: ydText(g.yd) }));
  const rows = prefillDate
    ? [...initial, { ...createShipOut(initial.length ? 'partial' : 'full', prefillDate), qty: '' }]
    : initial;
  return { initial, rows };
};

const isSubmitEnter = (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return false;
  if (e.nativeEvent.isComposing || e.keyCode === 229) return false;
  const tag = e.target?.tagName;
  return tag === 'INPUT' && e.target.type !== 'checkbox';
};

export const ShipPopover = ({ order, color, anchorRect = null, onClose, onSave, prefillDate = '' }) => {
  const [state, setState] = useState(() => makeState(color, prefillDate));
  const { saving, close, run } = usePopoverSave(onClose);

  if (!order || !color) return null;

  const { initial, rows } = state;
  const isDirty = compareKey(rows) !== compareKey(initial);
  const badYd = rows.some(r => ydBad(r.qty));
  const draftColor = { ...color, shipOuts: clean(rows) };
  const st = getShipState(draftColor);
  const bal = getShipBalance(draftColor, st);
  const overDone = getShipOverDone(draftColor, st);
  const pp = ppYdText(color.ppSample);
  const repair = getRepairInfo(order, color);

  // ---------- 변경 ----------
  const setRows = (fn) => setState(s => ({ ...s, rows: fn(s.rows) }));
  const update = (id, patch) => setRows(list => list.map(r => (r.id === id ? { ...r, ...patch } : r)));
  const toggleDone = (id, done) => setRows(list => list.map(r => {
    if (r.id !== id) return r;
    return done && !r.date ? { ...r, done, date: todayYmd() } : { ...r, done };
  }));
  const remove = (id) => setRows(list => list.filter(r => r.id !== id));
  // 첫 출고는 '전체', 이미 출고가 있으면 '부분' (마지막을 보낼 땐 '전체'로 바꿔서)
  const add = () => setRows(list => [...list, { ...createShipOut(list.length ? 'partial' : 'full'), qty: '' }]);

  // ---------- 저장 / 닫기 ----------
  const handleSave = () => {
    if (saving || badYd) return;
    if (!isDirty) {
      close();
      return;
    }
    run(() => onSave?.(clean(rows), clean(initial)));
  };

  const onKeyDown = (e) => {
    if (!isSubmitEnter(e)) return;
    e.preventDefault();
    e.stopPropagation();
    handleSave();
  };

  const footer = (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] text-slate-500 min-w-0">
        {badYd ? <b className="text-red-600">YD 는 0보다 큰 숫자로 넣어 주세요.</b>
          : prefillDate && isDirty ? <b className="text-teal-700">간트에서 고른 {shortDate(prefillDate)} 출고 줄을 넣었어요 — [저장]하면 현황표에도 반영돼요.</b>
            : st.fullDone ? '출고 끝 — 이 컬러 출고 완료'
              : st.partialDone ? `부분 출고 ${st.doneCount}건 — 마지막이 나가면 '전체'로 체크` : '아직 출고 전'}
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={close}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50"
        >
          취소
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || badYd}
          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-[11px] font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700 disabled:opacity-50"
        >
          {saving ? '저장 중…' : '저장'}
        </button>
      </div>
    </div>
  );

  return (
    <PopoverShell
      anchorRect={anchorRect}
      width={560}
      title={`${order.orderNumber || '새 오더'} · ${color.name || '컬러'} 출고`}
      subtitle={order.inspectVendor ? `${order.inspectVendor} → ${order.customer || 'buyer'}` : (order.customer || undefined)}
      onClose={close}
      dirty={isDirty && !saving}
      onSaveDirty={handleSave}
      footer={footer}
    >
      <div className="p-3 space-y-2 outline-none" tabIndex={-1} data-autofocus onKeyDown={onKeyDown}>
        {rows.length === 0 ? (
          <p className="py-3 text-center text-[11px] text-slate-400">아직 출고 기록이 없어요. 아래 [출고 추가]로 넣어 주세요.</p>
        ) : (
          <OutEditRows
            rows={rows}
            kinds={SHIP_OUT_KINDS}
            unit="yd"
            accent="ship"
            badOf={ydBad}
            onUpdate={update}
            onToggleDone={toggleDone}
            onRemove={remove}
            autoNote="외관검사 LOT 가 모두 '출고완료'라 자동으로 체크한 줄이에요 — YD 를 채워 주세요."
          />
        )}

        <button
          type="button"
          onClick={add}
          className={`w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-dashed bg-white text-[11px] font-bold ${OUT_ACCENTS.ship.add}`}
        >
          <Plus className="w-3.5 h-3.5" /> 출고 추가 ({rows.length + 1}차)
        </button>

        {/* 합계 · bal. (출고 − 오더 YD — 현황표 칸 · 상세창과 같은 값, 입력하는 동안 바로) */}
        {(st.totalYd || color.orderYd) ? (
          <p className="text-[11px] text-slate-600">
            {st.totalYd ? <>출고 YD 합계 <b className="font-mono">{fmtKg(st.totalYd)}yd</b>{st.doneYd !== null && st.doneYd !== st.totalYd ? ` (체크한 출고 ${fmtKg(st.doneYd)}yd)` : ''}</> : '출고 YD 미입력'}
            {color.orderYd ? <span className="text-slate-500"> · 오더 {fmtKg(color.orderYd)}yd</span> : <span className="text-slate-400"> · 오더 YD 를 넣으면 bal. 을 알려 드려요</span>}
            <ShipBalText bal={bal} className="ml-1.5" />
          </p>
        ) : null}
        {(pp || repair) ? (
          <p className="text-[10px] text-slate-500">
            따로 (bal. 에 안 넣음):{pp ? ` pp ${pp}yd` : ''}{pp && repair ? ' ·' : ''}{repair ? ` 수선감 ${fmtKg(repair.yd)}yd${repair.auto ? '(자동)' : ''}` : ''}
          </p>
        ) : null}
        {overDone ? (
          <p className="flex items-start gap-1 px-2 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-800 leading-snug">
            <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
            <span>염색 완료 YD 보다 출고가 {fmtKg(overDone)}yd 많아요 — LOT 창 '완료 YD'를 확인해 주세요.</span>
          </p>
        ) : null}

        <p className="flex items-start gap-1 text-[10px] text-slate-500 leading-snug">
          <Info className="w-3 h-3 mt-px shrink-0" />
          <span>
            <b>전체</b> = 마지막 출고 (체크하면 이 컬러 출고 끝) · <b>부분</b> = 일부만 — 메모에 어떤 분인지 적어 주세요.
            체크 안 한 줄은 예상이에요 (bal. 괄호).
            {st.nextDate ? ` 다음 출고 예정 ${shortDate(st.nextDate)}.` : ''}
          </span>
        </p>
      </div>
    </PopoverShell>
  );
};

export default ShipPopover;
