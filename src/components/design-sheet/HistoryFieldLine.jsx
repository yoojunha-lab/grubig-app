import React from 'react';
import { fieldLabel, historyReasonLabel } from './constants';
import { historyValueText } from '../../utils/sheetHistory';

// ============================================================
// 설계서 변경 이력 한 줄 — '칸 이름: 옛 값 → 새 값' (개발 고도화 3단계 2026-11-24)
//  · 칸 이름은 한국어 (constants.fieldLabel — 예전 설계서 창은 'costInput.gsm' 같은 영어 키가 보였음)
//  · 새 값은 2026-11-24부터 저장된 이력에만 (entry.to). 그 전 이력은 '바뀜'
//  설계서 창 · 원단 관리 ▸ 펼친 칸(fabric/FabricExpand)이 같이 씀
// ============================================================

/** className: 글자 크기 — 놓이는 곳에 맞춤 (원단 관리 ▸ · DROP 보관함은 11px) */
export const HistoryFieldLine = ({ fieldKey, oldValue, entry, className = 'text-[10px]' }) => {
  const hasTo = !!entry?.to && Object.prototype.hasOwnProperty.call(entry.to, fieldKey);
  // 칸마다 사유 (2026-11-30 — 스펙 칸은 저장할 때 칸마다 사유). 빈 칸에 처음 쓴 칸은 '처음 씀'
  const reason = entry?.reasons ? String(entry.reasons[fieldKey] || '').trim() : '';
  const first = !!entry?.reasons && !String(oldValue ?? '').trim();
  return (
    <div className={`flex flex-wrap items-baseline gap-1 ${className}`}>
      <span className="font-bold text-slate-500 shrink-0">{fieldLabel(fieldKey)}:</span>
      <span className="text-red-400 line-through break-all">{historyValueText(fieldKey, oldValue)}</span>
      <span className="text-slate-400">→</span>
      {hasTo
        ? <span className="text-emerald-700 font-bold break-all">{historyValueText(fieldKey, entry.to[fieldKey])}</span>
        : <span className="text-emerald-600">바뀜</span>}
      {reason && <span className="text-amber-800 bg-amber-50 rounded px-1">사유: {reason}</span>}
      {!reason && first && <span className="text-emerald-600">(처음 씀)</span>}
    </div>
  );
};

/** 이력 머리 — 날짜 · 누가 (by 는 2026-11-24부터) */
export const HistoryWho = ({ entry }) => (entry?.by
  ? <span className="ml-1 font-normal text-slate-500">· {String(entry.by).split('@')[0]}</span>
  : null);

/** 변경 이력 목록 — 저장할 때마다 한 묶음 (날짜 · 누가 · 사유 · 바뀐 칸들). 설계서 '정보' 탭 · 원단 관리 ▸ 펼친 칸 (2026-12-30) */
export const SheetHistoryList = ({ history = [], className = '' }) => (
  <div className={`space-y-2 overflow-y-auto pr-1 text-[11px] ${className}`}>
    {history.map((entry, idx) => (
      <div key={idx} className="pl-2.5 border-l-2 border-amber-300">
        <p className="font-bold text-amber-700">
          {new Date(entry.date).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          <HistoryWho entry={entry} />
        </p>
        {entry.reason && <p className="text-slate-600 bg-amber-50 px-1.5 rounded inline-block border border-amber-100">{historyReasonLabel(entry)}: {entry.reason}</p>}
        {Object.entries(entry.fields || {}).map(([fieldKey, oldValue]) => (
          <HistoryFieldLine key={fieldKey} fieldKey={fieldKey} oldValue={oldValue} entry={entry} className="text-[11px]" />
        ))}
      </div>
    ))}
  </div>
);
