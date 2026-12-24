import React from 'react';
import { PackagePlus, History } from 'lucide-react';
import { LdField, ldInputCls, ldSmallCls } from './LabdipParts';
import { SAMPLE_STATES, sampleYdText, labdipSampleStatus } from '../../utils/labdipSampleModel';
import { FIRST_SAMPLE_USE_ID, firstSampleUse, sampleUseRoundNo, sampleYdIssue } from '../../utils/labdipModel';
import { formatMonthDay } from '../../utils/helpers';

// ============================================================
// LAB-DIP 시료 공용 부품 (2026-12-24) — 재고 칩 · L/D 작성 화면 '시료 투입 YD' 칸
//  색: 있음 청록 · 0.3 YD 이하 노랑 · 없음 / 재고보다 많이 씀 빨강 (labdipSampleModel.SAMPLE_STATES)
// ============================================================

/** 재고 칩 — '시료 12 YD 있음' · '시료 0.2 YD — 얼마 안 남음' · '시료 없음' · '시료 −2 YD — 재고보다 많이 씀' */
export const SampleStockChip = ({ yd, state }) => {
  const s = SAMPLE_STATES[state] || SAMPLE_STATES.none;
  const text = state === 'none' ? '시료 없음'
    : state === 'ok' ? `시료 ${sampleYdText(yd)} 있음` : `시료 ${sampleYdText(yd)} — ${s.label}`;
  return <span className={`inline-flex items-center px-2 py-1 rounded-md border text-xs font-extrabold whitespace-nowrap ${s.chip}`}>{text}</span>;
};

/** 저장하면 얼마 남는지 한 줄 — after: 남을 YD (시료가 등록 안 됐으면 null) */
export const SampleAfterText = ({ after }) => {
  if (after === null || after === undefined) return null;
  if (after < 0) return <span className="text-[11px] font-extrabold text-red-600">재고보다 {sampleYdText(-after)} 많아요 — 저장은 돼요</span>;
  return <span className="text-[11px] font-bold text-slate-600">→ 저장하면 {after === 0 ? '남는 시료가 없어요' : `${sampleYdText(after)} 남아요`}</span>;
};

/**
 * L/D 작성 화면 '시료 투입 YD' — 고른 원단의 시료 재고를 보여 주고, 적은 YD는 저장하면 재고에서 자동으로 빠짐
 *  1차는 여기서, 2차부터는 [2차 의뢰] 창에서 적음 (여기서 고칠 수 있음)
 *  onChangeYd(useId, yd) · onAddSample(info) 시료 넣기 창 · onOpenHistory(key) 시료 기록 창
 */
export const LabdipSampleField = ({ ld, savedLd, book, onChangeYd, onAddSample, onOpenHistory }) => {
  const status = labdipSampleStatus(ld, savedLd, book);
  const first = firstSampleUse(ld);
  const others = (ld.sampleUses || []).filter(u => u.id !== FIRST_SAMPLE_USE_ID);
  // 원단 · 개발 건을 고른 뒤 ARTICLE 글자만 고쳤으면 — 재고는 고른 원단 것이라고 알려 줌
  const typed = String(ld.article || '').trim().toUpperCase();
  const otherItem = status?.item.article && typed && typed !== status.item.article ? status.item.article : '';
  const issue = (ld.sampleUses || []).map(u => sampleYdIssue(u.yd)).find(Boolean) || '';
  const note = (() => {
    if (issue) return <span className="text-[11px] font-extrabold text-red-600">{issue}</span>;
    if (!status?.changed) return null;
    if (!status.sample) return <span className="text-[11px] font-extrabold text-red-600">재고에 넣은 적 없는 시료예요 — 저장은 되지만 재고에서 빠지지 않아요</span>;
    if (status.after === status.yd) return <span className="text-[11px] font-bold text-slate-500">재고를 넣기(맞추기) 전에 쓴 시료라 재고는 그대로예요</span>;
    return <SampleAfterText after={status.after} />;
  })();
  return (
    <LdField label="시료 투입 YD" hint="컬러 모두 합쳐서 — 저장하면 시료 재고에서 자동으로 빠져요 (의뢰서엔 안 찍혀요)" className="col-span-2 md:col-span-6">
      <div className="flex flex-wrap items-center gap-2">
        {others.length > 0 && <span className="text-[11px] font-bold text-slate-500">1차</span>}
        <div className="relative w-28">
          <input value={first?.yd ?? ''} onChange={e => onChangeYd(FIRST_SAMPLE_USE_ID, e.target.value)} inputMode="decimal" placeholder="예: 1.5"
            aria-label="1차 시료 투입 YD" className={`${ldInputCls} pr-9 font-mono font-bold placeholder:font-sans placeholder:font-normal`} />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none">YD</span>
        </div>
        {others.map(u => (
          <label key={u.id} className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
            {sampleUseRoundNo(u)}차{u.date ? ` ${formatMonthDay(u.date)}` : ''}
            <input value={u.yd ?? ''} onChange={e => onChangeYd(u.id, e.target.value)} inputMode="decimal" className={`${ldSmallCls} w-16 font-mono font-bold`} /> YD
          </label>
        ))}
        {status ? <SampleStockChip yd={status.yd} state={status.state} /> : <span className="text-[11px] text-slate-400">원단을 고르거나 ARTICLE을 적으면 시료 재고가 보여요</span>}
        {note}
        {otherItem && <span className="text-[11px] font-bold text-amber-700">고른 원단 {otherItem}의 시료예요 (적은 ARTICLE과 달라요)</span>}
        {status && !status.sample && (
          <button type="button" onClick={() => onAddSample(status)} className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 hover:underline">
            <PackagePlus className="w-3.5 h-3.5" /> 시료 넣기
          </button>
        )}
        {status?.sample && (
          <button type="button" onClick={() => onOpenHistory(status.item.key)} className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-teal-700 hover:underline">
            <History className="w-3.5 h-3.5" /> 시료 기록
          </button>
        )}
      </div>
    </LdField>
  );
};
