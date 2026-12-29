import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Package, Trash2, Plus, Search, Link2, RotateCcw,
  ClipboardList, Factory, Palette, History, FilePlus2, Pencil, Flag,
  FileText, Award, XCircle, ClipboardCheck, Tags, Lock,
} from 'lucide-react';
import {
  ORDER_STEPS, PROGRESS_STATUS_COLORS, PROGRESS_STATUS_OPTIONS, getStatusLabel, PROCESS_THEME,
  COLOR_STAGES, ORDER_STATUSES, ORDER_STATUS_COLORS, ORDER_KINDS, SKIP_ITEMS,
  PROVISIONAL_DUE_STEPS, PROVISIONAL_STATES, GREIGE_OUT_KINDS, TEST_REPORT_STATUSES, BRAND_CONFIRM_STATUSES,
  INSPECTION_STATUSES, DYE_METHODS, CLOSING_ITEMS, YARN_ORDER_STATUSES, YARN_DYEING_KEY, DONE_TONE, SKIP_TONE, ROW_TONES, getStepDefs,
  SHIP_OUT_KINDS, REPAIR_RATE, REPAIR_MIN_YD,
} from '../../constants/production';
import {
  getWorkKg, isWorkKgManual, getLossRate, getOrderTotals, isStepUsed, getKnittingEstimatedEnd, getEndShift,
  getLotOverview, getLotsStatus, getTrackEvent, getTestLines, hasPpSwatchData, isRepairSkipped, getDyeRemain, explainDyeRemain, getGreigeBalance,
  getColorStage, getDday, colorHasData, collectVendorOptions,
  getProvisionalDueInfo, describeProvisionalDue, describeStepCurrent, isDropClosed, getGreigeState,
  getEffectiveInspection, getRoundStatusDate, getDyeYield, isPieceDyed, getClosingState, isClosingPending,
  isClosingOutstanding, getCompleteCheck,
  getYarnState, getYarnRowInfo, canUseYarnDyeing,
  getOrderKind, getOrderKindMeta, isItemMissing, isSheetMissing,
  isStepSkipped, isStepSkippedByStock, isConfirmSkipped, isInspectionSkipped, isSkipOn, getColorRowTone, getColorDoneFlags, isGreigeDone,
  FABRIC_SPEC_SOURCE_LABELS,
  getShipState, getShipBalance, getShipOverDone, getOrderKgInfo, getRepairInfo, getDyeDoneBalance,
  describeOrderKg, describeDyeDone,
} from '../../utils/orderModel';
import { YarnDyeChip } from './common/YarnDyeChip';
import { OrderKindChip } from './common/OrderKindChip';
import { SkipChip, StockSkipChip, StepSkipChip } from './common/SkipChip';
import { YarnPopover } from './sheet/YarnPopover';
import { QcResultSection } from './common/QcResultSection';
import { shortDate, shortDateYear, isYmd, toNumberOrNull, fmtKg, todayYmd } from '../../utils/orderCalculations';
import { CHANGE_ACTIONS } from '../../utils/auditLog';
import { PartnerPickerModal } from '../common/PartnerPickerModal';
import { ModalBackdrop } from '../common/ModalBackdrop';
import { ConfirmPopover } from './sheet/ColorPopovers';
import { ProcessPopover } from './sheet/ProcessPopover';
import { ProvisionalDuePopover } from './sheet/ProvisionalDuePopover';
import { GreigeOutPopover } from './sheet/GreigeOutPopover';
import { BalText, GreigeBalText, ShipBalText } from './common/CellLine';
import { OutCheckList } from './common/OutLines';
import { RecalcButton, DoneQty } from './common/QtyLines';
import { AUTO_BORDER, AUTO_FILL } from '../common/autoCellStyle';
import { ShipPopover } from './sheet/ShipPopover';
import { InspectionPopover } from './sheet/InspectionPopover';
import { StatusSelect } from './common/StatusSelect';

// GRUBIG ERP - 생산 오더 상세창 (v8: 엑셀형 현황표)
// ------------------------------------------------------------
// - 모바일에서는 이 창이 유일한 편집 화면 → 한 열 폼, 칸마다 바로 저장
// - 입력 규칙은 현황표와 같음: 글자/숫자 = blur·Enter 확정, Esc 취소 / 날짜 = 고르는 즉시 / 체크 = 즉시
// - 모든 저장은 actions(useOrder 의 orderActions)로만 한다 (Firestore 직접 호출 금지)
// - 섹션: (설계서 샘플 오더면 맨 위에 설계서 — 설계서 없는 신제품이면 [새 설계서 작성] · [작성 중인 설계서 연결])
//         ① 기본정보(+ 구분 · 선염/후염) ② 가납기 ③ 공정 일정 ④ 컬러(후염이면 맨 위에 오더 생지 출고)
//         ④-2 마무리(원사재고정리 · EZTEX 재고정리 · EZTEX 종결) ⑤ 변경 이력 ⑥ 등록/수정 시각
// - 구분(메인 · 신제품 · 재샘플 — 2026-10-19): 새 줄만 고름, 저장된 오더는 [구분 바꾸기](사유)로만 (창은 OrderListPage)

// ============================================================
// 0. 공통 스타일 / 작은 부품
// ============================================================
// 모바일(iOS)은 16px 미만 입력칸에 포커스하면 화면이 확대되므로 모바일만 text-base
// 개별 칸에서 글자색·여백을 바꿀 땐 '!' 접두어(예: !text-teal-700)로 덮어씀
// 칸 모양 + 색 (색은 따로 — 자동 값 칸 파랑과 겹치지 않게, 한 칸에 bg 가 두 개면 어느 쪽이 이길지 몰라요)
const INPUT_SHAPE = 'w-full min-w-0 border rounded-lg px-2.5 py-1.5 text-base md:text-sm outline-none focus:ring-2 focus:ring-teal-400/60 focus:border-teal-400 placeholder:normal-case';
const INPUT_CLS = `${INPUT_SHAPE} border-slate-200 text-slate-800 bg-white placeholder:text-slate-300 placeholder:font-normal`;
// 자동 계산 값 칸 — 하늘색 바탕 + 진한 파랑 굵게 (ERP 전체 '자동 계산 칸은 파랑' — common/autoCellStyle, 2026-12-20 검토)
const INPUT_AUTO_CLS = `${INPUT_SHAPE} ${AUTO_BORDER} ${AUTO_FILL} text-sky-800 font-bold`;
const BTN_SUB = 'inline-flex items-center gap-1 shrink-0 bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 hover:text-teal-700 px-2 py-1 rounded-md text-[11px] font-bold';

const orderStatusCls = (key) => {
  const c = ORDER_STATUS_COLORS[key] || ORDER_STATUS_COLORS.active;
  return `${c.bg} ${c.text} ${c.border}`;
};

// ISO 문자열 / Firestore Timestamp → '2026. 9. 28. 오후 3:10:00'
const fmtTs = (ts) => {
  if (!ts) return '-';
  const d = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('ko-KR');
};

// 연도를 한 자리씩 타이핑하는 중(0002-…)은 확정하지 않음
const isFullYmd = (v) => isYmd(v) && Number(String(v).slice(0, 4)) >= 1900;

const Field = ({ label, hint, className = '', children }) => (
  <div className={`min-w-0 ${className}`}>
    <div className="text-[11px] font-bold text-slate-500 mb-1">{label}</div>
    {children}
    {hint && <div className="text-[10px] text-slate-400 mt-0.5">{hint}</div>}
  </div>
);

const Section = ({ icon: Icon, title, right, children }) => (
  <section>
    <div className="flex items-center justify-between gap-x-2 gap-y-1 flex-wrap mb-2">
      <h4 className="text-sm font-extrabold text-slate-700 flex items-center gap-1.5">
        <Icon className="w-4 h-4 text-teal-600" />{title}
      </h4>
      {right}
    </div>
    {children}
  </section>
);

// 세그먼트 버튼 (메인/샘플, 오더 상태, 공정 상태). 같은 값 클릭은 무시
const Segment = ({ options, value, onChange, colorOf }) => (
  <div className="flex flex-wrap gap-1">
    {options.map(o => {
      const active = o.key === value;
      return (
        <button
          key={o.key}
          type="button"
          onClick={() => { if (!active) onChange(o.key); }}
          className={`px-2.5 py-1 rounded-md border text-xs font-bold transition-colors ${
            active ? colorOf(o.key) : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600 hover:border-slate-300'
          }`}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

// 납기 D-day 뱃지 (지남=빨강 깜빡임, 오늘=D-Day, 7일 이내 빨강, 14일 이내 주황, 그 외 회색)
export const DdayBadge = ({ dueDate, className = '' }) => {
  const d = getDday(dueDate);
  if (d === null) return null;
  let text = `D-${d}`;
  let cls = 'bg-slate-100 text-slate-500 border-slate-200';
  if (d < 0) { text = `D+${-d}`; cls = 'bg-red-600 text-white border-red-600 animate-pulse'; }
  else if (d === 0) { text = 'D-Day'; cls = 'bg-red-100 text-red-700 border-red-300'; }
  else if (d <= 7) cls = 'bg-red-50 text-red-600 border-red-200';
  else if (d <= 14) cls = 'bg-orange-50 text-orange-600 border-orange-200';
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-extrabold font-mono whitespace-nowrap ${cls} ${className}`}
      title={`납기 ${dueDate}`}
    >
      {text}
    </span>
  );
};

// ============================================================
// 1. 입력 칸 (현황표와 같은 규칙)
// ------------------------------------------------------------
//  draft 는 "편집 중일 때만" 존재 (null = 편집 안 함 → 바깥 값을 그대로 표시)
//  → 외부 값이 바뀌어도 effect 로 맞출 필요 없음
// ============================================================

// 글자 칸: blur / Enter 확정, Esc 취소. multiline 은 Enter = 줄바꿈, Ctrl·⌘+Enter = 확정
// refocusOnFail: onCommit 이 false 를 돌려주면(중복 order# 등) 입력값을 살려 다시 편집 상태로
const TextInput = ({
  value, onCommit, multiline = false, rows = 2, placeholder = '', className = '',
  list, autoFocus = false, refocusOnFail = false,
}) => {
  const [draft, setDraft] = useState(null);
  const cancelRef = useRef(false);
  const elRef = useRef(null);
  const current = value === null || value === undefined ? '' : String(value);
  const shown = draft ?? current;

  const handleBlur = () => {
    const v = draft;
    const cancelled = cancelRef.current;
    cancelRef.current = false;
    setDraft(null);
    if (cancelled || v === null || v === current) return;
    const res = onCommit(v);
    if (!refocusOnFail) return;
    Promise.resolve(res).then(ok => {
      // 빈칸이 거절된 경우(저장된 order# 비우기)는 살릴 글자가 없으니 원래 값으로 되돌림
      if (ok !== false || !v.trim()) return;
      setDraft(v);
      elRef.current?.focus();
    });
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;   // 한글 조합 중 Enter 무시
    if (e.key === 'Escape') {
      if (draft === null) return;            // 고친 게 없으면 ESC 는 창 닫기로 넘김
      e.stopPropagation();
      cancelRef.current = true;
      e.currentTarget.blur();
      return;
    }
    if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  if (multiline) {
    return (
      <textarea
        ref={elRef}
        value={shown}
        rows={rows}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={e => setDraft(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`${INPUT_CLS} resize-y leading-snug ${className}`}
      />
    );
  }
  return (
    <input
      ref={elRef}
      type="text"
      value={shown}
      list={list}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={e => setDraft(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={`${INPUT_CLS} ${className}`}
    />
  );
};

// 숫자 칸: 콤마 허용, 빈칸 확정 = null, 이상한 값(글자·음수)은 원래 값으로 되돌림
// auto: 자동 계산 값을 쓰는 칸 (파랑 — 비어서 placeholder '= 12' 를 쓰거나, 계산해 넣은 값)
const NumberInput = ({ value, onCommit, placeholder = '', className = '', suffix = '', min = 0, auto = false }) => {
  const [draft, setDraft] = useState(null);
  const cancelRef = useRef(false);
  const cur = toNumberOrNull(value);
  const shown = draft ?? (cur === null ? '' : fmtKg(cur));

  const handleBlur = () => {
    const v = draft;
    const cancelled = cancelRef.current;
    cancelRef.current = false;
    setDraft(null);
    if (cancelled || v === null) return;
    const raw = v.trim();
    const next = raw === '' ? null : toNumberOrNull(raw);
    if (raw !== '' && (next === null || next < min)) return;
    if (next === cur) return;
    onCommit(next);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (draft === null) return;
      e.stopPropagation();
      cancelRef.current = true;
      e.currentTarget.blur();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="decimal"
        value={shown}
        placeholder={placeholder}
        onChange={e => setDraft(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`${auto ? INPUT_AUTO_CLS : INPUT_CLS} font-mono text-right ${suffix ? 'pr-12' : ''} ${className}`}
      />
      {suffix && (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">
          {suffix}
        </span>
      )}
    </div>
  );
};

// 날짜 칸: 올바른 날짜가 되는 즉시 확정. 지우기(빈값)는 입력 중 오작동을 막기 위해 blur 때 확정
// (iOS 는 빈 날짜 칸 높이가 줄어들어 min-h 지정)
const DateInput = ({ value, onCommit, className = '' }) => {
  const [draft, setDraft] = useState(null);
  const current = value || '';
  const shown = draft ?? current;

  const handleChange = (e) => {
    const v = e.target.value;
    if (isFullYmd(v)) {
      setDraft(null);
      if (v !== current) onCommit(v);
      return;
    }
    setDraft(v);
  };

  const handleBlur = () => {
    if (draft === null) return;
    const v = draft;
    setDraft(null);
    if (v === '' && current) onCommit('');
  };

  return (
    <input
      type="date"
      value={shown}
      onChange={handleChange}
      onBlur={handleBlur}
      className={`${INPUT_CLS} min-h-[38px] md:min-h-0 ${className}`}
    />
  );
};

// 체크 칸: 클릭 즉시 확정
const CheckInput = ({ checked, onChange, label }) => (
  <label className="inline-flex items-center gap-1.5 shrink-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 cursor-pointer select-none hover:bg-slate-50">
    <input
      type="checkbox"
      className="w-4 h-4 accent-teal-600"
      checked={!!checked}
      onChange={e => onChange(e.target.checked)}
    />
    {label}
  </label>
);

// ------------------------------------------------------------
// article# 칸: 직접 입력 + 원단 보관함 자동완성 (최대 8개)
//  - 목록에서 고르면 setFabric (article#·detail·gsm·폭 채움 + 연결)
//  - 그냥 확정하면 article# 글자만 저장
//  - ↑↓ 로 고르고 Enter 로 선택. 아무것도 안 골랐으면 Enter = 입력한 글자 확정
// ------------------------------------------------------------
const ArticleInput = ({ value, linked, savedFabrics, onCommitText, onPickFabric }) => {
  const [draft, setDraft] = useState(null);
  const [hi, setHi] = useState(-1);
  const cancelRef = useRef(false);
  const inputRef = useRef(null);
  const current = value || '';
  const shown = draft ?? current;
  const query = (draft ?? '').trim().toLowerCase();

  const matches = useMemo(() => {
    if (!query) return [];
    return (savedFabrics || [])
      .filter(f => [f.article, f.itemName].some(v => String(v || '').toLowerCase().includes(query)))
      .slice(0, 8);
  }, [query, savedFabrics]);

  const open = draft !== null && matches.length > 0;
  const hiIdx = Math.min(hi, matches.length - 1);

  const pick = (fabric) => {
    cancelRef.current = true;
    setDraft(null);
    setHi(-1);
    onPickFabric(fabric);
    inputRef.current?.blur();
  };

  const handleBlur = () => {
    const v = draft;
    const cancelled = cancelRef.current;
    cancelRef.current = false;
    setDraft(null);
    setHi(-1);
    if (cancelled || v === null) return;
    const t = v.trim();
    if (t !== current) onCommitText(t);
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (open && e.key === 'ArrowDown') {
      e.preventDefault();
      setHi(Math.min(hiIdx + 1, matches.length - 1));
      return;
    }
    if (open && e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(Math.max(hiIdx - 1, 0));
      return;
    }
    if (e.key === 'Escape') {
      if (draft === null) return;
      e.stopPropagation();
      cancelRef.current = true;
      e.currentTarget.blur();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && hiIdx >= 0) pick(matches[hiIdx]);
      else e.currentTarget.blur();
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={shown}
        placeholder="article# 입력 또는 원단 검색"
        onChange={e => { setDraft(e.target.value); setHi(-1); }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`${INPUT_CLS} font-mono ${linked ? 'pr-8' : ''}`}
      />
      {linked && (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-teal-500" title="원단 보관함 품번과 연결됨">
          <Link2 className="w-3.5 h-3.5" />
        </span>
      )}
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto py-1">
          {matches.map((f, i) => (
            <div
              key={f.id || `${f.article}_${i}`}
              onMouseDown={e => { e.preventDefault(); pick(f); }}
              className={`px-2.5 py-1.5 cursor-pointer flex items-baseline gap-2 min-w-0 ${i === hiIdx ? 'bg-teal-50' : 'hover:bg-slate-50'}`}
            >
              <span className="font-mono text-xs font-bold text-slate-800 shrink-0">{f.article || '-'}</span>
              <span className="text-[11px] text-slate-500 truncate">{f.itemName}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 끝난 상자 색 — 현황표 끝난 칸과 같은 규칙 (대표님 결정 2026-12-29): 진행 중인 오더 = 진한 회색('안 함'과 같은 색) · 완료된 오더 = 옅은 회색
const doneBox = (order) => (order.status === 'completed' ? `${DONE_TONE.cell} border-slate-300` : SKIP_TONE.box);

// ============================================================
// 2. 공정 줄 (원사 ~ 이화학검사 + 추가 공정, 오더 단위 일정 한 세트)
//    줄을 누르면 현황표·간트와 같은 공정 입력 창 (예상 시작/종료일 · 기록 · 상태 · 기계별 생산량)
//    상태는 줄 안 드롭다운으로 바로 바꿈
// ============================================================
const StepRow = ({ meta, step, order, stepDefs = null, onOpen, onStatus }) => {
  const theme = PROCESS_THEME[meta.key] || PROCESS_THEME.custom;
  const used = isStepUsed(step);
  const status = step.status || 'pending';
  const est = meta.key === 'knitting' && !step.endDate ? getKnittingEstimatedEnd(order) : '';
  const shift = getEndShift(step);

  // 'M/D~M/D' (편직은 예상 종료일이 없으면 생산량 계산 종료일)
  const endText = step.endDate ? shortDate(step.endDate) : est ? `${shortDate(est)} 계산` : '';
  const rangeText = step.startDate || endText ? `${shortDate(step.startDate)}~${endText}` : '';

  // 편직 [재고 사용](생지 재고 — 2026-10-19)이면 편직 = '재고 사용', 사가공 · 편직 앞 추가 공정 = '생지 재고' /
  //  사가공 · 선가공 · 후가공 [안 함] (2026-12-29) — 진한 회색, 줄을 누르면 공정 창에서 다시 진행
  if (isStepSkipped(order, meta.key, stepDefs)) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={e => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${SKIP_TONE.box}`}
      >
        <span className="text-xs font-extrabold shrink-0 w-14 truncate">{meta.label}</span>
        <span className="min-w-0 flex-1 text-[11px]">
          <StepSkipChip order={order} stepKey={meta.key} stepDefs={stepDefs} />
          <span className="ml-1.5 text-[10px] text-white/85">
            {meta.key === 'knitting' ? '생지 재고로 진행 — 원사 · 편직 안 함 (눌러서 풀기)'
              : isStepSkippedByStock(order, meta.key, stepDefs) ? '편직 재고 사용 — 이 공정은 안 해요'
                : '이 오더는 안 해요 (눌러서 다시 진행)'}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
        !used ? 'bg-white text-slate-600 border-dashed border-slate-200 hover:bg-slate-50'
          : status === 'done' ? doneBox(order)
            : status === 'issue' ? 'bg-rose-100 text-rose-900 border-rose-300'
              : `${theme.cell} border-slate-200`
      }`}
    >
      <span className="text-xs font-extrabold shrink-0 w-14 truncate">{meta.label}</span>
      {used ? (
        <span className="min-w-0 flex-1 flex flex-col text-[11px] leading-snug">
          <span className="flex items-center gap-1.5 min-w-0">
            {step.vendor && <span className="font-bold truncate">{step.vendor}</span>}
            {rangeText && <span className="font-mono opacity-80 shrink-0">{rangeText}</span>}
          </span>
          {shift && (
            <span className={`font-mono text-[10px] font-bold ${shift.diff > 0 ? 'text-red-600' : shift.diff < 0 ? 'text-emerald-700' : 'opacity-70'}`}>
              최초 예상 {shortDate(shift.first)}{shift.diff ? ` (${shift.diff > 0 ? '+' : ''}${shift.diff}일)` : ''}
            </span>
          )}
          {meta.key === 'knitting' && step.dailyKg ? (
            <span className="text-[10px] opacity-75">하루 {fmtKg(step.dailyKg)}kg{(step.machines || []).filter(m => m.dailyKg).length > 1 ? ` · ${(step.machines || []).filter(m => m.dailyKg).length}대` : ''}</span>
          ) : null}
        </span>
      ) : (
        <span className="flex-1 text-[11px] text-slate-400">눌러서 입력</span>
      )}
      {used && (
        <StatusSelect
          value={status}
          options={PROGRESS_STATUS_OPTIONS}
          onChange={onStatus}
          size="md"
          className="shrink-0"
          ariaLabel={`${meta.label} 상태`}
        />
      )}
    </div>
  );
};

// ============================================================
// 2-B. 원사 (사종 줄 · 재고 사용 · 원사염색 — 대표님 요청 2026-10-14 v11)
//    재고 사용 체크 · 사종 상태 드롭다운 = 바로 저장 (오늘 날짜로 기록) / [원사 편집] = 원사 창 (현황표와 같은 창)
// ============================================================
const YarnBox = ({ order, onOpen, onStock, onStatus }) => {
  const y = getYarnState(order);
  const today = todayYmd();
  // 진행 안 함 = 진한 회색 (편직 재고 사용 = 생지 재고 · 원사 재고 사용(원사염색도 안 함) — 대표님 요청 2026-12-20 ⑤, 현황표 원사 칸과 같은 규칙)
  const skipped = y.greige || (y.stock && !y.dyeUsed);
  return (
    <div className={`rounded-xl border px-3 py-2 space-y-1.5 ${skipped ? SKIP_TONE.box : y.issue && order.status !== 'completed' ? 'bg-rose-100 text-rose-900 border-rose-300' : y.done || order.status === 'completed' ? doneBox(order) : y.used ? `${PROCESS_THEME.yarn.cell} border-green-200` : 'bg-white border-dashed border-slate-200'}`}>
      <div className="flex items-center gap-2">
        <span className={`text-xs font-extrabold shrink-0 ${skipped ? '' : 'text-green-800'}`}>원사</span>
        {!y.greige && (
          <label className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer select-none ${skipped ? '' : 'text-slate-600'}`}>
            <input
              type="checkbox"
              checked={!!order.yarnStock}
              onChange={e => onStock(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
            재고 사용
          </label>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onOpen} className={BTN_SUB}>
          <Pencil className="w-3 h-3" /> 원사 편집
        </button>
      </div>
      {y.greige ? (
        // 편직 [재고 사용](생지 재고)이면 원사가 필요 없음 (2026-10-19)
        <div className="flex items-center gap-1.5 flex-wrap">
          <StockSkipChip stepKey="yarn" />
          <span className="text-[11px] font-bold">편직 재고 사용이라 원사가 필요 없어요</span>
        </div>
      ) : y.stock ? (
        <div className={`text-[11px] font-bold ${skipped ? '' : 'text-emerald-700'}`}>재고 원사 사용 — 원사 발주는 끝난 것으로 봐요</div>
      ) : y.items.length ? (
        <div className="space-y-1">
          {y.items.map(row => {
            const { status, statusDate, late, stopped, arrived } = getYarnRowInfo(order, row, today);
            return (
              <div key={row.id} className={`flex items-center gap-2 text-xs ${stopped ? 'opacity-60' : ''}`}>
                <span className={`min-w-0 flex-1 truncate font-bold ${row.name ? 'text-slate-700' : 'text-slate-400'}`} title={[row.vendor, row.notes].filter(Boolean).join(' · ') || undefined}>
                  {row.name || '사종?'}
                  {row.vendor && <span className="ml-1 font-normal text-[10px] text-slate-500">{row.vendor}</span>}
                </span>
                {arrived || stopped ? (
                  statusDate ? <span className="shrink-0 font-mono text-[10px] text-slate-500">{shortDate(statusDate)}</span> : null
                ) : row.expectedDate ? (
                  <span className={`shrink-0 font-mono text-[10px] ${late ? 'font-bold text-red-600' : 'text-slate-500'}`}>입고 {shortDate(row.expectedDate)}</span>
                ) : null}
                <StatusSelect
                  value={status}
                  options={YARN_ORDER_STATUSES}
                  onChange={st => onStatus(row.id, st)}
                  size="md"
                  className="shrink-0"
                  ariaLabel={`${row.name || '사종'} 상태`}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-[11px] text-slate-400">
          사종이 없어요 — [원사 편집]에서 사종마다 발주대기 · 발주완료 · 입고완료 · 중지{canUseYarnDyeing(order) ? ' · 원사염색(선염)' : ''}
        </div>
      )}
      {!y.greige && <YarnDyeChip order={order} />}
    </div>
  );
};

// '안 함' 진한 회색 한 줄 (컬러 카드의 컨펌 · 외관검사 — 대표님 요청 2026-10-19, 진한 회색 2026-12-20 ⑤ — 끝난 것(옅은 회색)과 구분)
const SkippedBox = ({ label }) => (
  <div className={`col-span-2 rounded-lg border px-2.5 py-2 ${SKIP_TONE.box}`}>
    <span className="text-[11px] font-bold">{label}</span>
    <SkipChip label="안 함" className="ml-1.5" />
    <span className="ml-1.5 text-[10px] text-white/85">이 오더 전체 · 컬러 목록 위 '진행 안 함 (오더 전체)'에서 풀어요</span>
  </div>
);

// ============================================================
// 3. 컬러 카드 (컬러명 · kg · 생지출고 · LOT · 컨펌 · 출고 · 현재 단계)
// ============================================================
const ColorCard = ({
  order, color, index, lossRate, single, autoFocusName, yieldSpec = null,
  onPatch, onRemove, onOpenLots, onOpenConfirm, onOpenGreige, onGreigeDone, onTracks, onTrackEvent, onOpenInspection,
  onLotInspection, onSamples, onQty, onOpenShip, onShipDone,
}) => {
  const stageMeta = COLOR_STAGES[getColorStage(order, color)] || COLOR_STAGES.waiting;
  const piece = isPieceDyed(order); // 후염 — 생지 출고는 오더 전체 (컬러 카드 위 '생지 출고 (오더 전체)')
  const greige = getGreigeState(color);
  // 생지 출고 bal. = 체크한 출고 kg − 생지kg (현황표 생지출고 칸과 같은 값 — 2026-12-20 ⑧)
  const greigeBal = getGreigeBalance(order, color, greige);
  const manual = isWorkKgManual(color);
  const workKg = getWorkKg(color, lossRate);
  const autoWork = getWorkKg({ ...color, workKg: null }, lossRate);
  const lots = color.lots || [];
  const lotOv = getLotOverview(lots);
  const lotStatus = getLotsStatus(lots);
  const lotYield = lotOv.dyeKg ? getDyeYield(lotOv.dyeKg, lossRate, yieldSpec) : null;
  const dyeRemain = getDyeRemain(workKg, lotOv.dyeKg); // 배색 bal. = 배색 합계 − 생지kg
  // 시험성적서 KC · GB 줄 (2026-12-20 엑셀 정리표 2차 — 현황표 컨펌 칸과 같은 getTestLines)
  const testLines = getTestLines(order, color);
  const anyTestNeeded = testLines.some(l => l.active);
  const brandEv = getTrackEvent(color, 'brandConfirm');
  const repairSkipped = isRepairSkipped(order);
  const insp = getEffectiveInspection(order, color); // 외관검사 '안 함'이면 검사 기록이 없는 것처럼
  // 수량 · 출고 (대표님 결정 2026-12-20 엑셀 정리표 3차 — 현황표 오더 YD · 출고 · 염색 완료 칸과 같은 값)
  const kgInfo = getOrderKgInfo(color, yieldSpec);
  const canRecalcKg = kgInfo.differs; // 오더 YD 로 계산한 값과 다를 때만 ↺
  const kgText = describeOrderKg(color, kgInfo); // 현황표 오더kg 칸과 같은 글자
  const repairAuto = getRepairInfo({ ...order, skipRepair: false }, { ...color, repairYd: null });
  const ship = getShipState(color);
  const shipBal = getShipBalance(color, ship);
  const shipOverDone = getShipOverDone(color, ship);
  const doneBal = getDyeDoneBalance(color, lotOv);
  // 색 — 현황표와 같은 규칙 (2026-12-29): 머리줄 = 컬러 줄 색(노랑 · 초록 · 파랑) · 끝난 상자 = 진한 회색
  const rowTone = ROW_TONES[getColorRowTone(order, color)] || null;
  const done = getColorDoneFlags(order, color); // 끝난 칸 규칙 한 곳 (현황표 칸과 같음)

  const commitNotes = (v) => {
    const t = v.trim();
    if (t !== (color.notes || '')) onPatch({ notes: t });
  };

  // 생지kg (예전 이름 '작지kg'): 자동값 그대로면 저장 안 함, 비우면 자동으로 되돌림
  const commitWorkKg = (n) => {
    if (n === null) {
      if (manual) onPatch({ workKg: null });
      return;
    }
    if (!manual && n === autoWork) return;
    onPatch({ workKg: n });
  };

  const commitName = (v) => {
    const t = v.trim().toUpperCase();
    if (t !== (color.name || '')) onPatch({ name: t });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* 머리줄: 번호 · 컬러명 · 현재 단계 · 삭제 */}
      <div
        className={`flex items-center gap-2 px-3 py-2 border-b border-slate-100 ${rowTone ? rowTone.cell : 'bg-slate-50'}`}
        title={rowTone ? `${rowTone.label} (현황표 줄 색과 같아요)` : undefined}
      >
        <span className="w-5 h-5 rounded bg-teal-100 text-teal-700 text-[10px] font-bold flex items-center justify-center shrink-0">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <TextInput
            value={color.name}
            autoFocus={autoFocusName}
            placeholder="컬러명 (예: BLACK)"
            className="!py-1 font-bold uppercase"
            onCommit={commitName}
          />
        </div>
        <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${stageMeta.cls}`}>
          {stageMeta.label}
        </span>
        <button
          type="button"
          onClick={onRemove}
          title={single ? '컬러 줄 비우기 (마지막 1줄은 빈 줄로 남아요)' : '컬러 삭제'}
          className="shrink-0 p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 grid grid-cols-2 gap-2.5">
        {/* 수량 — 오더 YD · 재요척 (3차) → 오더 kg(YD 에서 자동 = 파랑 · 직접 = 흰 칸 + ↺) · 생지 kg (자동 = 파랑)
            자동 값 파랑은 현황표 칸과 같은 규칙 (common/QtyLines · common/autoCellStyle — 2026-12-20 검토) */}
        <Field label="오더 YD" hint={yieldSpec ? '넣으면 오더 kg 이 원단 스펙으로 자동' : '원단 스펙이 없어 오더 kg 은 직접 넣어요'}>
          <NumberInput value={color.orderYd} suffix="yd" placeholder="0" onCommit={n => onQty({ orderYd: n })} />
        </Field>
        <Field label={<>재요척 YD <span className="font-normal text-slate-400">(비우면 오더 YD)</span></>} hint="염색 완료 bal. · 수선감 자동의 기준">
          <NumberInput
            value={color.requiredYd}
            suffix="yd"
            placeholder={color.orderYd ? `= ${fmtKg(color.orderYd)}` : '0'}
            auto={!!color.orderYd && toNumberOrNull(color.requiredYd) === null}
            onCommit={n => onQty({ requiredYd: n })}
          />
        </Field>
        <Field
          label={<>오더 kg <span className="font-normal text-slate-400">{kgText.label}</span></>}
          hint={kgInfo.auto && kgInfo.differs
            ? `원단 스펙이 바뀌어 지금 계산(${fmtKg(kgInfo.calcKg)}kg)과 달라요 — ↺`
            : !kgInfo.auto && kgInfo.differs ? `오더 YD 로 계산하면 ${fmtKg(kgInfo.calcKg)}kg` : undefined}
        >
          <div className="flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <NumberInput
                value={color.orderKg}
                suffix="kg"
                placeholder="0"
                auto={kgInfo.auto}
                className={!kgInfo.auto && kgInfo.differs ? 'font-bold' : ''}
                onCommit={n => onPatch({ orderKg: n })}
              />
            </div>
            {canRecalcKg && (
              <RecalcButton size="field" onClick={() => onQty({ recalcKg: true })} title={`오더 YD 로 다시 계산 — ${fmtKg(kgInfo.calcKg)}kg (자동)`} />
            )}
          </div>
        </Field>
        <Field
          label={<>생지 kg <span className="font-normal text-slate-400">{manual ? '(직접 입력)' : `(자동 · 로스 ${fmtKg(lossRate)}%)`}</span></>}
          hint={manual && autoWork !== null && autoWork !== workKg ? `자동 계산 ${fmtKg(autoWork)}kg` : undefined}
        >
          <div className="flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <NumberInput
                value={workKg}
                suffix="kg"
                placeholder="자동"
                auto={!manual && workKg !== null}
                className={manual ? 'font-bold' : ''}
                onCommit={commitWorkKg}
              />
            </div>
            {manual && (
              <RecalcButton size="field" onClick={() => onPatch({ workKg: null })} title="자동 계산으로 되돌리기 (오더kg × (1 + 로스율))" />
            )}
          </div>
        </Field>

        {/* 생지 출고 (출고마다 한 줄 — 전체/부분, 체크 = 바로 저장) — 후염은 오더 전체 (컬러 카드 위) */}
        {piece ? (
          <div className="col-span-2 rounded-lg border border-dashed border-sky-200 bg-sky-50/40 px-2.5 py-1.5 text-[11px] text-sky-800">
            후염 — 생지 출고는 위 <b>'생지 출고 (오더 전체)'</b>에서 한 번에 기록해요.
          </div>
        ) : (
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 ${done.greige ? doneBox(order) : greige.entries.length ? 'bg-lime-50/50 border-lime-200' : 'border-dashed border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500">
              생지 출고
              <span className="font-normal">
                {greige.fullDone ? ' · 전체 출고 끝' : greige.partialDone ? ` · 부분 출고 ${greige.doneCount}건` : ''}
                {greige.doneKg ? ` · ${fmtKg(greige.doneKg)}kg` : ''}
              </span>
              <GreigeBalText bal={greigeBal} className="ml-1.5 font-normal" />
            </div>
            <button type="button" onClick={onOpenGreige} className={BTN_SUB}>
              {greige.entries.length ? '출고 기록 편집' : <><Plus className="w-3 h-3" /> 출고 기록</>}
            </button>
          </div>
          {greige.entries.length ? (
            <OutCheckList entries={greige.entries} kinds={GREIGE_OUT_KINDS} qtyKey="kg" accent="greige" onDone={onGreigeDone} />
          ) : (
            <div className="mt-1 text-[11px] text-slate-400">생지 출고 기록이 없어요. (전체 / 부분 출고)</div>
          )}
        </div>
        )}

        {/* 염가공 LOT 요약 (+ 염색처 · 배색량 → 예상 YD) */}
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 ${lotStatus === 'issue' ? 'bg-rose-100 text-rose-900 border-rose-300' : done.dyeing ? doneBox(order) : lots.length ? `${PROCESS_THEME.dyeing.cell} border-orange-200` : 'border-dashed border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500 min-w-0 truncate">
              염가공 LOT
              <span className="font-normal"> · {order.dyeVendor || '염색처 미정'}</span>
            </div>
            {onOpenLots && (
              <button type="button" onClick={onOpenLots} className={BTN_SUB}>
                {lots.length ? 'LOT 편집' : <><Plus className="w-3 h-3" /> LOT 계획</>}
              </button>
            )}
          </div>
          {lots.length ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="px-1.5 py-0.5 rounded bg-white/70 border border-orange-200 font-bold text-orange-900">
                LOT {lotOv.count}개 · 완료 {lotOv.done}
              </span>
              {(lotOv.start || lotOv.end) && (
                <span className="font-mono text-[11px]">{shortDate(lotOv.start) || '?'}~{shortDate(lotOv.end) || '?'}</span>
              )}
              {lotStatus && (
                <span className="inline-flex items-center gap-1 text-[11px]">
                  <span className={`w-2 h-2 rounded-full ${(PROGRESS_STATUS_COLORS[lotStatus] || PROGRESS_STATUS_COLORS.pending).dot}`} />
                  {getStatusLabel(lotStatus)}
                </span>
              )}
              {lotYield && (
                <span className="w-full font-mono text-[11px] text-orange-900">
                  배색 {fmtKg(lotOv.dyeKg)}kg → 예상 {fmtKg(lotYield.finishedKg)}kg{lotYield.yd !== null ? ` · ${lotYield.yd.toLocaleString()}YD` : ''}
                </span>
              )}
              {dyeRemain && (
                <span className="w-full text-[11px]">
                  <BalText bal={dyeRemain} prefix="배색 bal." evenText="배색 끝" title={explainDyeRemain(dyeRemain)} />
                  <span className="font-mono text-slate-500"> (배색 {fmtKg(dyeRemain.dyeKg)}kg − 생지 {fmtKg(dyeRemain.greigeKg)}kg)</span>
                </span>
              )}
              {lotOv.redyeKg ? (
                <span className="w-full text-[11px] font-bold text-rose-700">재염 {lotOv.redyeCount}개 · {fmtKg(lotOv.redyeKg)}kg <span className="font-normal text-slate-500">(배색 bal. 에서 뺌)</span></span>
              ) : null}
              {/* 염색 완료 — 현황표 염색 완료 칸과 같은 줄 (common/QtyLines.DoneQty · orderModel.describeDyeDone) */}
              {doneBal && (
                <span className="w-full inline-flex flex-wrap items-baseline gap-x-2 text-[11px]">
                  <b className="text-slate-700">염색 완료</b>
                  {doneBal.doneYd !== null && <DoneQty inline value={doneBal.doneYd} unit="yd" bal={doneBal.yd} title={describeDyeDone(color, doneBal).yd} />}
                  {doneBal.doneKg !== null && <DoneQty inline value={doneBal.doneKg} unit="kg" bal={doneBal.kg} title={describeDyeDone(color, doneBal).kg} />}
                </span>
              )}
            </div>
          ) : (
            <div className="mt-1 text-[11px] text-slate-400">LOT 계획이 아직 없어요.</div>
          )}
        </div>

        {/* pp · 수선감 · 스와치 (2026-12-20 엑셀 정리표 2차 — 현황표 'pp · 스와치' 칸과 같은 값) — 칸마다 바로 저장
            수선감 '안 함'(오더 전체)이면 수선감 칸 자리에 회색 한 줄 (컬러 목록 위 '진행 안 함'에서 풀어요) */}
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 space-y-1.5 ${hasPpSwatchData(color) ? 'bg-slate-50/60 border-slate-200' : 'border-dashed border-slate-200'}`}>
          <div className="text-[11px] font-bold text-slate-500">pp · 수선감 · 스와치</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Field label="pp YD">
              <NumberInput value={color.ppSample?.yd} onCommit={n => onSamples({ ppSample: { yd: n } })} placeholder="예: 7" suffix="yd" />
            </Field>
            <Field label="추가 YD" hint="'7+3' 의 3">
              <NumberInput value={color.ppSample?.addYd} onCommit={n => onSamples({ ppSample: { addYd: n } })} placeholder="예: 3" suffix="yd" />
            </Field>
            <Field label="pp 보낸 날">
              <DateInput value={color.ppSample?.sentDate || ''} onCommit={v => onSamples({ ppSample: { sentDate: v } })} />
            </Field>
            {repairSkipped ? (
              <div className={`rounded-lg border px-2 py-1.5 self-end ${SKIP_TONE.box}`}>
                <span className="text-[11px] font-bold">수선감</span>
                <SkipChip label="안 함" className="ml-1.5" />
              </div>
            ) : (
              <Field
                label="수선감 YD"
                hint={repairAuto ? `비우면 자동 ${fmtKg(repairAuto.yd)}yd (× ${fmtKg(REPAIR_RATE * 100)}% · 최소 ${REPAIR_MIN_YD})` : undefined}
              >
                <NumberInput
                  value={color.repairYd}
                  onCommit={n => onSamples({ repairYd: n })}
                  placeholder={repairAuto ? `= ${fmtKg(repairAuto.yd)}` : '예: 10'}
                  auto={!!repairAuto && toNumberOrNull(color.repairYd) === null}
                  suffix="yd"
                />
              </Field>
            )}
            <Field label="스와치 보낸 날" hint="bulk cfm swatch">
              <DateInput value={color.bulkSwatch?.sentDate || ''} onCommit={v => onSamples({ bulkSwatch: { sentDate: v } })} />
            </Field>
          </div>
        </div>

        {/* 컨펌 — 브랜드 컨펌(상태) · 시험성적서 KC · GB(줄마다 체크 + 상태). 드롭다운 = 바로 저장(그날 날짜로 기록), 날짜·기록은 [기록 편집]
            '안 함'(오더 전체 — 2026-10-19)이면 회색 한 줄 (컬러 목록 위 '진행 안 함'에서 풀어요) · KC · GB 만 '안 함'이면 그 줄만 회색 */}
        {isConfirmSkipped(order) ? (
          <SkippedBox label="컨펌 · 성적서" />
        ) : (
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 space-y-1.5 ${done.confirm ? doneBox(order) : anyTestNeeded || brandEv ? 'bg-sky-50/50 border-sky-200' : 'border-dashed border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500">컨펌 · 시험성적서</div>
            <button type="button" onClick={onOpenConfirm} className={BTN_SUB}>
              <Pencil className="w-3 h-3" /> 기록 편집
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-600 w-[74px]">브랜드 컨펌</span>
            <StatusSelect
              value={brandEv?.status || ''}
              options={BRAND_CONFIRM_STATUSES}
              onChange={st => onTrackEvent('brandConfirm', st)}
              size="md"
              placeholder="상태"
              ariaLabel="브랜드 컨펌 상태"
            />
            {brandEv?.date && <span className="font-mono text-[11px] text-slate-500">{shortDate(brandEv.date)}</span>}
          </div>
          {testLines.map(l => {
            if (l.skipped) {
              return (
                <div key={l.key} className={`rounded-md border px-2 py-1 ${SKIP_TONE.box}`}>
                  <span className="text-[11px] font-bold">{l.label}</span>
                  <SkipChip label="안 함" className="ml-1.5" />
                  <span className="ml-1.5 text-[10px] text-white/85">이 오더 전체</span>
                </div>
              );
            }
            const late = l.needed && l.expectedDate && !l.passed && l.expectedDate < todayYmd();
            return (
              <div key={l.key} className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer select-none w-[74px]" title={l.title}>
                  <input
                    type="checkbox"
                    checked={l.needed}
                    onChange={e => onTracks({ [l.key]: { needed: e.target.checked } })}
                    className="w-4 h-4 accent-fuchsia-600"
                  />
                  {l.label}
                </label>
                {l.needed && (
                  <>
                    <StatusSelect
                      value={l.status}
                      options={TEST_REPORT_STATUSES}
                      onChange={st => onTrackEvent(l.key, st)}
                      size="md"
                      placeholder="상태"
                      ariaLabel={`${l.label} 상태`}
                    />
                    {l.event?.date && <span className="font-mono text-[11px] text-slate-500">{shortDate(l.event.date)}</span>}
                    {l.expectedDate && !l.passed && (
                      <span className={`text-[11px] ${late ? 'font-bold text-red-600' : 'text-slate-500'}`}>
                        발행 예정 {shortDate(l.expectedDate)}
                      </span>
                    )}
                  </>
                )}
              </div>
            );
          })}
          <p className="text-[10px] text-slate-500">상태를 바꾸면 오늘 날짜로 기록돼요. 날짜·발행 예상일은 [기록 편집].</p>
        </div>
        )}

        {/* 외관검사 (LOT별 · 1차·2차) — 상태 드롭다운 = 바로 저장(지금 차수에 그날 날짜로 기록, 재가공이면 다음 차수, 모두 출고완료면 출고도 완료)
            '안 함'(오더 전체 — 2026-10-19)이면 회색 한 줄 */}
        {isInspectionSkipped(order) ? (
          <SkippedBox label="외관검사" />
        ) : (
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 space-y-1 ${insp.anyDefect ? 'bg-rose-50 border-rose-200' : insp.anyRedye ? 'bg-orange-50 border-orange-200' : done.inspection ? doneBox(order) : insp.used ? `${PROCESS_THEME.inspection.cell} border-violet-200` : 'border-dashed border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500 min-w-0 truncate">
              외관검사 (LOT별)
              {order.inspectVendor && <span className="font-normal"> · {order.inspectVendor}</span>}
            </div>
            <button type="button" onClick={onOpenInspection} className={BTN_SUB}>
              <Pencil className="w-3 h-3" /> {insp.used ? '외관검사 편집' : '일정 입력'}
            </button>
          </div>
          {lots.length === 0 ? (
            <div className="text-[11px] text-slate-400">외관검사는 염가공 LOT마다 해요 — LOT를 먼저 만들어 주세요.</div>
          ) : (
            <div className="space-y-1">
              {insp.rows.map(r => {
                const statusDate = getRoundStatusDate(r.round);
                const planned = r.round && (r.round.startDate || r.round.endDate)
                  ? `${shortDate(r.round.startDate) || '?'}~${shortDate(r.round.endDate) || '?'}`
                  : '';
                return (
                  <div key={r.lot.id} className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="w-10 shrink-0 font-extrabold text-orange-700">LOT{r.lot.no}</span>
                    {r.roundNo > 1 && <span className="text-[11px] font-bold text-violet-700">{r.roundNo}차</span>}
                    <StatusSelect
                      value={r.status || 'waiting'}
                      options={INSPECTION_STATUSES}
                      onChange={st => onLotInspection(r.lot.id, st)}
                      size="md"
                      ariaLabel={`LOT${r.lot.no} 외관검사 상태`}
                    />
                    {statusDate && r.status !== 'waiting'
                      ? <span className="font-mono text-[11px] text-slate-500">{shortDate(statusDate)}</span>
                      : planned && <span className="font-mono text-[11px] text-slate-400">예상 {planned}</span>}
                    {r.redyeing && r.status !== 'redye' && <span className="text-[11px] font-bold text-orange-700">재가공중</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}

        {/* 출고 (줄마다 날짜 · 전체/부분 · YD — 체크 = 바로 저장, [출고 기록 편집] = 출고 창 — 3차 ④) */}
        <div className={`col-span-2 rounded-lg border px-2.5 py-2 ${done.ship ? doneBox(order) : ship.entries.length ? 'bg-blue-50/50 border-blue-200' : 'border-dashed border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-slate-500">
              출고
              <span className="font-normal">
                {ship.fullDone ? ' · 출고 끝' : ship.partialDone ? ` · 부분 출고 ${ship.doneCount}건` : ''}
                {ship.doneYd ? ` · ${fmtKg(ship.doneYd)}yd` : ''}
              </span>
              {/* 오더보다 더 나갔으면(마이너스) 끝난 상자(진한 회색)에서도 빨간 바탕으로 — 현황표 balance 칸과 같게 */}
              <ShipBalText
                bal={shipBal}
                className={`ml-1.5 font-normal ${shipBal?.state === 'minus' ? 'px-1 rounded bg-red-100 text-slate-700' : ''}`}
              />
              {shipOverDone ? <span className="ml-1.5 font-bold text-amber-700">! 염색 완료보다 {fmtKg(shipOverDone)}yd 많음</span> : null}
            </div>
            <button type="button" onClick={onOpenShip} className={BTN_SUB}>
              {ship.entries.length ? '출고 기록 편집' : <><Plus className="w-3 h-3" /> 출고 기록</>}
            </button>
          </div>
          {ship.entries.length ? (
            <OutCheckList entries={ship.entries} kinds={SHIP_OUT_KINDS} qtyKey="yd" accent="ship" onDone={onShipDone} />
          ) : (
            <div className="mt-1 text-[11px] text-slate-400">출고 기록이 없어요. (전체 / 부분 출고 — 체크 안 한 줄은 예상)</div>
          )}
        </div>

        {/* 메모 (컬러마다 — 대표님 요청 2026-12-29 ④ ⑤, 현황표 메모 칸과 같은 값 · 고치면 그날 날짜) */}
        <Field
          label={<>메모 {color.notes && color.notesDate ? <span className="font-mono font-normal text-slate-500">{shortDateYear(color.notesDate)}에 고침</span> : null}</>}
          className="col-span-2"
        >
          <TextInput multiline rows={2} value={color.notes} placeholder="이 컬러 메모" className="[field-sizing:content]" onCommit={commitNotes} />
        </Field>
      </div>
    </div>
  );
};

// ============================================================
// 3-2. 후염 생지 출고 (오더 전체 한 번 — 대표님 요청 2026-10-14). 체크 = 바로 저장, [출고 기록 편집] = 생지 출고 창
// ============================================================
const OrderGreigeCard = ({ order, onOpen, onDone }) => {
  const st = getGreigeState(order);
  // 생지 출고 bal. = 체크한 출고 kg − 오더 전체 생지kg (현황표 생지출고 칸과 같은 값 — 2026-12-20 ⑧)
  const bal = getGreigeBalance(order, null, st);
  return (
    <div className={`mb-3 rounded-xl border px-3 py-2 ${isGreigeDone(order) ? doneBox(order) : st.entries.length ? 'bg-lime-50/50 border-lime-200' : 'border-dashed border-slate-200 bg-white'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold text-slate-600">
          생지 출고 <span className="font-normal text-sky-700">(후염 · 오더 전체)</span>
          <span className="font-normal">
            {st.fullDone ? ' · 전체 출고 끝' : st.partialDone ? ` · 부분 출고 ${st.doneCount}건` : ''}
            {st.doneKg ? ` · ${fmtKg(st.doneKg)}kg` : ''}
          </span>
          <GreigeBalText bal={bal} className="ml-1.5 font-normal" />
        </div>
        <button type="button" onClick={onOpen} className={BTN_SUB}>
          {st.entries.length ? '출고 기록 편집' : <><Plus className="w-3 h-3" /> 출고 기록</>}
        </button>
      </div>
      {st.entries.length ? (
        <OutCheckList entries={st.entries} kinds={GREIGE_OUT_KINDS} qtyKey="kg" accent="greige" onDone={onDone} />
      ) : (
        <div className="mt-1 text-[11px] text-slate-400">생지를 오더 전체 한 번에 출고해요 — 모든 컬러에 같이 적용돼요.</div>
      )}
    </div>
  );
};

// ============================================================
// 3-3. 마무리 (원사재고정리 · EZTEX 재고정리 · EZTEX 종결 — 대표님 요청 2026-10-14)
//      체크 = 바로 저장 (3개 모두 → 오더 자동 '완료', 자동 완료를 체크 해제 → 다시 진행중), 메모는 칸을 떠날 때 저장
//      출고가 다 끝나면 오더는 마무리와 상관없이 먼저 '완료' (대표님 요청 2026-11-09 — 마무리는 [마무리 안 됨]에서)
// ============================================================
const ClosingSection = ({ order, onSet }) => {
  const cs = getClosingState(order);
  const pending = isClosingPending(order);
  // 완료된 오더인데 마무리가 남음 ('마무리 안 됨' — 현황표 마무리 칸 노랑과 같게, 2026-10-19 검토 ④)
  const leftover = order.status === 'completed' && isClosingOutstanding(order);
  // 재샘플인데 아이템을 안 고름 → 3개를 다 체크해도 완료는 아이템을 고를 때
  const heldForItem = order.status !== 'completed' && !!getCompleteCheck(order).block;
  return (
    <Section
      icon={ClipboardCheck}
      title={`마무리 (${cs.done}/${cs.total})`}
      right={pending || leftover
        ? (
          <span className="px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-[10px] font-extrabold text-amber-800">
            {pending ? '마무리 대기' : '마무리 안 됨'}
          </span>
        )
        : cs.complete ? <span className="text-[11px] font-bold text-emerald-700">마무리 끝</span> : null}
    >
      <div className={`rounded-xl border divide-y ${cs.complete ? 'border-emerald-200 divide-emerald-100' : 'border-slate-200 divide-slate-100'}`}>
        {CLOSING_ITEMS.map(it => {
          const item = cs.items[it.key];
          return (
            <div key={it.key} className={`px-3 py-2 space-y-1.5 ${item.done ? 'bg-emerald-50/50' : ''}`}>
              <div className="flex items-center gap-2 flex-wrap">
                <CheckInput checked={item.done} label={it.label} onChange={c => onSet({ [it.key]: { done: c } })} />
                {item.done && (
                  <div className="w-40">
                    <DateInput value={item.date} onCommit={v => onSet({ [it.key]: { date: v } })} />
                  </div>
                )}
              </div>
              <TextInput
                value={item.memo}
                placeholder={`${it.label} 메모`}
                onCommit={v => {
                  const t = v.trim();
                  if (t !== item.memo) onSet({ [it.key]: { memo: t } });
                }}
              />
            </div>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-400 mt-1.5">
        {heldForItem
          ? "재샘플은 3개를 모두 체크해도 article#에서 아이템(원단 관리)을 골라야 '완료'돼요 — 고르는 순간 자동으로 완료."
          : order.status === 'completed'
            ? "오더는 이미 '완료'예요 — 마무리 체크만 저장돼요 (남은 건 생산 현황 [마무리 안 됨]에서 모아 볼 수 있어요)."
            : "출고가 다 끝나거나 3개를 모두 체크하면 오더가 자동으로 '완료'돼요 (마무리는 완료한 뒤에 해도 돼요)."}
      </p>
    </Section>
  );
};

// ============================================================
// 4. 변경 이력 (최신 5개 + 전체 보기). changeLog 는 최신이 맨 앞
// ============================================================
const ChangeLogSection = ({ changeLog }) => {
  const [expanded, setExpanded] = useState(false);
  const log = Array.isArray(changeLog) ? changeLog : [];
  const visible = expanded ? log : log.slice(0, 5);

  return (
    <Section
      icon={History}
      title={`변경 이력 (${log.length})`}
      right={log.length > 5 && (
        <button type="button" onClick={() => setExpanded(v => !v)} className="text-[11px] font-bold text-teal-700 hover:text-teal-900">
          {expanded ? '접기' : `전체 보기 (${log.length})`}
        </button>
      )}
    >
      {log.length === 0 ? (
        <div className="text-[11px] text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          아직 변경 이력이 없어요.
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
          {visible.map((entry, i) => (
            <div key={entry.id || `log_${i}`} className="flex items-start gap-2 text-[11px]">
              <span className="shrink-0 mt-0.5 text-slate-400">
                {entry.action === 'order_create' ? <FilePlus2 className="w-3.5 h-3.5 text-teal-600" /> : <Pencil className="w-3.5 h-3.5" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-slate-700 break-words">
                  <span className="font-bold text-slate-500 mr-1">[{CHANGE_ACTIONS[entry.action] || '수정'}]</span>
                  {entry.summary || '-'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 break-all">
                  {entry.userEmail || '-'} · {fmtTs(entry.ts)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
};

// ============================================================
// 4-2. 설계서 (설계서 EZ-TEX O/D NO. 등록으로 만든 샘플 오더 — 대표님 요청 2026-10-10)
//      설계서 열기 · 아이템화 · Drop · 복원 — 개발/설계 현황과 같은 함수 (sheetLink: OrderListPage)
//      샘플은 아이템화(오더 '완료') 아니면 Drop(오더 'Drop')으로 끝남. 복원하면 오더는 Drop 전 상태로
//      오더만 완료하고 설계서가 아직이면 '아이템화 대기' 안내
// ============================================================
const SheetSection = ({ order, sheetLink }) => {
  // 처리 중 잠금 (빠른 두 번 누름 방지 — 화면 상태는 늦게 바뀌어 ref 로)
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const info = sheetLink?.infoOf?.(order) || null;
  if (!info) return null;
  const s = info.sheet;
  const open = !info.dropped && !info.articled;

  const run = async (fn) => {
    if (busyRef.current || typeof fn !== 'function') return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn(s.id);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const stageText = info.dropped ? 'Drop' : (info.stageLabel || '-');
  const stageCls = info.dropped ? 'text-rose-600' : info.articled ? 'text-emerald-700' : 'text-amber-700';

  return (
    <Section icon={FileText} title="설계서 (샘플)">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-800 break-words">{s.fabricName || '원단명 미입력'}</div>
          <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap gap-x-2.5 gap-y-0.5">
            <span>개발번호 <b className="font-mono text-slate-700">{info.devOrderNo || '자체개발'}</b></span>
            {s.eztexOrderNo && <span>EZ-TEX <b className="font-mono text-violet-700">{s.eztexOrderNo}</b></span>}
            {info.buyerName && <span>바이어 <b className="text-slate-700">{info.buyerName}</b></span>}
            <span>단계 <b className={stageCls}>{stageText}</b></span>
            {s.articleNo && <span>Article <b className="font-mono text-slate-700">{s.articleNo}</b></span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sheetLink.open && (
            <button type="button" onClick={() => sheetLink.open(s.id)} disabled={busy} className={BTN_SUB}>
              <FileText className="w-3 h-3" /> 설계서 열기
            </button>
          )}
          {open && sheetLink.itemize && (
            <button
              type="button"
              onClick={() => run(sheetLink.itemize)}
              disabled={busy}
              className={`${BTN_SUB} !text-emerald-700 !border-emerald-300 hover:!bg-emerald-50 disabled:opacity-50`}
              title="원단 관리에 등록하고 설계서·이 오더와 연결 (개발/설계 현황의 '아이템화'와 같음)"
            >
              <Award className="w-3 h-3" /> 아이템화 (원단 등록)
            </button>
          )}
          {open && sheetLink.drop && (
            <button
              type="button"
              onClick={() => run(sheetLink.drop)}
              disabled={busy}
              className={`${BTN_SUB} !text-rose-600 !border-rose-200 hover:!bg-rose-50 disabled:opacity-50`}
              title="설계서를 보관함으로 (복원 가능) — 개발 의뢰가 있으면 사유를 골라 같이 Drop, 이 오더는 'Drop'으로 닫혀요"
            >
              <XCircle className="w-3 h-3" /> Drop (샘플 종료)
            </button>
          )}
          {info.dropped && sheetLink.restore && (
            <button type="button" onClick={() => run(sheetLink.restore)} disabled={busy} className={`${BTN_SUB} disabled:opacity-50`}>
              <RotateCcw className="w-3 h-3" /> 복원 (다시 진행)
            </button>
          )}
        </div>
        {info.awaiting && (
          <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 leading-snug">
            아이템화 대기 — 오더는 완료했어요. 아이템화 또는 Drop으로 샘플을 끝내 주세요.
          </p>
        )}
        <p className="text-[10px] text-slate-400 leading-snug">
          샘플이 끝나면 아이템화(원단 관리에 등록 + 이 오더 article# 연결 → '완료') 또는 Drop(→ 'Drop', 복원하면 Drop 전 상태로).
        </p>
      </div>
    </Section>
  );
};

// 설계서가 아직 없는 신제품 샘플 — 설계서 붙이기 (대표님 요청 2026-10-19 '개발/설계 현황을 거치지 않더라도 설계서 작성해서 아이템화')
//  [새 설계서 작성] = 오더 값을 채운 설계서 창 (저장하면 연결) / [작성 중인 설계서 연결] = 고르는 창 (창은 OrderListPage)
const NoSheetSection = ({ order, sheetLink }) => {
  if (!sheetLink?.newSheet && !sheetLink?.pickSheet) return null;
  return (
    <Section icon={FileText} title="설계서 (신제품)">
      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
        <p className="text-[11px] font-bold text-amber-800 leading-snug">
          신제품 샘플인데 설계서가 아직 없어요. 설계서가 있어야 아이템화(원단 등록)할 수 있어요.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {sheetLink.newSheet && (
            <button
              type="button"
              onClick={() => sheetLink.newSheet(order.id)}
              className={`${BTN_SUB} !text-teal-700 !border-teal-300 hover:!bg-teal-50`}
            >
              <FilePlus2 className="w-3 h-3" /> 새 설계서 작성
            </button>
          )}
          {sheetLink.pickSheet && (
            <button type="button" onClick={() => sheetLink.pickSheet(order.id)} className={BTN_SUB}>
              <Link2 className="w-3 h-3" /> 작성 중인 설계서 연결
            </button>
          )}
        </div>
        <p className="text-[10px] text-slate-400 leading-snug">
          새 설계서는 EZ-TEX O/D NO.(= order# {order.orderNumber}) · 원단명 · 납기가 채워진 채로 열려요.
          저장하면 이 오더와 연결되고 설계서는 '샘플 진행'이 돼요.
        </p>
      </div>
    </Section>
  );
};

// ============================================================
// 5. 상세창 본문 (order.id 가 바뀌면 key 로 새로 마운트 → 접힘/팝업 상태 초기화)
// ============================================================
const ORDER_GREIGE = '__order'; // 후염 — 오더 전체 생지 출고 창

const OrderDetailBody = ({
  order, isDraft, onClose, actions, masters, stepDefs: stepDefsProp, inspectVendorOptions = [],
  partners, savePartner, deletePartner, makeEmptyPartner,
  savedFabrics, onOpenLots, sheetLink = null, yieldSpecOf = null, yarnHelpers = null,
  mainDetails = [],   // 메인/QC 디테일 시트 — '메인/QC 결과' 칸 (2026-11-24)
  detailSpecOf = null, // (order) => detail 아래 '56/58" · 220g' | '' (OrderListPage — 2026-12-03)
}) => {
  const panelRef = useRef(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [yarnOpen, setYarnOpen] = useState(false); // 원사 창 (v11)
  const [confirmColorId, setConfirmColorId] = useState(null);
  const [processKey, setProcessKey] = useState(null); // 공정 입력 창을 연 공정
  const [provisionalOpen, setProvisionalOpen] = useState(false); // 가납기 입력 창
  const [shipColorId, setShipColorId] = useState(null);         // 출고 입력 창을 연 컬러 (3차)
  const [greigeColorId, setGreigeColorId] = useState(null);     // 생지 출고 입력 창을 연 컬러 (ORDER_GREIGE = 후염 오더 전체)
  const [inspectionColorId, setInspectionColorId] = useState(null); // 외관검사 입력 창을 연 컬러
  const [newColorId, setNewColorId] = useState(null); // 방금 추가한 컬러 → 컬러명 칸 자동 포커스
  const [deleting, setDeleting] = useState(false);

  // ESC 닫기 — 거래처 선택창이 떠 있으면 그것만 닫고,
  // 위에 다른 팝오버(컨펌·LOT 편집 등 role="dialog")가 떠 있으면 그 창이 ESC 를 처리하도록 양보
  // 리스너는 상세창이 열릴 때 한 번만 등록 (onClose·pickerOpen 은 ref 로 최신값 참조)
  //  → 항상 나중에 뜬 팝오버의 리스너보다 먼저 실행돼서, 팝오버가 아직 떠 있는 걸 보고 양보할 수 있음
  //    (다시 등록되면 팝오버 뒤로 밀려서 ESC 한 번에 팝오버와 상세창이 같이 닫혔음)
  const onCloseRef = useRef(onClose);
  const pickerOpenRef = useRef(pickerOpen);
  useEffect(() => {
    onCloseRef.current = onClose;
    pickerOpenRef.current = pickerOpen;
  }, [onClose, pickerOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (pickerOpenRef.current) {
        setPickerOpen(false);
        return;
      }
      const panel = panelRef.current;
      const others = [...document.querySelectorAll('[role="dialog"]')]
        .filter(el => el !== panel && !(panel && panel.contains(el)));
      if (others.length) return;
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const lossRate = getLossRate(order);
  const totals = getOrderTotals(order);
  const colors = order.colors || [];
  const confirmColor = confirmColorId ? colors.find(c => c.id === confirmColorId) || null : null;
  const greigeColor = greigeColorId && greigeColorId !== ORDER_GREIGE ? colors.find(c => c.id === greigeColorId) || null : null;
  const greigeOpen = greigeColorId === ORDER_GREIGE || !!greigeColor;
  const shipColor = shipColorId ? colors.find(c => c.id === shipColorId) || null : null;
  const inspectionColor = inspectionColorId ? colors.find(c => c.id === inspectionColorId) || null : null;
  const stepDefs = stepDefsProp || getStepDefs([]); // 기본 공정 + 대표님이 추가한 공정 (흐름 순서)
  const processMeta = processKey ? stepDefs.find(m => m.key === processKey) || null : null;
  const usedStepCount = stepDefs.filter(m => isStepUsed(order.steps?.[m.key])).length;
  const piece = isPieceDyed(order);
  const yieldSpec = yieldSpecOf ? yieldSpecOf(order) : null;
  const canPickPartner = !!(savePartner && deletePartner && makeEmptyPartner);
  const kindMeta = getOrderKindMeta(order); // 구분 (메인 · 신제품 · 재샘플 · 종류 미정)
  const unknownKind = getOrderKind(order) === 'unknown';
  const itemMissing = isItemMissing(order); // 재샘플인데 아이템을 안 고름 → 완료 못 함
  const dropClosed = isDropClosed(order); // 설계서 Drop 으로 닫힌 샘플 → 머리에 'Drop'
  const statusLabel = dropClosed ? 'Drop (샘플)' : (ORDER_STATUSES.find(s => s.key === order.status)?.label || '진행중');
  // article# · detail 잠금 — 설계서와 연결된 샘플은 설계서 Article · 원단명을 따라옴 (대표님 결정 2026-12-03)
  const lockedSheet = !isDraft ? (sheetLink?.infoOf?.(order)?.sheet || null) : null;
  // detail 아래 '내폭/외폭 · GSM' — { text, source } | null (출처: LOT 직접 · 설계서 · 원단 관리 · 오더 값 — OrderListPage.detailSpecOf)
  const spec = !isDraft && detailSpecOf ? detailSpecOf(order) : null;
  const specHint = spec ? `폭 · GSM ${spec.text} (${FABRIC_SPEC_SOURCE_LABELS[spec.source] || ''})` : '';

  // ---------- 저장 헬퍼 ----------
  const setField = (field, value) => actions.setOrderField(order.id, field, value);
  const commitText = (field) => (v) => {
    const t = v.trim();
    if (t !== (order[field] || '')) setField(field, t);
  };
  const commitOrderNumber = (v) => {
    const t = v.trim().toUpperCase();
    if (t === (order.orderNumber || '')) return true;
    return setField('orderNumber', t);
  };

  const handlePickFabric = (fabric) => {
    if (fabric.id && fabric.id === order.linkedFabricId && fabric.article === order.articleNo) return;
    actions.setFabric(order.id, fabric);
  };

  const handleSelectPartner = (partner) => {
    const name = String(partner?.name || '').trim();
    if (name && name !== order.customer) setField('customer', name);
  };

  const handleAddColor = () => {
    const id = actions.addColor(order.id);
    if (id) setNewColorId(id);
  };

  const handleDelete = async () => {
    if (deleting) return;
    if (isDraft) {
      const hasInput = !!(order.articleNo || order.detail || order.customer || order.finalDueDate)
        || colors.some(colorHasData)
        || ORDER_STEPS.some(m => isStepUsed(order.steps?.[m.key]))
        || getYarnState(order).used;
      if (hasInput && !window.confirm('입력 중인 새 오더를 삭제할까요?\n입력한 내용은 저장되지 않고 사라져요.')) return;
      actions.discardDraft(order.id);
      onClose?.();
      return;
    }
    setDeleting(true);
    const ok = await actions.deleteOrder(order.id);
    setDeleting(false);
    if (ok) onClose?.();
  };

  // z-[90]: 저장 결과 토스트(z-[100], "order# 중복" 등)가 상세창에 가려지지 않도록 한 단계 아래
  //         (컨펌·LOT 팝오버는 z-[200] 이라 그대로 위에 뜸)
  return (
    <ModalBackdrop
      className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-stretch md:items-center justify-center md:p-6"
      onClose={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        className="bg-white w-full md:max-w-2xl md:rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[100dvh] md:h-auto md:max-h-[calc(100vh-48px)]"
      >
        {/* ---------- 헤더 ---------- */}
        <div className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white px-4 md:px-5 py-3 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] text-teal-100 mb-0.5 flex-wrap">
              <Package className="w-3.5 h-3.5" />
              <span className="font-mono font-bold text-white break-all">{order.orderNumber || '새 오더 (order# 미입력)'}</span>
              <span className="text-white/40">•</span>
              <span>{kindMeta.label}</span>
              <span className="text-white/40">•</span>
              <span>{statusLabel}</span>
            </div>
            <h3 className="text-base md:text-lg font-extrabold truncate">{order.articleNo || order.detail || '오더 상세'}</h3>
            <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[11px] text-teal-50">
              {order.customer && <span className="inline-block align-bottom font-bold truncate max-w-[40vw]">{order.customer}</span>}
              <span className="font-mono">컬러 {colors.length} · {totals.orderYd ? `오더 ${fmtKg(totals.orderYd)}yd · ` : ''}오더 {fmtKg(totals.orderKg) || 0}kg · 생지 {fmtKg(totals.workKg) || 0}kg</span>
              {order.status !== 'completed' && <DdayBadge dueDate={order.finalDueDate} />}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex items-center gap-1 bg-white/15 hover:bg-red-500 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> {isDraft ? '줄 삭제' : '삭제'}
            </button>
            <button type="button" onClick={onClose} className="p-1.5 hover:bg-white/15 rounded-lg transition-colors" title="닫기 (ESC)" aria-label="닫기">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ---------- 본문 ---------- */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-5 space-y-6">
          {/* 설계서 샘플 오더면 설계서 (열기 · 아이템화 · Drop · 복원) / 설계서 없는 신제품이면 설계서 붙이기 */}
          {!isDraft && (isSheetMissing(order)
            ? <NoSheetSection order={order} sheetLink={sheetLink} />
            : <SheetSection order={order} sheetLink={sheetLink} />)}

          {/* 메인/QC 결과 — 이 오더로 적힌 QC 시트 (개발 고도화 3단계 2026-11-24) */}
          {!isDraft && <QcResultSection order={order} mainDetails={mainDetails} />}

          {/* ① 기본정보 */}
          <Section icon={ClipboardList} title="기본정보">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="order#"
                hint={isDraft ? <span className="text-amber-600 font-bold">order#를 입력하면 저장돼요</span> : undefined}
              >
                <TextInput
                  value={order.orderNumber}
                  placeholder="order# 입력 (예: F-26M020)"
                  className="font-mono font-bold !text-teal-700 uppercase"
                  autoFocus={isDraft && !order.orderNumber}
                  refocusOnFail
                  onCommit={commitOrderNumber}
                />
              </Field>
              {/* 구분 — 새 줄만 고름, 저장된 오더는 [구분 바꾸기](사유)로만 (대표님 요청 2026-10-19) */}
              <Field
                label="구분"
                hint={isDraft
                  ? `${kindMeta.desc} — order#를 넣어 저장하면 잠겨요`
                  : unknownKind
                    ? '예전에 만든 샘플 — 신제품인지 재샘플인지 한 번 골라 주세요'
                    : '오더를 만들 때 정해요 — 잘못 골랐으면 [구분 바꾸기] (사유는 변경 이력에)'}
              >
                {isDraft ? (
                  <Segment
                    options={ORDER_KINDS}
                    value={getOrderKind(order)}
                    colorOf={k => getOrderKindMeta(k).chip}
                    onChange={k => actions.setDraftKind?.(order.id, k)}
                  />
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <OrderKindChip
                      order={order}
                      size="md"
                      onPickKind={actions.requestKindChange ? () => actions.requestKindChange(order.id) : undefined}
                    />
                    {actions.requestKindChange && (
                      <button type="button" onClick={() => actions.requestKindChange(order.id)} className={BTN_SUB}>
                        <Tags className="w-3 h-3" /> {unknownKind ? '샘플 종류 정하기' : '구분 바꾸기'}
                      </button>
                    )}
                  </div>
                )}
              </Field>
              <Field
                label="염색 방식"
                className="sm:col-span-2"
                hint={piece ? '후염 — 생지 출고를 오더 전체 한 번에' : order.dyeMethod === 'yarn' ? '선염 — 생지 출고를 컬러마다' : '아직 안 골랐어요 — 지금은 컬러마다 출고'}
              >
                <Segment
                  options={DYE_METHODS}
                  value={order.dyeMethod || ''}
                  colorOf={k => DYE_METHODS.find(m => m.key === k)?.cls || ''}
                  onChange={k => actions.setDyeMethod(order.id, k)}
                />
              </Field>

              <Field
                label="article#"
                hint={itemMissing
                  ? <span className="text-red-600 font-bold">재샘플 — 원단 관리의 기존 아이템을 골라 주세요 (고르기 전에는 완료할 수 없어요)</span>
                  : lockedSheet
                    ? '설계서 Article을 따라와요 — 바꾸려면 설계서에서 (저장하면 여기도 같이 바뀌어요)'
                    : undefined}
              >
                {lockedSheet ? (
                  <div className="flex items-center gap-1">
                    <div
                      className={`${INPUT_CLS} font-mono bg-slate-50 text-slate-700 flex items-center gap-1.5 min-h-[34px]`}
                      title="설계서와 연결된 샘플 — article#는 설계서 Article을 따라와요"
                    >
                      <Lock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{order.articleNo || <span className="text-slate-400 font-sans">비어 있음</span>}</span>
                      {order.linkedFabricId && (
                        <span className="ml-auto text-teal-500 shrink-0" title="원단 보관함 품번과 연결됨"><Link2 className="w-3.5 h-3.5" /></span>
                      )}
                    </div>
                    {sheetLink?.open && (
                      <button type="button" onClick={() => sheetLink.open(lockedSheet.id)} className={`${BTN_SUB} shrink-0`}>
                        <FileText className="w-3 h-3" /> 설계서 열기
                      </button>
                    )}
                  </div>
                ) : (
                  <ArticleInput
                    value={order.articleNo}
                    linked={!!order.linkedFabricId}
                    savedFabrics={savedFabrics}
                    onCommitText={t => setField('articleNo', t)}
                    onPickFabric={handlePickFabric}
                  />
                )}
              </Field>
              <Field label="buyer">
                <div className="flex items-center gap-1">
                  <div className="flex-1 min-w-0">
                    <TextInput value={order.customer} placeholder="buyer 입력" onCommit={commitText('customer')} />
                  </div>
                  {canPickPartner && (
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      title="거래처에서 찾기"
                      className="shrink-0 p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-teal-700 hover:border-teal-300"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </Field>

              {/* detail — 설계서 샘플은 설계서 원단명을 따라옴 (잠김) · 아래 '내폭/외폭 · GSM' (대표님 요청 2026-12-03) */}
              <Field
                label="detail"
                className="sm:col-span-2"
                hint={lockedSheet
                  ? `설계서 원단명을 따라와요 — 바꾸려면 설계서에서${specHint ? ` · ${specHint}` : ''}`
                  : specHint || undefined}
              >
                {lockedSheet ? (
                  <div
                    className={`${INPUT_CLS} bg-slate-50 text-slate-700 whitespace-pre-wrap min-h-[34px] flex items-start gap-1.5`}
                    title="설계서와 연결된 샘플 — detail은 설계서 원단명을 따라와요"
                  >
                    <Lock className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                    <span>{order.detail || <span className="text-slate-400">비어 있음</span>}</span>
                  </div>
                ) : (
                  <TextInput multiline value={order.detail} placeholder="원단 디테일 (조직·혼용·중량 등)" onCommit={commitText('detail')} />
                )}
              </Field>

              <Field label="납기">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <DateInput value={order.finalDueDate} onCommit={v => setField('finalDueDate', v)} />
                  </div>
                  {order.status !== 'completed' && <DdayBadge dueDate={order.finalDueDate} />}
                </div>
              </Field>
              <Field label="로스율" hint="생지 kg = 오더 kg × (1 + 로스율)">
                <NumberInput value={order.lossRate} suffix="%" placeholder="10" onCommit={n => setField('lossRate', n)} />
              </Field>

              {/* 오더 상태 — 새 줄(order# 입력 전)에는 없음: 등록한 뒤에 바꿔요 (2026-10-19 검토 — 새 줄에서 '완료'로 바꾸면
                  재샘플 아이템 · 마무리 확인을 건너뛰었음. useOrder 도 막음) */}
              {!isDraft && (
                <Field
                  label="오더 상태"
                  className="sm:col-span-2"
                  hint={dropClosed ? <span className="text-rose-600 font-bold">샘플 Drop으로 닫힌 오더예요 — 다시 진행하려면 설계서를 복원해요</span> : undefined}
                >
                  <Segment options={ORDER_STATUSES} value={order.status} colorOf={orderStatusCls} onChange={k => setField('status', k)} />
                </Field>
              )}
            </div>
          </Section>

          {/* ② 가납기 (대략적인 공정별 목표 날짜 — 일수로 이어서 계산, 지금 일정과 비교) */}
          <Section
            icon={Flag}
            title="가납기"
            right={(
              <button type="button" onClick={() => setProvisionalOpen(true)} className={BTN_SUB}>
                <Pencil className="w-3 h-3" /> 일수 · 날짜 입력
              </button>
            )}
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => setProvisionalOpen(true)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setProvisionalOpen(true);
                }
              }}
              className="rounded-xl border border-slate-200 divide-y divide-slate-100 cursor-pointer hover:border-teal-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              {PROVISIONAL_DUE_STEPS.map(s => {
                const info = getProvisionalDueInfo(order, s.key);
                const desc = describeProvisionalDue(info);
                const st = PROVISIONAL_STATES[info.state] || PROVISIONAL_STATES.none;
                const days = order.provisionalPlan?.days?.[s.key];
                return (
                  <div key={s.key} className="flex items-center gap-2 px-3 py-1.5 text-xs">
                    <span className="w-14 shrink-0 font-extrabold text-slate-600">{s.label}</span>
                    <span className={`w-16 shrink-0 font-mono ${info.due ? 'font-bold text-slate-800' : 'text-slate-300'}`}>
                      {info.due ? shortDate(info.due) : '-'}
                    </span>
                    <span className="w-10 shrink-0 text-[10px] text-slate-400">{days !== null && days !== undefined ? `${days}일` : ''}</span>
                    <span className="flex-1 min-w-0 truncate text-[10px] text-slate-500">현재 {describeStepCurrent(info)}</span>
                    {desc.text && info.state !== 'none' && (
                      <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${st.chip}`}>
                        {desc.text}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5">
              누르면 기준일 · 공정별 일수로 가납기를 이어서 계산해요. 비교 기준: 그 공정 예상 종료일(완료면 완료일) · 염가공은 가장 늦은 LOT 완료예정일.
            </p>
          </Section>

          {/* ③ 공정 일정 */}
          <Section
            icon={Factory}
            title="공정 일정"
            right={<span className="text-[11px] text-slate-400">사용 {usedStepCount} / {stepDefs.length}</span>}
          >
            <div className="space-y-1.5">
              <YarnBox
                order={order}
                onOpen={() => setYarnOpen(true)}
                onStock={on => actions.setYarn(order.id, { yarnStock: on })}
                onStatus={(yarnId, st) => actions.addYarnEvent(order.id, yarnId, st)}
              />
              {stepDefs.map(meta => (
                <StepRow
                  key={meta.key}
                  meta={meta}
                  step={order.steps?.[meta.key] || {}}
                  order={order}
                  stepDefs={stepDefs}
                  onOpen={() => setProcessKey(meta.key)}
                  onStatus={s => actions.setStep(order.id, meta.key, { status: s })}
                />
              ))}
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5">
              칸을 채운 공정이 "사용하는 공정"이에요. 줄을 누르면 예상 시작·종료일·상태를 입력해요 (상태는 줄에서 바로).
            </p>
          </Section>

          {/* ④ 컬러 */}
          <Section
            icon={Palette}
            title={`컬러 (${colors.length})`}
            right={(
              <span className="text-[11px] text-slate-500 font-mono">
                {totals.orderYd ? `오더 ${fmtKg(totals.orderYd)}yd · ` : ''}오더 {fmtKg(totals.orderKg) || 0}kg · 생지 {fmtKg(totals.workKg) || 0}kg · 로스 {fmtKg(lossRate)}%
              </span>
            )}
          >
            {piece && (
              <OrderGreigeCard
                order={order}
                onOpen={() => setGreigeColorId(ORDER_GREIGE)}
                onDone={(entryId, done) => actions.setOrderGreigeOutDone(order.id, entryId, done)}
              />
            )}
            {/* 진행 안 함 (오더 전체 — 대표님 요청 2026-10-19): 편직 재고 사용 · 사가공 · 선가공 · 후가공 · 컨펌 · 성적서 · 외관검사 — ⋯ 메뉴와 같은 목록
                (constants SKIP_ITEMS). 체크 = 바로 저장 */}
            {!isDraft && actions.setSkipItem && (
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-x-4 gap-y-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-slate-500">진행 안 함 (오더 전체)</span>
                {SKIP_ITEMS.map(it => (
                  <label key={it.key} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer select-none" title={it.title}>
                    <input
                      type="checkbox"
                      checked={isSkipOn(order, it.key)}
                      onChange={e => actions.setSkipItem(order.id, it.key, e.target.checked)}
                      className="w-4 h-4 accent-slate-600"
                    />
                    {it.label}
                  </label>
                ))}
              </div>
            )}
            <div className="space-y-3">
              {colors.map((c, i) => (
                <ColorCard
                  key={c.id}
                  order={order}
                  color={c}
                  index={i}
                  lossRate={lossRate}
                  single={colors.length === 1}
                  autoFocusName={c.id === newColorId}
                  yieldSpec={yieldSpec}
                  onPatch={patch => actions.setColorField(order.id, c.id, patch)}
                  onRemove={() => actions.removeColor(order.id, c.id)}
                  onOpenLots={onOpenLots ? () => onOpenLots(order.id, c.id, null) : null}
                  onOpenConfirm={() => setConfirmColorId(c.id)}
                  onOpenGreige={() => setGreigeColorId(c.id)}
                  onGreigeDone={(entryId, done) => actions.setGreigeOutDone(order.id, c.id, entryId, done)}
                  onTracks={patch => actions.setColorTracks(order.id, c.id, patch)}
                  onTrackEvent={(track, st) => actions.addTrackEvent(order.id, c.id, track, st)}
                  onOpenInspection={() => setInspectionColorId(c.id)}
                  onLotInspection={(lotId, st) => actions.addLotInspection(order.id, c.id, lotId, st)}
                  onSamples={patch => actions.setColorSamples(order.id, c.id, patch)}
                  onQty={patch => actions.setColorQty(order.id, c.id, patch, yieldSpec)}
                  onOpenShip={() => setShipColorId(c.id)}
                  onShipDone={(entryId, done) => actions.setShipOutDone(order.id, c.id, entryId, done)}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleAddColor}
              className="mt-2 w-full border-2 border-dashed border-teal-200 text-teal-700 hover:bg-teal-50 rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> 컬러 추가
            </button>
          </Section>

          {/* ④-2 마무리 (원사재고정리 · EZTEX 재고정리 · EZTEX 종결) */}
          {!isDraft && <ClosingSection order={order} onSet={patch => actions.setClosing(order.id, patch)} />}

          {/* ⑤ 변경 이력 */}
          <ChangeLogSection changeLog={order.changeLog} />

          {/* ⑥ 등록 / 수정 시각 */}
          <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-400 space-y-0.5 break-all">
            {isDraft ? (
              <div className="text-amber-600">아직 저장되지 않은 새 오더예요. order#를 입력하면 등록돼요.</div>
            ) : (
              <>
                <div>등록: {fmtTs(order.createdAt)}{order.createdBy ? ` (${order.createdBy})` : ''}</div>
                <div>수정: {fmtTs(order.updatedAt)}</div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ---------- 위에 뜨는 창들 ---------- */}
      {pickerOpen && (
        <PartnerPickerModal
          onClose={() => setPickerOpen(false)}
          partners={partners || []}
          onSelect={handleSelectPartner}
          savePartner={savePartner}
          deletePartner={deletePartner}
          makeEmptyPartner={makeEmptyPartner}
        />
      )}
      {confirmColor && (
        <ConfirmPopover
          key={confirmColor.id}
          order={order}
          color={confirmColor}
          anchorRect={null}
          onClose={() => setConfirmColorId(null)}
          onSave={patch => actions.setColorTracks(order.id, confirmColor.id, patch)}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(order.id, { confirm: skip })) : undefined}
          onSetTestSkip={actions.setSkip ? ((k, on) => actions.setSkip(order.id, { [k]: on })) : undefined}
        />
      )}
      {inspectionColor && (
        <InspectionPopover
          key={`inspection_${inspectionColor.id}`}
          order={order}
          color={inspectionColor}
          anchorRect={null}
          onClose={() => setInspectionColorId(null)}
          onSave={patchByLot => actions.setLotInspections(order.id, inspectionColor.id, patchByLot)}
          onSaveVendor={v => actions.setOrderField(order.id, 'inspectVendor', v)}
          vendorOptions={inspectVendorOptions}
          onOpenLots={onOpenLots ? () => onOpenLots(order.id, inspectionColor.id, null) : undefined}
          onSetSkip={actions.setSkip ? (skip => actions.setSkip(order.id, { inspection: skip })) : undefined}
        />
      )}
      {greigeOpen && (
        <GreigeOutPopover
          key={`greige_${greigeColorId}`}
          order={order}
          color={greigeColor}
          anchorRect={null}
          onClose={() => setGreigeColorId(null)}
          onSave={(entries, base, scope) => (scope === 'order'
            ? actions.setOrderGreigeOuts(order.id, entries, base)
            : actions.setGreigeOuts(order.id, greigeColor?.id, entries, base))}
          onSetDyeMethod={m => actions.setDyeMethod(order.id, m)}
        />
      )}
      {shipColor && (
        <ShipPopover
          key={`ship_${shipColor.id}`}
          order={order}
          color={shipColor}
          anchorRect={null}
          onClose={() => setShipColorId(null)}
          onSave={(entries, base) => actions.setShipOuts(order.id, shipColor.id, entries, base)}
        />
      )}
      {provisionalOpen && (
        <ProvisionalDuePopover
          key={`provisional_${order.id}`}
          order={order}
          anchorRect={null}
          onClose={() => setProvisionalOpen(false)}
          onSave={(patch, plan) => actions.setProvisionalDue(order.id, patch, plan)}
        />
      )}
      {yarnOpen && (
        <YarnPopover
          key={`yarn_${order.id}`}
          order={order}
          anchorRect={null}
          onClose={() => setYarnOpen(false)}
          onSaveYarn={patch => actions.setYarn(order.id, patch)}
          onSaveYarnDyeing={patch => actions.setStep(order.id, YARN_DYEING_KEY, patch)}
          {...(yarnHelpers?.popoverProps?.(order) || {
            vendorOptions: collectVendorOptions(masters?.yarnSuppliers || []),
            dyeVendorOptions: collectVendorOptions(masters?.dyeingFactories || []),
          })}
        />
      )}
      {processMeta && (
        <ProcessPopover
          key={`process_${processMeta.key}`}
          order={order}
          stepKey={processMeta.key}
          meta={processMeta}
          anchorRect={null}
          onClose={() => setProcessKey(null)}
          onSave={patch => actions.setStep(order.id, processMeta.key, patch)}
          vendorOptions={collectVendorOptions(processMeta.vendorMaster ? masters?.[processMeta.vendorMaster] : [])}
          stepDefs={stepDefs}
          onSetSkip={actions.setSkipItem ? (key, on) => actions.setSkipItem(order.id, key, on) : undefined}
        />
      )}
    </ModalBackdrop>
  );
};

// ============================================================
// 6. 내보내기 — order 가 없으면 아무것도 그리지 않음
// props: { order, isDraft, onClose, actions, masters, partners, savePartner, deletePartner,
//          makeEmptyPartner, savedFabrics, onOpenLots?(orderId, colorId, null),
//          sheetLink?({ infoOf, open, itemize, drop, restore } — 설계서 샘플 오더) }
// ============================================================
export const OrderDetailModal = (props) => {
  if (!props.order) return null;
  return <OrderDetailBody key={props.order.id} {...props} />;
};
