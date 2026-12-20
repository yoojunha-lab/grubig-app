import React from 'react';
import { RotateCcw } from 'lucide-react';
import { AUTO_FILL, AUTO_GAP_TEXT, autoGapText } from '../../common/autoCellStyle';
import { fmtKg } from '../../../utils/orderCalculations';
import { BalText } from './CellLine';

// ============================================================
// 생산 현황 수량 표시 공용 부품 — 현황표 칸 · 상세창 컬러 카드가 같은 모양 (2026-12-20 검토 R2)
// ------------------------------------------------------------
// 자동 계산 값은 파랑 (ERP 전체 '자동 계산 칸은 파랑' — common/autoCellStyle · docs/terminology.md §5-B):
//  오더kg(오더 YD × 원단 스펙) · 생지kg(오더kg × (1 + 로스)) · 재요척(비우면 = 오더 YD) · 수선감(비우면 재요척 × 0.7%)
//  - 자동 값 = 하늘색 바탕 + 진한 파랑 굵게 (AutoQty)
//  - 직접 적은 값 = 흰 칸 굵게 — 계산과 3% 넘게 다르면 아래 작게 '자동 240' (AutoGapLine) + ↺ (RecalcButton)
//  - 자동 값인데 원단 스펙이 바뀌어 지금 계산과 다르면 주황 '다름 240' (OrderKgNote)
// 염색 완료 한 줄 '226.9yd bal. +11.9yd OVER' (DoneQty)
// ============================================================

// 계산한 값 글자 — 진한 파랑 굵게 (common/autoCellStyle placeholder 파랑과 같은 색)
const AUTO_TEXT = 'text-sky-800 font-bold';

/** 자동 값 글자 — 하늘색 바탕 + 진한 파랑 굵게 (prefix: '재요척 = ' 처럼 앞 글자 — 한글이라 font-mono 아님) */
export const AutoQty = ({ children, prefix = null, unit = '', title, className = '' }) => (
  <span title={title} className={`inline-block rounded px-1 ${AUTO_FILL} ${AUTO_TEXT} ${className}`}>
    {prefix ? <span className="font-sans">{prefix}</span> : null}
    <span className="font-mono">{children}</span>
    {unit ? <span className="text-[10px] font-normal">{unit}</span> : null}
  </span>
);

/** 직접 적은 값이 자동과 3% 넘게 다를 때 '자동 240' — 칸 아래 오른쪽 (같거나 자동 값이 없으면 안 보임) */
export const AutoGapLine = ({ typed, auto, className = '' }) => {
  const text = autoGapText(typed, auto, fmtKg(auto));
  if (!text) return null;
  return <div className={`text-right ${AUTO_GAP_TEXT} ${className}`} title="↺ 를 누르면 이 계산한 값으로 바꿔요">{text}</div>;
};

/**
 * 오더kg 아래 줄 — info: orderModel.getOrderKgInfo
 *  자동 값인데 원단 스펙이 바뀌어 지금 계산과 다르면 주황 '다름 240' / 직접 적은 값이 3% 넘게 다르면 '자동 240'
 */
export const OrderKgNote = ({ color, info, className = '' }) => {
  if (info.auto) {
    if (!info.differs) return null;
    return (
      <div
        className={`text-right text-[10px] font-bold text-amber-700 ${className}`}
        title={`원단 스펙이 바뀌어 지금 계산(${fmtKg(info.calcKg)}kg)과 달라요 — ↺ 로 맞춰요`}
      >
        다름 {fmtKg(info.calcKg)}
      </div>
    );
  }
  return <AutoGapLine typed={color?.orderKg} auto={info.calcKg} className={className} />;
};

/** ↺ 자동 값으로 되돌리기 — size 'cell'(현황표 칸 안 작게 · Tab 으로 안 감) · 'field'(상세창 칸 옆) */
export const RecalcButton = ({ onClick, title, size = 'cell' }) => (
  <button
    type="button"
    tabIndex={size === 'cell' ? -1 : undefined}
    onClick={onClick}
    title={title}
    className={size === 'cell'
      ? 'mt-1 p-0.5 shrink-0 rounded text-slate-400 hover:text-teal-700 hover:bg-teal-100'
      : 'shrink-0 p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-teal-700 hover:border-teal-300'}
  >
    <RotateCcw className={size === 'cell' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
  </button>
);

/**
 * 염색 완료 한 줄 — '226.9yd bal. +11.9yd OVER' (현황표 염색 완료 칸 · 상세창 LOT 칸 같은 글자)
 *  bal: orderModel.getDyeDoneBalance 의 yd · kg · title: orderModel.describeDyeDone · inline: 옆으로 이어 쓰기(상세창)
 */
export const DoneQty = ({ value, unit, bal, title, inline = false }) => {
  const Tag = inline ? 'span' : 'div';
  return (
    <Tag className={`${inline ? 'inline-flex' : 'flex'} flex-wrap items-baseline gap-x-1`} title={title}>
      <span className="font-mono text-[11px] font-bold text-slate-800">{fmtKg(value)}<span className="text-[10px] font-normal text-slate-500">{unit}</span></span>
      <BalText bal={bal} unit={unit} evenText="bal. 0" className="text-[10px]" />
    </Tag>
  );
};

export default AutoQty;
