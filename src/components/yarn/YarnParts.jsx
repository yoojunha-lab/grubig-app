import React from 'react';
import { CostWarningBadge } from '../cost/CostWarnings';
import { QuoteTag } from '../quote/QuoteParts';
import { describeImportBrackets } from '../../utils/costModel';
import { num } from '../../utils/helpers';
import { getCategoryColor } from './yarnRowModel';

// ============================================================
// 원사 라이브러리 작은 부품 — 목록(YarnList) · ▸ 펼친 칸(YarnExpand) · 원사 창(YarnEditModal) 공용 (2026-12-30)
// ============================================================

/** 분류 칩 — 같은 분류는 늘 같은 색 (원사 고르는 창과 같음) */
export const CategoryChip = ({ category }) => (
  <span className={`inline-block max-w-full truncate align-middle text-[10px] leading-4 font-bold px-1.5 rounded border uppercase ${getCategoryColor(category || '-')}`} title={category || undefined}>{category || '-'}</span>
);

/** 수입사 표시 '수입 · 중국' — 운반비가 그 나라 kg 구간으로 계산됨 */
export const ImportTag = ({ country }) => (
  <span className="shrink-0 text-[10px] leading-4 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 rounded whitespace-nowrap" title={importHelp(country)}>수입 · {country.name}</span>
);
/** 국가별 kg 구간 — 마우스를 올리면 보이는 글자 */
const importHelp = (country) => [`${country.name} 운반비 (원사 kg 구간 — 원가 설정)`, ...describeImportBrackets(country).map(b => `${b.label}: ${num(b.perKg)}원/kg`)].join('\n');
export const ImportFreight = ({ info }) => <span title={importHelp(info.importCountry)} className="text-emerald-700 cursor-help">{info.freightText}</span>;

/** 국가별 kg 구간 한 줄 — '300kg 미만 ￦3,500 · 300~1,000kg ￦2,000 …' */
export const ImportBrackets = ({ country }) => (
  <span className="flex flex-wrap gap-x-3 gap-y-0.5">
    {describeImportBrackets(country).map(b => (
      <span key={b.label} className="whitespace-nowrap"><span className="text-slate-500">{b.label}</span> <b className="font-mono font-bold text-slate-700">￦{num(b.perKg)}</b></span>
    ))}
  </span>
);

/** 원사명 뒤 표시 — 같은 이름 · 원가 확인 (있을 때만). 이름을 먼저 줄이고(…), 그래도 모자라면 표시끼리 아래로 (옆 칸을 안 덮게) */
export const YarnBadges = ({ sameNameCount, warnings }) => {
  if (!(sameNameCount > 1) && !warnings?.length) return null;
  return (
    <span className="shrink-0 max-w-[calc(100%-78px)] flex flex-wrap items-center gap-x-1 gap-y-0.5">
      {sameNameCount > 1 && (
        <QuoteTag tone="amber" title={`같은 이름(띄어쓰기 · 대소문자 무시)으로 저장된 원사가 ${sameNameCount}개예요. 쓰지 않는 쪽을 지우거나 이름을 바꿔 주세요.`}>같은 이름 {sameNameCount}개</QuoteTag>
      )}
      <CostWarningBadge warnings={warnings} className="!py-0.5" />
    </span>
  );
};
