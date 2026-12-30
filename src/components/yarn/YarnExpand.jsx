import React from 'react';
import { ExpandRow } from '../common/ExpandRow';
import { CostWarningBox } from '../cost/CostWarnings';
import { defaultSupplierOf } from '../../utils/costModel';
import { fibersText } from '../../utils/fiberContent';
import { ImportBrackets, ImportTag } from './YarnParts';
import { NO_FIBERS_HELP, supplierPriceInfo, yarnMoney } from './yarnRowModel';

// ============================================================
// 원사 라이브러리 — ▸ 로 펼친 내용 (PC 표 · 휴대폰 카드 공용, 2026-12-30). 보기만 — 고치기는 줄을 눌러 원사 창에서
//  공급처 모두 (단가 · 관세 · 운반비 · 내수 단가 · 단가 기록) · 수입 국가 kg 구간 · 섬유 조성 · 메모
//  (예전엔 대표가 아닌 공급처의 단가는 고치는 창을 열어야만 보였음)
// ============================================================

const Label = ({ children }) => <span className="text-slate-500">{children} </span>;

const SupplierLine = ({ sup, isDefault, info }) => (
  <div className="py-0.5 flex flex-wrap items-baseline gap-x-3">
    <span className="w-full md:w-[190px] flex items-center gap-1 min-w-0">
      {isDefault && <span className="shrink-0 text-[10px] leading-4 font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1 rounded" title="원가는 이 업체 단가로 계산해요">대표</span>}
      <b className="text-slate-800 truncate uppercase" title={sup.name}>{sup.name || '(이름 없음)'}</b>
      {info.isImport && <ImportTag country={info.importCountry} />}
    </span>
    <span className="md:w-[104px]"><Label>단가</Label>{info.hasPrice ? <b className="font-mono text-slate-800">{info.money}</b> : <b className="text-red-600">없음</b>}</span>
    <span className="md:w-[58px]"><Label>관세</Label><b className="font-mono text-slate-800">{info.tariff}%</b></span>
    <span className="md:w-[138px]"><Label>운반비</Label><b className={`font-mono ${info.isImport ? 'text-emerald-700' : 'text-slate-800'}`}>￦{info.freightText}</b></span>
    <span className="md:w-[176px]" title={info.hasPrice ? info.how : undefined}><Label>내수 단가</Label>{info.hasPrice ? <b className="font-mono text-blue-700">￦{info.domText}</b> : <span className="text-slate-400">—</span>}</span>
    {sup.history?.length > 0 && (
      <span className="w-full md:w-auto md:flex-1 md:min-w-[200px]"><Label>단가 기록</Label>
        {sup.history.map((h, i) => (
          <span key={i} className="whitespace-nowrap">{i > 0 && <span className="text-slate-400"> · </span>}<span className="font-mono text-slate-500">{h.date}</span> <span className={`font-mono ${i === 0 ? 'font-bold text-slate-800' : 'text-slate-600'}`}>{yarnMoney(sup.currency, h.price)}</span></span>
        ))}
      </span>
    )}
  </div>
);

export const YarnExpand = ({ y, warnings, exchangeRates, costSettings }) => {
  const defSup = defaultSupplierOf(y);
  const lines = (y.suppliers || []).map(sup => ({ sup, info: supplierPriceInfo(sup, exchangeRates, costSettings) }));
  const countries = [...new Map(lines.filter(l => l.info.isImport).map(l => [l.info.importCountry.id, l.info.importCountry])).values()];
  const fibers = fibersText(y.fibers);
  return (
    <div className="px-3 py-2 md:pl-9 space-y-1">
      <CostWarningBox warnings={warnings} className="!py-1.5" />
      <ExpandRow label="공급처">
        {lines.length === 0 && <span className="text-slate-500">적은 공급처가 없어요 — 줄을 눌러 넣어 주세요</span>}
        <div className="divide-y divide-slate-200 -mt-0.5">
          {lines.map(({ sup, info }, i) => <SupplierLine key={sup.id ?? i} sup={sup} info={info} isDefault={sup === defSup} />)}
        </div>
      </ExpandRow>
      {countries.map(c => <ExpandRow key={c.id} label={`${c.name} 운반비`}><ImportBrackets country={c} /></ExpandRow>)}
      <ExpandRow label="섬유 조성">{fibers || <span className="text-slate-500" title={NO_FIBERS_HELP}>안 적음 — 이 원사가 들어간 원단은 섬유 혼용률이 &apos;모름&apos;으로 나와요</span>}</ExpandRow>
      {y.remarks && <ExpandRow label="메모"><span className="whitespace-pre-wrap break-words">{y.remarks}</span></ExpandRow>}
    </div>
  );
};
