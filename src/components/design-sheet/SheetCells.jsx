import React from 'react';
import { cellSpan, valueText } from './sheetCellStyle';
import { AUTO_FILL, AUTO_GAP_TEXT, AUTO_LABEL, AUTO_LABEL_TITLE, AUTO_LEGEND_TEXT, isBlankValue } from '../common/autoCellStyle';

// ============================================================
// 설계서 서식 칸 — 이름 칸 · 값 칸 · 묶음 머리 줄 · 입력 칸 · 칸 묶음 제목 (공용 — 2026-12-20)
//  예전엔 DesignSheetPage 안에만 있었음 → 분석표(components/analysis)도 같은 칸 모양을 쓰려고 옮김 (CLAUDE.md §8 통일)
//  칸 폭 규칙: 한 줄 '이름 | 값' 4쌍 (PC 8칸 · 휴대폰 4칸 — sheetCellStyle.SHEET_CELL_GRID) — index.css .sheet-cell + --span · --span-sm
//  (docs/terminology.md §5-C '입력 서식 칸')
// ============================================================

//  가독성 (2026-12-18 대표님 '가독성만 올려줘'): 값 12px 조금 굵게 · 이름 칸 진하게 · 빈 칸 안내 slate-400 · 칸 높이 32px
//  auto: 자동으로 나오는 칸의 이름 칸 — 늘 파랑 (common/autoCellStyle AUTO_LABEL — 대표님 2026-12-20 '뭐가 자동으로 나올 수 있는지 알 수 있게')
export const Th = ({ children, className = "", span = 1, sm, title, auto = false }) => (
  <div title={title || (auto ? AUTO_LABEL_TITLE : undefined)}
    className={`sheet-cell ${auto ? AUTO_LABEL : 'bg-slate-50 text-slate-700'} border-r border-b border-slate-200 px-2 py-2 font-bold text-[11px] tracking-tight break-keep flex items-center ${className}`} style={cellSpan(span, sm)}>
    {children}
  </div>
);
// 안내 줄 — '▮ 파랑 이름 칸 = 비워 두면 자동으로 계산돼요' (분석표 창 머리)
export const AutoLegend = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 whitespace-nowrap ${className}`} title={AUTO_LABEL_TITLE}>
    <span className={`inline-block px-1.5 py-0.5 rounded border border-sky-200 text-[10px] font-bold ${AUTO_LABEL}`}>파랑</span>
    {AUTO_LEGEND_TEXT.replace(/^파랑 /, '')}
  </span>
);
export const Td = ({ children, className = "", span = 1, sm }) => (
  <div className={`sheet-cell bg-white border-r border-b border-slate-200 relative group ${className}`} style={cellSpan(span, sm)}>
    {children}
  </div>
);
// 칸 묶음 안 작은 머리 줄 ('기계 · 조직' · '스판 · 생지 목표' …) — 한 줄 다 (PC 8칸 · 폰 4칸)
//  span · sm: 칸 수가 다른 묶음 (반쪽 네모 칸은 4칸 — 분석표 창, 2026-12-20)
export const GroupRow = ({ children, span = 8, sm = 4 }) => (
  <div className="sheet-cell bg-slate-100/70 border-r border-b border-slate-200 px-2 py-1.5 text-[11px] font-extrabold text-slate-600 tracking-tight" style={cellSpan(span, sm)}>
    {children}
  </div>
);
// 칸 짝이 모자란 줄의 남는 자리 — 회색 설명 한 줄
export const NoteCell = ({ children, span = 2, sm = 4 }) => (
  <div className="sheet-cell bg-white border-r border-b border-slate-200 px-2 py-1 text-[11px] text-slate-500 flex items-center leading-snug" style={cellSpan(span, sm)}>
    {children}
  </div>
);
//  자동 계산 칸 (2026-12-20 — ERP 전체 규칙 common/autoCellStyle):
//   auto: 비우면 계산한 값을 쓰는 칸 — 비어 있으면 하늘색 바탕 + placeholder('= 240')를 진한 파랑 굵게
//   autoGap: 직접 적은 값이 계산과 다를 때 칸 오른쪽 아래 구석에 작게 ('자동 240' — autoGapText) — 적은 값 칸 폭은 그대로
//    이 값을 주는 칸은 글자가 없어도 늘 같은 모양(칸 + 글자 자리)이라, 적는 중에 '자동 240'이 생겨도 입력이 끊기지 않아요
//  빈칸 안내('예: PW1050')는 늘 본문 글씨체 · 보통 간격 — 번호 칸(font-mono) · 조직 부호 칸(tracking-widest)을 따라가면 한글이 벌어져 보여서 (2026-12-30)
const HINT_TEXT = 'placeholder-slate-400 placeholder:font-normal placeholder:font-sans placeholder:tracking-normal';
export const TInput = ({ auto = false, autoGap, ...props }) => {
  const blue = auto && isBlankValue(props.value);
  const cls = `w-full h-full min-h-[32px] border-none px-2 py-1.5 outline-none focus:bg-blue-50 focus:ring-1 ring-inset ring-blue-500 ${blue ? AUTO_FILL : `bg-transparent ${HINT_TEXT}`} ${valueText(props.className)} transition-colors ${props.className || ''}`;
  if (autoGap === undefined) return <input spellCheck={false} {...props} className={cls} />;
  return (
    <div className="relative w-full h-full min-h-[32px]">
      <input spellCheck={false} {...props} className={cls} />
      {autoGap && <span className={`pointer-events-none absolute right-1.5 bottom-0.5 leading-none ${AUTO_GAP_TEXT}`} title="비워 두면 이 계산한 값을 써요">{autoGap}</span>}
    </div>
  );
};
export const TTextarea = ({ ...props }) => (
  <textarea {...props} className={`w-full h-full min-h-[44px] resize-none bg-transparent border-none px-2 py-1.5 outline-none focus:bg-blue-50 focus:ring-1 ring-inset ring-blue-500 ${HINT_TEXT} ${valueText(props.className)} leading-relaxed transition-colors ${props.className || ''}`} />
);
//  아직 안 고른 칸('고르기')은 빈칸 안내처럼 회색 — 고른 값과 헷갈리지 않게 (2026-12-30)
export const TSelect = ({ children, ...props }) => (
  <select {...props} className={`w-full h-full min-h-[32px] bg-transparent border-none px-1.5 py-1 outline-none focus:bg-blue-50 focus:ring-1 ring-inset ring-blue-500 ${isBlankValue(props.value) ? 'text-xs font-normal !text-slate-400 [&>option]:text-slate-800' : valueText(props.className)} cursor-pointer ${props.className || ''}`}>
    {children}
  </select>
);

// 칸 묶음 제목 막대 · 영어 (제목 글자 모양 SECTION_TITLE 은 sheetCellStyle.js)
export const SectionBar = () => <span className="w-1 h-4 rounded-full shrink-0 bg-indigo-500" />;
export const SectionEn = ({ children }) => <span className="text-[11px] font-semibold text-slate-400">{children}</span>;
