import React, { useState } from 'react';
import { Ban, RotateCcw, Send } from 'lucide-react';
import { PopoverShell } from '../common/PopoverShell';
import { usePopoverSave } from '../common/usePopoverSave';
import { SKIP_TONE, REPAIR_RATE, REPAIR_MIN_YD } from '../../../constants/production';
import { isRepairSkipped, ppYdText, getRepairInfo } from '../../../utils/orderModel';
import { todayYmd, fmtKg } from '../../../utils/orderCalculations';

// ============================================================
// pp · 스와치 입력 창 (현황표 'pp · 스와치' 칸 — 대표님 결정 2026-12-20 엑셀 정리표 2차 ⑧)
// ------------------------------------------------------------
// 엑셀 'pp sample /yds · 수선감 /yds · bulk cfm swatch' 를 컬러마다:
// - pp sample: YD + 추가 YD ('7+3') · 보낸 날 — 오더 YD 와 따로 셈 (3차 출고 bal. 은 오더 YD 만, pp 는 옆에 참고)
// - 수선감: 비우면 자동 = 재요척(비우면 오더 YD) × 0.7% · 최소 10YD (3차 — orderModel.getRepairInfo), 적으면 그 값 · [↺ 자동으로]
//   오더 전체 '안 함'이면 진한 회색 안내 + [다시 진행]
// - bulk cfm swatch: 보낸 날
// - [보낸 날을 날짜가 빈 다른 컬러에도] — 같은 날 한 번에 보내는 일이 많아서 (이미 날짜가 있는 컬러는 그대로)
// - 바뀐 칸만 onSave(patch, { fillEmptyDates }) — patch: { ppSample?: {바뀐 칸}, repairYd?, bulkSwatch? }
//   (열어 둔 사이 다른 칸 변경을 덮어쓰지 않게 — 컨펌 창과 같은 규칙)
// - Enter = 저장, ESC / 바깥 클릭 = 닫기 — 저장 안 한 변경이 있으면 '변경사항이 있습니다' 창 (PopoverShell)
// props: order, color, anchorRect(null = 화면 가운데), onClose, onSave(patch, opts) => Promise<boolean>,
//        onSetRepairSkip(skip) => Promise<boolean> (수선감 '안 함' 켜고 끄기 — 오더 전체 · 바로 저장, 없으면 버튼 숨김)
// ============================================================

const INPUT_CLS = 'w-full min-w-0 px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400/60 focus:border-teal-400';

// YD 칸 글자 → 숫자 ('' = 비움 · 0 이하는 비움 · 숫자가 아니면 잘못)
const parseYd = (text) => {
  const t = String(text ?? '').replace(/,/g, '').trim();
  if (!t) return { value: null, bad: false };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return { value: null, bad: true };
  return { value: n > 0 ? n : null, bad: false };
};
const ydText = (v) => (v === null || v === undefined ? '' : String(v));

const toForm = (color) => ({
  ppYd: ydText(color?.ppSample?.yd),
  ppAdd: ydText(color?.ppSample?.addYd),
  ppSent: color?.ppSample?.sentDate || '',
  repair: ydText(color?.repairYd),
  swSent: color?.bulkSwatch?.sentDate || '',
});

// Enter 로 저장할지 (한글 조합 중 Enter · 버튼 · 체크 칸은 제외)
const isSubmitEnter = (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return false;
  if (e.nativeEvent.isComposing || e.keyCode === 229) return false;
  const tag = e.target?.tagName;
  return tag === 'INPUT' && e.target.type !== 'checkbox';
};

const Label = ({ children }) => <span className="text-[11px] font-bold text-slate-500">{children}</span>;

// 보낸 날 칸 + [오늘]
const SentDateInput = ({ value, onChange, title }) => (
  <div className="flex items-center gap-1.5">
    <input type="date" value={value} onChange={e => onChange(e.target.value)} className={INPUT_CLS} title={title} />
    {!value && (
      <button
        type="button"
        onClick={() => onChange(todayYmd())}
        className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-teal-300 bg-white text-[11px] font-bold text-teal-700 hover:bg-teal-50"
        title="오늘 보냄"
      >
        <Send className="w-3 h-3" /> 오늘
      </button>
    )}
  </div>
);

export const PpSwatchPopover = ({ order, color, anchorRect = null, onClose, onSave, onSetRepairSkip = null }) => {
  const [initial] = useState(() => toForm(color));
  const [form, setForm] = useState(() => toForm(color));
  const [fillOthers, setFillOthers] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
  const { saving, close, run } = usePopoverSave(onClose);

  if (!order || !color) return null;

  const repairSkipped = isRepairSkipped(order);
  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }));

  const ppYd = parseYd(form.ppYd);
  const ppAdd = parseYd(form.ppAdd);
  const repair = parseYd(form.repair);
  // 자동 수선감 (칸을 비웠을 때 값 — 직접 넣은 값은 빼고 계산)
  const autoRepair = getRepairInfo({ ...order, skipRepair: false }, { ...color, repairYd: null });
  const hasBad = ppYd.bad || ppAdd.bad || repair.bad;

  // 바뀐 칸만 (숫자는 값으로 비교 — '7' · '7.0' 같은 글자 차이는 안 바뀐 것)
  const patch = {};
  const pp = {};
  if (ppYd.value !== parseYd(initial.ppYd).value) pp.yd = ppYd.value;
  if (ppAdd.value !== parseYd(initial.ppAdd).value) pp.addYd = ppAdd.value;
  if (form.ppSent !== initial.ppSent) pp.sentDate = form.ppSent;
  if (Object.keys(pp).length) patch.ppSample = pp;
  if (repair.value !== parseYd(initial.repair).value) patch.repairYd = repair.value;
  if (form.swSent !== initial.swSent) patch.bulkSwatch = { sentDate: form.swSent };
  const isDirty = Object.keys(patch).length > 0;

  // 다른 컬러에도 넣을 수 있는 보낸 날 (새로 넣은 날짜만) — 날짜가 빈 다른 컬러 수
  const others = (order.colors || []).filter(c => c.id !== color.id && String(c.name || '').trim());
  const newPp = pp.sentDate ? others.filter(c => !c.ppSample?.sentDate).length : 0;
  const newSw = patch.bulkSwatch?.sentDate ? others.filter(c => !c.bulkSwatch?.sentDate).length : 0;
  const canFill = newPp > 0 || newSw > 0;

  const handleSave = () => {
    if (saving || hasBad) return;
    if (!isDirty) { close(); return; }
    run(() => onSave(patch, { fillEmptyDates: canFill && fillOthers }));
  };
  const onKeyDown = (e) => {
    if (!isSubmitEnter(e)) return;
    e.preventDefault();
    handleSave();
  };
  const toggleRepairSkip = async (on) => {
    if (!onSetRepairSkip || skipBusy || saving) return;
    setSkipBusy(true);
    try {
      await onSetRepairSkip(on);
    } finally {
      setSkipBusy(false);
    }
  };

  const total = ppYdText({ yd: ppYd.value, addYd: ppAdd.value });

  const footer = (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={close}
        disabled={saving}
        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
      >
        취소
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving || hasBad}
        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-[11px] font-bold shadow-sm hover:from-teal-700 hover:to-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {saving ? '저장 중…' : '저장'}
      </button>
    </div>
  );

  const subtitle = [order.articleNo, order.customer].filter(Boolean).join(' · ');

  return (
    <PopoverShell
      anchorRect={anchorRect}
      width={360}
      title={`${order.orderNumber || '새 오더'} · ${color.name || '컬러'} pp · 스와치`}
      subtitle={subtitle || undefined}
      onClose={close}
      dirty={isDirty && !saving}
      onSaveDirty={handleSave}
      footer={footer}
    >
      <div className="p-3 space-y-3 outline-none" tabIndex={-1} data-autofocus onKeyDown={onKeyDown}>
        {/* ---------- pp sample ---------- */}
        <section className="rounded-lg border border-slate-200 p-2.5 space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-extrabold text-slate-700">pp sample</span>
            <span className="text-[10px] text-slate-500">오더 YD 와 따로 셈</span>
            {total && <span className="ml-auto font-mono text-xs font-bold text-slate-800">{total}yd</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <Label>pp YD</Label>
              <input
                type="text" inputMode="decimal" value={form.ppYd} onChange={e => set('ppYd')(e.target.value)}
                placeholder="예: 7" className={`${INPUT_CLS} font-mono ${ppYd.bad ? 'border-red-400 bg-red-50' : ''}`}
              />
            </label>
            <label className="space-y-0.5">
              <Label>추가 YD</Label>
              <input
                type="text" inputMode="decimal" value={form.ppAdd} onChange={e => set('ppAdd')(e.target.value)}
                placeholder="예: 3 (7+3)" className={`${INPUT_CLS} font-mono ${ppAdd.bad ? 'border-red-400 bg-red-50' : ''}`}
              />
            </label>
          </div>
          <div className="space-y-0.5">
            <Label>보낸 날</Label>
            <SentDateInput value={form.ppSent} onChange={set('ppSent')} title="pp sample 보낸 날" />
          </div>
        </section>

        {/* ---------- 수선감 ---------- */}
        {repairSkipped ? (
          <section className={`rounded-lg border p-2.5 space-y-1.5 ${SKIP_TONE.box}`}>
            <p className="text-xs font-extrabold flex items-center gap-1.5"><Ban className="w-4 h-4" /> 이 오더는 수선감 안 함 (오더 전체)</p>
            {initial.repair && <p className="text-[11px] text-white/85">넣어 둔 수선감 {fmtKg(Number(initial.repair))}yd 는 그대로 남아 있어요.</p>}
            {onSetRepairSkip && (
              <button
                type="button"
                onClick={() => toggleRepairSkip(false)}
                disabled={skipBusy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/60 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-wait"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {skipBusy ? '바꾸는 중…' : '다시 진행'}
              </button>
            )}
          </section>
        ) : (
          <section className="rounded-lg border border-slate-200 p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-700">수선감</span>
              <span className="text-[10px] text-slate-500">바이어에게 같이 보내는 수선용 원단</span>
              {onSetRepairSkip && (
                <button
                  type="button"
                  onClick={() => toggleRepairSkip(true)}
                  disabled={skipBusy}
                  title="이 오더는 수선감을 안 줘요 (모든 컬러 — 바로 저장, 칸은 진한 회색 '안 함')"
                  className="ml-auto shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-300 bg-white text-[10px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-wait"
                >
                  <Ban className="w-3 h-3" /> {skipBusy ? '바꾸는 중…' : '이 오더는 수선감 안 함'}
                </button>
              )}
            </div>
            <label className="grid grid-cols-[76px_1fr_auto] items-center gap-2">
              <Label>수선감 YD</Label>
              <input
                type="text" inputMode="decimal" value={form.repair} onChange={e => set('repair')(e.target.value)}
                placeholder={autoRepair ? `자동 ${fmtKg(autoRepair.yd)}` : '예: 10'}
                className={`${INPUT_CLS} font-mono ${repair.bad ? 'border-red-400 bg-red-50' : ''}`}
              />
              {String(form.repair).trim() && autoRepair ? (
                <button
                  type="button"
                  onClick={() => set('repair')('')}
                  title={`자동 값(${fmtKg(autoRepair.yd)}yd)으로 — 칸을 비워요`}
                  className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-md border border-slate-300 bg-white text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="w-3 h-3" /> 자동
                </button>
              ) : <span />}
            </label>
            <p className="text-[10px] text-slate-500 leading-snug">
              {autoRepair
                ? <>비우면 자동 <b className="font-mono text-slate-700">{fmtKg(autoRepair.yd)}yd</b> = {color.requiredYd ? '재요척' : '오더'} {fmtKg(autoRepair.base)}yd × {fmtKg(REPAIR_RATE * 100)}% (최소 {REPAIR_MIN_YD}yd)</>
                : <>오더 YD 를 넣으면 비워 둘 때 자동으로 계산해요 ({color.requiredYd ? '재요척' : '오더 YD'} × {fmtKg(REPAIR_RATE * 100)}% · 최소 {REPAIR_MIN_YD}yd).</>}
            </p>
          </section>
        )}

        {/* ---------- bulk cfm swatch ---------- */}
        <section className="rounded-lg border border-slate-200 p-2.5 space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-extrabold text-slate-700">bulk swatch</span>
            <span className="text-[10px] text-slate-500">본 생산 원단 컨펌 스와치</span>
          </div>
          <div className="space-y-0.5">
            <Label>보낸 날</Label>
            <SentDateInput value={form.swSent} onChange={set('swSent')} title="bulk cfm swatch 보낸 날" />
          </div>
        </section>

        {hasBad && <p className="text-[11px] font-bold text-red-600">YD 칸에는 숫자만 넣어 주세요.</p>}

        {canFill && (
          <label className="flex items-start gap-2 px-2 py-1.5 rounded-lg border border-teal-200 bg-teal-50 cursor-pointer select-none">
            <input type="checkbox" checked={fillOthers} onChange={e => setFillOthers(e.target.checked)} className="mt-0.5 w-3.5 h-3.5 accent-teal-600" />
            <span className="text-[11px] text-teal-900 leading-snug">
              보낸 날을 날짜가 빈 다른 컬러에도 넣기
              <span className="block text-[10px] text-teal-700">
                {[newPp ? `pp ${newPp}컬러` : '', newSw ? `스와치 ${newSw}컬러` : ''].filter(Boolean).join(' · ')} — 이미 날짜가 있는 컬러는 그대로
              </span>
            </span>
          </label>
        )}
      </div>
    </PopoverShell>
  );
};

export default PpSwatchPopover;
