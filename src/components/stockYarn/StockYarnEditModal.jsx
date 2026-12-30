import React, { useId, useMemo, useState } from 'react';
import { X, Plus, Trash2, Save, Link2Off, PackageCheck } from 'lucide-react';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { useGuardedModal } from '../../hooks/useGuardedModal';
import { isWideScreen } from '../../hooks/useWideScreen';
import { StatusSelect } from '../order/common/StatusSelect';
import { YARN_ORDER_STATUSES } from '../../constants/production';
import { extensionLine } from '../../utils/devFlowModel';
import { shortDate, todayYmd, fmtKg } from '../../utils/orderCalculations';
import {
  makeArrival, makeBlankStockYarn, normalizeStockYarn, mergeStock, stockEditOptions,
  stockStatusOf, stockArrivedKg, isStockPartial, withStockStatus, stockLinksOf, stockAllocation, stockSnapshot,
} from '../../utils/stockYarnModel';

// ============================================================
// 비축사 입력 창 (생산 ▾ 비축사 · 홈 대시보드 — 대표님 요청 2026-12-20)
//  사종 · 컬러 · 원사처 · 발주 kg · 발주일 · 입고 예정일 · 상태(발주대기 · 발주완료 · 입고완료 · 중지) · 용도 · 메모
//  + 입고 기록 (부분 입고 — 합이 발주 kg 이상이면 저장할 때 입고완료)
//  + 연결된 오더 (오더 원사 창 [비축사에서 가져오기]로 연결 · 여기서는 보기 · 연결 풀기)
//  + 지난 연장 (입고 예정)
//  stockId: 비축사 id (없으면 새 비축사) — 홈과 비축사 화면이 같은 것만 넘기면 됨 (저장 · 삭제 · 풀기 · 제안 목록은 여기서, 2026-12-30)
//  · 창을 연 사이 다른 곳(홈 상태 드롭다운 · 연장 · 다른 PC)에서 바뀐 칸은 창에도 바로 들어옴 — 여기서 고친 칸은 그대로 (stockYarnModel.mergeStock)
//    같은 칸을 둘 다 고쳤으면 저장할 때 물음
//  · 연결된 order# 누르기: PC 는 창을 그대로 두고 감 (화면 탭으로 돌아오면 적던 그대로) · 휴대폰은 저장 안 한 변경을 먼저 물음
//  팝업 규약: ModalBackdrop · 닫을 때 '저장할까요?' (useGuardedModal + UnsavedChangesDialog)
// ============================================================
const inputCls = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-teal-500';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';
const cellCls = 'w-full border border-slate-200 rounded px-2 py-1 text-sm bg-white outline-none focus:ring-2 focus:ring-teal-500';

export const StockYarnEditModal = ({
  stockId = null, stockYarns = [], orders = [], yarnLibrary = [], yarnSuppliers = [], stockActions, onOpenOrder, onClose,
}) => {
  const uid = useId();
  const today = todayYmd();
  const isNew = !stockId;
  const stored = isNew ? null : stockYarns.find(s => String(s.id) === String(stockId)) || null;
  const [draft, setDraft] = useState(() => (stored ? normalizeStockYarn(stored) : makeBlankStockYarn(today)));
  const [base, setBase] = useState(draft);     // 이 창이 기준으로 삼은 저장소 값
  const [seen, setSeen] = useState(stored);    // 마지막으로 본 저장소 문서
  if (stored && stored !== seen) {
    setSeen(stored);
    const now = normalizeStockYarn(stored);
    const { stock, clashes } = mergeStock(draft, base, now);
    if (clashes.length === 0) { setDraft(stock); setBase(now); } // 같은 칸을 둘 다 고쳤으면 그대로 두고 저장할 때 물음
  }
  const [busy, setBusy] = useState(false);
  const { doSave, requestClose, requestLeave, dialogProps } = useGuardedModal(stockSnapshot(draft), {
    base: () => stockSnapshot(base),
    onSave: async () => {
      setBusy(true);
      try { return await stockActions?.saveStock?.(draft, { before: base }); } finally { setBusy(false); }
    },
    onClose,
  });
  const { yarnNameOptions, vendorOptions } = useMemo(
    () => stockEditOptions({ yarnLibrary, yarnSuppliers, stockYarns }),
    [yarnLibrary, yarnSuppliers, stockYarns],
  );

  const status = stockStatusOf(draft);
  const arrived = stockArrivedKg(draft);
  const partial = isStockPartial(draft);
  const links = useMemo(() => (isNew ? [] : stockLinksOf(orders, draft.id)), [orders, draft.id, isNew]);
  const alloc = stockAllocation(draft, links);

  const set = (patch) => setDraft(prev => ({ ...prev, ...patch }));
  const setArrival = (id, patch) => set({ arrivals: draft.arrivals.map(a => (a.id === id ? { ...a, ...patch } : a)) });
  const addArrival = () => set({ arrivals: [...draft.arrivals, makeArrival(today)] });
  const removeArrival = (id) => set({ arrivals: draft.arrivals.filter(a => a.id !== id) });

  const save = async () => { if (await doSave()) onClose(); };
  const remove = async () => { if (await stockActions?.deleteStock?.(draft.id)) onClose(); };
  const openOrder = (orderNumber) => {
    if (isWideScreen()) onOpenOrder?.(orderNumber);
    else requestLeave(() => onOpenOrder?.(orderNumber));
  };

  const nameList = `${uid}-names`;
  const vendorList = `${uid}-vendors`;

  return (
    <>
      <ModalBackdrop className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3" onClose={requestClose}>
        <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-emerald-600" /> {isNew ? '새 비축사' : '비축사'}
                {partial && <span className="text-xs font-extrabold px-1.5 py-0.5 rounded border border-dashed border-emerald-300 bg-emerald-50 text-emerald-800">부분 입고</span>}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">오더 없이 미리 발주한 원사 — 오더 원사 창 [비축사에서 가져오기]로 오더에 연결하면 상태 · 입고 예정일이 따라가요</p>
            </div>
            <button aria-label="닫기" title="닫기" type="button" onClick={requestClose} className="p-1.5 hover:bg-slate-100 rounded-lg shrink-0"><X className="w-5 h-5 text-slate-400" /></button>
          </div>

          <div className="p-4 space-y-4 overflow-y-auto">
            <datalist id={nameList}>{yarnNameOptions.map(n => <option key={n} value={n} />)}</datalist>
            <datalist id={vendorList}>{vendorOptions.map(v => <option key={v} value={v} />)}</datalist>

            {/* 기본 칸 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="col-span-2">
                <label className={labelCls} htmlFor={`${uid}-name`}>사종 <span className="text-red-500">*</span></label>
                <input id={`${uid}-name`} value={draft.name} onChange={e => set({ name: e.target.value })} list={nameList} placeholder="예: Merino 2/48" className={`${inputCls} font-bold`} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${uid}-color`}>컬러 · 로트</label>
                <input id={`${uid}-color`} value={draft.color} onChange={e => set({ color: e.target.value })} placeholder="예: NAVY · 원사 로트" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${uid}-vendor`}>원사처</label>
                <input id={`${uid}-vendor`} value={draft.vendor} onChange={e => set({ vendor: e.target.value })} list={vendorList} placeholder="원사처" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${uid}-kg`}>발주 kg</label>
                <input id={`${uid}-kg`} type="number" min="0" step="0.1" value={draft.orderKg} onChange={e => set({ orderKg: e.target.value })} placeholder="kg" className={`${inputCls} font-mono text-right`} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${uid}-odate`}>발주일</label>
                <input id={`${uid}-odate`} type="date" value={draft.orderDate} onChange={e => set({ orderDate: e.target.value })} className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls} htmlFor={`${uid}-edate`}>입고 예정일</label>
                <input id={`${uid}-edate`} type="date" value={draft.expectedDate} onChange={e => set({ expectedDate: e.target.value })}
                  className={`${inputCls} font-mono ${draft.expectedDate && draft.expectedDate < today && ['waiting', 'ordered'].includes(status) ? 'border-red-400 bg-red-50' : ''}`} />
              </div>
              <div>
                <span className={labelCls}>상태</span>
                <StatusSelect value={status} options={YARN_ORDER_STATUSES} onChange={s => setDraft(prev => withStockStatus(prev, s))} size="md" instant={false} ariaLabel="비축사 상태" />
              </div>
              <div className="col-span-2">
                <label className={labelCls} htmlFor={`${uid}-purpose`}>용도</label>
                <input id={`${uid}-purpose`} value={draft.purpose} onChange={e => set({ purpose: e.target.value })} placeholder="예: PW1060 메인 대비 · 여러 오더 공용" className={inputCls} />
              </div>
              <div className="col-span-2">
                <label className={labelCls} htmlFor={`${uid}-notes`}>메모</label>
                <input id={`${uid}-notes`} value={draft.notes} onChange={e => set({ notes: e.target.value })} placeholder="메모" className={inputCls} />
              </div>
            </div>

            {/* 입고 기록 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-green-800">입고 기록 <span className="font-normal text-xs text-slate-500">(부분 입고 — 들어온 만큼 한 줄씩)</span></span>
                <span className="text-xs font-bold text-slate-600">
                  입고 <span className="font-mono">{fmtKg(arrived) || 0}</span> / <span className="font-mono">{fmtKg(draft.orderKg) || '?'}</span>kg
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-green-50 text-xs font-bold text-slate-600">
                      <th className="w-[150px] px-2 py-1.5 text-left">입고일</th>
                      <th className="w-[120px] px-2 py-1.5 text-left">kg</th>
                      <th className="px-2 py-1.5 text-left">메모</th>
                      <th className="w-10 px-2 py-1.5"><span className="sr-only">삭제</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.arrivals.length === 0 && (
                      <tr><td colSpan={4} className="px-3 py-3 text-center text-xs text-slate-400">아직 입고 기록이 없어요 — 들어오면 [입고 기록 추가]</td></tr>
                    )}
                    {draft.arrivals.map(a => (
                      <tr key={a.id} className="border-t border-slate-100">
                        <td className="px-1.5 py-1"><input type="date" value={a.date} onChange={e => setArrival(a.id, { date: e.target.value })} className={`${cellCls} font-mono`} aria-label="입고일" /></td>
                        <td className="px-1.5 py-1"><input type="number" min="0" step="0.1" value={a.kg} onChange={e => setArrival(a.id, { kg: e.target.value })} className={`${cellCls} font-mono text-right`} aria-label="입고 kg" /></td>
                        <td className="px-1.5 py-1"><input value={a.memo} onChange={e => setArrival(a.id, { memo: e.target.value })} placeholder="예: 1차 입고분" className={cellCls} aria-label="입고 메모" /></td>
                        <td className="px-1.5 py-1 text-center">
                          <button type="button" onClick={() => removeArrival(a.id)} className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50" title="이 입고 줄 삭제"><Trash2 className="w-4 h-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={addArrival} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-teal-400 bg-white text-teal-700 text-xs font-bold hover:bg-teal-50">
                  <Plus className="w-3.5 h-3.5" /> 입고 기록 추가
                </button>
                <span className="text-xs text-slate-500">입고 합이 발주 kg 이상이 되면 저장할 때 '입고완료'로 바뀌어요</span>
              </div>
            </div>

            {/* 연결된 오더 */}
            {!isNew && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-700">연결된 오더 <span className="font-mono">{links.length}</span></span>
                  {links.length > 0 && (
                    <span className="text-xs font-bold text-slate-600">
                      나눔 <span className="font-mono">{fmtKg(alloc.used) || 0}</span>kg
                      {alloc.remain !== null && <> · 남음 <span className={`font-mono ${alloc.remain < 0 ? 'text-red-600' : ''}`}>{fmtKg(alloc.remain) || 0}</span>kg</>}
                    </span>
                  )}
                </div>
                {links.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    아직 연결된 오더가 없어요 — 생산 현황에서 오더 원사 칸을 눌러 [비축사에서 가져오기]로 연결해요.
                  </p>
                ) : (
                  <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {links.map(l => (
                      <li key={`${l.order.id}_${l.row.id}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                        <button type="button" onClick={() => openOrder(l.order.orderNumber)} className="font-mono font-extrabold text-slate-800 hover:text-blue-700 hover:underline">{l.order.orderNumber}</button>
                        <span className="font-mono text-xs font-bold text-emerald-700">{l.order.articleNo}</span>
                        <span className="text-xs text-slate-500 truncate">{l.order.customer}</span>
                        <span className="ml-auto font-mono text-xs font-bold text-slate-700">{l.kg ? `${fmtKg(l.kg)}kg` : 'kg 미정'}</span>
                        <button type="button" onClick={() => stockActions?.unlinkOrder?.(draft.id, l.order.id)} className="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold text-slate-500 hover:text-red-600 hover:bg-red-50" title="이 오더 연결 풀기 (사종 줄은 지금 값 그대로)">
                          <Link2Off className="w-3.5 h-3.5" /> 풀기
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* 지난 연장 */}
            {(draft.expectHistory || []).length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-xs font-bold text-slate-500 mb-0.5">입고 예정 연장 {draft.expectHistory.length}회</div>
                <ul className="space-y-0.5">
                  {draft.expectHistory.map((e, i) => <li key={e.id || i} className="text-xs text-slate-600">· {extensionLine(e)}</li>)}
                </ul>
              </div>
            )}
            {(draft.events || []).length > 0 && (
              <p className="text-xs text-slate-500">
                상태 기록: {draft.events.map(e => `${YARN_ORDER_STATUSES.find(s => s.key === e.status)?.label || e.status} ${shortDate(e.date)}`).join(' → ')}
              </p>
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center gap-2 shrink-0">
            {!isNew && (
              <button type="button" onClick={remove}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50">
                <Trash2 className="w-3.5 h-3.5" /> 삭제
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={requestClose} className="px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200">취소</button>
              <button type="button" onClick={save} disabled={busy}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-cyan-600 rounded-lg hover:from-teal-700 hover:to-cyan-700 disabled:opacity-50">
                <Save className="w-3.5 h-3.5" /> {busy ? '저장 중…' : '저장'}
              </button>
            </div>
          </div>
        </div>
      </ModalBackdrop>

      <UnsavedChangesDialog {...dialogProps} message="저장하지 않은 변경이 있어요. 저장할까요?" />
    </>
  );
};

export default StockYarnEditModal;
